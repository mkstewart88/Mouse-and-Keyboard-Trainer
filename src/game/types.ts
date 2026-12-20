import type { GameMode } from '../firebase/validation';

export type { GameMode };

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type Direction8 = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface HudSnapshot {
  mode: GameMode;
  level: number;
  score: number;
  passScore: number;
  timeRemaining: number;
  totalTime: number;
  streak: number;
  bestStreak: number;
  hits: number;
  misses: number;
  avgReactionMs: number;
  progressLabel: string;
  progressCurrent: number;
  progressTarget: number;
  crashes?: number;
  overdrive?: boolean;
  shields?: number;
  ammo?: number;
  maxAmmo?: number;
}

export interface RunSummary {
  mode: GameMode;
  level: number;
  passed: boolean;
  score: number;
  passScore: number;
  bestScore: number;
  isNewBest: boolean;
  accuracyPercent: number;
  avgReactionMs: number;
  clearTimeSec: number;
  bullseyesOrOrbs: number;
  bestStreak: number;
  precisionMetric: number;
  precisionLabel: string;
}

export type TargetKind =
  | 'standard'
  | 'bonus'
  | 'hazard'
  | 'armored'
  | 'erratic'
  | 'splitter'
  | 'mini'
  | 'sniper'
  | 'blinker'
  | 'shrinker';

export interface TargetLevelConfig {
  level: number;
  durationSec: number;
  targetLifetimeMs: number;
  targetRadius: number;
  spawnIntervalMs: number;
  maxConcurrent: number;
  passScore: number;
  movingSpeed: number;
  bonusChance: number;
  hazardChance: number;
  armoredChance: number;
  erraticChance: number;
  splitterChance: number;
  sniperChance: number;
  blinkerChance: number;
  shrinkerChance: number;
  splitCountMax: number;
}

export interface MazeLevelConfig {
  level: number;
  cols: number;
  rows: number;
  timeLimitSec: number;
  shiftIntervalSec: number;
  telegraphSec: number;
  orbCount: number;
  passScore: number;
}

export interface VectorLevelConfig {
  level: number;
  totalPrompts: number;
  promptWindowMs: number;
  diagonalChance: number;
  reverseChance: number;
  passScore: number;
}

export interface CrossfireLevelConfig {
  level: number;
  durationSec: number;
  targetLifetimeMs: number;
  targetRadius: number;
  spawnIntervalMs: number;
  maxConcurrent: number;
  droneIntervalMs: number;
  droneSpeed: number;
  shields: number;
  passScore: number;
}

export type KeystoneActionKey = 'space' | 'shift' | 'e' | 'q' | 'f' | 'c' | 'g' | 'v';

export interface KeystoneLevelConfig {
  level: number;
  totalPrompts: number;
  promptWindowMs: number;
  comboChance: number;
  diagonalChance: number;
  passScore: number;
}

export interface ApexLevelConfig {
  level: number;
  durationSec: number;
  targetLifetimeMs: number;
  targetRadius: number;
  spawnIntervalMs: number;
  maxConcurrent: number;
  droneIntervalMs: number;
  droneSpeed: number;
  clipSize: number;
  shields: number;
  passScore: number;
}

export type ApexObjectiveKind = 'hack' | 'crate' | 'pulse' | 'dash' | 'scan' | 'core';

export type FpsWeaponId = 1 | 2 | 3;

export type FpsWeaponOrFrag = FpsWeaponId | 'frag';

export type FpsTargetShape = 'triangle' | 'circle' | 'square' | 'pentagon';

export type FpsMovePattern = 'static' | 'strafe' | 'bob' | 'figure8' | 'weave' | 'orbit';

export type FpsTargetKind =
  | 'carbine'
  | 'shotgun'
  | 'sniper'
  | 'frag'
  | 'crouch'
  | 'jump';

export interface FpsWeaponSpec {
  id: FpsWeaponId;
  name: string;
  role: string;
  clipSize: number;
  reloadSec: number;
  fireCooldownSec: number;
  damage: number;
  accentHex: string;
  colorName: string;
  shape: FpsTargetShape;
  bonusLabel: string;
}

export interface FpsLevelConfig {
  level: number;
  durationSec: number;
  allowedWeapons: readonly FpsWeaponId[];
  hasFrag: boolean;
  carbineCount: number;
  crouchCount: number;
  jumpCount: number;
  shotgunCount: number;
  sniperCount: number;
  fragCount: number;
  totalTargets: number;
  moveSpeedMult: number;
  passScore: number;
}

export type CellKind = 'floor' | 'wall' | 'gateA' | 'gateB' | 'start' | 'goal';

export interface MazeGrid {
  cols: number;
  rows: number;
  cells: CellKind[][];
  startCol: number;
  startRow: number;
  goalCol: number;
  goalRow: number;
  orbs: { id: number; col: number; row: number; collected: boolean }[];
}

export interface LeaderboardRecord {
  id: string;
  userId: string;
  callsign: string;
  mode: GameMode;
  score: number;
  level: number;
  precisionMetric: number;
}

export interface PlayerProgress {
  callsign: string;
  targetHighestLevel: number;
  mazeHighestLevel: number;
  vectorHighestLevel: number;
  crossfireHighestLevel: number;
  keystoneHighestLevel: number;
  apexHighestLevel: number;
  fpsHighestLevel: number;
  localBestScores: Record<GameMode, number>;
}
