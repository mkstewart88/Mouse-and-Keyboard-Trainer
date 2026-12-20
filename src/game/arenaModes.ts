import { arcadeAudio } from './audio';
import type { ArcadeEffectsPool } from './particles';
import {
  ARMOR_CRACK_POINTS,
  computeErraticVelocity,
  didPassLevel,
  evaluateKeystoneInput,
  getApexLevelConfig,
  getCrossfireLevelConfig,
  getKeystoneLevelConfig,
  getTargetRadiusAtAge,
  getTargetSplitCount,
  isRealTargetKind,
  pickKeystonePrompt,
  scoreApexHit,
  scoreCrossfireHit,
  scoreKeystoneInput,
  steerAsteroidTowardPlayer,
  type KeystonePrompt,
} from './rules';
import { drawTargetSprite } from './targetSprites';
import type { ApexObjectiveKind, HudSnapshot, RunSummary, TargetKind } from './types';

interface ArenaTarget {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  hp: number;
  lifetimeMs: number;
  ageMs: number;
  phase: number;
  jukeTimer: number;
  jukeAngle: number;
  damping: number;
  hasBlinked: boolean;
}

interface WarpGhost {
  x: number;
  y: number;
  lifeSec: number;
  maxLifeSec: number;
  radius: number;
}

interface StarMote {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  size: number;
  depth: number;
  alpha: number;
}

interface Asteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  telegraphSec: number;
  speed: number;
  rot: number;
  rotSpeed: number;
  homingPauseSec: number;
  verts: { angle: number; mult: number }[];
  craters: { ox: number; oy: number; r: number }[];
}

interface SupplyNode {
  kind: 'cell' | ApexObjectiveKind;
  x: number;
  y: number;
  radius: number;
  lifeSec: number;
  maxLifeSec: number;
  scanProgress: number; // 0..1 for Apex [C] scan zone
}

export interface ArenaModeState {
  mode: 'crossfire' | 'apex';
  level: number;
  width: number;
  height: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  facingAngle: number;
  shields: number;
  maxShields: number;
  invulnSec: number;
  trail: { x: number; y: number; alpha: number; color: string }[];
  targets: ArenaTarget[];
  drones: Asteroid[];
  supply: SupplyNode | null;
  supplyTimer: number;
  lastObjectiveKind: ApexObjectiveKind | null;
  nextId: number;
  spawnAccumMs: number;
  spawnIntervalMs: number;
  targetLifetimeMs: number;
  targetRadius: number;
  maxConcurrent: number;
  droneAccumMs: number;
  droneIntervalMs: number;
  droneSpeed: number;
  durationSec: number;
  timeRemaining: number;
  passScore: number;
  score: number;
  streak: number;
  bestStreak: number;
  hits: number;
  misses: number;
  bullseyes: number;
  reactionSumMs: number;
  elapsedSec: number;
  // Apex Ops tactical action kit
  ammo: number;
  maxAmmo: number;
  dashCd: number;
  dashActiveSec: number;
  pulseCd: number;
  empCharge: number; // 0..100
  focusHeld: boolean;
  lastEmptyClickWarn: number;
  reticleRecoil: number;
  warpGhosts: WarpGhost[];
  stars: StarMote[];
}

export interface KeystoneModeState {
  level: number;
  prompt: KeystonePrompt;
  promptIndex: number;
  totalPrompts: number;
  promptAgeMs: number;
  promptWindowMs: number;
  score: number;
  passScore: number;
  streak: number;
  bestStreak: number;
  hits: number;
  misses: number;
  reactionSumMs: number;
  reactionCount: number;
  cooldownSec: number;
  waitingRelease: boolean;
  wrongFlashSec: number;
  matchFlashSec: number;
  lastReactionMs: number;
  elapsedSec: number;
}

export function createArenaModeState(
  mode: 'crossfire' | 'apex',
  level: number,
  width: number,
  height: number,
): ArenaModeState {
  const isApex = mode === 'apex';
  const cfg = isApex ? getApexLevelConfig(level) : getCrossfireLevelConfig(level);
  const state: ArenaModeState = {
    mode,
    level,
    width,
    height,
    px: width * 0.5,
    py: height * 0.55,
    vx: 0,
    vy: 0,
    facingAngle: -Math.PI / 2,
    shields: cfg.shields,
    maxShields: cfg.shields,
    invulnSec: 1.0,
    trail: [],
    targets: [],
    drones: [],
    supply: null,
    supplyTimer: 0,
    lastObjectiveKind: null,
    nextId: 1,
    spawnAccumMs: cfg.spawnIntervalMs * 0.7,
    spawnIntervalMs: cfg.spawnIntervalMs,
    targetLifetimeMs: cfg.targetLifetimeMs,
    targetRadius: cfg.targetRadius,
    maxConcurrent: cfg.maxConcurrent,
    droneAccumMs: cfg.droneIntervalMs * 0.65,
    droneIntervalMs: cfg.droneIntervalMs,
    droneSpeed: cfg.droneSpeed,
    durationSec: cfg.durationSec,
    timeRemaining: cfg.durationSec,
    passScore: cfg.passScore,
    score: 0,
    streak: 0,
    bestStreak: 0,
    hits: 0,
    misses: 0,
    bullseyes: 0,
    reactionSumMs: 0,
    elapsedSec: 0,
    ammo: isApex ? getApexLevelConfig(level).clipSize : 99,
    maxAmmo: isApex ? getApexLevelConfig(level).clipSize : 99,
    dashCd: 0,
    dashActiveSec: 0,
    pulseCd: 0,
    empCharge: isApex ? 35 : 0,
    focusHeld: false,
    lastEmptyClickWarn: 0,
    reticleRecoil: 0,
    warpGhosts: [],
    stars: Array.from({ length: 48 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      size: i % 5 === 0 ? 2.1 : i % 3 === 0 ? 1.5 : 1.0,
      depth: i % 4 === 0 ? 0.55 : i % 2 === 0 ? 0.32 : 0.16,
      alpha: 0.14 + Math.random() * 0.28,
    })),
  };
  spawnArenaTarget(state, 'standard');
  if (isApex) {
    spawnSupplyNode(state);
  } else {
    state.supplyTimer = 2.2;
  }
  return state;
}

export function createKeystoneModeState(level: number): KeystoneModeState {
  const cfg = getKeystoneLevelConfig(level);
  return {
    level,
    prompt: pickKeystonePrompt(level, null),
    promptIndex: 0,
    totalPrompts: cfg.totalPrompts,
    promptAgeMs: 0,
    promptWindowMs: cfg.promptWindowMs,
    score: 0,
    passScore: cfg.passScore,
    streak: 0,
    bestStreak: 0,
    hits: 0,
    misses: 0,
    reactionSumMs: 0,
    reactionCount: 0,
    cooldownSec: 0,
    waitingRelease: false,
    wrongFlashSec: 0,
    matchFlashSec: 0,
    lastReactionMs: 0,
    elapsedSec: 0,
  };
}

function findSafeArenaPoint(state: ArenaModeState, radius: number) {
  const marginX = Math.max(82, radius + 40);
  const topSafe = Math.max(126, radius + 96);
  const bottomSafe = state.mode === 'apex' ? Math.max(142, radius + 108) : Math.max(84, radius + 52);
  const availW = Math.max(120, state.width - marginX * 2);
  const availH = Math.max(120, state.height - topSafe - bottomSafe);

  let x = marginX + Math.random() * availW;
  let y = topSafe + Math.random() * availH;
  for (let i = 0; i < 16; i++) {
    const cx = marginX + Math.random() * availW;
    const cy = topSafe + Math.random() * availH;
    const clearTargets = state.targets.every(
      (t) => Math.hypot(t.x - cx, t.y - cy) > (t.radius + radius) * 1.4,
    );
    const clearPlayer = Math.hypot(state.px - cx, state.py - cy) > 84;
    if (clearTargets && clearPlayer) {
      x = cx;
      y = cy;
      break;
    }
  }
  return { x, y };
}

