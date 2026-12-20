import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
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

const LOCAL_STORAGE_KEY = 'input_arcade_progress_v1';

// Deterministic arcade cabinet house records so leaderboards have clear benchmarks even before players post runs.
const HOUSE_RECORDS: Record<GameMode, LeaderboardRecord[]> = {
  target: [
    { id: 'house_t1', userId: 'house_t1', callsign: 'VEX-99', mode: 'target', score: 9420, level: 5, precisionMetric: 94, isHouseRecord: true },
    { id: 'house_t2', userId: 'house_t2', callsign: 'KIRA_ARC', mode: 'target', score: 7850, level: 4, precisionMetric: 91, isHouseRecord: true },
    { id: 'house_t3', userId: 'house_t3', callsign: 'DOT-MATRIX', mode: 'target', score: 6120, level: 3, precisionMetric: 87, isHouseRecord: true },
    { id: 'house_t4', userId: 'house_t4', callsign: 'CADET-04', mode: 'target', score: 3940, level: 2, precisionMetric: 82, isHouseRecord: true },
    { id: 'house_t5', userId: 'house_t5', callsign: 'ROOKIE-1', mode: 'target', score: 2250, level: 1, precisionMetric: 76, isHouseRecord: true },
  ],
  maze: [
    { id: 'house_m1', userId: 'house_m1', callsign: 'RUNNER-X', mode: 'maze', score: 4280, level: 5, precisionMetric: 14, isHouseRecord: true },
    { id: 'house_m2', userId: 'house_m2', callsign: 'PHASE-7', mode: 'maze', score: 3610, level: 4, precisionMetric: 17, isHouseRecord: true },
    { id: 'house_m3', userId: 'house_m3', callsign: 'WASD-PRO', mode: 'maze', score: 2940, level: 3, precisionMetric: 19, isHouseRecord: true },
    { id: 'house_m4', userId: 'house_m4', callsign: 'GRIDWALK', mode: 'maze', score: 2210, level: 2, precisionMetric: 22, isHouseRecord: true },
    { id: 'house_m5', userId: 'house_m5', callsign: 'NOVA-02', mode: 'maze', score: 1580, level: 1, precisionMetric: 25, isHouseRecord: true },
  ],
  vector: [
    { id: 'house_v1', userId: 'house_v1', callsign: 'CHORD-8', mode: 'vector', score: 8910, level: 5, precisionMetric: 245, isHouseRecord: true },
    { id: 'house_v2', userId: 'house_v2', callsign: 'OCTANT', mode: 'vector', score: 7140, level: 4, precisionMetric: 298, isHouseRecord: true },
    { id: 'house_v3', userId: 'house_v3', callsign: 'SYNAPSE', mode: 'vector', score: 5480, level: 3, precisionMetric: 342, isHouseRecord: true },
    { id: 'house_v4', userId: 'house_v4', callsign: 'SNAPKEY', mode: 'vector', score: 3720, level: 2, precisionMetric: 410, isHouseRecord: true },
    { id: 'house_v5', userId: 'house_v5', callsign: 'DRIFT-01', mode: 'vector', score: 2140, level: 1, precisionMetric: 495, isHouseRecord: true },
  ],
  crossfire: [
    { id: 'house_c1', userId: 'house_c1', callsign: 'STRAFE-Z', mode: 'crossfire', score: 9850, level: 5, precisionMetric: 92, isHouseRecord: true },
    { id: 'house_c2', userId: 'house_c2', callsign: 'ORBITER', mode: 'crossfire', score: 7620, level: 4, precisionMetric: 88, isHouseRecord: true },
    { id: 'house_c3', userId: 'house_c3', callsign: 'GLIDE-7', mode: 'crossfire', score: 5440, level: 3, precisionMetric: 83, isHouseRecord: true },
    { id: 'house_c4', userId: 'house_c4', callsign: 'EVADER', mode: 'crossfire', score: 3580, level: 2, precisionMetric: 79, isHouseRecord: true },
    { id: 'house_c5', userId: 'house_c5', callsign: 'WINGMAN', mode: 'crossfire', score: 2150, level: 1, precisionMetric: 74, isHouseRecord: true },
  ],
  keystone: [
    { id: 'house_k1', userId: 'house_k1', callsign: 'CHORDPRO', mode: 'keystone', score: 9240, level: 5, precisionMetric: 390, isHouseRecord: true },
    { id: 'house_k2', userId: 'house_k2', callsign: 'KEYS-99', mode: 'keystone', score: 7310, level: 4, precisionMetric: 465, isHouseRecord: true },
    { id: 'house_k3', userId: 'house_k3', callsign: 'BINDING', mode: 'keystone', score: 5390, level: 3, precisionMetric: 540, isHouseRecord: true },
    { id: 'house_k4', userId: 'house_k4', callsign: 'MACRO-2', mode: 'keystone', score: 3420, level: 2, precisionMetric: 620, isHouseRecord: true },
    { id: 'house_k5', userId: 'house_k5', callsign: 'TAP-01', mode: 'keystone', score: 1980, level: 1, precisionMetric: 710, isHouseRecord: true },
  ],
  apex: [
    { id: 'house_a1', userId: 'house_a1', callsign: 'ZERO-ONE', mode: 'apex', score: 12400, level: 5, precisionMetric: 93, isHouseRecord: true },
    { id: 'house_a2', userId: 'house_a2', callsign: 'VANGUARD', mode: 'apex', score: 9650, level: 4, precisionMetric: 89, isHouseRecord: true },
    { id: 'house_a3', userId: 'house_a3', callsign: 'VALKYRIE', mode: 'apex', score: 7120, level: 3, precisionMetric: 85, isHouseRecord: true },
    { id: 'house_a4', userId: 'house_a4', callsign: 'PHANTOM', mode: 'apex', score: 4840, level: 2, precisionMetric: 80, isHouseRecord: true },
    { id: 'house_a5', userId: 'house_a5', callsign: 'RECRUIT', mode: 'apex', score: 2680, level: 1, precisionMetric: 75, isHouseRecord: true },
  ],
};

