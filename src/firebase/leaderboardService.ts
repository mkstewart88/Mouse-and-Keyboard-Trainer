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
  clampLevel,
  clampPrecisionMetric,
  clampScore,
  isValidCallsign,
  isValidId,
  leaderboardCollectionForMode,
  sanitizeCallsign,
  type GameMode,
} from './validation';
import type { LeaderboardRecord, PlayerProgress } from '../game/types';

const LEGACY_STORAGE_KEY = 'input_arcade_progress_v1';
const LOCAL_STORAGE_KEY = 'input_arcade_progress_v2';

export function loadLocalProgress(): PlayerProgress {
  const fallback: PlayerProgress = {
    callsign: 'PLAYER 1',
    targetHighestLevel: 1,
    mazeHighestLevel: 1,
    vectorHighestLevel: 1,
    crossfireHighestLevel: 1,
    keystoneHighestLevel: 1,
    apexHighestLevel: 1,
    fpsHighestLevel: 1,
    localBestScores: { target: 0, maze: 0, vector: 0, crossfire: 0, keystone: 0, apex: 0, fps: 0 },
  };
  if (typeof window === 'undefined') return fallback;
  try {
    // Clear legacy storage key so previous local scores stay wiped cleanly.
    if (window.localStorage.getItem(LEGACY_STORAGE_KEY)) {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      callsign: sanitizeCallsign(parsed.callsign || 'PLAYER 1'),
      targetHighestLevel: clampLevel(parsed.targetHighestLevel ?? 1),
      mazeHighestLevel: clampLevel(parsed.mazeHighestLevel ?? 1),
      vectorHighestLevel: clampLevel(parsed.vectorHighestLevel ?? 1),
      crossfireHighestLevel: clampLevel(parsed.crossfireHighestLevel ?? 1),
      keystoneHighestLevel: clampLevel(parsed.keystoneHighestLevel ?? 1),
      apexHighestLevel: clampLevel(parsed.apexHighestLevel ?? 1),
      fpsHighestLevel: clampLevel(parsed.fpsHighestLevel ?? 1),
      localBestScores: {
        target: Math.max(0, Math.round(parsed.localBestScores?.target ?? 0)),
        maze: Math.max(0, Math.round(parsed.localBestScores?.maze ?? 0)),
        vector: Math.max(0, Math.round(parsed.localBestScores?.vector ?? 0)),
        crossfire: Math.max(0, Math.round(parsed.localBestScores?.crossfire ?? 0)),
        keystone: Math.max(0, Math.round(parsed.localBestScores?.keystone ?? 0)),
        apex: Math.max(0, Math.round(parsed.localBestScores?.apex ?? 0)),
        fps: Math.max(0, Math.round(parsed.localBestScores?.fps ?? 0)),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveLocalProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted iframe environments.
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

export async function loadOrCreateUserProfile(
  user: User,
  local: PlayerProgress,
): Promise<PlayerProgress> {
  if (!db || !isValidId(user.uid)) return local;
  const profilePath = `users/${user.uid}`;
  const profileRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const data = snap.data();
      const merged: PlayerProgress = {
        callsign: isValidCallsign(data.callsign) ? data.callsign : local.callsign,
        targetHighestLevel: Math.max(
          local.targetHighestLevel,
          clampLevel(Number(data.targetHighestLevel ?? 1)),
        ),
        mazeHighestLevel: Math.max(
          local.mazeHighestLevel,
          clampLevel(Number(data.mazeHighestLevel ?? 1)),
        ),
        vectorHighestLevel: Math.max(
          local.vectorHighestLevel,
          clampLevel(Number(data.vectorHighestLevel ?? 1)),
        ),
        crossfireHighestLevel: Math.max(
          local.crossfireHighestLevel,
          clampLevel(Number(data.crossfireHighestLevel ?? 1)),
        ),
        keystoneHighestLevel: Math.max(
          local.keystoneHighestLevel,
          clampLevel(Number(data.keystoneHighestLevel ?? 1)),
        ),
        apexHighestLevel: Math.max(
          local.apexHighestLevel,
          clampLevel(Number(data.apexHighestLevel ?? 1)),
        ),
        fpsHighestLevel: Math.max(
          local.fpsHighestLevel,
          clampLevel(Number(data.fpsHighestLevel ?? 1)),
        ),
        localBestScores: { ...local.localBestScores },
      };
      saveLocalProgress(merged);
      return merged;
    }

    if (!user.emailVerified) {
      return local;
    }

    const defaultCallsign = sanitizeCallsign(
      user.displayName?.split(' ')[0]?.toUpperCase() || local.callsign || 'PLAYER 1',
    );
    await setDoc(profileRef, {
      uid: user.uid,
      callsign: defaultCallsign,
      targetHighestLevel: clampLevel(local.targetHighestLevel),
      mazeHighestLevel: clampLevel(local.mazeHighestLevel),
      vectorHighestLevel: clampLevel(local.vectorHighestLevel),
      crossfireHighestLevel: clampLevel(local.crossfireHighestLevel),
      keystoneHighestLevel: clampLevel(local.keystoneHighestLevel),
      apexHighestLevel: clampLevel(local.apexHighestLevel),
      fpsHighestLevel: clampLevel(local.fpsHighestLevel),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const created: PlayerProgress = {
      ...local,
      callsign: defaultCallsign,
    };
    saveLocalProgress(created);
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function updateCloudCallsign(user: User, rawCallsign: string): Promise<string> {
  const callsign = sanitizeCallsign(rawCallsign);
  if (!db || !isValidId(user.uid) || !user.emailVerified) return callsign;

  const profileRef = doc(db, 'users', user.uid);
  try {
    await updateDoc(profileRef, {
      callsign,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }

  // Also sync callsign on any existing leaderboard entries owned by this user.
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
  try {
    await updateDoc(profileRef, {
      targetHighestLevel: clampLevel(progress.targetHighestLevel),
      mazeHighestLevel: clampLevel(progress.mazeHighestLevel),
      vectorHighestLevel: clampLevel(progress.vectorHighestLevel),
      crossfireHighestLevel: clampLevel(progress.crossfireHighestLevel),
      keystoneHighestLevel: clampLevel(progress.keystoneHighestLevel),
      apexHighestLevel: clampLevel(progress.apexHighestLevel),
      fpsHighestLevel: clampLevel(progress.fpsHighestLevel),
      updatedAt: serverTimestamp(),
    });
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
      limit(25),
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

  liveEntries.sort((a, b) => b.score - a.score);
  return liveEntries.slice(0, 25);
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