function spawnArenaTarget(state: ArenaModeState, forced?: TargetKind) {
  const existingReal = state.targets.filter((t) => isRealTargetKind(t.kind)).length;
  const hasBonus = state.targets.some((t) => t.kind === 'bonus');

  let kind: TargetKind = forced ?? 'standard';
  if (!forced) {
    if (existingReal >= 1 && !hasBonus && Math.random() < 0.16) {
      kind = 'bonus';
    } else {
      const roll = Math.random();
      if (state.level >= 4 && roll < 0.14) kind = 'shrinker';
      else if (state.level >= 3 && roll < 0.28) kind = 'splitter';
      else if (state.level >= 3 && roll < 0.42) kind = 'blinker';
      else if (state.mode === 'apex' && state.level >= 2 && roll < 0.56) kind = 'erratic';
      else if (state.level >= 2 && roll < 0.7) kind = 'sniper';
      else if (state.level >= 2 && roll < 0.84) kind = 'armored';
      else kind = 'standard';
    }
  }
  if (kind === 'bonus' && existingReal === 0) kind = 'standard';

  const baseRadius =
    kind === 'bonus'
      ? Math.max(24, Math.round(state.targetRadius * 0.84))
      : kind === 'sniper'
        ? Math.max(20, Math.round(state.targetRadius * 0.72))
        : kind === 'blinker'
          ? Math.max(24, Math.round(state.targetRadius * 0.92))
          : kind === 'splitter'
            ? Math.min(52, Math.round(state.targetRadius * 1.1))
            : state.targetRadius;

  const lifetimeMs =
    kind === 'armored'
      ? Math.round(state.targetLifetimeMs * 1.3)
      : kind === 'shrinker'
        ? Math.round(state.targetLifetimeMs * 1.22)
        : kind === 'blinker'
          ? Math.round(state.targetLifetimeMs * 1.15)
          : kind === 'sniper'
            ? Math.round(state.targetLifetimeMs * 0.96)
            : kind === 'bonus'
              ? Math.round(state.targetLifetimeMs * 0.9)
              : state.targetLifetimeMs;

  const initialRadius =
    kind === 'shrinker' ? getTargetRadiusAtAge('shrinker', baseRadius, 0, lifetimeMs) : baseRadius;

  const pos = findSafeArenaPoint(state, initialRadius);
  const angle = Math.random() * Math.PI * 2;
  const speedBase = state.level >= 2 ? 48 + (state.level - 2) * 20 : 0;

  state.targets.push({
    id: state.nextId++,
    kind,
    x: pos.x,
    y: pos.y,
    vx: kind === 'erratic' ? Math.cos(angle) * 90 : Math.cos(angle) * speedBase,
    vy: kind === 'erratic' ? Math.sin(angle) * 90 : Math.sin(angle) * speedBase,
    radius: initialRadius,
    baseRadius,
    hp: kind === 'armored' ? 2 : 1,
    lifetimeMs,
    ageMs: 0,
    phase: Math.random() * Math.PI * 2,
    jukeTimer: 0.52 + Math.random() * 0.35,
    jukeAngle: angle,
    damping: 0,
    hasBlinked: false,
  });
  arcadeAudio.playTargetSpawn();
}

function spawnArenaDrone(state: ArenaModeState) {
  const edge = Math.floor(Math.random() * 4);
  const radius = Math.round(32 + Math.random() * 14 + Math.min(8, (state.level - 1) * 2));
  const topPad = 122 + Math.round(radius * 0.5);
  const botPad = (state.mode === 'apex' ? 114 : 74) + Math.round(radius * 0.5);
  let x = radius + 24;
  let y = topPad;
  if (edge === 0) {
    x = 70 + Math.random() * Math.max(100, state.width - 140);
    y = topPad;
  } else if (edge === 1) {
    x = state.width - radius - 22;
    y = topPad + Math.random() * Math.max(100, state.height - topPad - botPad);
  } else if (edge === 2) {
    x = 70 + Math.random() * Math.max(100, state.width - 140);
    y = state.height - botPad;
  } else {
    x = radius + 22;
    y = topPad + Math.random() * Math.max(100, state.height - topPad - botPad);
  }

  const dx = state.px - x;
  const dy = state.py - y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const speed = state.droneSpeed * (0.72 + Math.random() * 0.24);
  // Slight initial offset so the gentle homing curve reads as sweeping flight rather than straight snap
  const baseAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.34;

  const vertCount = 9 + Math.floor(Math.random() * 3);
  const verts = Array.from({ length: vertCount }, (_, i) => ({
    angle: (Math.PI * 2 * i) / vertCount + (Math.random() - 0.5) * 0.16,
    mult: 0.78 + Math.random() * 0.28,
  }));
  const craterCount = 2 + Math.floor(Math.random() * 2);
  const craters = Array.from({ length: craterCount }, () => {
    const a = Math.random() * Math.PI * 2;
    const d = radius * (0.22 + Math.random() * 0.28);
    return {
      ox: Math.cos(a) * d,
      oy: Math.sin(a) * d,
      r: radius * (0.14 + Math.random() * 0.1),
    };
  });

  state.drones.push({
    id: state.nextId++,
    x,
    y,
    vx: Math.cos(baseAngle) * speed,
    vy: Math.sin(baseAngle) * speed,
    radius,
    telegraphSec: 0.8,
    speed,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.55),
    homingPauseSec: 0,
    verts,
    craters,
  });
}

function getObjectiveMeta(kind: 'cell' | ApexObjectiveKind): {
  key: string;
  label: string;
  color: string;
  bg: string;
  radius: number;
} {
  switch (kind) {
    case 'hack':
      return { key: 'F', label: 'HACK [F]', color: '#4da3ff', bg: '#122436', radius: 24 };
    case 'crate':
      return { key: 'E', label: 'SUPPLY [E]', color: '#f5b700', bg: '#2c2210', radius: 24 };
    case 'pulse':
      return { key: 'SPC', label: 'DETONATE [SPACE]', color: '#38bdf8', bg: '#0f2736', radius: 26 };
    case 'dash':
      return { key: 'SHF', label: 'DASH THRU [SHIFT]', color: '#2ee59d', bg: '#102920', radius: 30 };
    case 'scan':
      return { key: 'C', label: 'HOLD [C] SCAN', color: '#f5b700', bg: '#241e10', radius: 44 };
    case 'core':
      return { key: 'Q', label: 'EMP CORE [Q]', color: '#c580ff', bg: '#241536', radius: 26 };
    default:
      return { key: '+', label: 'CELL', color: '#2ee59d', bg: '#102920', radius: 20 };
  }
}

function spawnSupplyNode(state: ArenaModeState) {
  if (state.mode === 'crossfire') {
    const pos = findSafeArenaPoint(state, 24);
    state.supply = {
      kind: 'cell',
      x: pos.x,
      y: pos.y,
      radius: 20,
      lifeSec: 9.5,
      maxLifeSec: 9.5,
      scanProgress: 0,
    };
    return;
  }

  // Rotate diverse Apex Ops tactical objectives (never repeating back-to-back)
  const pool: ApexObjectiveKind[] = ['hack', 'crate', 'pulse', 'dash', 'scan'];
  if (state.empCharge >= 100) pool.push('core');
  const filtered = pool.filter((k) => k !== state.lastObjectiveKind);
  const kind = filtered[Math.floor(Math.random() * filtered.length)];
  state.lastObjectiveKind = kind;
  const meta = getObjectiveMeta(kind);
  const pos = findSafeArenaPoint(state, meta.radius + 8);
  state.supply = {
    kind,
    x: pos.x,
    y: pos.y,
    radius: meta.radius,
    lifeSec: kind === 'scan' ? 12.0 : 10.5,
    maxLifeSec: kind === 'scan' ? 12.0 : 10.5,
    scanProgress: 0,
  };
}

function completeApexObjective(
  state: ArenaModeState,
  effects: ArcadeEffectsPool,
  bonusPoints: number,
  popupTag: string,
  color: string,
) {
  if (!state.supply) return;
  const sx = state.supply.x;
  const sy = state.supply.y;
  state.supply = null;
  state.score += bonusPoints;
  effects.spawnRing(sx, sy, color, 74);
  effects.spawnBurst(sx, sy, color, 18, 70, 230);
  effects.spawnPopup(sx, sy - 16, `+${bonusPoints}`, popupTag, color);
  // Immediately pop up a fresh distinct objective so action never stalls
  if (state.timeRemaining > 1.2) {
    spawnSupplyNode(state);
  }
}

