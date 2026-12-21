import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import {
  ALL_GAME_MODES,
  LEADERBOARD_MAX_ENTRIES,
  clampLevel,
  clampPrecisionMetric,
  clampScore,
  dedupeTopLeaderboardEntries,
  isValidCallsign,
  isValidId,
  leaderboardCollectionForMode,
  sanitizeCallsign,
  type GameMode,
} from './validation';
import {
  DEFAULT_FPS_SENSITIVITY,
  clampFpsSensitivity,
} from '../game/rules';
import type { LeaderboardRecord, PlayerProgress } from '../game/types';

const LEGACY_STORAGE_KEY = 'input_arcade_progress_v1';
const LOCAL_STORAGE_KEY = 'input_arcade_progress_v2';
const SENSITIVITY_STORAGE_KEY = 'input_arcade_fps_sensitivity_v1';

export function loadFpsSensitivity(): number {
  if (typeof window === 'undefined') return DEFAULT_FPS_SENSITIVITY;
  try {
    const raw = window.localStorage.getItem(SENSITIVITY_STORAGE_KEY);
    if (!raw) return DEFAULT_FPS_SENSITIVITY;
    return clampFpsSensitivity(Number(raw));
  } catch {
    return DEFAULT_FPS_SENSITIVITY;
  }
}

export function saveFpsSensitivity(value: number): number {
  const clean = clampFpsSensitivity(value);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SENSITIVITY_STORAGE_KEY, clean.toFixed(2));
    } catch {
      // Ignore storage access errors in restricted iframe environments.
    }
  }
  return clean;
}

export function createGuestProgress(): PlayerProgress {
  return {
    callsign: 'GUEST',
    targetHighestLevel: 1,
    mazeHighestLevel: 1,
    vectorHighestLevel: 1,
    crossfireHighestLevel: 1,
    keystoneHighestLevel: 1,
    apexHighestLevel: 1,
    fpsHighestLevel: 1,
    localBestScores: {
      target: 0,
      maze: 0,
      vector: 0,
      crossfire: 0,
      keystone: 0,
      apex: 0,
      fps: 0,
    },
  };
}

