export type GameMode = 'target' | 'maze' | 'vector' | 'crossfire' | 'keystone' | 'apex' | 'fps';

export const ALL_GAME_MODES: readonly GameMode[] = [
  'target',
  'maze',
  'vector',
  'crossfire',
  'keystone',
  'apex',
  'fps',
] as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const CALLSIGN_PATTERN = /^[A-Za-z0-9 _\-]+$/;
export const CALLSIGN_MIN_LENGTH = 2;
export const CALLSIGN_MAX_LENGTH = 16;
export const ID_MAX_LENGTH = 128;
export const MAX_SCORE = 10_000_000;
export const MAX_LEVEL = 99;
export const MAX_PRECISION_METRIC = 100_000;
export const LEADERBOARD_MAX_ENTRIES = 10;

export const USER_PROFILE_KEYS = [
  'uid',
  'callsign',
  'targetHighestLevel',
  'mazeHighestLevel',
  'vectorHighestLevel',
  'crossfireHighestLevel',
  'keystoneHighestLevel',
  'apexHighestLevel',
  'fpsHighestLevel',
  'createdAt',
  'updatedAt',
] as const;

export const LEADERBOARD_ENTRY_KEYS = [
  'userId',
  'callsign',
  'mode',
  'score',
  'level',
  'precisionMetric',
  'createdAt',
  'updatedAt',
] as const;

export function isValidId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= ID_MAX_LENGTH &&
    ID_PATTERN.test(id)
  );
}

export function isValidCallsign(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    name.length >= CALLSIGN_MIN_LENGTH &&
    name.length <= CALLSIGN_MAX_LENGTH &&
    CALLSIGN_PATTERN.test(name)
  );
}

export function sanitizeCallsign(raw: string): string {
  const cleaned = raw
    .replace(/[^A-Za-z0-9 _\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CALLSIGN_MAX_LENGTH);
  if (cleaned.length >= CALLSIGN_MIN_LENGTH) {
    return cleaned;
  }
  return 'PLAYER 1';
}

export function clampScore(score: number): number {
  return Math.max(1, Math.min(MAX_SCORE, Math.round(score)));
}

export function clampLevel(level: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.round(level)));
}

export function clampPrecisionMetric(metric: number): number {
  return Math.max(0, Math.min(MAX_PRECISION_METRIC, Math.round(metric)));
}

export interface LeaderboardEntryLike {
  userId: string;
  score: number;
  level: number;
  precisionMetric: number;
}

/**
 * Deduplicates leaderboard records by `userId` (keeping each player's highest score),
 * sorts descending by score/level/precision, and caps at `maxEntries` (default 10).
 */
export function dedupeTopLeaderboardEntries<T extends LeaderboardEntryLike>(
  entries: readonly T[],
  maxEntries: number = LEADERBOARD_MAX_ENTRIES,
): T[] {
  const bestByUser = new Map<string, T>();
  for (const entry of entries) {
    const key = entry.userId.trim();
    if (!key) continue;
    const prev = bestByUser.get(key);
    if (
      !prev ||
      entry.score > prev.score ||
      (entry.score === prev.score &&
        (entry.level > prev.level ||
          (entry.level === prev.level && entry.precisionMetric > prev.precisionMetric)))
    ) {
      bestByUser.set(key, entry);
    }
  }
  return Array.from(bestByUser.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.level !== a.level) return b.level - a.level;
      return b.precisionMetric - a.precisionMetric;
    })
    .slice(0, Math.max(0, maxEntries));
}

export function leaderboardCollectionForMode(mode: GameMode): string {
  switch (mode) {
    case 'target':
      return 'leaderboard_target';
    case 'maze':
      return 'leaderboard_maze';
    case 'vector':
      return 'leaderboard_vector';
    case 'crossfire':
      return 'leaderboard_crossfire';
    case 'keystone':
      return 'leaderboard_keystone';
    case 'apex':
      return 'leaderboard_apex';
    case 'fps':
      return 'leaderboard_fps';
  }
}