export function triggerApexKeyAction(
  state: ArenaModeState,
  key: string,
  effects: ArcadeEffectsPool,
): void {
  if (state.mode !== 'apex') return;

  if (key === 'shift' && state.dashCd <= 0) {
    const dirLen = Math.hypot(state.vx, state.vy);
    const dx = dirLen > 8 ? state.vx / dirLen : Math.cos(state.facingAngle);
    const dy = dirLen > 8 ? state.vy / dirLen : Math.sin(state.facingAngle);
    state.vx = dx * 720;
    state.vy = dy * 720;
    state.dashActiveSec = 0.24;
    state.invulnSec = Math.max(state.invulnSec, 0.36);
    state.dashCd = 2.0;
    arcadeAudio.playDash();
    effects.spawnRing(state.px, state.py, '#2ee59d', 38);
    effects.spawnBurst(state.px, state.py, '#2ee59d', 10, 40, 140);

    if (state.supply?.kind === 'dash') {
      const dist = Math.hypot(state.px - state.supply.x, state.py - state.supply.y);
      if (dist < 145) {
        state.empCharge = Math.min(100, state.empCharge + 30);
        arcadeAudio.playHackSuccess();
        completeApexObjective(state, effects, 300, 'BOOST GATE · +EMP', '#2ee59d');
      }
    }
    return;
  }

  if (key === 'space' && state.pulseCd <= 0) {
    state.pulseCd = 3.4;
    arcadeAudio.playPulse();
    effects.spawnRing(state.px, state.py, '#4da3ff', 155);
    let deflected = 0;
    for (const d of state.drones) {
      const dx = d.x - state.px;
      const dy = d.y - state.py;
      const dist = Math.hypot(dx, dy);
      if (dist < 210 + d.radius && dist > 0.1) {
        d.vx = (dx / dist) * (d.speed * 2.15);
        d.vy = (dy / dist) * (d.speed * 2.15);
        d.homingPauseSec = 1.15;
        deflected++;
      }
    }
    if (state.supply?.kind === 'pulse') {
      const dist = Math.hypot(state.px - state.supply.x, state.py - state.supply.y);
      if (dist < 165) {
        const sx = state.supply.x;
        const sy = state.supply.y;
        let shattered = 0;
        for (let i = state.drones.length - 1; i >= 0; i--) {
          if (Math.hypot(state.drones[i].x - sx, state.drones[i].y - sy) < 250) {
            effects.spawnBurst(state.drones[i].x, state.drones[i].y, '#38bdf8', 14, 70, 220);
            state.drones.splice(i, 1);
            shattered++;
          }
        }
        state.empCharge = Math.min(100, state.empCharge + 25);
        state.dashCd = Math.max(0, state.dashCd - 1.0);
        arcadeAudio.playEmp();
        completeApexObjective(
          state,
          effects,
          320 + shattered * 60,
          shattered > 0 ? `NODE BLAST · ${shattered} ROCKS` : 'NODE DETONATED',
          '#38bdf8',
        );
        return;
      }
    }
    if (deflected > 0) {
      state.score += deflected * 95;
      effects.spawnPopup(state.px, state.py - 28, `+${deflected * 95}`, 'ASTEROID DEFLECT', '#4da3ff');
    }
    return;
  }

  if (key === 'e') {
    if (state.supply?.kind === 'crate') {
      const dist = Math.hypot(state.px - state.supply.x, state.py - state.supply.y);
      if (dist < 120) {
        state.ammo = state.maxAmmo;
        state.lastEmptyClickWarn = 0;
        state.empCharge = Math.min(100, state.empCharge + 25);
        let tag = 'SUPPLY CRATE · +EMP';
        let pts = 280;
        if (state.shields < state.maxShields) {
          state.shields += 1;
          tag = 'CRATE · +1 SHIELD';
        } else {
          pts = 380;
        }
        arcadeAudio.playOrbPickup();
        completeApexObjective(state, effects, pts, tag, '#f5b700');
        return;
      }
    }
    const wasEmpty = state.ammo === 0;
    if (state.ammo < state.maxAmmo) {
      state.ammo = state.maxAmmo;
      state.lastEmptyClickWarn = 0;
      arcadeAudio.playReload();
      if (wasEmpty) {
        state.score += 120;
        effects.spawnPopup(state.px, state.py - 26, '+120', 'FAST RELOAD', '#f5b700');
      } else {
        effects.spawnPopup(state.px, state.py - 26, 'RELOADED', `${state.maxAmmo}/${state.maxAmmo}`, '#2ee59d');
      }
      effects.spawnRing(state.px, state.py, '#f5b700', 30);
    } else if (state.supply?.kind === 'crate') {
      effects.spawnPopup(state.supply.x, state.supply.y - 28, 'MOVE CLOSER', 'PRESS [E]', '#f5b700');
    }
    return;
  }

  if (key === 'q' && state.empCharge >= 100) {
    state.empCharge = 0;
    const cleared = state.drones.length;
    for (const d of state.drones) {
      effects.spawnBurst(d.x, d.y, '#4da3ff', 14, 60, 230);
    }
    state.drones = [];
    const hitCore = state.supply?.kind === 'core';
    const pts = Math.max(200, cleared * 140) + (hitCore ? 220 : 0);
    arcadeAudio.playEmp();
    effects.spawnRing(state.px, state.py, '#4da3ff', 300);
    effects.spawnRing(state.px, state.py, '#2ee59d', 190);
    effects.addTrauma(0.38);
    effects.triggerFlash('#4da3ff', 0.16);
    if (hitCore) {
      completeApexObjective(state, effects, pts, 'EMP CORE OVERLOAD', '#c580ff');
    } else {
      state.score += pts;
      effects.spawnPopup(
        state.px,
        state.py - 32,
        `+${pts}`,
        cleared > 0 ? `EMP SHATTERED ${cleared}` : 'EMP BLAST',
        '#4da3ff',
      );
    }
    return;
  }

  if (key === 'f' && state.supply?.kind === 'hack') {
    const dist = Math.hypot(state.px - state.supply.x, state.py - state.supply.y);
    if (dist < 120) {
      state.ammo = state.maxAmmo;
      state.empCharge = Math.min(100, state.empCharge + 35);
      arcadeAudio.playHackSuccess();
      completeApexObjective(state, effects, 350, 'BEACON HACKED · +EMP', '#4da3ff');
    } else {
      effects.spawnPopup(state.supply.x, state.supply.y - 28, 'MOVE CLOSER', 'PRESS [F]', '#f5b700');
    }
  }
}