export function clearStoredGuestProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted iframe environments.
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Global sign-in is unavailable without Firebase configuration.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutPlayer(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

async function fetchUserPersonalBestScores(
  uid: string,
): Promise<PlayerProgress['localBestScores']> {
  const bests: PlayerProgress['localBestScores'] = {
    target: 0,
    maze: 0,
    vector: 0,
    crossfire: 0,
    keystone: 0,
    apex: 0,
    fps: 0,
  };
  if (!db || !isValidId(uid)) return bests;

  const results = await Promise.all(
    ALL_GAME_MODES.map(async (mode) => {
      const colName = leaderboardCollectionForMode(mode);
      try {
        const snap = await getDoc(doc(db!, colName, uid));
        if (snap.exists()) {
          const score = Number(snap.data().score ?? 0);
          return [mode, Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0] as const;
        }
      } catch (err) {
        console.warn(`Could not hydrate personal best for ${mode}:`, err);
      }
      return [mode, 0] as const;
    }),
  );

  for (const [mode, score] of results) {
    bests[mode] = score;
  }
  return bests;
}

export async function loadOrCreateUserProfile(user: User): Promise<PlayerProgress> {
  const defaultCallsign = sanitizeCallsign(
    user.displayName?.split(' ')[0]?.toUpperCase() ||
      user.email?.split('@')[0]?.toUpperCase() ||
      'PLAYER 1',
  );
  const fallback: PlayerProgress = {
    ...createGuestProgress(),
    callsign: defaultCallsign,
  };

  if (!db || !isValidId(user.uid)) return fallback;

  const profilePath = `users/${user.uid}`;
  const profileRef = doc(db, 'users', user.uid);
  try {
    const [snap, cloudBestScores] = await Promise.all([
      getDoc(profileRef),
      fetchUserPersonalBestScores(user.uid),
    ]);

    if (snap.exists()) {
      const data = snap.data();
      return {
        callsign: isValidCallsign(data.callsign) ? data.callsign : defaultCallsign,
        targetHighestLevel: clampLevel(Number(data.targetHighestLevel ?? 1)),
        mazeHighestLevel: clampLevel(Number(data.mazeHighestLevel ?? 1)),
        vectorHighestLevel: clampLevel(Number(data.vectorHighestLevel ?? 1)),
        crossfireHighestLevel: clampLevel(Number(data.crossfireHighestLevel ?? 1)),
        keystoneHighestLevel: clampLevel(Number(data.keystoneHighestLevel ?? 1)),
        apexHighestLevel: clampLevel(Number(data.apexHighestLevel ?? 1)),
        fpsHighestLevel: clampLevel(Number(data.fpsHighestLevel ?? 1)),
        localBestScores: cloudBestScores,
      };
    }

    if (!user.emailVerified) {
      return {
        ...fallback,
        localBestScores: cloudBestScores,
      };
    }

    await setDoc(profileRef, {
      uid: user.uid,
      callsign: defaultCallsign,
      targetHighestLevel: 1,
      mazeHighestLevel: 1,
      vectorHighestLevel: 1,
      crossfireHighestLevel: 1,
      keystoneHighestLevel: 1,
      apexHighestLevel: 1,
      fpsHighestLevel: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...fallback,
      localBestScores: cloudBestScores,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function updateCloudCallsign(user: User, rawCallsign: string): Promise<string> {
  const callsign = sanitizeCallsign(rawCallsign);
  if (!db || !isValidId(user.uid) || !user.emailVerified) return callsign;

  const profileRef = doc(db, 'users', user.uid);
  try {
    const profileSnap = await getDoc(profileRef);
    if (!profileSnap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        callsign,
        targetHighestLevel: 1,
        mazeHighestLevel: 1,
        vectorHighestLevel: 1,
        crossfireHighestLevel: 1,
        keystoneHighestLevel: 1,
        apexHighestLevel: 1,
        fpsHighestLevel: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        callsign,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }

  // Sync callsign on any existing leaderboard entries owned by this user.
  for (const mode of ALL_GAME_MODES) {
    const colName = leaderboardCollectionForMode(mode);
    const entryRef = doc(db, colName, user.uid);
    try {
      const existing = await getDoc(entryRef);
      if (existing.exists()) {
        await updateDoc(entryRef, {
          callsign,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${colName}/${user.uid}`);
    }
  }
  return callsign;
}

export async function syncUnlockedLevelsToCloud(
  user: User,
  progress: PlayerProgress,
): Promise<void> {
  if (!db || !isValidId(user.uid) || !user.emailVerified) return;
  const profileRef = doc(db, 'users', user.uid);
  const levelFields = {
    targetHighestLevel: clampLevel(progress.targetHighestLevel),
    mazeHighestLevel: clampLevel(progress.mazeHighestLevel),
    vectorHighestLevel: clampLevel(progress.vectorHighestLevel),
    crossfireHighestLevel: clampLevel(progress.crossfireHighestLevel),
    keystoneHighestLevel: clampLevel(progress.keystoneHighestLevel),
    apexHighestLevel: clampLevel(progress.apexHighestLevel),
    fpsHighestLevel: clampLevel(progress.fpsHighestLevel),
  };
  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        callsign: sanitizeCallsign(progress.callsign),
        ...levelFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        ...levelFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function fetchGlobalLeaderboard(mode: GameMode): Promise<LeaderboardRecord[]> {
  if (!db) {
    return [];
  }
  const colName = leaderboardCollectionForMode(mode);
  const liveEntries: LeaderboardRecord[] = [];
  try {
    const q = query(
      collection(db, colName),
      where('score', '>', 0),
      orderBy('score', 'desc'),
      limit(LEADERBOARD_MAX_ENTRIES),
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.score === 'number' && typeof d.callsign === 'string') {
        liveEntries.push({
          id: docSnap.id,
          userId: String(d.userId ?? docSnap.id),
          callsign: d.callsign,
          mode,
          score: Math.round(d.score),
          level: clampLevel(Number(d.level ?? 1)),
          precisionMetric: clampPrecisionMetric(Number(d.precisionMetric ?? 0)),
        });
      }
    });
  } catch (error) {
    console.warn('Global leaderboard fetch issue:', error);
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
    throw error instanceof Error ? error : new Error('Unable to load global leaderboard.');
  }

  return dedupeTopLeaderboardEntries(liveEntries, LEADERBOARD_MAX_ENTRIES);
}

export async function clearPlayerGlobalScores(user: User): Promise<void> {
  if (!db || !isValidId(user.uid) || !user.emailVerified) return;
  for (const mode of ALL_GAME_MODES) {
    const colName = leaderboardCollectionForMode(mode);
    const ref = doc(db, colName, user.uid);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await deleteDoc(ref);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colName}/${user.uid}`);
    }
  }
}

export async function submitGlobalScore(
  user: User,
  callsign: string,
  mode: GameMode,
  score: number,
  level: number,
  precisionMetric: number,
): Promise<'CREATED' | 'UPDATED' | 'KEPT_EXISTING' | 'SKIPPED'> {
  if (!db || !isValidId(user.uid) || !user.emailVerified || score < 1) {
    return 'SKIPPED';
  }
  const colName = leaderboardCollectionForMode(mode);
  const path = `${colName}/${user.uid}`;
  const ref = doc(db, colName, user.uid);
  const cleanScore = clampScore(score);
  const cleanLevel = clampLevel(level);
  const cleanMetric = clampPrecisionMetric(precisionMetric);
  const cleanCallsign = sanitizeCallsign(callsign);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        userId: user.uid,
        callsign: cleanCallsign,
        mode,
        score: cleanScore,
        level: cleanLevel,
        precisionMetric: cleanMetric,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 'CREATED';
    }

    const prevScore = Number(existingSnap.data().score ?? 0);
    if (cleanScore >= prevScore) {
      await updateDoc(ref, {
        callsign: cleanCallsign,
        score: cleanScore,
        level: Math.max(cleanLevel, clampLevel(Number(existingSnap.data().level ?? 1))),
        precisionMetric: cleanMetric,
        updatedAt: serverTimestamp(),
      });
      return 'UPDATED';
    }
    return 'KEPT_EXISTING';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
