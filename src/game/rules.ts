import type {
  ApexLevelConfig,
  CellKind,
  CrossfireLevelConfig,
  Direction8,
  FpsLevelConfig,
  FpsTargetKind,
  FpsWeaponId,
  FpsWeaponSpec,
  KeystoneActionKey,
  KeystoneLevelConfig,
  MazeGrid,
  MazeLevelConfig,
  TargetKind,
  TargetLevelConfig,
  VectorLevelConfig,
} from './types';

export const ALL_DIRECTIONS: readonly Direction8[] = [
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
] as const;

export interface DirectionMeta {
  dir: Direction8;
  keys: readonly ('w' | 'a' | 's' | 'd')[];
  label: string;
  angleRad: number;
  dx: number;
  dy: number;
  isDiagonal: boolean;
}

export const DIRECTION_META: Record<Direction8, DirectionMeta> = {
  N: { dir: 'N', keys: ['w'], label: 'W', angleRad: -Math.PI / 2, dx: 0, dy: -1, isDiagonal: false },
  NE: { dir: 'NE', keys: ['w', 'd'], label: 'W + D', angleRad: -Math.PI / 4, dx: 1, dy: -1, isDiagonal: true },
  E: { dir: 'E', keys: ['d'], label: 'D', angleRad: 0, dx: 1, dy: 0, isDiagonal: false },
  SE: { dir: 'SE', keys: ['s', 'd'], label: 'S + D', angleRad: Math.PI / 4, dx: 1, dy: 1, isDiagonal: true },
  S: { dir: 'S', keys: ['s'], label: 'S', angleRad: Math.PI / 2, dx: 0, dy: 1, isDiagonal: false },
  SW: { dir: 'SW', keys: ['s', 'a'], label: 'S + A', angleRad: (3 * Math.PI) / 4, dx: -1, dy: 1, isDiagonal: true },
  W: { dir: 'W', keys: ['a'], label: 'A', angleRad: Math.PI, dx: -1, dy: 0, isDiagonal: false },
  NW: { dir: 'NW', keys: ['w', 'a'], label: 'W + A', angleRad: (-3 * Math.PI) / 4, dx: -1, dy: -1, isDiagonal: true },
};

export function didPassLevel(score: number, passScore: number): boolean {
  return score >= passScore;
}

// --- TARGET BLITZ (Mouse Aim Trainer) ---

export const HAZARD_PENALTY = 300;
export const ARMOR_CRACK_POINTS = 110;
export const MAZE_CLEAN_RUN_BONUS = 350;

export function isRealTargetKind(kind: TargetKind): boolean {
  return kind !== 'bonus' && kind !== 'hazard';
}

export function getTargetLevelConfig(level: number): TargetLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  return {
    level: lvl,
    durationSec: 30,
    targetLifetimeMs: Math.max(760, Math.round(2550 - (lvl - 1) * 215)),
    targetRadius: Math.max(28, Math.round(52 - (lvl - 1) * 2.5)),
    spawnIntervalMs: Math.max(460, Math.round(1140 - (lvl - 1) * 85)),
    maxConcurrent: lvl === 1 ? 1 : lvl <= 3 ? 2 : 3,
    passScore: 1800 + (lvl - 1) * 750,
    movingSpeed: lvl === 1 ? 0 : Math.min(185, 58 + (lvl - 2) * 26),
    bonusChance: lvl === 1 ? 0.14 : Math.min(0.24, 0.16 + (lvl - 2) * 0.02),
    hazardChance: lvl < 3 ? 0 : Math.min(0.22, 0.12 + (lvl - 3) * 0.025),
    armoredChance: lvl < 2 ? 0 : Math.min(0.22, 0.16 + (lvl - 2) * 0.02),
    erraticChance: lvl < 3 ? 0 : Math.min(0.2, 0.14 + (lvl - 3) * 0.02),
    splitterChance: lvl < 4 ? 0 : Math.min(0.2, 0.14 + (lvl - 4) * 0.02),
    sniperChance: lvl < 2 ? 0 : Math.min(0.18, 0.12 + (lvl - 2) * 0.02),
    blinkerChance: lvl < 3 ? 0 : Math.min(0.16, 0.1 + (lvl - 3) * 0.02),
    shrinkerChance: lvl < 4 ? 0 : Math.min(0.16, 0.11 + (lvl - 4) * 0.02),
    splitCountMax: lvl < 4 ? 0 : lvl === 4 ? 3 : 4,
  };
}

export function selectTargetKind(
  cfg: Pick<
    TargetLevelConfig,
    | 'bonusChance'
    | 'hazardChance'
    | 'armoredChance'
    | 'erraticChance'
    | 'splitterChance'
    | 'sniperChance'
    | 'blinkerChance'
    | 'shrinkerChance'
  >,
  existingKinds: readonly TargetKind[],
  rng: () => number = Math.random,
): TargetKind {
  const realCount = existingKinds.filter(isRealTargetKind).length;
  const hasBonus = existingKinds.includes('bonus');
  const hasHazard = existingKinds.includes('hazard');

  // Bonus targets only spawn alongside at least one active real target.
  if (realCount >= 1 && !hasBonus && rng() < cfg.bonusChance) {
    return 'bonus';
  }

  // Keep a real target active before introducing a decoy hazard.
  if (realCount >= 1 && !hasHazard && cfg.hazardChance > 0 && rng() < cfg.hazardChance) {
    return 'hazard';
  }

  // Progressive real target archetypes on higher levels.
  const roll = rng();
  let cursor = 0;
  if (cfg.splitterChance > 0) {
    cursor += cfg.splitterChance;
    if (roll < cursor) return 'splitter';
  }
  if (cfg.shrinkerChance > 0) {
    cursor += cfg.shrinkerChance;
    if (roll < cursor) return 'shrinker';
  }
  if (cfg.blinkerChance > 0) {
    cursor += cfg.blinkerChance;
    if (roll < cursor) return 'blinker';
  }
  if (cfg.erraticChance > 0) {
    cursor += cfg.erraticChance;
    if (roll < cursor) return 'erratic';
  }
  if (cfg.sniperChance > 0) {
    cursor += cfg.sniperChance;
    if (roll < cursor) return 'sniper';
  }
  if (cfg.armoredChance > 0) {
    cursor += cfg.armoredChance;
    if (roll < cursor) return 'armored';
  }

  return 'standard';
}

export function getTargetRadiusAtAge(
  kind: TargetKind,
  baseRadius: number,
  ageMs: number,
  lifetimeMs: number,
): number {
  if (kind !== 'shrinker') return baseRadius;
  const progress = Math.max(0, Math.min(1, ageMs / Math.max(1, lifetimeMs)));
  const factor = 1.18 - progress * 0.62; // Contracts smoothly from 1.18x down to 0.56x
  return Math.max(18, baseRadius * factor);
}