export function handleArenaPointerDown(
  state: ArenaModeState,
  x: number,
  y: number,
  effects: ArcadeEffectsPool,
): void {
  if (state.mode === 'apex' && state.ammo <= 0) {
    state.lastEmptyClickWarn = 0.7;
    arcadeAudio.playDryClick();
    effects.spawnPopup(x, y - 12, 'EMPTY', 'PRESS [E] RELOAD', '#e8453c');
    return;
  }

  if (state.mode === 'apex') {
    state.ammo = Math.max(0, state.ammo - 1);
  }
  state.reticleRecoil = 1;

  let hitIdx = -1;
  let hitDist = Infinity;
  for (let i = state.targets.length - 1; i >= 0; i--) {
    const t = state.targets[i];
    const dist = Math.hypot(x - t.x, y - t.y);
    if (dist <= t.radius + 5) {
      hitIdx = i;
      hitDist = Math.min(dist, t.radius);
      break;
    }
  }

  const isMoving = Math.hypot(state.vx, state.vy) > 45;

  if (hitIdx < 0) {
    state.misses += 1;
    state.streak = 0;
    arcadeAudio.playMiss();
    effects.spawnRing(x, y, '#e8453c', 20);
    effects.spawnPopup(x, y - 8, 'MISS', '', '#e8453c');
    effects.addTrauma(0.14);
    return;
  }

  const hit = state.targets[hitIdx];
  if (hit.kind === 'armored' && hit.hp > 1) {
    hit.hp -= 1;
    hit.ageMs = Math.min(hit.ageMs, hit.lifetimeMs * 0.45);
    state.score += ARMOR_CRACK_POINTS;
    state.hits += 1;
    if (state.mode === 'apex') state.empCharge = Math.min(100, state.empCharge + 8);
    arcadeAudio.playArmorCrack();
    effects.spawnRing(hit.x, hit.y, '#4da3ff', hit.radius * 1.2);
    effects.spawnBurst(hit.x, hit.y, '#4da3ff', 12, 70, 210);
    effects.spawnPopup(hit.x, hit.y - 10, `+${ARMOR_CRACK_POINTS}`, 'CRACKED!', '#4da3ff');
    return;
  }

  state.targets.splice(hitIdx, 1);
  const reactionMs = Math.max(40, Math.round(hit.ageMs));
  const shrinkProgress = Math.min(1, hit.ageMs / Math.max(1, hit.lifetimeMs));
  const archetypeMult =
    hit.kind === 'sniper'
      ? 1.55
      : hit.kind === 'blinker'
        ? 1.35
        : hit.kind === 'shrinker'
          ? 1.0 + shrinkProgress * 0.4
          : hit.kind === 'armored'
            ? 1.35
            : hit.kind === 'erratic'
              ? 1.3
              : hit.kind === 'mini'
                ? 1.15
                : 1;

  const res =
    state.mode === 'crossfire'
      ? scoreCrossfireHit(
          hitDist,
          hit.radius,
          reactionMs,
          hit.lifetimeMs,
          state.streak,
          isMoving,
          hit.kind === 'bonus',
        )
      : scoreApexHit(hitDist, hit.radius, reactionMs, hit.lifetimeMs, state.streak, {
          isBonus: hit.kind === 'bonus',
          isFocused: state.focusHeld,
          isMoving,
          archetypeMult,
        });

  // Ensure Crossfire also awards archetype bonus for sniper/blinker/shrinker/armored/erratic/mini
  if (state.mode === 'crossfire' && archetypeMult > 1) {
    res.points = Math.round(res.points * archetypeMult);
  }

  state.score += res.points;
  state.hits += 1;
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.reactionSumMs += reactionMs;
  if (res.zone === 'BULLSEYE') state.bullseyes += 1;
  if (state.mode === 'apex') {
    state.empCharge = Math.min(100, state.empCharge + (hit.kind === 'bonus' ? 22 : 14));
  }

  if (hit.kind === 'splitter') {
    const count = getTargetSplitCount(state.level);
    const miniR = Math.max(20, Math.round(hit.radius * 0.56));
    const base = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const ang = base + (Math.PI * 2 * i) / count;
      state.targets.push({
        id: state.nextId++,
        kind: 'mini',
        x: Math.max(76, Math.min(state.width - 76, hit.x + Math.cos(ang) * 14)),
        y: Math.max(120, Math.min(state.height - 96, hit.y + Math.sin(ang) * 14)),
        vx: Math.cos(ang) * 210,
        vy: Math.sin(ang) * 210,
        radius: miniR,
        baseRadius: miniR,
        hp: 1,
        lifetimeMs: Math.max(1250, state.targetLifetimeMs),
        ageMs: 0,
        phase: Math.random() * Math.PI * 2,
        jukeTimer: 0,
        jukeAngle: ang,
        damping: 3.1,
        hasBlinked: false,
      });
    }
    arcadeAudio.playTargetSplit();
  }

  const color =
    hit.kind === 'bonus'
      ? '#f5b700'
      : hit.kind === 'sniper'
        ? '#38bdf8'
        : hit.kind === 'blinker'
          ? '#f472b6'
          : hit.kind === 'shrinker'
            ? '#fb923c'
            : hit.kind === 'erratic'
              ? '#c580ff'
              : hit.kind === 'splitter' || hit.kind === 'mini'
                ? '#2ee59d'
                : hit.kind === 'armored'
                  ? '#4da3ff'
                  : res.zone === 'BULLSEYE'
                    ? '#f5b700'
                    : '#f3efe6';

  const badge =
    hit.kind === 'bonus'
      ? 'BONUS'
      : hit.kind === 'sniper'
        ? 'SNIPER 1.55×'
        : hit.kind === 'blinker'
          ? 'PHASE HIT'
          : hit.kind === 'shrinker'
            ? shrinkProgress > 0.55
              ? 'LATE SNIPE'
              : 'SHRINK HIT'
            : state.mode === 'apex' && state.focusHeld
              ? 'FOCUS 1.35×'
              : isMoving
                ? 'STRAFE+'
                : res.zone;

  arcadeAudio.playTargetHit(hit.kind === 'bonus' ? 'BULLSEYE' : res.zone, state.streak);
  effects.spawnRing(hit.x, hit.y, color, hit.radius * 1.2);
  effects.spawnBurst(hit.x, hit.y, color, 16, 80, 240);
  effects.spawnPopup(hit.x, hit.y - 10, `+${res.points}`, `${badge} · ${reactionMs}ms`, color);
  effects.addTrauma(hit.kind === 'bonus' || hit.kind === 'sniper' || res.zone === 'BULLSEYE' ? 0.2 : 0.1);

  // Immediately pop up a fresh target as soon as the player collects/clears the last real target
  const remainingReal = state.targets.filter((t) => isRealTargetKind(t.kind)).length;
  if (remainingReal === 0 && state.timeRemaining > 0.35) {
    spawnArenaTarget(state);
    state.spawnAccumMs = 0;
  }
}

