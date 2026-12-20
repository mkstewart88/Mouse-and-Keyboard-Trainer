import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CALLSIGN_MAX_LENGTH,
  CALLSIGN_MIN_LENGTH,
  CALLSIGN_PATTERN,
  ID_PATTERN,
  LEADERBOARD_ENTRY_KEYS,
  MAX_LEVEL,
  MAX_PRECISION_METRIC,
  MAX_SCORE,
  USER_PROFILE_KEYS,
  isValidCallsign,
  isValidId,
} from './src/firebase/validation';

interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

const SERVER_TIME = '__SERVER_TIME__';

function hasExactKeys(data: Record<string, unknown>, keys: readonly string[]): boolean {
  const incomingKeys = Object.keys(data);
  return (
    keys.every((k) => incomingKeys.includes(k)) &&
    incomingKeys.every((k) => keys.includes(k))
  );
}

function evaluateLeaderboardCreate(
  auth: AuthContext | null,
  pathUserId: string,
  expectedMode: 'target' | 'maze' | 'vector' | 'crossfire' | 'keystone' | 'apex' | 'fps',
  data: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(pathUserId) || auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, LEADERBOARD_ENTRY_KEYS)) return 'PERMISSION_DENIED';
  if (data.userId !== auth.uid || data.userId !== pathUserId) return 'PERMISSION_DENIED';
  if (!isValidCallsign(data.callsign)) return 'PERMISSION_DENIED';
  if (data.mode !== expectedMode) return 'PERMISSION_DENIED';
  if (
    typeof data.score !== 'number' ||
    !Number.isInteger(data.score) ||
    data.score < 1 ||
    data.score > MAX_SCORE
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof data.level !== 'number' ||
    !Number.isInteger(data.level) ||
    data.level < 1 ||
    data.level > MAX_LEVEL
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof data.precisionMetric !== 'number' ||
    !Number.isInteger(data.precisionMetric) ||
    data.precisionMetric < 0 ||
    data.precisionMetric > MAX_PRECISION_METRIC
  ) {
    return 'PERMISSION_DENIED';
  }
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

function evaluateLeaderboardUpdate(
  auth: AuthContext | null,
  pathUserId: string,
  expectedMode: 'target' | 'maze' | 'vector' | 'crossfire' | 'keystone' | 'apex' | 'fps',
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(pathUserId) || auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (!hasExactKeys(incoming, LEADERBOARD_ENTRY_KEYS)) return 'PERMISSION_DENIED';
  if (incoming.userId !== existing.userId || incoming.userId !== auth.uid) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.mode !== existing.mode || incoming.mode !== expectedMode) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.createdAt !== existing.createdAt) return 'PERMISSION_DENIED';
  if (incoming.updatedAt !== SERVER_TIME) return 'PERMISSION_DENIED';
  if (!isValidCallsign(incoming.callsign)) return 'PERMISSION_DENIED';
  if (
    typeof incoming.score !== 'number' ||
    !Number.isInteger(incoming.score) ||
    incoming.score < 1 ||
    incoming.score > MAX_SCORE
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.level !== 'number' ||
    !Number.isInteger(incoming.level) ||
    incoming.level < 1 ||
    incoming.level > MAX_LEVEL
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof incoming.precisionMetric !== 'number' ||
    !Number.isInteger(incoming.precisionMetric) ||
    incoming.precisionMetric < 0 ||
    incoming.precisionMetric > MAX_PRECISION_METRIC
  ) {
    return 'PERMISSION_DENIED';
  }
  const changed = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  const isHigherScore =
    incoming.score >= (existing.score as number) &&
    changed.every((k) =>
      ['score', 'level', 'precisionMetric', 'callsign', 'updatedAt'].includes(k),
    );
  const isRenameOnly = changed.every((k) => ['callsign', 'updatedAt'].includes(k));
  return isHigherScore || isRenameOnly ? 'ALLOW' : 'PERMISSION_DENIED';
}

function evaluateProfileGet(
  auth: AuthContext | null,
  pathUserId: string,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !isValidId(pathUserId) || auth.uid !== pathUserId) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