export function loadLocalProgress(): PlayerProgress {
  const fallback: PlayerProgress = {
    callsign: 'PLAYER 1',
    targetHighestLevel: 1,
    mazeHighestLevel: 1,
    vectorHighestLevel: 1,
    crossfireHighestLevel: 1,
    keystoneHighestLevel: 1,
    apexHighestLevel: 1,
    localBestScores: { target: 0, maze: 0, vector: 0, crossfire: 0, keystone: 0, apex: 0 },
  };
  if (typeof window === 'undefined') return fallback;
  try {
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
      localBestScores: {
        target: Math.max(0, Math.round(parsed.localBestScores?.target ?? 0)),
        maze: Math.max(0, Math.round(parsed.localBestScores?.maze ?? 0)),
        vector: Math.max(0, Math.round(parsed.localBestScores?.vector ?? 0)),
        crossfire: Math.max(0, Math.round(parsed.localBestScores?.crossfire ?? 0)),
        keystone: Math.max(0, Math.round(parsed.localBestScores?.keystone ?? 0)),
        apex: Math.max(0, Math.round(parsed.localBestScores?.apex ?? 0)),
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
  const modes: GameMode[] = ['target', 'maze', 'vector', 'crossfire', 'keystone', 'apex'];
  for (const mode of modes) {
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function fetchGlobalLeaderboard(mode: GameMode): Promise<LeaderboardRecord[]> {
  if (!db) {
    return [...HOUSE_RECORDS[mode]];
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
          isHouseRecord: false,
        });
      }
    });
  } catch (error) {
    // Surface structured error for permission/config diagnostics, then allow graceful benchmark fallback if offline.
    console.warn('Global leaderboard fetch issue:', error);
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  }

  const combined = [...liveEntries, ...HOUSE_RECORDS[mode]];
  combined.sort((a, b) => b.score - a.score);
  return combined.slice(0, 25);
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