export function updateArenaMode(
  state: ArenaModeState,
  simDt: number,
  width: number,
  height: number,
  heldKeys: Set<string>,
  effects: ArcadeEffectsPool,
  onComplete: (summary: RunSummary) => void,
): void {
  state.width = width;
  state.height = height;
  state.elapsedSec += simDt;
  state.timeRemaining = Math.max(0, state.timeRemaining - simDt);
  state.invulnSec = Math.max(0, state.invulnSec - simDt);
  state.dashCd = Math.max(0, state.dashCd - simDt);
  state.dashActiveSec = Math.max(0, state.dashActiveSec - simDt);
  state.pulseCd = Math.max(0, state.pulseCd - simDt);
  state.lastEmptyClickWarn = Math.max(0, state.lastEmptyClickWarn - simDt);
  state.reticleRecoil = Math.max(0, state.reticleRecoil - simDt * 6.5);
  state.focusHeld = state.mode === 'apex' && heldKeys.has('c');

  // Player WASD piloting
  const up = heldKeys.has('w') || heldKeys.has('arrowup');
  const down = heldKeys.has('s') || heldKeys.has('arrowdown');
  const left = heldKeys.has('a') || heldKeys.has('arrowleft');
  const right = heldKeys.has('d') || heldKeys.has('arrowright');
  let ix = (right ? 1 : 0) - (left ? 1 : 0);
  let iy = (down ? 1 : 0) - (up ? 1 : 0);
  const len = Math.hypot(ix, iy);
  if (len > 0) {
    ix /= len;
    iy /= len;
    state.facingAngle = Math.atan2(iy, ix);
  }

  if (state.dashActiveSec <= 0) {
    const moveSpeed = state.focusHeld ? 165 : 295;
    const accel = 1 - Math.exp(-13 * simDt);
    state.vx += (ix * moveSpeed - state.vx) * accel;
    state.vy += (iy * moveSpeed - state.vy) * accel;
  }

  const topBound = 108;
  const botBound = state.mode === 'apex' ? height - 102 : height - 56;
  state.px = Math.max(38, Math.min(width - 38, state.px + state.vx * simDt));
  state.py = Math.max(topBound, Math.min(botBound, state.py + state.vy * simDt));

  if (Math.hypot(state.vx, state.vy) > 65) {
    state.trail.push({
      x: state.px,
      y: state.py,
      alpha: state.dashActiveSec > 0 ? 0.95 : 0.65,
      color: state.dashActiveSec > 0 ? '#2ee59d' : '#4da3ff',
    });
    if (state.trail.length > 20) state.trail.shift();
  }
  for (let i = state.trail.length - 1; i >= 0; i--) {
    state.trail[i].alpha -= simDt * 2.8;
    if (state.trail[i].alpha <= 0) state.trail.splice(i, 1);
  }

  // Update targets
  const minX = 72;
  const maxX = Math.max(minX + 60, width - 72);
  const minY = 122;
  const maxY = Math.max(minY + 60, state.mode === 'apex' ? height - 116 : height - 70);

  for (let i = state.warpGhosts.length - 1; i >= 0; i--) {
    state.warpGhosts[i].lifeSec -= simDt;
    if (state.warpGhosts[i].lifeSec <= 0) state.warpGhosts.splice(i, 1);
  }

  // Subtle parallax drift on background starfield opposite ship motion
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  for (const s of state.stars) {
    s.x = (s.x + (-state.vx * s.depth * 0.09 - 4 * s.depth) * (simDt / safeW) + 1) % 1;
    s.y = (s.y + (-state.vy * s.depth * 0.09 + 6 * s.depth) * (simDt / safeH) + 1) % 1;
  }

  for (let i = state.targets.length - 1; i >= 0; i--) {
    const t = state.targets[i];
    t.ageMs += simDt * 1000;

    if (t.kind === 'shrinker') {
      t.radius = getTargetRadiusAtAge('shrinker', t.baseRadius, t.ageMs, t.lifetimeMs);
    }

    if (t.kind === 'blinker' && !t.hasBlinked && t.ageMs >= t.lifetimeMs * 0.46) {
      t.hasBlinked = true;
      state.warpGhosts.push({ x: t.x, y: t.y, lifeSec: 0.42, maxLifeSec: 0.42, radius: t.radius });
      effects.spawnBurst(t.x, t.y, '#f472b6', 10, 50, 150);
      let nextPos = findSafeArenaPoint(state, t.radius);
      for (let tries = 0; tries < 6; tries++) {
        if (Math.hypot(nextPos.x - t.x, nextPos.y - t.y) >= 120) break;
        nextPos = findSafeArenaPoint(state, t.radius);
      }
      t.x = nextPos.x;
      t.y = nextPos.y;
      effects.spawnRing(t.x, t.y, '#f472b6', t.radius * 1.18);
    }

    if (t.kind === 'erratic') {
      t.jukeTimer -= simDt;
      if (t.jukeTimer <= 0) {
        t.jukeTimer = 0.45 + Math.random() * 0.36;
        t.jukeAngle += (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 1.6);
      }
      const ev = computeErraticVelocity(105, t.ageMs / 1000, t.phase, t.jukeAngle);
      t.vx = ev.vx;
      t.vy = ev.vy;
    } else if (t.damping > 0) {
      const f = Math.max(0, 1 - t.damping * simDt);
      t.vx *= f;
      t.vy *= f;
    }

    if (t.vx !== 0 || t.vy !== 0) {
      t.x += t.vx * simDt;
      t.y += t.vy * simDt;
      if (t.x < minX) { t.x = minX; t.vx = Math.abs(t.vx); }
      else if (t.x > maxX) { t.x = maxX; t.vx = -Math.abs(t.vx); }
      if (t.y < minY) { t.y = minY; t.vy = Math.abs(t.vy); }
      else if (t.y > maxY) { t.y = maxY; t.vy = -Math.abs(t.vy); }
    }

    if (t.ageMs >= t.lifetimeMs) {
      state.targets.splice(i, 1);
      if (t.kind !== 'bonus') {
        state.misses += 1;
        state.streak = 0;
        arcadeAudio.playMiss();
        effects.spawnRing(t.x, t.y, '#e8453c', t.radius * 0.8);
      }
    }
  }

  // Immediately replace expired last real target so the player never stares at an empty arena
  const realCount = state.targets.filter((t) => isRealTargetKind(t.kind)).length;
  if (realCount === 0 && state.timeRemaining > 0.35) {
    spawnArenaTarget(state, 'standard');
    state.spawnAccumMs = 0;
  } else {
    state.spawnAccumMs += simDt * 1000;
    const hasBonus = state.targets.some((t) => t.kind === 'bonus');
    if (state.spawnAccumMs >= state.spawnIntervalMs && state.timeRemaining > 0.6) {
      state.spawnAccumMs = 0;
      if (realCount < state.maxConcurrent) spawnArenaTarget(state);
      else if (!hasBonus && Math.random() < 0.22) spawnArenaTarget(state, 'bonus');
    }
  }

  // Spawn & update large sculpted asteroids with gentle tracking drift toward the player ship
  const maxAsteroids = Math.min(6, 3 + Math.floor((state.level + 1) / 2));
  state.droneAccumMs += simDt * 1000;
  if (state.droneAccumMs >= state.droneIntervalMs && state.drones.length < maxAsteroids && state.timeRemaining > 1.2) {
    state.droneAccumMs = 0;
    spawnArenaDrone(state);
  }

  const homingTurnRate = Math.min(0.75, 0.36 + (state.level - 1) * 0.08);
  for (let i = state.drones.length - 1; i >= 0; i--) {
    const d = state.drones[i];
    if (d.telegraphSec > 0) {
      d.telegraphSec = Math.max(0, d.telegraphSec - simDt);
      continue;
    }
    if (d.homingPauseSec > 0) {
      d.homingPauseSec = Math.max(0, d.homingPauseSec - simDt);
    } else {
      const steered = steerAsteroidTowardPlayer(
        d.vx,
        d.vy,
        d.x,
        d.y,
        state.px,
        state.py,
        homingTurnRate,
        simDt,
      );
      d.vx = steered.vx;
      d.vy = steered.vy;
    }
    d.x += d.vx * simDt;
    d.y += d.vy * simDt;
    d.rot += d.rotSpeed * simDt;

    const cull = d.radius + 70;
    if (d.x < -cull || d.x > width + cull || d.y < -cull || d.y > height + cull) {
      state.drones.splice(i, 1);
      continue;
    }

    if (state.invulnSec <= 0 && Math.hypot(d.x - state.px, d.y - state.py) < d.radius * 0.8 + 13) {
      state.drones.splice(i, 1);
      state.shields -= 1;
      state.streak = 0;
      state.invulnSec = 1.3;
      arcadeAudio.playExplosion();
      effects.triggerHitstop(0.055);
      effects.addTrauma(0.6);
      effects.triggerFlash('#e8453c', 0.28);
      effects.spawnRing(state.px, state.py, '#e8453c', 76);
      effects.spawnBurst(state.px, state.py, '#f5b700', 22, 70, 260);
      effects.spawnPopup(state.px, state.py - 20, 'ASTEROID HIT!', `${state.shields} LEFT`, '#e8453c');

      if (state.shields <= 0) {
        const total = state.hits + state.misses;
        const acc = total > 0 ? Math.round((state.hits / total) * 100) : 0;
        const avgMs = state.hits > 0 ? Math.round(state.reactionSumMs / state.hits) : 0;
        onComplete({
          mode: state.mode,
          level: state.level,
          passed: false,
          score: state.score,
          passScore: state.passScore,
          bestScore: state.score,
          isNewBest: false,
          accuracyPercent: acc,
          avgReactionMs: avgMs,
          clearTimeSec: Number(state.elapsedSec.toFixed(1)),
          bullseyesOrOrbs: state.bullseyes,
          bestStreak: state.bestStreak,
          precisionMetric: acc,
          precisionLabel: 'ACCURACY',
        });
        return;
      }
    }
  }

  // Supply energy cells (Crossfire) or instant-rotating tactical objectives (Apex Ops)
  if (!state.supply) {
    state.supplyTimer -= simDt;
    if (state.supplyTimer <= 0 && state.timeRemaining > 2.2) {
      spawnSupplyNode(state);
    }
  } else {
    // Keep active objective/cell cleanly inside safe bounds after any window resize
    const sPadX = Math.max(72, state.supply.radius + 36);
    const sTop = Math.max(122, state.supply.radius + 94);
    const sBot = state.mode === 'apex' ? Math.max(142, state.supply.radius + 108) : Math.max(84, state.supply.radius + 52);
    state.supply.x = Math.max(sPadX, Math.min(Math.max(sPadX, width - sPadX), state.supply.x));
    state.supply.y = Math.max(sTop, Math.min(Math.max(sTop, height - sBot), state.supply.y));

    state.supply.lifeSec -= simDt;
    if (state.mode === 'crossfire') {
      if (Math.hypot(state.px - state.supply.x, state.py - state.supply.y) < 42) {
        const sx = state.supply.x;
        const sy = state.supply.y;
        state.supply = null;
        if (state.shields < state.maxShields) {
          state.shields += 1;
          effects.spawnPopup(sx, sy - 14, '+1 SHIELD', 'REPAIRED', '#2ee59d');
        } else {
          state.score += 200;
          effects.spawnPopup(sx, sy - 14, '+200', 'ENERGY CELL', '#f5b700');
        }
        arcadeAudio.playOrbPickup();
        effects.spawnBurst(sx, sy, '#2ee59d', 14, 60, 190);
        // Spawn next cell right away so pickups stay snappy
        if (state.timeRemaining > 2) spawnSupplyNode(state);
      } else if (state.supply.lifeSec <= 0) {
        state.supply = null;
        state.supplyTimer = 0.8;
      }
    } else {
      // Apex Ops continuous objectives (Dash gate fly-through & Focus scan zone)
      const dist = Math.hypot(state.px - state.supply.x, state.py - state.supply.y);
      if (state.supply.kind === 'dash' && state.dashActiveSec > 0 && dist < state.supply.radius + 36) {
        state.empCharge = Math.min(100, state.empCharge + 30);
        arcadeAudio.playHackSuccess();
        completeApexObjective(state, effects, 300, 'BOOST GATE · +EMP', '#2ee59d');
      } else if (state.supply.kind === 'scan') {
        if (state.focusHeld && dist < state.supply.radius + 26) {
          state.supply.scanProgress = Math.min(1, state.supply.scanProgress + simDt / 0.72);
          if (state.supply.scanProgress >= 1) {
            state.empCharge = Math.min(100, state.empCharge + 35);
            state.ammo = state.maxAmmo;
            arcadeAudio.playHackSuccess();
            completeApexObjective(state, effects, 360, 'SCAN COMPLETE · +EMP', '#f5b700');
          }
        } else {
          state.supply.scanProgress = Math.max(0, state.supply.scanProgress - simDt * 0.55);
        }
      }

      if (state.supply && state.supply.lifeSec <= 0) {
        state.supply = null;
        if (state.timeRemaining > 1.5) spawnSupplyNode(state);
      }
    }
  }

  if (state.timeRemaining <= 0) {
    const total = state.hits + state.misses;
    const acc = total > 0 ? Math.round((state.hits / total) * 100) : 0;
    const avgMs = state.hits > 0 ? Math.round(state.reactionSumMs / state.hits) : 0;
    onComplete({
      mode: state.mode,
      level: state.level,
      passed: didPassLevel(state.score, state.passScore),
      score: state.score,
      passScore: state.passScore,
      bestScore: state.score,
      isNewBest: false,
      accuracyPercent: acc,
      avgReactionMs: avgMs,
      clearTimeSec: state.durationSec,
      bullseyesOrOrbs: state.bullseyes,
      bestStreak: state.bestStreak,
      precisionMetric: acc,
      precisionLabel: 'ACCURACY',
    });
  }
}