function evaluateProfileCreate(
  auth: AuthContext | null,
  pathUserId: string,
  data: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(pathUserId) || auth.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (!hasExactKeys(data, USER_PROFILE_KEYS)) return 'PERMISSION_DENIED';
  if (data.uid !== auth.uid || data.uid !== pathUserId) return 'PERMISSION_DENIED';
  if (!isValidCallsign(data.callsign)) return 'PERMISSION_DENIED';
  if (data.createdAt !== SERVER_TIME || data.updatedAt !== SERVER_TIME) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

const validAuth: AuthContext = { uid: 'player_abc123', emailVerified: true };

const baseEntry: Record<string, unknown> = {
  userId: 'player_abc123',
  callsign: 'ACE_01',
  mode: 'target',
  score: 4200,
  level: 3,
  precisionMetric: 92,
  createdAt: SERVER_TIME,
  updatedAt: SERVER_TIME,
};

test('firestore.rules file contains all required collections and safety gates', () => {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_target\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_maze\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_vector\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_crossfire\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_keystone\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_apex\/\{userId\}/);
  assert.match(rulesText, /match \/leaderboard_fps\/\{userId\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /allow list: if resource\.data\.score > 0;/);
  assert.equal(ID_PATTERN.source, '^[a-zA-Z0-9_\\-]+$');
  assert.equal(CALLSIGN_PATTERN.source, '^[A-Za-z0-9 _\\-]+$');
  assert.equal(CALLSIGN_MIN_LENGTH, 2);
  assert.equal(CALLSIGN_MAX_LENGTH, 16);
});

test('Dirty Dozen #1: Identity spoofing on profile create returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateProfileCreate(validAuth, 'victim_999', {
      uid: 'victim_999',
      callsign: 'SPOOF',
      targetHighestLevel: 1,
      mazeHighestLevel: 1,
      vectorHighestLevel: 1,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #2: Identity spoofing on leaderboard create returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      userId: 'victim_999',
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #3: Shadow field injection (isAdmin) returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      isAdmin: true,
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #4: Cross-user private profile read returns PERMISSION_DENIED', () => {
  assert.equal(evaluateProfileGet(validAuth, 'victim_999'), 'PERMISSION_DENIED');
});

test('Dirty Dozen #5: Unverified email write returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(
      { uid: 'player_abc123', emailVerified: false },
      'player_abc123',
      'target',
      baseEntry,
    ),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #6: Forged client timestamp returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      createdAt: '2020-01-01T00:00:00Z',
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #7: Immutable field tampering on update returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardUpdate(
      validAuth,
      validAuth.uid,
      'target',
      { ...baseEntry, createdAt: 't0' },
      { ...baseEntry, createdAt: 't1', score: 5000, updatedAt: SERVER_TIME },
    ),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #8: Negative, zero, or out-of-range score returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', { ...baseEntry, score: 0 }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', { ...baseEntry, score: -100 }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      score: 999_999_999,
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #9: Callsign overflow or script characters returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      callsign: 'A'.repeat(200),
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      callsign: '<script>x</script>',
    }),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #10: Path variable poisoning returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, '../../bad$id', 'target', baseEntry),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #11: Value poisoning on update (string score) returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardUpdate(
      validAuth,
      validAuth.uid,
      'target',
      { ...baseEntry, createdAt: 't0' },
      { ...baseEntry, createdAt: 't0', score: '9999', updatedAt: SERVER_TIME },
    ),
    'PERMISSION_DENIED',
  );
});

test('Dirty Dozen #12: Mode mismatch injection returns PERMISSION_DENIED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', {
      ...baseEntry,
      mode: 'maze',
    }),
    'PERMISSION_DENIED',
  );
});

test('Valid leaderboard create and monotonic score update are ALLOWED', () => {
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'target', baseEntry),
    'ALLOW',
  );
  assert.equal(
    evaluateLeaderboardUpdate(
      validAuth,
      validAuth.uid,
      'target',
      { ...baseEntry, createdAt: 't0' },
      { ...baseEntry, createdAt: 't0', score: 6500, level: 4, updatedAt: SERVER_TIME },
    ),
    'ALLOW',
  );
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'apex', {
      ...baseEntry,
      mode: 'apex',
    }),
    'ALLOW',
  );
  assert.equal(
    evaluateLeaderboardCreate(validAuth, validAuth.uid, 'fps', {
      ...baseEntry,
      mode: 'fps',
    }),
    'ALLOW',
  );
});