export function getTargetPopScale(ageMs: number, lifetimeMs: number): number {
  const spawnDur = 190;
  if (ageMs < spawnDur) {
    // Crisp spring overshoot pop-in (0.3 -> 1.12 -> 1.0)
    const t = Math.max(0, ageMs / spawnDur);
    const inv = 1 - t;
    return 1 - inv * inv * inv * 0.72 + Math.sin(t * Math.PI) * 0.14;
  }
  const remain = Math.max(0, 1 - ageMs / Math.max(1, lifetimeMs));
  if (remain < 0.22) {
    // Urgent subtle pulse as timer runs low
    return 1 + Math.sin(ageMs * 0.042) * 0.055;
  }
  return 1;
}

export function getTargetSplitCount(level: number, rng: () => number = Math.random): number {
  const max = getTargetLevelConfig(level).splitCountMax;
  if (max < 2) return 2;
  return 2 + Math.floor(rng() * (max - 1));
}

export function computeErraticVelocity(
  baseSpeed: number,
  ageSec: number,
  phase: number,
  jukeAngle: number,
): { vx: number; vy: number } {
  // Combine periodic directional angle with perpendicular sinusoidal wobble & brief surge/pause cadence
  const wobble = Math.sin(ageSec * 11 + phase) * 0.85;
  const angle = jukeAngle + wobble;
  const cadence = 0.62 + 0.68 * Math.abs(Math.sin(ageSec * 4.2 + phase * 0.5));
  const speed = Math.max(40, baseSpeed) * cadence;
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

export interface TargetHitResult {
  points: number;
  zone: 'BULLSEYE' | 'INNER' | 'OUTER';
  accuracyRatio: number;
  speedRatio: number;
}

export function scoreTargetHit(
  distFromCenter: number,
  targetRadius: number,
  reactionMs: number,
  lifetimeMs: number,
  streak: number,
  isBonus = false,
  extraMultiplier = 1,
): TargetHitResult {
  const safeRadius = Math.max(1, targetRadius);
  const normDist = Math.min(1, Math.max(0, distFromCenter / safeRadius));
  const accuracyRatio = 1 - normDist;
  const zone: 'BULLSEYE' | 'INNER' | 'OUTER' =
    normDist <= 0.25 ? 'BULLSEYE' : normDist <= 0.6 ? 'INNER' : 'OUTER';

  const accuracyBase = 100 + accuracyRatio * 300 + (zone === 'BULLSEYE' ? 75 : 0);
  const speedRatio = Math.max(0, Math.min(1, 1 - reactionMs / Math.max(1, lifetimeMs)));
  const speedMultiplier = 1 + speedRatio * 0.9;
  const streakMultiplier = 1 + Math.min(10, Math.max(0, streak)) * 0.08;
  const bonusMultiplier = (isBonus ? 1.8 : 1) * Math.max(0.25, extraMultiplier);

  const points = Math.round(accuracyBase * speedMultiplier * streakMultiplier * bonusMultiplier);
  return {
    points,
    zone,
    accuracyRatio,
    speedRatio,
  };
}

const HIT_STREAK_SEMITONES = [0, 2, 4, 5, 7, 9, 11, 12] as const;

export function getTargetHitPitchMultiplier(streak: number): number {
  const safeStreak = Math.max(1, Math.floor(Number.isFinite(streak) ? streak : 1));
  const idx = Math.min(HIT_STREAK_SEMITONES.length - 1, safeStreak - 1);
  return Math.pow(2, HIT_STREAK_SEMITONES[idx] / 12);
}

// --- SHIFT MAZE (WASD Navigation) ---

export function getMazeLevelConfig(level: number): MazeLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  const cols = Math.min(19, 11 + Math.floor((lvl - 1) / 2) * 2);
  const rows = Math.min(13, 7 + Math.floor(lvl / 2) * 2);
  return {
    level: lvl,
    cols,
    rows,
    timeLimitSec: 36 + Math.min(26, (lvl - 1) * 4),
    shiftIntervalSec: Math.max(2.4, Number((4.5 - (lvl - 1) * 0.24).toFixed(2))),
    telegraphSec: 1.1,
    orbCount: Math.min(8, 3 + (lvl - 1)),
    passScore: 1200 + (lvl - 1) * 350,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isCellSolid(cell: CellKind, activeGatePhase: 'A' | 'B'): boolean {
  if (cell === 'wall') return true;
  if (cell === 'gateA') return activeGatePhase === 'A';
  if (cell === 'gateB') return activeGatePhase === 'B';
  return false;
}

export function isMazeSolvableIgnoringGates(grid: MazeGrid): boolean {
  const visited = new Set<string>();
  const queue: [number, number][] = [[grid.startCol, grid.startRow]];
  visited.add(`${grid.startCol},${grid.startRow}`);

  while (queue.length > 0) {
    const [c, r] = queue.shift()!;
    if (c === grid.goalCol && r === grid.goalRow) return true;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      if (grid.cells[nr][nc] === 'wall') continue;
      const key = `${nc},${nr}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push([nc, nr]);
      }
    }
  }
  return false;
}

export function generateShiftingMaze(level: number, seed = level * 7919 + 1337): MazeGrid {
  const cfg = getMazeLevelConfig(level);
  const rand = mulberry32(seed);
  const { cols, rows } = cfg;

  const cells: CellKind[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'wall' as CellKind),
  );

  // Carve spanning maze with randomized iterative DFS on odd coordinates
  const stack: [number, number][] = [[1, 1]];
  cells[1][1] = 'floor';

  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const neighbors: [number, number, number, number][] = [];
    const dirs: [number, number][] = [
      [2, 0],
      [-2, 0],
      [0, 2],
      [0, -2],
    ];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && cells[ny][nx] === 'wall') {
        neighbors.push([nx, ny, cx + dx / 2, cy + dy / 2]);
      }
    }
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const pick = neighbors[Math.floor(rand() * neighbors.length)];
      cells[pick[3]][pick[2]] = 'floor';
      cells[pick[1]][pick[0]] = 'floor';
      stack.push([pick[0], pick[1]]);
    }
  }

  // Open a guaranteed 2x2 start chamber so player spawns with room and clear sightlines
  cells[1][1] = 'start';
  cells[1][2] = 'floor';
  cells[2][1] = 'floor';
  cells[2][2] = 'floor';

  const goalCol = cols - 2;
  const goalRow = rows - 2;
  cells[goalRow][goalCol] = 'goal';

  // Braid additional loops so shifting gates create dynamic alternate shortcuts
  const candidates: [number, number][] = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (cells[r][c] !== 'wall') continue;
      const horizOpen = cells[r][c - 1] !== 'wall' && cells[r][c + 1] !== 'wall';
      const vertOpen = cells[r - 1][c] !== 'wall' && cells[r + 1][c] !== 'wall';
      if (horizOpen || vertOpen) {
        candidates.push([c, r]);
      }
    }
  }

  // Open ~32% of loop candidates, turning half into alternating shifting gates
  let gateToggle = 0;
  for (const [c, r] of candidates) {
    if (rand() < 0.36) {
      cells[r][c] = gateToggle % 2 === 0 ? 'gateA' : 'gateB';
      gateToggle++;
    }
  }

  // Also convert a few interior corridor choke points into alternating gates
  for (let r = 2; r < rows - 2; r++) {
    for (let c = 2; c < cols - 2; c++) {
      if (cells[r][c] !== 'floor') continue;
      if (c <= 2 && r <= 2) continue;
      if (Math.abs(c - goalCol) <= 1 && Math.abs(r - goalRow) <= 1) continue;
      const isHorizontalChoke = cells[r - 1][c] === 'wall' && cells[r + 1][c] === 'wall';
      const isVerticalChoke = cells[r][c - 1] === 'wall' && cells[r][c + 1] === 'wall';
      if ((isHorizontalChoke || isVerticalChoke) && rand() < 0.24) {
        cells[r][c] = gateToggle % 2 === 0 ? 'gateA' : 'gateB';
        gateToggle++;
      }
    }
  }

  // Place bonus Data Orbs on walkable non-start/non-goal floor cells
  const floorSpots: [number, number][] = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (cells[r][c] === 'floor' && !(c <= 2 && r <= 2) && !(c === goalCol && r === goalRow)) {
        floorSpots.push([c, r]);
      }
    }
  }
  const orbs: { id: number; col: number; row: number; collected: boolean }[] = [];
  for (let i = 0; i < cfg.orbCount && floorSpots.length > 0; i++) {
    const idx = Math.floor(rand() * floorSpots.length);
    const [col, row] = floorSpots.splice(idx, 1)[0];
    orbs.push({ id: i + 1, col, row, collected: false });
  }

  return {
    cols,
    rows,
    cells,
    startCol: 1,
    startRow: 1,
    goalCol,
    goalRow,
    orbs,
  };
}

export function scoreMazeClear(
  timeRemainingSec: number,
  totalTimeSec: number,
  orbsCollected: number,
  level: number,
  crashes = 0,
): number {
  const safeTotal = Math.max(1, totalTimeSec);
  const ratio = Math.max(0, Math.min(1, timeRemainingSec / safeTotal));
  const baseClear = 900 + Math.max(1, level) * 200;
  const speedBonus = Math.round(ratio * 1500);
  const orbBonus = Math.max(0, orbsCollected) * 220;
  const cleanBonus = crashes === 0 ? MAZE_CLEAN_RUN_BONUS : 0;
  return baseClear + speedBonus + orbBonus + cleanBonus;
}

// --- VECTOR RUSH (8-Direction Speed Rounds) ---

const OPPOSITE_DIRECTION: Record<Direction8, Direction8> = {
  N: 'S',
  NE: 'SW',
  E: 'W',
  SE: 'NW',
  S: 'N',
  SW: 'NE',
  W: 'E',
  NW: 'SE',
};

export function getOppositeDirection(dir: Direction8): Direction8 {
  return OPPOSITE_DIRECTION[dir];
}

export function getVectorLevelConfig(level: number): VectorLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  return {
    level: lvl,
    totalPrompts: Math.min(24, 12 + (lvl - 1) * 2),
    promptWindowMs: Math.max(920, Math.round(2800 - (lvl - 1) * 215)),
    diagonalChance: Math.min(0.62, 0.36 + (lvl - 1) * 0.04),
    reverseChance: lvl < 3 ? 0 : Math.min(0.35, 0.18 + (lvl - 3) * 0.04),
    passScore: 1650 + (lvl - 1) * 650,
  };
}

export function getDirectionFromHeldKeys(heldKeys: Set<string>): Direction8 | null {
  const up = heldKeys.has('w') || heldKeys.has('arrowup');
  const down = heldKeys.has('s') || heldKeys.has('arrowdown');
  const left = heldKeys.has('a') || heldKeys.has('arrowleft');
  const right = heldKeys.has('d') || heldKeys.has('arrowright');

  const dx = (right ? 1 : 0) - (left ? 1 : 0);
  const dy = (down ? 1 : 0) - (up ? 1 : 0);

  if (dx === 0 && dy === -1) return 'N';
  if (dx === 1 && dy === -1) return 'NE';
  if (dx === 1 && dy === 0) return 'E';
  if (dx === 1 && dy === 1) return 'SE';
  if (dx === 0 && dy === 1) return 'S';
  if (dx === -1 && dy === 1) return 'SW';
  if (dx === -1 && dy === 0) return 'W';
  if (dx === -1 && dy === -1) return 'NW';
  return null;
}

export type VectorInputEvaluation = 'MATCH' | 'PARTIAL_CHORD' | 'WRONG' | 'IDLE';

export function evaluateVectorInput(
  target: Direction8,
  heldKeys: Set<string>,
): VectorInputEvaluation {
  const currentDir = getDirectionFromHeldKeys(heldKeys);
  if (!currentDir) return 'IDLE';
  if (currentDir === target) return 'MATCH';

  // For diagonal chords (e.g., NE requires W + D), holding only one component key is a partial chord.
  const targetMeta = DIRECTION_META[target];
  if (targetMeta.isDiagonal) {
    const activeWasd = new Set<'w' | 'a' | 's' | 'd'>();
    if (heldKeys.has('w') || heldKeys.has('arrowup')) activeWasd.add('w');
    if (heldKeys.has('s') || heldKeys.has('arrowdown')) activeWasd.add('s');
    if (heldKeys.has('a') || heldKeys.has('arrowleft')) activeWasd.add('a');
    if (heldKeys.has('d') || heldKeys.has('arrowright')) activeWasd.add('d');

    const allValidSubkeys =
      activeWasd.size > 0 &&
      Array.from(activeWasd).every((k) => targetMeta.keys.includes(k));
    if (allValidSubkeys) {
      return 'PARTIAL_CHORD';
    }
  }

  return 'WRONG';
}

export function pickNextDirection(
  previous: Direction8 | null,
  diagonalChance: number,
  rng: () => number = Math.random,
): Direction8 {
  const diagonals: Direction8[] = ['NE', 'SE', 'SW', 'NW'];
  const cardinals: Direction8[] = ['N', 'E', 'S', 'W'];
  const pool = rng() < diagonalChance ? diagonals : cardinals;
  const filtered = pool.filter((d) => d !== previous);
  return filtered[Math.floor(rng() * filtered.length)];
}

export function scoreVectorInput(
  reactionMs: number,
  promptWindowMs: number,
  isDiagonal: boolean,
  streak: number,
  isReverse = false,
): number {
  const speedRatio = Math.max(0, Math.min(1, 1 - reactionMs / Math.max(1, promptWindowMs)));
  const base = 140 + (isDiagonal ? 65 : 0) + (isReverse ? 55 : 0);
  const speedBonus = speedRatio * 240;
  const streakMultiplier = 1 + Math.min(10, Math.max(0, streak)) * 0.08;
  const overdriveMultiplier = streak >= 5 ? 1.25 : 1;
  return Math.round((base + speedBonus) * streakMultiplier * overdriveMultiplier);
}

// --- CROSSFIRE (WASD Dodge + Mouse Aim & Click) ---

export function getCrossfireLevelConfig(level: number): CrossfireLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  return {
    level: lvl,
    durationSec: 36,
    targetLifetimeMs: Math.max(1050, Math.round(2800 - (lvl - 1) * 200)),
    targetRadius: Math.max(30, Math.round(48 - (lvl - 1) * 2.2)),
    spawnIntervalMs: Math.max(580, Math.round(1250 - (lvl - 1) * 85)),
    maxConcurrent: lvl === 1 ? 2 : lvl <= 3 ? 3 : 4,
    droneIntervalMs: Math.max(680, Math.round(1850 - (lvl - 1) * 185)),
    droneSpeed: Math.min(275, 118 + (lvl - 1) * 28),
    shields: 3,
    passScore: 1950 + (lvl - 1) * 800,
  };
}

export function scoreCrossfireHit(
  distFromCenter: number,
  targetRadius: number,
  reactionMs: number,
  lifetimeMs: number,
  streak: number,
  isMoving: boolean,
  isBonus = false,
): TargetHitResult {
  const strafeBonus = isMoving ? 1.25 : 1;
  return scoreTargetHit(
    distFromCenter,
    targetRadius,
    reactionMs,
    lifetimeMs,
    streak,
    isBonus,
    strafeBonus,
  );
}

/**
 * Gently curves an incoming asteroid's velocity vector toward the player's current position
 * without snapping instantaneously, creating readable dodging pressure.
 */
export function steerAsteroidTowardPlayer(
  vx: number,
  vy: number,
  ax: number,
  ay: number,
  px: number,
  py: number,
  turnRateRadPerSec: number,
  dtSec: number,
): { vx: number; vy: number } {
  const speed = Math.hypot(vx, vy);
  if (speed < 1) return { vx, vy };
  const toPx = px - ax;
  const toPy = py - ay;
  if (Math.hypot(toPx, toPy) < 1) return { vx, vy };

  const curAngle = Math.atan2(vy, vx);
  const desiredAngle = Math.atan2(toPy, toPx);
  let delta = desiredAngle - curAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const maxStep = Math.max(0, turnRateRadPerSec * dtSec);
  const nextAngle = curAngle + Math.max(-maxStep, Math.min(maxStep, delta));
  return {
    vx: Math.cos(nextAngle) * speed,
    vy: Math.sin(nextAngle) * speed,
  };
}

// --- KEYSTONE (WASD + Common PC Gaming Action Keys) ---

export interface KeystoneActionMeta {
  key: KeystoneActionKey;
  label: string;
  role: string;
  minLevel: number;
}

export const KEYSTONE_ACTIONS: readonly KeystoneActionMeta[] = [
  { key: 'space', label: 'SPACE', role: 'JUMP', minLevel: 1 },
  { key: 'shift', label: 'SHIFT', role: 'DASH', minLevel: 1 },
  { key: 'e', label: 'E', role: 'USE', minLevel: 1 },
  { key: 'q', label: 'Q', role: 'ABILITY', minLevel: 1 },
  { key: 'f', label: 'F', role: 'INTERACT', minLevel: 2 },
  { key: 'c', label: 'C', role: 'CROUCH', minLevel: 2 },
  { key: 'g', label: 'G', role: 'GRENADE', minLevel: 3 },
  { key: 'v', label: 'V', role: 'MELEE', minLevel: 4 },
] as const;

export interface KeystoneComboDef {
  dir: Direction8 | null;
  actionKey: KeystoneActionKey;
  role: string;
  detail: string;
  minLevel: number;
}

/**
 * Curated, biomechanically natural PC gaming key combos (avoiding awkward same-finger knots).
 */
export const KEYSTONE_COMBOS: readonly KeystoneComboDef[] = [
  // Level 1: Core movement + jump, sprint, dash, interact, ability
  { dir: null, actionKey: 'space', role: 'JUMP', detail: 'Vertical jump', minLevel: 1 },
  { dir: null, actionKey: 'shift', role: 'SPRINT', detail: 'Burst sprint / dodge', minLevel: 1 },
  { dir: null, actionKey: 'e', role: 'USE', detail: 'Interact / reload', minLevel: 1 },
  { dir: null, actionKey: 'q', role: 'ABILITY', detail: 'Class skill / ultimate', minLevel: 1 },
  { dir: 'N', actionKey: 'space', role: 'FORWARD JUMP', detail: 'Run and clear gaps', minLevel: 1 },
  { dir: 'N', actionKey: 'shift', role: 'SPRINT FORWARD', detail: 'Hold W while sprinting', minLevel: 1 },
  { dir: 'W', actionKey: 'shift', role: 'DASH LEFT', detail: 'Strafe dodge left', minLevel: 1 },
  { dir: 'E', actionKey: 'shift', role: 'DASH RIGHT', detail: 'Strafe dodge right', minLevel: 1 },
  { dir: 'W', actionKey: 'space', role: 'STRAFE JUMP', detail: 'Leap left out of cover', minLevel: 1 },
  { dir: 'E', actionKey: 'space', role: 'STRAFE JUMP', detail: 'Leap right out of cover', minLevel: 1 },
  // Level 2: Slide, backstep, run-and-use, diagonal leaps, crouch, interact
  { dir: null, actionKey: 'f', role: 'INTERACT', detail: 'Loot / ping / hack', minLevel: 2 },
  { dir: null, actionKey: 'c', role: 'CROUCH', detail: 'Take low cover', minLevel: 2 },
  { dir: 'N', actionKey: 'c', role: 'SLIDE', detail: 'Sprint-slide forward', minLevel: 2 },
  { dir: 'S', actionKey: 'shift', role: 'BACKSTEP', detail: 'Evade backward', minLevel: 2 },
  { dir: 'S', actionKey: 'space', role: 'BACK FLIP', detail: 'Jump clear backward', minLevel: 2 },
  { dir: 'N', actionKey: 'e', role: 'RUN & USE', detail: 'Grab door on the move', minLevel: 2 },
  { dir: 'N', actionKey: 'f', role: 'LOOT & RUN', detail: 'Interact while advancing', minLevel: 2 },
  { dir: 'NE', actionKey: 'space', role: 'VAULT RIGHT', detail: 'Diagonal forward jump', minLevel: 2 },
  { dir: 'NW', actionKey: 'space', role: 'VAULT LEFT', detail: 'Diagonal forward jump', minLevel: 2 },
  // Level 3: Grenades, diagonal dodge rolls, crouch peeks
  { dir: null, actionKey: 'g', role: 'GRENADE', detail: 'Throw tactical gadget', minLevel: 3 },
  { dir: 'NE', actionKey: 'shift', role: 'DIAGONAL DASH', detail: 'Cut forward-right', minLevel: 3 },
  { dir: 'NW', actionKey: 'shift', role: 'DIAGONAL DASH', detail: 'Cut forward-left', minLevel: 3 },
  { dir: 'SE', actionKey: 'shift', role: 'EVADE ROLL', detail: 'Retreat dodge right', minLevel: 3 },
  { dir: 'SW', actionKey: 'shift', role: 'EVADE ROLL', detail: 'Retreat dodge left', minLevel: 3 },
  { dir: 'S', actionKey: 'c', role: 'BACK CROUCH', detail: 'Drop back behind cover', minLevel: 3 },
  { dir: 'E', actionKey: 'c', role: 'PEEK RIGHT', detail: 'Crouch-strafe right', minLevel: 3 },
  { dir: 'W', actionKey: 'c', role: 'PEEK LEFT', detail: 'Crouch-strafe left', minLevel: 3 },
  // Level 4+: Quick melee & advancing gadget combos
  { dir: null, actionKey: 'v', role: 'QUICK MELEE', detail: 'Close-quarters strike', minLevel: 4 },
  { dir: 'N', actionKey: 'v', role: 'LUNGE MELEE', detail: 'Step-in melee attack', minLevel: 4 },
  { dir: 'N', actionKey: 'g', role: 'RUN & TOSS', detail: 'Lob gadget advancing', minLevel: 4 },
  { dir: 'NE', actionKey: 'c', role: 'CROUCH STRAFE', detail: 'Stealth diagonal push', minLevel: 4 },
  { dir: 'NW', actionKey: 'c', role: 'CROUCH STRAFE', detail: 'Stealth diagonal push', minLevel: 4 },
] as const;

export interface KeystonePrompt {
  dir: Direction8 | null;
  action: KeystoneActionMeta;
  requiredKeys: string[];
  displayLabel: string;
  roleLabel: string;
  detailLabel: string;
}

export function getKeystoneLevelConfig(level: number): KeystoneLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  return {
    level: lvl,
    totalPrompts: Math.min(24, 12 + (lvl - 1) * 2),
    promptWindowMs: Math.max(1150, Math.round(3100 - (lvl - 1) * 230)),
    comboChance: lvl === 1 ? 0.65 : Math.min(0.9, 0.72 + (lvl - 2) * 0.06),
    diagonalChance: lvl < 2 ? 0 : Math.min(0.45, 0.22 + (lvl - 2) * 0.07),
    passScore: 1750 + (lvl - 1) * 700,
  };
}

function buildKeystonePromptFromDef(def: KeystoneComboDef): KeystonePrompt {
  const action = KEYSTONE_ACTIONS.find((a) => a.key === def.actionKey) ?? KEYSTONE_ACTIONS[0];
  const dirMeta = def.dir ? DIRECTION_META[def.dir] : null;
  const requiredKeys = dirMeta ? [...dirMeta.keys, action.key] : [action.key];
  const displayLabel = dirMeta ? `${dirMeta.label} + ${action.label}` : action.label;
  return {
    dir: def.dir,
    action,
    requiredKeys,
    displayLabel,
    roleLabel: def.role,
    detailLabel: def.detail,
  };
}

export function pickKeystonePrompt(
  level: number,
  previousSignature: string | null,
  rng: () => number = Math.random,
): KeystonePrompt {
  const cfg = getKeystoneLevelConfig(level);
  const eligible = KEYSTONE_COMBOS.filter((c) => c.minLevel <= cfg.level);
  const wantsCombo = rng() < cfg.comboChance;
  const preferred = eligible.filter((c) => (wantsCombo ? c.dir !== null : c.dir === null));
  const pool = preferred.length > 0 ? preferred : eligible;

  for (let attempt = 0; attempt < 10; attempt++) {
    const def = pool[Math.floor(rng() * pool.length)];
    const candidate = buildKeystonePromptFromDef(def);
    if (candidate.requiredKeys.join('+') !== previousSignature || attempt === 9) {
      return candidate;
    }
  }
  return buildKeystonePromptFromDef(eligible[0]);
}

export function evaluateKeystoneInput(
  prompt: KeystonePrompt,
  heldKeys: Set<string>,
): VectorInputEvaluation {
  if (heldKeys.size === 0) return 'IDLE';
  const normalizedHeld = new Set<string>();
  heldKeys.forEach((k) => {
    if (k === 'arrowup') normalizedHeld.add('w');
    else if (k === 'arrowdown') normalizedHeld.add('s');
    else if (k === 'arrowleft') normalizedHeld.add('a');
    else if (k === 'arrowright') normalizedHeld.add('d');
    else normalizedHeld.add(k);
  });

  const required = new Set(prompt.requiredKeys);
  const hasWrong = Array.from(normalizedHeld).some((k) => !required.has(k));
  if (hasWrong) return 'WRONG';
  const allMet = prompt.requiredKeys.every((k) => normalizedHeld.has(k));
  return allMet ? 'MATCH' : 'PARTIAL_CHORD';
}

export function scoreKeystoneInput(
  reactionMs: number,
  promptWindowMs: number,
  keyCount: number,
  streak: number,
): number {
  const speedRatio = Math.max(0, Math.min(1, 1 - reactionMs / Math.max(1, promptWindowMs)));
  const base = 150 + Math.max(0, keyCount - 1) * 85;
  const speedBonus = speedRatio * 240;
  const streakMultiplier = 1 + Math.min(10, Math.max(0, streak)) * 0.08;
  const overdrive = streak >= 5 ? 1.25 : 1;
  return Math.round((base + speedBonus) * streakMultiplier * overdrive);
}

// --- APEX OPS (Full Dual-Hand Tactical Arena: Mouse + WASD + All Action Keys) ---

export function getApexLevelConfig(level: number): ApexLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  return {
    level: lvl,
    durationSec: 45,
    targetLifetimeMs: Math.max(1100, Math.round(2900 - (lvl - 1) * 210)),
    targetRadius: Math.max(30, Math.round(47 - (lvl - 1) * 2.0)),
    spawnIntervalMs: Math.max(540, Math.round(1180 - (lvl - 1) * 85)),
    maxConcurrent: lvl === 1 ? 2 : lvl <= 3 ? 3 : 4,
    droneIntervalMs: Math.max(660, Math.round(1780 - (lvl - 1) * 170)),
    droneSpeed: Math.min(285, 122 + (lvl - 1) * 26),
    clipSize: 8,
    shields: 3,
    passScore: 2400 + (lvl - 1) * 950,
  };
}

export function scoreApexHit(
  distFromCenter: number,
  targetRadius: number,
  reactionMs: number,
  lifetimeMs: number,
  streak: number,
  options: { isBonus?: boolean; isFocused?: boolean; isMoving?: boolean; archetypeMult?: number },
): TargetHitResult {
  const mult =
    (options.archetypeMult ?? 1) *
    (options.isFocused ? 1.35 : 1) *
    (options.isMoving ? 1.18 : 1);
  return scoreTargetHit(
    distFromCenter,
    targetRadius,
    reactionMs,
    lifetimeMs,
    streak,
    options.isBonus ?? false,
    mult,
  );
}

// --- FPS RANGE (3D Navigation, Color+Shape Weapon Matching, Progressive Unlocks & Speed+Accuracy Scoring) ---

export const FPS_FRAG_SPEC = {
  name: 'FRAG',
  accentHex: '#e8453c',
  colorName: 'RED',
  shape: 'pentagon' as const,
};

export const FPS_WEAPONS: Record<FpsWeaponId, FpsWeaponSpec> = {
  1: {
    id: 1,
    name: 'CARBINE',
    role: 'Yellow Triangle',
    clipSize: 30,
    reloadSec: 0.72,
    fireCooldownSec: 0.085,
    damage: 1,
    accentHex: '#f5b700',
    colorName: 'YELLOW',
    shape: 'triangle',
    bonusLabel: 'YELLOW TRIANGLES · 30-RD RIFLE',
  },
  2: {
    id: 2,
    name: 'BREACHER',
    role: 'Blue Circle',
    clipSize: 2,
    reloadSec: 0.85,
    fireCooldownSec: 0.22,
    damage: 1,
    accentHex: '#38bdf8',
    colorName: 'BLUE',
    shape: 'circle',
    bonusLabel: 'BLUE CIRCLES · 2-SHOT SHOTGUN',
  },
  3: {
    id: 3,
    name: 'RAIL LANCE',
    role: 'Green Square',
    clipSize: 4,
    reloadSec: 0.95,
    fireCooldownSec: 0.28,
    damage: 1,
    accentHex: '#2ee59d',
    colorName: 'GREEN',
    shape: 'square',
    bonusLabel: 'GREEN SQUARES · 4-SHOT + ZOOM',
  },
};

export function getFpsLevelConfig(level: number): FpsLevelConfig {
  const lvl = Math.max(1, Math.round(level));
  const allowedWeapons: FpsWeaponId[] =
    lvl === 1 ? [1] : lvl === 2 ? [1, 2] : [1, 2, 3];
  const hasFrag = lvl >= 4;

  const carbineCount = lvl === 1 ? 6 : lvl === 2 ? 5 : 4;
  const crouchCount = lvl >= 3 ? 3 : 2;
  const jumpCount = lvl >= 4 ? 3 : 2;
  const shotgunCount = lvl >= 2 ? (lvl >= 4 ? 3 : 3) : 0;
  const sniperCount = lvl >= 3 ? (lvl >= 5 ? 4 : 3) : 0;
  const fragCount = hasFrag ? (lvl >= 5 ? 4 : 3) : 0;
  const totalTargets =
    carbineCount + crouchCount + jumpCount + shotgunCount + sniperCount + fragCount;

  return {
    level: lvl,
    durationSec: Math.min(95, 70 + (lvl - 1) * 5),
    allowedWeapons,
    hasFrag,
    carbineCount,
    crouchCount,
    jumpCount,
    shotgunCount,
    sniperCount,
    fragCount,
    totalTargets,
    moveSpeedMult: Number((1 + (lvl - 1) * 0.24).toFixed(2)),
    passScore: 2200 + (lvl - 1) * 500,
  };
}

export function getRequiredWeaponForTarget(kind: FpsTargetKind): FpsWeaponId | 'frag' {
  if (kind === 'shotgun') return 2;
  if (kind === 'sniper') return 3;
  if (kind === 'frag') return 'frag';
  return 1;
}

export function canDamageFpsTarget(
  kind: FpsTargetKind,
  source: FpsWeaponId | 'frag',
): { allowed: boolean; hint?: string } {
  const required = getRequiredWeaponForTarget(kind);
  if (source === required) {
    return { allowed: true };
  }
  if (required === 1) {
    return { allowed: false, hint: 'YELLOW TRIANGLE · RIFLE [1] ONLY' };
  }
  if (required === 2) {
    return { allowed: false, hint: 'BLUE CIRCLE · SHOTGUN [2] ONLY' };
  }
  if (required === 3) {
    return { allowed: false, hint: 'GREEN SQUARE · SNIPER [3] ONLY' };
  }
  return { allowed: false, hint: 'RED PENTAGON · FRAG [G] ONLY' };
}

export function getFpsMovePatternForLevel(
  level: number,
  index: number,
  kind: FpsTargetKind,
): 'static' | 'strafe' | 'bob' | 'figure8' | 'weave' | 'orbit' {
  const lvl = Math.max(1, Math.round(level));
  // Keep Frag ground pentagons readable while moving/stationary gently at high levels
  if (kind === 'frag') {
    if (lvl >= 5 && index % 2 === 1) return 'strafe';
    return 'static';
  }
  if (lvl === 1) {
    return index % 4 === 1 ? 'strafe' : 'static';
  }
  if (lvl === 2) {
    const cycle: ('static' | 'strafe' | 'bob')[] = ['strafe', 'bob', 'static'];
    return cycle[index % cycle.length];
  }
  if (lvl === 3) {
    const cycle: ('strafe' | 'bob' | 'figure8')[] = ['figure8', 'strafe', 'bob'];
    return cycle[index % cycle.length];
  }
  if (lvl === 4) {
    const cycle: ('figure8' | 'weave' | 'bob' | 'strafe')[] = [
      'weave',
      'figure8',
      'bob',
      'strafe',
    ];
    return cycle[index % cycle.length];
  }
  const cycle: ('orbit' | 'weave' | 'figure8')[] = ['orbit', 'weave', 'figure8'];
  return cycle[index % cycle.length];
}

export function computeFpsTargetOffset(
  pattern: 'static' | 'strafe' | 'bob' | 'figure8' | 'weave' | 'orbit',
  elapsedSec: number,
  phase: number,
  ampX: number,
  ampY: number,
  freq: number,
): { dx: number; dy: number; dz: number } {
  const t = elapsedSec * freq + phase;
  if (pattern === 'static') {
    return { dx: 0, dy: 0, dz: 0 };
  }
  if (pattern === 'strafe') {
    return { dx: Math.sin(t) * ampX, dy: 0, dz: 0 };
  }
  if (pattern === 'bob') {
    return { dx: Math.sin(t * 0.5) * ampX * 0.45, dy: Math.sin(t * 1.45) * ampY, dz: 0 };
  }
  if (pattern === 'figure8') {
    return {
      dx: Math.sin(t) * ampX,
      dy: Math.sin(t * 2) * ampY * 0.85,
      dz: Math.cos(t) * ampX * 0.25,
    };
  }
  if (pattern === 'weave') {
    return {
      dx: (Math.sin(t * 1.15) + 0.45 * Math.sin(t * 2.7)) * ampX * 0.85,
      dy: Math.cos(t * 1.9) * ampY * 0.9,
      dz: Math.sin(t * 0.9) * ampX * 0.3,
    };
  }
  // orbit
  return {
    dx: Math.cos(t * 1.1) * ampX * 1.05,
    dy: Math.sin(t * 1.6) * ampY * 0.95,
    dz: Math.sin(t * 1.1) * ampX * 0.55,
  };
}

export function scoreFpsHit(options: {
  bullseyeNorm: number;
  distanceMeters: number;
  weaponId: FpsWeaponId | 'frag';
  targetKind?: FpsTargetKind;
  reactionMs?: number;
  streak: number;
  isJumping?: boolean;
  isCrouching?: boolean;
  isSonarRevealed?: boolean;
}): { points: number; zone: 'BULLSEYE' | 'INNER' | 'OUTER'; tag: string } {
  const norm = Math.max(0, Math.min(1, options.bullseyeNorm));
  const zone: 'BULLSEYE' | 'INNER' | 'OUTER' =
    norm <= 0.36 ? 'BULLSEYE' : norm <= 0.7 ? 'INNER' : 'OUTER';
  const basePoints =
    options.weaponId === 'frag'
      ? 140
      : zone === 'BULLSEYE'
        ? 130
        : zone === 'INNER'
          ? 95
          : 70;

  let tag: string = zone;
  if (options.targetKind === 'frag' || options.weaponId === 'frag') {
    tag = 'RED PENTAGON CLEAR';
  } else if (options.targetKind === 'shotgun') {
    tag = 'BLUE CIRCLE BREACH';
  } else if (options.targetKind === 'sniper') {
    tag = 'GREEN SQUARE LONGSHOT';
  } else if (options.targetKind === 'crouch') {
    tag = 'CROUCH CLEAR';
  } else if (options.targetKind === 'jump') {
    tag = 'JUMP CLEAR';
  }

  return {
    points: basePoints,
    zone,
    tag,
  };
}

export function scoreFpsCourseCompletion(options: {
  clearedAll: boolean;
  accuracyPercent: number;
  timeRemainingSec: number;
  durationSec?: number;
}): { timeBonus: number; accuracyBonus: number; totalBonus: number } {
  const acc = Math.max(0, Math.min(100, options.accuracyPercent));
  const timeBonus = options.clearedAll
    ? Math.max(300, Math.round(options.timeRemainingSec * 72))
    : 0;
  const accuracyBonus = options.clearedAll
    ? Math.round((acc / 100) * 1800)
    : Math.round((acc / 100) * 350);
  return {
    timeBonus,
    accuracyBonus,
    totalBonus: timeBonus + accuracyBonus,
  };
}

export interface FpsBoxStructure {
  cx: number;
  cz: number;
  w: number;
  minY: number;
  maxY: number;
  d: number;
  walkable?: boolean;
  crouchAccent?: boolean;
  playerOnly?: boolean;
}

export interface FpsZoneLayout {
  boxes: FpsBoxStructure[];
  target: { x: number; y: number; z: number; radius: number };
}

function makeRangeBox(
  x1: number,
  x2: number,
  minY: number,
  maxY: number,
  z1: number,
  z2: number,
  opts?: { walkable?: boolean; crouchAccent?: boolean; playerOnly?: boolean },
): FpsBoxStructure {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minZ = Math.min(z1, z2);
  const maxZ = Math.max(z1, z2);
  return {
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
    w: maxX - minX,
    minY,
    maxY,
    d: maxZ - minZ,
    walkable: opts?.walkable,
    crouchAccent: opts?.crouchAccent,
    playerOnly: opts?.playerOnly,
  };
}

/**
 * Enclosed L-shaped dogleg crouch bunker with a 1.24m tunnel lintel and full 1.34m ceiling.
 * Every wall and roof slab abuts cleanly without overlapping faces so there is zero Z-fighting.
 */
export function buildCrouchBunkerLayout(
  bx: number,
  bz: number,
  sideDir: 1 | -1,
): FpsZoneLayout {
  const boxes: FpsBoxStructure[] = [
    // Outer non-alcove wall sealing the tunnel flank (stops before back wall corner)
    makeRangeBox(bx - 1.9 * sideDir, bx - 1.2 * sideDir, 0, 2.85, bz - 4.1, bz + 1.0, {
      crouchAccent: true,
    }),
    // Inner corner pillar separating entrance corridor from the hidden pocket
    makeRangeBox(bx + 1.2 * sideDir, bx + 2.0 * sideDir, 0, 2.85, bz - 1.6, bz + 1.0, {
      crouchAccent: true,
    }),
    // Entrance crouch lintel (1.24m clearance — standing 1.76m blocked, crouched 1.07m enters)
    makeRangeBox(bx - 1.2 * sideDir, bx + 1.2 * sideDir, 1.24, 2.83, bz - 1.6, bz + 1.0, {
      crouchAccent: true,
    }),
    // Full-height front shield wall hiding the alcove (starts cleanly at bx + 2.0*sideDir)
    makeRangeBox(bx + 2.0 * sideDir, bx + 5.1 * sideDir, 0, 2.85, bz - 0.8, bz + 1.0),
    // Back wall spanning full width seamlessly
    makeRangeBox(bx - 1.9 * sideDir, bx + 5.8 * sideDir, 0, 2.85, bz - 4.8, bz - 4.1),
    // Far side wall (stops cleanly between back wall and front corner)
    makeRangeBox(bx + 5.1 * sideDir, bx + 5.8 * sideDir, 0, 2.85, bz - 4.1, bz + 1.0),
    // Interior ceiling roof recessed 0.02m below outer wall tops to eliminate Z-fighting
    makeRangeBox(bx - 1.2 * sideDir, bx + 5.1 * sideDir, 1.34, 2.83, bz - 4.1, bz - 1.6, {
      crouchAccent: true,
    }),
    // Small roof patch above the front shield gap if any (x: +1.2..+2.0 already covered by pillar, z: -1.6..-0.8 between front shield and roof)
    makeRangeBox(bx + 2.0 * sideDir, bx + 5.1 * sideDir, 1.34, 2.83, bz - 1.6, bz - 0.8, {
      crouchAccent: true,
    }),
  ];

  return {
    boxes,
    target: {
      x: bx + 4.1 * sideDir,
      y: 0.66,
      z: bz - 1.75,
      radius: 0.46,
    },
  };
}

/**
 * Enclosed 4-walled jump target pit paired with a smooth 3-tier jump staircase (0.80m / 1.60m / 2.40m).
 * Includes an invisible player-only upper guardrail over the pit opening so the player can
 * see and shoot down into the pit from the top landing without ever falling in and getting stuck.
 */
export function buildJumpStairPitLayout(jx: number, jz: number): FpsZoneLayout {
  const boxes: FpsBoxStructure[] = [
    // 3-step ascending jump staircase (0.80m steps, comfortable margin under 1.68m jump apex)
    makeRangeBox(jx - 1.55, jx + 1.55, 0, 0.8, jz + 2.05, jz + 3.55, { walkable: true }),
    makeRangeBox(jx - 1.55, jx + 1.55, 0, 1.6, jz + 0.55, jz + 2.05, { walkable: true }),
    makeRangeBox(jx - 1.65, jx + 1.65, 0, 2.4, jz - 1.05, jz + 0.55, { walkable: true }),
    // Front parapet nestled cleanly between side walls (zero coplanar corner overlap)
    makeRangeBox(jx - 1.65, jx + 1.65, 0, 2.6, jz - 1.55, jz - 1.05),
    // Tall outer pit walls (left/right stop cleanly at back wall seam jz - 5.35)
    makeRangeBox(jx - 2.35, jx + 2.35, 0, 3.65, jz - 6.05, jz - 5.35),
    makeRangeBox(jx - 2.35, jx - 1.65, 0, 3.65, jz - 5.35, jz - 1.05),
    makeRangeBox(jx + 1.65, jx + 2.35, 0, 3.65, jz - 5.35, jz - 1.05),
    // Invisible player-only containment volume sealing the entire pit interior and walls (0..8m)
    // so players can never drop over the parapet or hop over side walls into the pit hole
    makeRangeBox(jx - 2.35, jx + 2.35, 0, 8.0, jz - 6.05, jz - 1.05, { playerOnly: true }),
  ];

  return {
    boxes,
    target: {
      x: jx,
      y: 0.78,
      z: jz - 3.65,
      radius: 0.56,
    },
  };
}

/**
 * Exact 3D slab-method ray segment vs AABB intersection test for verifying sightline occlusion.
 */
export function isSegmentBlockedByBoxes(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  boxes: readonly FpsBoxStructure[],
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;

  for (const b of boxes) {
    if (b.playerOnly) continue;
    const minX = b.cx - b.w / 2;
    const maxX = b.cx + b.w / 2;
    const minY = b.minY;
    const maxY = b.maxY;
    const minZ = b.cz - b.d / 2;
    const maxZ = b.cz + b.d / 2;

    let tmin = 0;
    let tmax = 1;

    const axes: [number, number, number, number][] = [
      [from.x, dx, minX, maxX],
      [from.y, dy, minY, maxY],
      [from.z, dz, minZ, maxZ],
    ];
    let hit = true;
    for (const [orig, dir, lo, hi] of axes) {
      if (Math.abs(dir) < 1e-8) {
        if (orig < lo || orig > hi) {
          hit = false;
          break;
        }
      } else {
        const inv = 1 / dir;
        let t1 = (lo - orig) * inv;
        let t2 = (hi - orig) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) {
          hit = false;
          break;
        }
      }
    }
    if (hit && tmax > 1e-4 && tmin < 1 - 1e-4) {
      return true;
    }
  }
  return false;
}

export const MIN_FPS_SENSITIVITY = 0.2;
export const MAX_FPS_SENSITIVITY = 3.0;
export const DEFAULT_FPS_SENSITIVITY = 1.0;

export function clampFpsSensitivity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FPS_SENSITIVITY;
  const clamped = Math.max(MIN_FPS_SENSITIVITY, Math.min(MAX_FPS_SENSITIVITY, value));
  return Math.round(clamped * 20) / 20;
}

export function computeFpsLookDelta(
  dx: number,
  dy: number,
  zoomScale: number,
  sensitivity: number,
): { dYaw: number; dPitch: number } {
  const mult = zoomScale * clampFpsSensitivity(sensitivity);
  return {
    dYaw: -dx * 0.0023 * mult,
    dPitch: -dy * 0.002 * mult,
  };
}

export function step2dVirtualPointer(
  currentX: number,
  currentY: number,
  dx: number,
  dy: number,
  width: number,
  height: number,
  sensitivity: number,
): { x: number; y: number } {
  const sens = clampFpsSensitivity(sensitivity);
  const margin = 2;
  const minX = Math.min(margin, Math.max(0, width * 0.5));
  const maxX = Math.max(minX, width - margin);
  const minY = Math.min(margin, Math.max(0, height * 0.5));
  const maxY = Math.max(minY, height - margin);
  return {
    x: Math.max(minX, Math.min(maxX, currentX + dx * sens)),
    y: Math.max(minY, Math.min(maxY, currentY + dy * sens)),
  };
}

export const POINTER_LOCK_SETTLE_MS = 140;
export const POINTER_LOCK_MAX_STEP_PX = 300;

export function filterPointerLockDelta(
  dx: number,
  dy: number,
  sinceLockMs: number,
): { dx: number; dy: number } | null {
  if (!Number.isFinite(sinceLockMs) || sinceLockMs < POINTER_LOCK_SETTLE_MS) {
    return null;
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return null;
  }
  if (Math.abs(dx) > POINTER_LOCK_MAX_STEP_PX || Math.abs(dy) > POINTER_LOCK_MAX_STEP_PX) {
    return null;
  }
  if (dx === 0 && dy === 0) {
    return null;
  }
  return { dx, dy };
}