export function buildArenaHud(state: ArenaModeState): HudSnapshot {
  return {
    mode: state.mode,
    level: state.level,
    score: state.score,
    passScore: state.passScore,
    timeRemaining: state.timeRemaining,
    totalTime: state.durationSec,
    streak: state.streak,
    bestStreak: state.bestStreak,
    hits: state.hits,
    misses: state.misses,
    avgReactionMs: state.hits > 0 ? Math.round(state.reactionSumMs / state.hits) : 0,
    progressLabel: 'STREAK',
    progressCurrent: state.score,
    progressTarget: state.passScore,
    shields: state.shields,
    ammo: state.mode === 'apex' ? state.ammo : undefined,
    maxAmmo: state.mode === 'apex' ? state.maxAmmo : undefined,
  };
}

export function renderArenaMode(
  ctx: CanvasRenderingContext2D,
  state: ArenaModeState,
  pointer: { x: number; y: number; inside: boolean },
  heldKeys: Set<string>,
  time: number,
): void {
  // Subtle parallax starfield dust motes giving spatial depth during flight
  ctx.save();
  for (const s of state.stars) {
    const twinkle = 0.72 + Math.sin(time * (1.8 + s.depth * 3.5) + s.x * 19) * 0.28;
    ctx.fillStyle = s.depth > 0.4 ? '#fde68a' : s.depth > 0.25 ? '#bae6fd' : '#f3efe6';
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.beginPath();
    ctx.arc(s.x * state.width, s.y * state.height, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Fading teleport warp ghost rings from blinker targets
  for (const wg of state.warpGhosts) {
    const ratio = Math.max(0, wg.lifeSec / wg.maxLifeSec);
    ctx.save();
    ctx.strokeStyle = '#f472b6';
    ctx.globalAlpha = ratio * 0.75;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(wg.x, wg.y, wg.radius * (1.35 - ratio * 0.35), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Supply node / rotating Apex Ops tactical objective
  if (state.supply) {
    const s = state.supply;
    const meta = getObjectiveMeta(s.kind);
    const pulse = 0.9 + Math.sin(time * 6.5) * 0.1;
    const lifeRatio = Math.max(0, s.lifeSec / Math.max(0.1, s.maxLifeSec));
    ctx.save();

    if (s.kind === 'scan') {
      // Wide focus scan zone
      ctx.fillStyle = 'rgba(245, 183, 0, 0.08)';
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (s.scanProgress > 0) {
        ctx.strokeStyle = '#2ee59d';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.scanProgress);
        ctx.stroke();
      }
    } else if (s.kind === 'dash') {
      // Emerald boost gate ring
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(46, 229, 157, 0.35)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 1.42 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = meta.bg;
      ctx.beginPath();
      if (s.kind === 'crate') {
        ctx.roundRect(s.x - s.radius * 0.85, s.y - s.radius * 0.85, s.radius * 1.7, s.radius * 1.7, 6);
      } else if (s.kind === 'hack' || s.kind === 'core') {
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k - Math.PI / 6;
          const hx = s.x + Math.cos(ang) * s.radius;
          const hy = s.y + Math.sin(ang) * s.radius;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
      } else {
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
    }

    // Subtle remaining lifetime arc
    ctx.strokeStyle = lifeRatio > 0.3 ? meta.color : '#e8453c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lifeRatio);
    ctx.stroke();

    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3efe6';
    ctx.fillText(meta.key, s.x, s.y + 0.5);
    ctx.fillStyle = meta.color;
    ctx.fillText(meta.label, s.x, s.y + s.radius + 21);
    ctx.restore();
  }

  // Shared high-craft vector target sprites
  for (const t of state.targets) {
    drawTargetSprite(ctx, t, true);
  }

  // Large sculpted homing asteroids & edge spawn telegraphs
  for (const d of state.drones) {
    ctx.save();
    if (d.telegraphSec > 0) {
      const blink = Math.sin(time * 24) > 0;
      ctx.strokeStyle = blink ? '#f5b700' : '#e8453c';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inward trajectory indicator tick
      const spd = Math.max(1, Math.hypot(d.vx, d.vy));
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + (d.vx / spd) * (d.radius + 22), d.y + (d.vy / spd) * (d.radius + 22));
      ctx.stroke();

      ctx.fillStyle = '#e8453c';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', d.x, d.y);
    } else {
      // Subtle ember wake behind moving asteroids
      const spd = Math.hypot(d.vx, d.vy);
      if (spd > 10) {
        const bx = -d.vx / spd;
        const by = -d.vy / spd;
        for (let m = 1; m <= 3; m++) {
          const drift = m * (d.radius * 0.42);
          ctx.fillStyle = d.homingPauseSec > 0 ? '#4da3ff' : '#f97316';
          ctx.globalAlpha = 0.28 - m * 0.07;
          ctx.beginPath();
          ctx.arc(
            d.x + bx * drift + Math.sin(time * 9 + d.id + m) * 4,
            d.y + by * drift + Math.cos(time * 8 + d.id + m) * 4,
            Math.max(2.5, d.radius * (0.28 - m * 0.06)),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);

      // Shaded rocky body gradient
      const rockGrad = ctx.createRadialGradient(-d.radius * 0.28, -d.radius * 0.28, d.radius * 0.1, 0, 0, d.radius);
      rockGrad.addColorStop(0, d.homingPauseSec > 0 ? '#3a4a63' : '#4a404c');
      rockGrad.addColorStop(0.58, '#241f27');
      rockGrad.addColorStop(1, '#141118');

      ctx.fillStyle = rockGrad;
      ctx.strokeStyle = d.homingPauseSec > 0 ? '#4da3ff' : '#c27a61';
      ctx.lineWidth = 3;
      ctx.beginPath();
      d.verts.forEach((v, idx) => {
        const vx = Math.cos(v.angle) * d.radius * v.mult;
        const vy = Math.sin(v.angle) * d.radius * v.mult;
        if (idx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle glowing inner ridge
      ctx.strokeStyle = d.homingPauseSec > 0 ? 'rgba(77,163,255,0.48)' : 'rgba(251,146,60,0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      d.verts.forEach((v, idx) => {
        const vx = Math.cos(v.angle) * d.radius * v.mult * 0.76;
        const vy = Math.sin(v.angle) * d.radius * v.mult * 0.76;
        if (idx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.stroke();

      // Sculpted craters with rim highlight
      for (const c of d.craters) {
        ctx.fillStyle = '#131016';
        ctx.strokeStyle = '#524655';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(c.ox, c.oy, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Player craft trail
  for (const tr of state.trail) {
    ctx.fillStyle = tr.color;
    ctx.globalAlpha = Math.max(0, tr.alpha * 0.42);
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, state.dashActiveSec > 0 ? 7.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Player starfighter sprite with twin thruster plumes & shield halo
  const blinkSkip = state.invulnSec > 0 && Math.floor(state.invulnSec * 14) % 2 === 0;
  if (!blinkSkip) {
    const speedRatio = Math.min(1, Math.hypot(state.vx, state.vy) / 295);
    const flicker = 0.85 + Math.sin(time * 42) * 0.15;

    ctx.save();
    ctx.translate(state.px, state.py);

    // Subtle rotating defensive shield halo
    const shieldColor = state.shields === 1 ? 'rgba(232, 69, 60, 0.5)' : state.focusHeld ? 'rgba(245, 183, 0, 0.48)' : 'rgba(77, 163, 255, 0.34)';
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = state.shields === 1 ? 2.2 : 1.6;
    ctx.setLineDash(state.focusHeld ? [5, 4] : [10, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, state.focusHeld ? 28 : 24, time * 1.4, time * 1.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(state.facingAngle);

    // Dynamic twin-thruster flame plumes
    const flameLen = (state.dashActiveSec > 0 ? 28 : 9 + speedRatio * 14) * flicker;
    const flameColor = state.dashActiveSec > 0 ? '#2ee59d' : state.focusHeld ? '#f5b700' : '#4da3ff';
    for (const wy of [-6.5, 6.5]) {
      ctx.fillStyle = flameColor;
      ctx.beginPath();
      ctx.moveTo(-11, wy - 3);
      ctx.lineTo(-11 - flameLen, wy);
      ctx.lineTo(-11, wy + 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f3efe6';
      ctx.beginPath();
      ctx.moveTo(-11, wy - 1.4);
      ctx.lineTo(-11 - flameLen * 0.52, wy);
      ctx.lineTo(-11, wy + 1.4);
      ctx.closePath();
      ctx.fill();
    }

    // Forward wing-mounted laser tips
    ctx.fillStyle = '#e8453c';
    ctx.fillRect(3, -15.5, 7, 2.2);
    ctx.fillRect(3, 13.3, 7, 2.2);

    // Swept delta-wing chassis
    ctx.fillStyle = state.focusHeld ? '#f5b700' : '#f3efe6';
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(4, -7.5);
    ctx.lineTo(-11, -16);
    ctx.lineTo(-14, -10);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-9, 4);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-11, 16);
    ctx.lineTo(4, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent racing stripes
    ctx.fillStyle = state.dashActiveSec > 0 ? '#2ee59d' : '#e8453c';
    ctx.beginPath();
    ctx.moveTo(1, -6.5);
    ctx.lineTo(-9, -12.5);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1, 6.5);
    ctx.lineTo(-9, 12.5);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();

    // Sleek glass canopy with specular glint
    ctx.fillStyle = '#12293e';
    ctx.beginPath();
    ctx.ellipse(3, 0, 7.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(4.8, -1.1, 3.2, 1.3, -0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Aim reticle with firing recoil kick & target lock-on tint
  if (pointer.inside) {
    const x = pointer.x;
    const y = pointer.y;
    const hoveredTarget = state.targets.some((t) => Math.hypot(x - t.x, y - t.y) <= t.radius + 5);
    const retR = (state.focusHeld ? 9 : 14) + state.reticleRecoil * 7;
    const retColor =
      state.mode === 'apex' && state.ammo === 0
        ? '#e8453c'
        : hoveredTarget
          ? '#2ee59d'
          : state.focusHeld
            ? '#f5b700'
            : '#f3efe6';
    ctx.save();
    ctx.strokeStyle = retColor;
    ctx.lineWidth = hoveredTarget ? 2.4 : 2;
    ctx.beginPath();
    ctx.arc(x, y, retR, 0, Math.PI * 2);
    ctx.stroke();

    // Outer crosshair ticks
    const tIn = retR - 4;
    const tOut = retR + 6;
    ctx.beginPath();
    ctx.moveTo(x - tOut, y); ctx.lineTo(x - tIn, y);
    ctx.moveTo(x + tIn, y); ctx.lineTo(x + tOut, y);
    ctx.moveTo(x, y - tOut); ctx.lineTo(x, y - tIn);
    ctx.moveTo(x, y + tIn); ctx.lineTo(x, y + tOut);
    ctx.stroke();

    ctx.fillStyle = hoveredTarget ? '#f5b700' : '#e8453c';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (state.mode === 'apex' && state.ammo === 0) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff938c';
      ctx.fillText('PRESS [E]', x, y + retR + 14);
    }
    ctx.restore();
  }

  // Bottom bar: compact control hint (Crossfire) or tactical ability dock (Apex Ops)
  if (state.mode === 'crossfire') {
    ctx.save();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa3b5';
    ctx.fillText(
      'WASD WEAVE THROUGH ASTEROIDS  ·  MOUSE CLICK TARGETS  ·  STRAFE WHILE HITTING FOR +25%',
      state.width * 0.5,
      state.height - 22,
    );
    ctx.restore();
  } else {
    const objKind = state.supply?.kind;
    const abilities: {
      key: string;
      label: string;
      ready: number;
      active?: boolean;
      objectiveActive?: boolean;
      color: string;
    }[] = [
      {
        key: 'SHIFT',
        label: objKind === 'dash' ? 'GATE!' : 'DASH',
        ready: 1 - Math.min(1, state.dashCd / 2.0),
        objectiveActive: objKind === 'dash',
        color: '#2ee59d',
      },
      {
        key: 'SPACE',
        label: objKind === 'pulse' ? 'NODE!' : 'PULSE',
        ready: 1 - Math.min(1, state.pulseCd / 3.4),
        objectiveActive: objKind === 'pulse',
        color: '#4da3ff',
      },
      {
        key: 'E',
        label: objKind === 'crate' ? 'CRATE!' : `CLIP ${state.ammo}/${state.maxAmmo}`,
        ready: objKind === 'crate' ? 1 : state.ammo / Math.max(1, state.maxAmmo),
        objectiveActive: objKind === 'crate',
        color: state.ammo === 0 ? '#e8453c' : '#f5b700',
      },
      {
        key: 'Q',
        label: objKind === 'core' ? 'CORE!' : `EMP ${Math.round(state.empCharge)}%`,
        ready: state.empCharge / 100,
        objectiveActive: objKind === 'core',
        color: objKind === 'core' ? '#c580ff' : '#4da3ff',
      },
      {
        key: 'F',
        label: objKind === 'hack' ? 'HACK!' : 'HACK',
        ready: objKind === 'hack' ? 1 : 0.25,
        objectiveActive: objKind === 'hack',
        color: '#2ee59d',
      },
      {
        key: 'C',
        label: objKind === 'scan' ? 'SCAN!' : 'FOCUS',
        ready: 1,
        active: heldKeys.has('c'),
        objectiveActive: objKind === 'scan',
        color: '#f5b700',
      },
    ];
    const slotW = 104;
    const gap = 8;
    const totalW = abilities.length * slotW + (abilities.length - 1) * gap;
    const startX = (state.width - totalW) * 0.5;
    const y = state.height - 62;
    ctx.save();
    abilities.forEach((ab, idx) => {
      const x = startX + idx * (slotW + gap);
      const ready = ab.ready >= 0.99;
      ctx.fillStyle = ab.active ? '#2b2514' : ab.objectiveActive ? '#1b2434' : '#141822';
      ctx.strokeStyle = ab.active
        ? '#f5b700'
        : ab.objectiveActive
          ? '#f5b700'
          : ready
            ? ab.color
            : '#2e3546';
      ctx.lineWidth = ab.objectiveActive || ready || ab.active ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, slotW, 46, 6);
      ctx.fill();
      ctx.stroke();

      // Cooldown fill bar
      ctx.fillStyle = ab.color;
      ctx.globalAlpha = 0.24;
      ctx.fillRect(x + 2, y + 40, (slotW - 4) * Math.max(0, Math.min(1, ab.ready)), 4);
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center';
      ctx.font = '700 12px "Chakra Petch", sans-serif';
      ctx.fillStyle = ab.objectiveActive || ready || ab.active ? '#f3efe6' : '#9aa3b5';
      ctx.fillText(ab.key, x + slotW / 2, y + 18);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = ab.objectiveActive ? '#f5b700' : ready || ab.active ? ab.color : '#6d768a';
      ctx.fillText(ab.label, x + slotW / 2, y + 34);
    });
    ctx.restore();
  }
}

export function updateKeystoneMode(
  state: KeystoneModeState,
  simDt: number,
  heldKeys: Set<string>,
  effects: ArcadeEffectsPool,
  width: number,
  height: number,
  onComplete: (summary: RunSummary) => void,
): void {
  state.elapsedSec += simDt;
  state.wrongFlashSec = Math.max(0, state.wrongFlashSec - simDt);
  state.matchFlashSec = Math.max(0, state.matchFlashSec - simDt);

  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - simDt);
    return;
  }

  if (state.waitingRelease && heldKeys.size === 0) {
    state.waitingRelease = false;
  }

  state.promptAgeMs += simDt * 1000;
  const cx = width * 0.5;
  const cy = Math.min(height * 0.36, height - 290);

  const advance = () => {
    state.promptIndex += 1;
    if (state.promptIndex >= state.totalPrompts) {
      const total = state.hits + state.misses;
      const acc = total > 0 ? Math.round((state.hits / total) * 100) : 0;
      const avgMs = state.reactionCount > 0 ? Math.round(state.reactionSumMs / state.reactionCount) : 0;
      onComplete({
        mode: 'keystone',
        level: state.level,
        passed: didPassLevel(state.score, state.passScore),
        score: state.score,
        passScore: state.passScore,
        bestScore: state.score,
        isNewBest: false,
        accuracyPercent: acc,
        avgReactionMs: avgMs,
        clearTimeSec: Number(state.elapsedSec.toFixed(1)),
        bullseyesOrOrbs: state.hits,
        bestStreak: state.bestStreak,
        precisionMetric: avgMs,
        precisionLabel: 'AVG MS',
      });
      return;
    }
    state.prompt = pickKeystonePrompt(state.level, state.prompt.requiredKeys.join('+'));
    state.promptAgeMs = 0;
    state.cooldownSec = 0.16;
    state.waitingRelease = heldKeys.size > 0;
  };

  if (!state.waitingRelease) {
    const evalRes = evaluateKeystoneInput(state.prompt, heldKeys);
    if (evalRes === 'MATCH') {
      const reactionMs = Math.max(45, Math.round(state.promptAgeMs));
      const pts = scoreKeystoneInput(
        reactionMs,
        state.promptWindowMs,
        state.prompt.requiredKeys.length,
        state.streak,
      );
      state.score += pts;
      state.hits += 1;
      state.streak += 1;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      state.reactionSumMs += reactionMs;
      state.reactionCount += 1;
      state.lastReactionMs = reactionMs;
      state.matchFlashSec = 0.24;

      arcadeAudio.playVectorLock(state.prompt.requiredKeys.length > 1, state.streak);
      effects.spawnRing(cx, cy, state.streak >= 5 ? '#f5b700' : '#2ee59d', 112);
      effects.spawnBurst(cx, cy, state.streak >= 5 ? '#f5b700' : '#2ee59d', 16, 80, 240);
      effects.spawnPopup(cx, cy - 82, `+${pts}`, `${state.prompt.displayLabel} · ${reactionMs}ms`, '#2ee59d');
      effects.addTrauma(0.16);
      advance();
      return;
    }
    if (evalRes === 'WRONG') {
      state.misses += 1;
      state.streak = 0;
      state.wrongFlashSec = 0.28;
      arcadeAudio.playMiss();
      effects.addTrauma(0.2);
      effects.spawnPopup(cx, cy - 82, 'WRONG KEY', state.prompt.displayLabel, '#e8453c');
      state.waitingRelease = true;
    }
  }

  if (state.promptAgeMs >= state.promptWindowMs) {
    state.misses += 1;
    state.streak = 0;
    state.wrongFlashSec = 0.28;
    arcadeAudio.playMiss();
    effects.spawnPopup(cx, cy - 82, 'TOO SLOW', state.prompt.displayLabel, '#e8453c');
    advance();
  }
}

export function buildKeystoneHud(state: KeystoneModeState): HudSnapshot {
  return {
    mode: 'keystone',
    level: state.level,
    score: state.score,
    passScore: state.passScore,
    timeRemaining: Math.max(0, (state.promptWindowMs - state.promptAgeMs) / 1000),
    totalTime: state.promptWindowMs / 1000,
    streak: state.streak,
    bestStreak: state.bestStreak,
    hits: state.hits,
    misses: state.misses,
    avgReactionMs: state.reactionCount > 0 ? Math.round(state.reactionSumMs / state.reactionCount) : 0,
    progressLabel: 'ROUND',
    progressCurrent: Math.min(state.promptIndex + 1, state.totalPrompts),
    progressTarget: state.totalPrompts,
    overdrive: state.streak >= 5,
  };
}

export function renderKeystoneMode(
  ctx: CanvasRenderingContext2D,
  state: KeystoneModeState,
  heldKeys: Set<string>,
  width: number,
  height: number,
): void {
  const cx = width * 0.5;
  const cy = Math.min(height * 0.29, height - 365);
  const remainRatio = Math.max(0, 1 - state.promptAgeMs / state.promptWindowMs);
  const overdrive = state.streak >= 5;

  // Command card housing
  ctx.save();
  const cardW = 420;
  const cardH = 140;
  ctx.fillStyle = '#141822';
  ctx.strokeStyle =
    state.wrongFlashSec > 0
      ? '#e8453c'
      : state.matchFlashSec > 0
        ? '#2ee59d'
        : overdrive
          ? '#f5b700'
          : '#c580ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(cx - cardW / 2, cy - cardH / 2, cardW, cardH, 12);
  ctx.fill();
  ctx.stroke();

  // Timer progress bar along bottom inside card
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(cx - cardW / 2 + 14, cy + cardH / 2 - 17, cardW - 28, 7);
  ctx.fillStyle = remainRatio > 0.45 ? '#2ee59d' : remainRatio > 0.2 ? '#f5b700' : '#e8453c';
  ctx.fillRect(cx - cardW / 2 + 14, cy + cardH / 2 - 17, (cardW - 28) * remainRatio, 7);

  ctx.textAlign = 'center';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillStyle = overdrive ? '#f5b700' : '#d8a6ff';
  ctx.fillText(state.prompt.roleLabel, cx, cy - 36);

  ctx.font = '700 38px "Chakra Petch", sans-serif';
  ctx.fillStyle = '#f3efe6';
  ctx.fillText(state.prompt.displayLabel, cx, cy + 11);

  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa3b5';
  ctx.fillText(state.prompt.detailLabel.toUpperCase(), cx, cy + 38);
  ctx.restore();

  // Natural staggered ANSI QWERTY left-hand keyboard deck
  const ks = 44;
  const gap = 6;
  const u = ks + gap;
  const deckW = u * 6.75 - gap;
  const sx = cx - deckW / 2;
  const row1Y = cy + cardH / 2 + 26; // Q W E
  const row2Y = row1Y + u; // A S D F G
  const row3Y = row2Y + u; // SHIFT Z X C V
  const row4Y = row3Y + u; // SPACE
  const showHints = state.level <= 2;

  const drawKey = (
    x: number,
    y: number,
    w: number,
    label: string,
    id: string,
    passive = false,
  ) => {
    const pressed =
      !passive &&
      (heldKeys.has(id) ||
        (id === 'w' && heldKeys.has('arrowup')) ||
        (id === 'a' && heldKeys.has('arrowleft')) ||
        (id === 's' && heldKeys.has('arrowdown')) ||
        (id === 'd' && heldKeys.has('arrowright')));
    const required = !passive && state.prompt.requiredKeys.includes(id);

    const fill = passive
      ? '#121620'
      : pressed && !required
        ? '#e8453c'
        : pressed && required
          ? '#2ee59d'
          : showHints && required
            ? '#2a2414'
            : '#181c25';
    const border = passive
      ? '#232938'
      : pressed && !required
        ? '#ff938c'
        : pressed && required
          ? '#a7f9d7'
          : required
            ? '#f5b700'
            : '#363f54';
    const txt = passive
      ? '#4b556b'
      : pressed
        ? '#101319'
        : required
          ? '#f5b700'
          : '#f3efe6';

    ctx.save();
    ctx.fillStyle = '#080a0f';
    ctx.beginPath();
    ctx.roundRect(x, y + 4, w, ks, 7);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.strokeStyle = border;
    ctx.lineWidth = required ? 2.4 : passive ? 1.5 : 2;
    ctx.beginPath();
    ctx.roundRect(x, y + (pressed ? 2 : 0), w, ks, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = txt;
    ctx.font = `700 ${label.length > 1 ? 12 : 17}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + (pressed ? 2 : 0) + ks / 2 + 1);
    ctx.restore();
  };

  // Row 1: Q W E (authentic ANSI 1.5u stagger)
  drawKey(sx + u * 1.5, row1Y, ks, 'Q', 'q');
  drawKey(sx + u * 2.5, row1Y, ks, 'W', 'w');
  drawKey(sx + u * 3.5, row1Y, ks, 'E', 'e');

  // Row 2: A S D F G (authentic ANSI 1.75u stagger)
  drawKey(sx + u * 1.75, row2Y, ks, 'A', 'a');
  drawKey(sx + u * 2.75, row2Y, ks, 'S', 's');
  drawKey(sx + u * 3.75, row2Y, ks, 'D', 'd');
  drawKey(sx + u * 4.75, row2Y, ks, 'F', 'f');
  drawKey(sx + u * 5.75, row2Y, ks, 'G', 'g');

  // Row 3: SHIFT Z X C V (SHIFT directly beside Z)
  drawKey(sx, row3Y, u * 2.25 - gap, 'SHIFT', 'shift');
  drawKey(sx + u * 2.25, row3Y, ks, 'Z', 'z', true);
  drawKey(sx + u * 3.25, row3Y, ks, 'X', 'x', true);
  drawKey(sx + u * 4.25, row3Y, ks, 'C', 'c');
  drawKey(sx + u * 5.25, row3Y, ks, 'V', 'v');

  // Row 4: SPACE (naturally positioned below Z X C V)
  drawKey(sx + u * 2.25, row4Y, u * 4 - gap, 'SPACE', 'space');

  ctx.save();
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa3b5';
  const last = state.lastReactionMs > 0 ? ` · LAST ${state.lastReactionMs}ms` : '';
  ctx.fillText(
    `PROMPT ${Math.min(state.promptIndex + 1, state.totalPrompts)} / ${state.totalPrompts}${last}`,
    cx,
    row4Y + ks + 22,
  );
  ctx.restore();
}

