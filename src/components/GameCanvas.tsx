import React, { useEffect, useRef } from 'react';
import { arcadeAudio } from '../game/audio';
import {
  buildArenaHud,
  buildKeystoneHud,
  createArenaModeState,
  createKeystoneModeState,
  handleArenaPointerDown,
  renderArenaMode,
  renderKeystoneMode,
  resizeArenaState,
  triggerApexKeyAction,
  updateArenaMode,
  updateKeystoneMode,
  type ArenaModeState,
  type KeystoneModeState,
} from '../game/arenaModes';
import { ArcadeEffectsPool } from '../game/particles';
import {
  ALL_DIRECTIONS,
  ARMOR_CRACK_POINTS,
  DIRECTION_META,
  HAZARD_PENALTY,
  clampFpsSensitivity,
  computeErraticVelocity,
  didPassLevel,
  evaluateVectorInput,
  filterPointerLockDelta,
  generateShiftingMaze,
  getMazeLevelConfig,
  getOppositeDirection,
  getTargetLevelConfig,
  getTargetRadiusAtAge,
  getTargetSplitCount,
  getVectorLevelConfig,
  isCellSolid,
  isRealTargetKind,
  pickNextDirection,
  scoreMazeClear,
  scoreTargetHit,
  scoreVectorInput,
  selectTargetKind,
  step2dVirtualPointer,
} from '../game/rules';
import { drawSantaSleigh } from '../game/sleighSprite';
import { drawTargetSprite } from '../game/targetSprites';
import type {
  Direction8,
  GameMode,
  GamePhase,
  HudSnapshot,
  MazeGrid,
  RunSummary,
  TargetKind,
} from '../game/types';

interface GameCanvasProps {
  mode: GameMode;
  level: number;
  phase: GamePhase;
  runNonce: number;
  bestScoreForMode: number;
  aimSensitivity: number;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (summary: RunSummary) => void;
}

interface TargetItem {
  id: number;
  kind: TargetKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  hp: number;
  maxHp: number;
  spawnTimeMs: number;
  lifetimeMs: number;
  ageMs: number;
  phase: number;
  jukeTimer: number;
  jukeAngle: number;
  damping: number;
  hasBlinked: boolean;
}

interface AmbientTarget {
  xFrac: number;
  yFrac: number;
  r: number;
  phase: number;
  speed: number;
}

interface MazeRuntime {
  grid: MazeGrid;
  px: number;
  py: number;
  vx: number;
  vy: number;
  facingAngle: number;
  gatePhase: 'A' | 'B';
  shiftTimer: number;
  telegraphPlayed: boolean;
  orbsCollected: number;
  trail: { x: number; y: number; alpha: number }[];
  scorchMarks: { x: number; y: number }[];
  alive: boolean;
  respawnTimer: number;
  spawnGraceSec: number;
  crashes: number;
  score: number;
  elapsedSec: number;
  timeRemaining: number;
  totalTime: number;
  shiftIntervalSec: number;
  telegraphSec: number;
  passScore: number;
}

interface VectorRuntime {
  currentDir: Direction8;
  isReverse: boolean;
  promptIndex: number;
  totalPrompts: number;
  promptAgeMs: number;
  promptWindowMs: number;
  diagonalChance: number;
  reverseChance: number;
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

interface TargetRuntime {
  targets: TargetItem[];
  nextId: number;
  spawnAccumMs: number;
  spawnIntervalMs: number;
  targetLifetimeMs: number;
  targetRadius: number;
  maxConcurrent: number;
  movingSpeed: number;
  bonusChance: number;
  hazardChance: number;
  armoredChance: number;
  erraticChance: number;
  splitterChance: number;
  sniperChance: number;
  blinkerChance: number;
  shrinkerChance: number;
  warpGhosts: { x: number; y: number; lifeSec: number; maxLifeSec: number; radius: number }[];
  reticleRecoil: number;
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
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  mode,
  level,
  phase,
  runNonce,
  bestScoreForMode,
  aimSensitivity,
  onHudUpdate,
  onRunComplete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    mode,
    level,
    phase,
    bestScoreForMode,
    aimSensitivity,
    onHudUpdate,
    onRunComplete,
  });
  propsRef.current = {
    mode,
    level,
    phase,
    bestScoreForMode,
    aimSensitivity,
    onHudUpdate,
    onRunComplete,
  };

  const initRunRef = useRef<(() => void) | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const effects = new ArcadeEffectsPool();
    const pointer = { x: width * 0.5, y: height * 0.5, inside: false };
    let wasLocked = false;
    let lockedAtMs = 0;
    let lockTransitionUntilMs = 0;
    const is2dAimMode = (m: GameMode) => m === 'target' || m === 'crossfire' || m === 'apex';
    const isLockedAimActive = () =>
      document.pointerLockElement === canvas &&
      propsRef.current.phase === 'playing' &&
      is2dAimMode(propsRef.current.mode);
    const syncReticleDataset = () => {
      canvas.dataset.reticleX = String(Math.round(pointer.x));
      canvas.dataset.reticleY = String(Math.round(pointer.y));
      canvas.dataset.pointerLocked = document.pointerLockElement === canvas ? '1' : '0';
    };
    const syncLockEntry = (locked: boolean) => {
      if (locked && !wasLocked) {
        wasLocked = true;
        lockedAtMs = performance.now();
        lockTransitionUntilMs = 0;
        pointer.inside = true;
      } else if (!locked && wasLocked) {
        wasLocked = false;
      }
    };
    const handleLockPending = () => {
      lockTransitionUntilMs = performance.now() + 650;
    };

    const ambientTargets: AmbientTarget[] = [
      { xFrac: 0.78, yFrac: 0.28, r: 34, phase: 0.4, speed: 0.9 },
      { xFrac: 0.87, yFrac: 0.62, r: 44, phase: 2.1, speed: 0.7 },
      { xFrac: 0.68, yFrac: 0.76, r: 28, phase: 3.9, speed: 1.1 },
      { xFrac: 0.14, yFrac: 0.78, r: 26, phase: 1.4, speed: 0.85 },
    ];

    let targetState: TargetRuntime | null = null;
    let mazeState: MazeRuntime | null = null;
    let vectorState: VectorRuntime | null = null;
    let arenaState: ArenaModeState | null = null;
    let keystoneState: KeystoneModeState | null = null;
    let runFinished = false;
    let hudEmitTimer = 0;
    let ambientTime = 0;

    const resize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.dataset.viewportW = String(Math.round(width));
      canvas.dataset.viewportH = String(Math.round(height));

      const clamped = step2dVirtualPointer(pointer.x, pointer.y, 0, 0, width, height, 1);
      pointer.x = clamped.x;
      pointer.y = clamped.y;
      syncReticleDataset();

      if (arenaState) {
        resizeArenaState(arenaState, width, height);
      }
      if (targetState) {
        const minX = 76;
        const maxX = Math.max(minX + 60, width - 76);
        const minY = 122;
        const maxY = Math.max(minY + 60, height - 88);
        for (const t of targetState.targets) {
          t.x = Math.max(minX, Math.min(maxX, t.x));
          t.y = Math.max(minY, Math.min(maxY, t.y));
        }
      }
    };
    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const updateContainerAttrs = (
      score: number,
      extra?: {
        targets?: number;
        realTargets?: number;
        targetKinds?: string;
        vectorDir?: string;
        vectorReverse?: boolean;
        mazeGate?: string;
        mazeCrashes?: number;
        mazeAlive?: boolean;
      },
    ) => {
      container.dataset.mode = propsRef.current.mode;
      container.dataset.level = String(propsRef.current.level);
      container.dataset.score = String(Math.round(score));
      if (extra?.targets !== undefined) container.dataset.activeTargets = String(extra.targets);
      if (extra?.realTargets !== undefined) container.dataset.realTargets = String(extra.realTargets);
      if (extra?.targetKinds !== undefined) container.dataset.targetKinds = extra.targetKinds;
      if (extra?.vectorDir !== undefined) container.dataset.vectorDir = extra.vectorDir;
      if (extra?.vectorReverse !== undefined) {
        container.dataset.vectorReverse = extra.vectorReverse ? '1' : '0';
      }
      if (extra?.mazeGate !== undefined) container.dataset.mazeGate = extra.mazeGate;
      if (extra?.mazeCrashes !== undefined) {
        container.dataset.mazeCrashes = String(extra.mazeCrashes);
      }
      if (extra?.mazeAlive !== undefined) {
        container.dataset.mazeAlive = extra.mazeAlive ? '1' : '0';
      }
    };

    const emitHud = (force = false) => {
      const { mode: activeMode, level: activeLevel, onHudUpdate: pushHud } = propsRef.current;
      if (activeMode === 'target' && targetState) {
        const realCount = targetState.targets.filter((t) => isRealTargetKind(t.kind)).length;
        const kindsList = targetState.targets.map((t) => t.kind).join(',');
        updateContainerAttrs(targetState.score, {
          targets: targetState.targets.length,
          realTargets: realCount,
          targetKinds: kindsList,
        });
        pushHud({
          mode: 'target',
          level: activeLevel,
          score: targetState.score,
          passScore: targetState.passScore,
          timeRemaining: targetState.timeRemaining,
          totalTime: targetState.durationSec,
          streak: targetState.streak,
          bestStreak: targetState.bestStreak,
          hits: targetState.hits,
          misses: targetState.misses,
          avgReactionMs:
            targetState.hits > 0 ? Math.round(targetState.reactionSumMs / targetState.hits) : 0,
          progressLabel: 'GOAL',
          progressCurrent: targetState.score,
          progressTarget: targetState.passScore,
        });
      } else if (activeMode === 'maze' && mazeState) {
        updateContainerAttrs(mazeState.score, {
          mazeGate: mazeState.gatePhase,
          mazeCrashes: mazeState.crashes,
          mazeAlive: mazeState.alive,
        });
        pushHud({
          mode: 'maze',
          level: activeLevel,
          score: mazeState.score,
          passScore: mazeState.passScore,
          timeRemaining: mazeState.timeRemaining,
          totalTime: mazeState.totalTime,
          streak: mazeState.orbsCollected,
          bestStreak: mazeState.grid.orbs.length,
          hits: mazeState.orbsCollected,
          misses: mazeState.crashes,
          avgReactionMs: Math.round(mazeState.elapsedSec * 1000),
          progressLabel: 'ORBS',
          progressCurrent: mazeState.orbsCollected,
          progressTarget: mazeState.grid.orbs.length,
          crashes: mazeState.crashes,
        });
      } else if (activeMode === 'vector' && vectorState) {
        const requiredDir = vectorState.isReverse
          ? getOppositeDirection(vectorState.currentDir)
          : vectorState.currentDir;
        updateContainerAttrs(vectorState.score, {
          vectorDir: requiredDir,
          vectorReverse: vectorState.isReverse,
        });
        pushHud({
          mode: 'vector',
          level: activeLevel,
          score: vectorState.score,
          passScore: vectorState.passScore,
          timeRemaining: Math.max(0, (vectorState.promptWindowMs - vectorState.promptAgeMs) / 1000),
          totalTime: vectorState.promptWindowMs / 1000,
          streak: vectorState.streak,
          bestStreak: vectorState.bestStreak,
          hits: vectorState.hits,
          misses: vectorState.misses,
          avgReactionMs:
            vectorState.reactionCount > 0
              ? Math.round(vectorState.reactionSumMs / vectorState.reactionCount)
              : 0,
          progressLabel: 'ROUND',
          progressCurrent: Math.min(vectorState.promptIndex + 1, vectorState.totalPrompts),
          progressTarget: vectorState.totalPrompts,
          overdrive: vectorState.streak >= 5,
        });
      } else if ((activeMode === 'crossfire' || activeMode === 'apex') && arenaState) {
        updateContainerAttrs(arenaState.score, {
          targets: arenaState.targets.length,
          realTargets: arenaState.targets.filter((t) => isRealTargetKind(t.kind)).length,
          targetKinds: arenaState.targets.map((t) => t.kind).join(','),
        });
        pushHud(buildArenaHud(arenaState));
      } else if (activeMode === 'keystone' && keystoneState) {
        updateContainerAttrs(keystoneState.score);
        pushHud(buildKeystoneHud(keystoneState));
      } else if (force) {
        updateContainerAttrs(0);
      }
    };

    const findOpenSpot = (state: TargetRuntime, radius: number) => {
      const marginX = Math.max(76, radius + 36);
      const topSafe = Math.max(122, radius + 96);
      const bottomSafe = Math.max(88, radius + 54);
      const availW = Math.max(120, width - marginX * 2);
      const availH = Math.max(120, height - topSafe - bottomSafe);

      let chosenX = marginX + Math.random() * availW;
      let chosenY = topSafe + Math.random() * availH;

      for (let attempt = 0; attempt < 18; attempt++) {
        const cx = marginX + Math.random() * availW;
        const cy = topSafe + Math.random() * availH;
        const overlaps = state.targets.some((t) => {
          const dx = t.x - cx;
          const dy = t.y - cy;
          return Math.hypot(dx, dy) < (t.radius + radius) * 1.45;
        });
        if (!overlaps) {
          chosenX = cx;
          chosenY = cy;
          break;
        }
      }
      return { x: chosenX, y: chosenY };
    };

    const spawnTarget = (state: TargetRuntime, forcedKind?: TargetKind) => {
      const existingKinds = state.targets.map((t) => t.kind);
      const realCount = existingKinds.filter(isRealTargetKind).length;

      let kind: TargetKind =
        forcedKind ??
        selectTargetKind(
          {
            bonusChance: state.bonusChance,
            hazardChance: state.hazardChance,
            armoredChance: state.armoredChance,
            erraticChance: state.erraticChance,
            splitterChance: state.splitterChance,
            sniperChance: state.sniperChance,
            blinkerChance: state.blinkerChance,
            shrinkerChance: state.shrinkerChance,
          },
          existingKinds,
        );

      // Final safeguard: never let a bonus or hazard exist without a real target
      if ((kind === 'bonus' || kind === 'hazard') && realCount === 0) {
        kind = 'standard';
      }

      const baseRadius =
        kind === 'bonus'
          ? Math.max(24, Math.round(state.targetRadius * 0.84))
          : kind === 'sniper'
            ? Math.max(20, Math.round(state.targetRadius * 0.72))
            : kind === 'blinker'
              ? Math.max(24, Math.round(state.targetRadius * 0.92))
              : kind === 'splitter'
                ? Math.min(54, Math.round(state.targetRadius * 1.12))
                : kind === 'armored'
                  ? Math.min(52, Math.round(state.targetRadius * 1.06))
                  : state.targetRadius;

      const maxHp = kind === 'armored' ? 2 : 1;
      const lifetimeMs =
        kind === 'bonus'
          ? Math.round(state.targetLifetimeMs * 0.9)
          : kind === 'armored'
            ? Math.round(state.targetLifetimeMs * 1.32)
            : kind === 'shrinker'
              ? Math.round(state.targetLifetimeMs * 1.24)
              : kind === 'blinker'
                ? Math.round(state.targetLifetimeMs * 1.16)
                : kind === 'sniper'
                  ? Math.round(state.targetLifetimeMs * 0.95)
                  : kind === 'splitter'
                    ? Math.round(state.targetLifetimeMs * 1.15)
                    : state.targetLifetimeMs;

      const initialRadius =
        kind === 'shrinker'
          ? getTargetRadiusAtAge('shrinker', baseRadius, 0, lifetimeMs)
          : baseRadius;

      const spot = findOpenSpot(state, initialRadius);
      const angle = Math.random() * Math.PI * 2;
      let vx = 0;
      let vy = 0;

      if (kind === 'erratic') {
        const initSpeed = Math.max(96, state.movingSpeed * 1.15);
        const ev = computeErraticVelocity(initSpeed, 0, angle, angle);
        vx = ev.vx;
        vy = ev.vy;
      } else if (state.movingSpeed > 0 && kind !== 'hazard') {
        const speedMult = kind === 'bonus' ? 1.2 : kind === 'splitter' ? 0.72 : kind === 'sniper' ? 0.78 : 0.9;
        const speed = state.movingSpeed * speedMult;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed;
      }

      state.targets.push({
        id: state.nextId++,
        kind,
        x: spot.x,
        y: spot.y,
        vx,
        vy,
        radius: initialRadius,
        baseRadius,
        hp: maxHp,
        maxHp,
        spawnTimeMs: performance.now(),
        lifetimeMs,
        ageMs: 0,
        phase: Math.random() * Math.PI * 2,
        jukeTimer: 0.48 + Math.random() * 0.36,
        jukeAngle: angle,
        damping: 0,
        hasBlinked: false,
      });
      arcadeAudio.playTargetSpawn();
    };

    const spawnSplitChildren = (state: TargetRuntime, parent: TargetItem) => {
      const count = getTargetSplitCount(propsRef.current.level);
      const miniRadius = Math.max(20, Math.round(parent.radius * 0.56));
      const baseAngle = Math.random() * Math.PI * 2;
      const lifeMs = Math.max(1250, Math.round(state.targetLifetimeMs * 1.05));

      for (let i = 0; i < count; i++) {
        const ang = baseAngle + (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const scatterSpeed = 210 + Math.random() * 55;
        const startX = Math.max(76, Math.min(width - 76, parent.x + Math.cos(ang) * 14));
        const startY = Math.max(122, Math.min(height - 88, parent.y + Math.sin(ang) * 14));
        state.targets.push({
          id: state.nextId++,
          kind: 'mini',
          x: startX,
          y: startY,
          vx: Math.cos(ang) * scatterSpeed,
          vy: Math.sin(ang) * scatterSpeed,
          radius: miniRadius,
          baseRadius: miniRadius,
          hp: 1,
          maxHp: 1,
          spawnTimeMs: performance.now(),
          lifetimeMs: lifeMs,
          ageMs: 0,
          phase: Math.random() * Math.PI * 2,
          jukeTimer: 0,
          jukeAngle: ang,
          damping: 3.1,
          hasBlinked: false,
        });
      }
      arcadeAudio.playTargetSplit();
    };

    const initRun = () => {
      effects.clear();
      heldKeysRef.current.clear();
      runFinished = false;
      hudEmitTimer = 0;
      const { mode: activeMode, level: activeLevel } = propsRef.current;

      if (is2dAimMode(activeMode)) {
        pointer.x = width * 0.5;
        pointer.y = height * 0.5;
        pointer.inside = true;
        syncReticleDataset();
      }

      targetState = null;
      mazeState = null;
      vectorState = null;
      arenaState = null;
      keystoneState = null;

      if (activeMode === 'target') {
        const cfg = getTargetLevelConfig(activeLevel);
        targetState = {
          targets: [],
          nextId: 1,
          spawnAccumMs: cfg.spawnIntervalMs * 0.72,
          spawnIntervalMs: cfg.spawnIntervalMs,
          targetLifetimeMs: cfg.targetLifetimeMs,
          targetRadius: cfg.targetRadius,
          maxConcurrent: cfg.maxConcurrent,
          movingSpeed: cfg.movingSpeed,
          bonusChance: cfg.bonusChance,
          hazardChance: cfg.hazardChance,
          armoredChance: cfg.armoredChance,
          erraticChance: cfg.erraticChance,
          splitterChance: cfg.splitterChance,
          sniperChance: cfg.sniperChance,
          blinkerChance: cfg.blinkerChance,
          shrinkerChance: cfg.shrinkerChance,
          warpGhosts: [],
          reticleRecoil: 0,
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
        };
        spawnTarget(targetState, 'standard');
      } else if (activeMode === 'maze') {
        const cfg = getMazeLevelConfig(activeLevel);
        const seed = activeLevel * 7919 + Math.floor(Date.now() % 10000);
        const grid = generateShiftingMaze(activeLevel, seed);
        mazeState = {
          grid,
          px: grid.startCol + 0.5,
          py: grid.startRow + 0.5,
          vx: 0,
          vy: 0,
          facingAngle: 0,
          gatePhase: 'A',
          shiftTimer: cfg.shiftIntervalSec,
          telegraphPlayed: false,
          orbsCollected: 0,
          trail: [],
          scorchMarks: [],
          alive: true,
          respawnTimer: 0,
          spawnGraceSec: 0.75,
          crashes: 0,
          score: 0,
          elapsedSec: 0,
          timeRemaining: cfg.timeLimitSec,
          totalTime: cfg.timeLimitSec,
          shiftIntervalSec: cfg.shiftIntervalSec,
          telegraphSec: cfg.telegraphSec,
          passScore: cfg.passScore,
        };
      } else if (activeMode === 'vector') {
        const cfg = getVectorLevelConfig(activeLevel);
        vectorState = {
          currentDir: pickNextDirection(null, cfg.diagonalChance),
          isReverse: false,
          promptIndex: 0,
          totalPrompts: cfg.totalPrompts,
          promptAgeMs: 0,
          promptWindowMs: cfg.promptWindowMs,
          diagonalChance: cfg.diagonalChance,
          reverseChance: cfg.reverseChance,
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
      } else if (activeMode === 'crossfire' || activeMode === 'apex') {
        arenaState = createArenaModeState(activeMode, activeLevel, width, height);
      } else if (activeMode === 'keystone') {
        keystoneState = createKeystoneModeState(activeLevel);
      }
      emitHud(true);
    };

    initRunRef.current = initRun;

    const completeRun = (summary: RunSummary) => {
      if (runFinished) return;
      runFinished = true;
      heldKeysRef.current.clear();
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
      if (summary.passed) {
        arcadeAudio.playLevelClear();
      } else {
        arcadeAudio.playGameOver();
      }
      emitHud(true);
      propsRef.current.onRunComplete(summary);
    };

    const screenToWorld = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? width / rect.width : 1;
      const scaleY = rect.height > 0 ? height / rect.height : 1;
      return {
        x: Math.max(0, Math.min(width, (clientX - rect.left) * scaleX)),
        y: Math.max(0, Math.min(height, (clientY - rect.top) * scaleY)),
      };
    };

    const handleLockedMouseMove = (e: MouseEvent) => {
      const locked = document.pointerLockElement === canvas;
      syncLockEntry(locked);
      if (!isLockedAimActive()) return;
      const filtered = filterPointerLockDelta(
        e.movementX,
        e.movementY,
        performance.now() - lockedAtMs,
      );
      if (!filtered) return;
      const next = step2dVirtualPointer(
        pointer.x,
        pointer.y,
        filtered.dx,
        filtered.dy,
        width,
        height,
        propsRef.current.aimSensitivity,
      );
      pointer.x = next.x;
      pointer.y = next.y;
      pointer.inside = true;
      syncReticleDataset();
    };

    const handlePointerMove = (e: PointerEvent) => {
      syncLockEntry(document.pointerLockElement === canvas);
      if (isLockedAimActive()) {
        return;
      }
      const pos = screenToWorld(e.clientX, e.clientY);
      if (
        performance.now() < lockTransitionUntilMs &&
        ((e.clientX === 0 && e.clientY === 0) ||
          Math.hypot(pos.x - pointer.x, pos.y - pointer.y) > 80)
      ) {
        return;
      }
      pointer.x = pos.x;
      pointer.y = pos.y;
      pointer.inside = true;
      syncReticleDataset();
    };

    const handlePointerLeave = () => {
      if (document.pointerLockElement === canvas || performance.now() < lockTransitionUntilMs) {
        return;
      }
      pointer.inside = false;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const pos = screenToWorld(e.clientX, e.clientY);

      if (propsRef.current.phase !== 'playing') {
        pointer.x = pos.x;
        pointer.y = pos.y;
        pointer.inside = true;
        syncReticleDataset();
        return;
      }

      const activeMode = propsRef.current.mode;
      if (is2dAimMode(activeMode)) {
        if (document.pointerLockElement !== canvas) {
          pointer.x = pos.x;
          pointer.y = pos.y;
          pointer.inside = true;
          syncReticleDataset();
          if (e.pointerType !== 'touch') {
            lockTransitionUntilMs = performance.now() + 650;
            try {
              const maybePromise = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (maybePromise && typeof maybePromise.catch === 'function') {
                maybePromise.catch(() => {});
              }
            } catch {
              // Ignore pointer lock rejection in headless or restricted contexts
            }
          }
        }
      }

      const aimX = pointer.x;
      const aimY = pointer.y;

      if ((activeMode === 'crossfire' || activeMode === 'apex') && arenaState) {
        handleArenaPointerDown(arenaState, aimX, aimY, effects);
        emitHud(true);
        return;
      }

      if (activeMode !== 'target' || !targetState) {
        return;
      }
      targetState.reticleRecoil = 1;

      // Check topmost (newest) target hit
      let hitIndex = -1;
      let hitDist = Infinity;
      for (let i = targetState.targets.length - 1; i >= 0; i--) {
        const t = targetState.targets[i];
        const dist = Math.hypot(aimX - t.x, aimY - t.y);
        if (dist <= t.radius + 4) {
          hitIndex = i;
          hitDist = Math.min(dist, t.radius);
          break;
        }
      }

      if (hitIndex >= 0) {
        const hit = targetState.targets[hitIndex];

        if (hit.kind === 'hazard') {
          targetState.targets.splice(hitIndex, 1);
          targetState.score = Math.max(0, targetState.score - HAZARD_PENALTY);
          targetState.misses += 1;
          targetState.streak = 0;
          arcadeAudio.playHazardHit();
          effects.spawnRing(hit.x, hit.y, '#e8453c', hit.radius * 1.3);
          effects.spawnBurst(hit.x, hit.y, '#e8453c', 18, 90, 260);
          effects.spawnPopup(hit.x, hit.y - 10, `-${HAZARD_PENALTY}`, 'DECOY MINE', '#e8453c');
          effects.triggerHitstop(0.04);
          effects.addTrauma(0.36);
          effects.triggerFlash('#e8453c', 0.2);
          emitHud(true);
          return;
        }

        // First click on an armored target cracks its shield instead of destroying it
        if (hit.kind === 'armored' && hit.hp > 1) {
          hit.hp -= 1;
          hit.ageMs = Math.min(hit.ageMs, hit.lifetimeMs * 0.42);
          const pushAng = Math.atan2(hit.y - aimY, hit.x - aimX);
          hit.vx += Math.cos(pushAng) * 34;
          hit.vy += Math.sin(pushAng) * 34;
          targetState.score += ARMOR_CRACK_POINTS;
          targetState.hits += 1;
          arcadeAudio.playArmorCrack();
          effects.spawnRing(hit.x, hit.y, '#4da3ff', hit.radius * 1.18);
          effects.spawnBurst(hit.x, hit.y, '#4da3ff', 14, 80, 230);
          effects.spawnPopup(hit.x, hit.y - 10, `+${ARMOR_CRACK_POINTS}`, 'CRACKED! 1 LEFT', '#4da3ff');
          effects.addTrauma(0.14);
          emitHud(true);
          return;
        }

        targetState.targets.splice(hitIndex, 1);

        const reactionMs = Math.max(40, Math.round(hit.ageMs));
        const shrinkProgress = Math.min(1, hit.ageMs / Math.max(1, hit.lifetimeMs));
        const extraMult =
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
                      : hit.kind === 'splitter'
                        ? 0.9
                        : 1;
        const res = scoreTargetHit(
          hitDist,
          hit.radius,
          reactionMs,
          hit.lifetimeMs,
          targetState.streak,
          hit.kind === 'bonus',
          extraMult,
        );
        targetState.score += res.points;
        targetState.hits += 1;
        targetState.streak += 1;
        targetState.bestStreak = Math.max(targetState.bestStreak, targetState.streak);
        targetState.reactionSumMs += reactionMs;
        if (res.zone === 'BULLSEYE') {
          targetState.bullseyes += 1;
        }

        if (hit.kind === 'splitter') {
          spawnSplitChildren(targetState, hit);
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
                          : res.zone === 'INNER'
                            ? '#2ee59d'
                            : '#f3efe6';

        const subLabel =
          hit.kind === 'bonus'
            ? `BONUS · ${reactionMs}ms`
            : hit.kind === 'sniper'
              ? `SNIPER 1.55× · ${reactionMs}ms`
              : hit.kind === 'blinker'
                ? `PHASE HIT · ${reactionMs}ms`
                : hit.kind === 'shrinker'
                  ? `${shrinkProgress > 0.55 ? 'LATE SNIPE' : 'SHRINK'} · ${reactionMs}ms`
                  : hit.kind === 'splitter'
                    ? `SPLIT! · ${reactionMs}ms`
                    : hit.kind === 'armored'
                      ? `SHATTER · ${reactionMs}ms`
                      : hit.kind === 'erratic'
                        ? `ERRATIC · ${reactionMs}ms`
                        : `${res.zone} · ${reactionMs}ms`;

        arcadeAudio.playTargetHit(hit.kind === 'bonus' ? 'BULLSEYE' : res.zone, targetState.streak);
        effects.spawnRing(hit.x, hit.y, color, hit.radius * 1.2);
        effects.spawnBurst(
          hit.x,
          hit.y,
          color,
          hit.kind === 'bonus' || hit.kind === 'sniper' || hit.kind === 'splitter' || res.zone === 'BULLSEYE' ? 22 : 12,
          90,
          hit.kind === 'bonus' || hit.kind === 'sniper' || res.zone === 'BULLSEYE' ? 290 : 190,
        );
        effects.spawnPopup(hit.x, hit.y - 10, `+${res.points}`, subLabel, color);
        if (hit.kind === 'bonus' || hit.kind === 'sniper' || res.zone === 'BULLSEYE') {
          effects.triggerHitstop(0.032);
          effects.addTrauma(0.28);
          effects.triggerFlash(hit.kind === 'sniper' ? '#38bdf8' : '#f5b700', 0.12);
        } else {
          effects.addTrauma(0.12);
        }

        // Keep rhythm snappy if no real target remains on the board
        if (targetState.targets.filter((t) => isRealTargetKind(t.kind)).length === 0) {
          targetState.spawnAccumMs = Math.max(
            targetState.spawnAccumMs,
            targetState.spawnIntervalMs - 140,
          );
        }
        emitHud(true);
      } else {
        targetState.misses += 1;
        targetState.streak = 0;
        arcadeAudio.playMiss();
        effects.spawnRing(aimX, aimY, '#e8453c', 22);
        effects.spawnPopup(aimX, aimY - 6, 'MISS', '', '#e8453c');
        effects.addTrauma(0.16);
        emitHud(true);
      }
    };

    const TRACKED_KEYS = new Set([
      'w',
      'a',
      's',
      'd',
      'arrowup',
      'arrowdown',
      'arrowleft',
      'arrowright',
      ' ',
      'space',
      'shift',
      'e',
      'q',
      'f',
      'c',
      'g',
      'v',
    ]);

    const normalizeKey = (key: string): string => {
      if (key === ' ') return 'space';
      return key.toLowerCase();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const k = normalizeKey(e.key);
      if (TRACKED_KEYS.has(k)) {
        if (propsRef.current.phase === 'playing') {
          e.preventDefault();
        }
        const alreadyHeld = heldKeysRef.current.has(k);
        heldKeysRef.current.add(k);
        if (
          !alreadyHeld &&
          propsRef.current.phase === 'playing' &&
          propsRef.current.mode === 'apex' &&
          arenaState
        ) {
          triggerApexKeyAction(arenaState, k, effects);
          emitHud(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = normalizeKey(e.key);
      heldKeysRef.current.delete(k);
    };

    const clearInputs = () => {
      heldKeysRef.current.clear();
    };

    const handlePointerLockChange = () => {
      syncLockEntry(document.pointerLockElement === canvas);
      syncReticleDataset();
    };

    document.addEventListener('mousemove', handleLockedMouseMove);
    canvas.addEventListener('arcade-lock-pending', handleLockPending);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('fullscreenchange', resize);
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    // --- UPDATE FUNCTIONS ---

    const updateTargetMode = (simDt: number) => {
      if (!targetState || runFinished) return;
      const ms = simDt * 1000;
      targetState.elapsedSec += simDt;
      targetState.timeRemaining = Math.max(0, targetState.timeRemaining - simDt);
      targetState.reticleRecoil = Math.max(0, targetState.reticleRecoil - simDt * 6.5);

      for (let i = targetState.warpGhosts.length - 1; i >= 0; i--) {
        targetState.warpGhosts[i].lifeSec -= simDt;
        if (targetState.warpGhosts[i].lifeSec <= 0) targetState.warpGhosts.splice(i, 1);
      }

      const minX = 76;
      const maxX = Math.max(minX + 60, width - 76);
      const minY = 122;
      const maxY = Math.max(minY + 60, height - 88);

      // Drift, erratic steering, blinking, shrinking, damping, bounce, age & expire targets
      for (let i = targetState.targets.length - 1; i >= 0; i--) {
        const t = targetState.targets[i];
        t.ageMs += ms;

        if (t.kind === 'shrinker') {
          t.radius = getTargetRadiusAtAge('shrinker', t.baseRadius, t.ageMs, t.lifetimeMs);
        }

        if (t.kind === 'blinker' && !t.hasBlinked && t.ageMs >= t.lifetimeMs * 0.46) {
          t.hasBlinked = true;
          targetState.warpGhosts.push({
            x: t.x,
            y: t.y,
            lifeSec: 0.42,
            maxLifeSec: 0.42,
            radius: t.radius,
          });
          effects.spawnBurst(t.x, t.y, '#f472b6', 10, 50, 150);
          let nextSpot = findOpenSpot(targetState, t.radius);
          for (let tries = 0; tries < 6; tries++) {
            if (Math.hypot(nextSpot.x - t.x, nextSpot.y - t.y) >= 130) break;
            nextSpot = findOpenSpot(targetState, t.radius);
          }
          t.x = nextSpot.x;
          t.y = nextSpot.y;
          effects.spawnRing(t.x, t.y, '#f472b6', t.radius * 1.18);
        }

        if (t.kind === 'erratic') {
          t.jukeTimer -= simDt;
          if (t.jukeTimer <= 0) {
            t.jukeTimer = 0.44 + Math.random() * 0.4;
            // Sharp awkward turn between 65 and 160 degrees
            const turn = (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 1.65);
            t.jukeAngle += turn;
          }
          const ev = computeErraticVelocity(
            Math.max(96, targetState.movingSpeed * 1.2),
            t.ageMs / 1000,
            t.phase,
            t.jukeAngle,
          );
          t.vx = ev.vx;
          t.vy = ev.vy;
        } else if (t.damping > 0) {
          const factor = Math.max(0, 1 - t.damping * simDt);
          t.vx *= factor;
          t.vy *= factor;
        }

        if (t.vx !== 0 || t.vy !== 0) {
          t.x += t.vx * simDt;
          t.y += t.vy * simDt;
          if (t.x < minX) {
            t.x = minX;
            t.vx = Math.abs(t.vx);
            if (t.kind === 'erratic') t.jukeAngle = Math.atan2(Math.sin(t.jukeAngle), Math.abs(Math.cos(t.jukeAngle)));
          } else if (t.x > maxX) {
            t.x = maxX;
            t.vx = -Math.abs(t.vx);
            if (t.kind === 'erratic') t.jukeAngle = Math.atan2(Math.sin(t.jukeAngle), -Math.abs(Math.cos(t.jukeAngle)));
          }
          if (t.y < minY) {
            t.y = minY;
            t.vy = Math.abs(t.vy);
            if (t.kind === 'erratic') t.jukeAngle = Math.atan2(Math.abs(Math.sin(t.jukeAngle)), Math.cos(t.jukeAngle));
          } else if (t.y > maxY) {
            t.y = maxY;
            t.vy = -Math.abs(t.vy);
            if (t.kind === 'erratic') t.jukeAngle = Math.atan2(-Math.abs(Math.sin(t.jukeAngle)), Math.cos(t.jukeAngle));
          }
        }

        if (t.ageMs >= t.lifetimeMs) {
          targetState.targets.splice(i, 1);
          if (t.kind === 'hazard') {
            // Safely dodging a decoy mine carries no penalty
            effects.spawnRing(t.x, t.y, '#9aa3b5', t.radius * 0.65);
          } else if (t.kind === 'bonus') {
            // Missing an optional golden bonus star fades cleanly without hurting streak
            effects.spawnRing(t.x, t.y, '#f5b700', t.radius * 0.72);
          } else {
            targetState.misses += 1;
            targetState.streak = 0;
            arcadeAudio.playMiss();
            effects.spawnRing(t.x, t.y, '#e8453c', t.radius * 0.85);
            effects.spawnPopup(t.x, t.y, 'EXPIRED', '', '#e8453c');
          }
        }
      }

      // Spawn new targets — keep real targets populated, and let bonus spawn as a companion target
      targetState.spawnAccumMs += ms;
      const realCount = targetState.targets.filter((t) => isRealTargetKind(t.kind)).length;
      const hasBonus = targetState.targets.some((t) => t.kind === 'bonus');
      if (targetState.spawnAccumMs >= targetState.spawnIntervalMs && targetState.timeRemaining > 0.6) {
        if (realCount === 0) {
          targetState.spawnAccumMs = 0;
          spawnTarget(targetState, 'standard');
        } else if (realCount < targetState.maxConcurrent) {
          targetState.spawnAccumMs = 0;
          spawnTarget(targetState);
        } else if (!hasBonus) {
          targetState.spawnAccumMs = 0;
          if (Math.random() < targetState.bonusChance) {
            spawnTarget(targetState, 'bonus');
          }
        }
      }

      if (targetState.timeRemaining <= 0) {
        const totalAttempts = targetState.hits + targetState.misses;
        const acc = totalAttempts > 0 ? Math.round((targetState.hits / totalAttempts) * 100) : 0;
        const avgMs =
          targetState.hits > 0 ? Math.round(targetState.reactionSumMs / targetState.hits) : 0;
        const passed = didPassLevel(targetState.score, targetState.passScore);
        const best = Math.max(propsRef.current.bestScoreForMode, targetState.score);
        completeRun({
          mode: 'target',
          level: propsRef.current.level,
          passed,
          score: targetState.score,
          passScore: targetState.passScore,
          bestScore: best,
          isNewBest: targetState.score > propsRef.current.bestScoreForMode,
          accuracyPercent: acc,
          avgReactionMs: avgMs,
          clearTimeSec: targetState.durationSec,
          bullseyesOrOrbs: targetState.bullseyes,
          bestStreak: targetState.bestStreak,
          precisionMetric: acc,
          precisionLabel: 'ACCURACY',
        });
      }
    };

    const getMazeMetrics = (grid: MazeGrid) => {
      const topSafe = 152;
      const bottomSafe = 86;
      const sideSafe = 44;
      const availW = Math.max(200, width - sideSafe * 2);
      const availH = Math.max(200, height - topSafe - bottomSafe);
      const cellSize = Math.floor(Math.min(availW / grid.cols, availH / grid.rows));
      const boardW = cellSize * grid.cols;
      const boardH = cellSize * grid.rows;
      const originX = Math.floor((width - boardW) / 2);
      const originY = Math.floor(topSafe + (availH - boardH) / 2);
      return { cellSize, boardW, boardH, originX, originY };
    };

    const canCircleStandAt = (
      grid: MazeGrid,
      cx: number,
      cy: number,
      radius: number,
      gatePhase: 'A' | 'B',
    ): boolean => {
      const minC = Math.floor(cx - radius);
      const maxC = Math.floor(cx + radius);
      const minR = Math.floor(cy - radius);
      const maxR = Math.floor(cy + radius);
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          if (r < 0 || r >= grid.rows || c < 0 || c >= grid.cols) return false;
          if (isCellSolid(grid.cells[r][c], gatePhase)) {
            const closestX = Math.max(c, Math.min(cx, c + 1));
            const closestY = Math.max(r, Math.min(cy, r + 1));
            const dx = cx - closestX;
            const dy = cy - closestY;
            if (dx * dx + dy * dy < radius * radius) {
              return false;
            }
          }
        }
      }
      return true;
    };

    const triggerMazeCrash = (state: MazeRuntime) => {
      if (!state.alive) return;
      const metrics = getMazeMetrics(state.grid);
      const ix = metrics.originX + state.px * metrics.cellSize;
      const iy = metrics.originY + state.py * metrics.cellSize;

      state.alive = false;
      state.respawnTimer = 0.82;
      state.crashes += 1;
      state.vx = 0;
      state.vy = 0;
      state.trail = [];
      state.scorchMarks.push({ x: state.px, y: state.py });
      if (state.scorchMarks.length > 8) state.scorchMarks.shift();
      heldKeysRef.current.clear();

      arcadeAudio.playExplosion();
      effects.triggerHitstop(0.065);
      effects.addTrauma(0.68);
      effects.triggerFlash('#e8453c', 0.34);
      effects.spawnRing(ix, iy, '#f3efe6', metrics.cellSize * 0.9);
      effects.spawnRing(ix, iy, '#f5b700', metrics.cellSize * 1.45);
      effects.spawnRing(ix, iy, '#e8453c', metrics.cellSize * 1.9);
      effects.spawnBurst(ix, iy, '#f5b700', 18, 90, 290);
      effects.spawnBurst(ix, iy, '#e8453c', 22, 60, 240);
      effects.spawnBurst(ix, iy, '#f3efe6', 10, 120, 320);
      effects.spawnPopup(ix, iy - 14, 'CRASH!', 'RESTARTING...', '#e8453c');
      emitHud(true);
    };

    const resetMazeAttempt = (state: MazeRuntime) => {
      const metrics = getMazeMetrics(state.grid);
      state.px = state.grid.startCol + 0.5;
      state.py = state.grid.startRow + 0.5;
      state.vx = 0;
      state.vy = 0;
      state.facingAngle = 0;
      state.gatePhase = 'A';
      state.shiftTimer = state.shiftIntervalSec;
      state.telegraphPlayed = false;
      state.orbsCollected = 0;
      state.score = 0;
      state.elapsedSec = 0;
      state.timeRemaining = state.totalTime;
      state.trail = [];
      state.alive = true;
      state.spawnGraceSec = 0.75;
      for (const orb of state.grid.orbs) {
        orb.collected = false;
      }
      heldKeysRef.current.clear();
      const sx = metrics.originX + state.px * metrics.cellSize;
      const sy = metrics.originY + state.py * metrics.cellSize;
      effects.spawnRing(sx, sy, '#4da3ff', metrics.cellSize * 0.9);
      emitHud(true);
    };

    const updateMazeMode = (simDt: number) => {
      if (!mazeState || runFinished) return;

      // Explosion respawn beat before resetting the attempt from start bay
      if (!mazeState.alive) {
        mazeState.respawnTimer -= simDt;
        if (mazeState.respawnTimer <= 0) {
          resetMazeAttempt(mazeState);
        }
        return;
      }

      mazeState.elapsedSec += simDt;
      mazeState.timeRemaining = Math.max(0, mazeState.timeRemaining - simDt);
      mazeState.spawnGraceSec = Math.max(0, mazeState.spawnGraceSec - simDt);

      // Gate shifting cycle with telegraph warning
      mazeState.shiftTimer -= simDt;
      if (mazeState.shiftTimer <= mazeState.telegraphSec && !mazeState.telegraphPlayed) {
        mazeState.telegraphPlayed = true;
        arcadeAudio.playGateTelegraph();
      }
      if (mazeState.shiftTimer <= 0) {
        mazeState.gatePhase = mazeState.gatePhase === 'A' ? 'B' : 'A';
        mazeState.shiftTimer = mazeState.shiftIntervalSec;
        mazeState.telegraphPlayed = false;
        arcadeAudio.playGateShift();
        effects.addTrauma(0.14);
      }

      const playerRadius = 0.22;

      // If a gate closes directly onto the player, the ship explodes and resets
      if (
        mazeState.spawnGraceSec <= 0 &&
        !canCircleStandAt(mazeState.grid, mazeState.px, mazeState.py, playerRadius, mazeState.gatePhase)
      ) {
        triggerMazeCrash(mazeState);
        return;
      }

      // WASD / Arrow movement
      const keys = heldKeysRef.current;
      const up = keys.has('w') || keys.has('arrowup');
      const down = keys.has('s') || keys.has('arrowdown');
      const left = keys.has('a') || keys.has('arrowleft');
      const right = keys.has('d') || keys.has('arrowright');
      let ix = (right ? 1 : 0) - (left ? 1 : 0);
      let iy = (down ? 1 : 0) - (up ? 1 : 0);
      const len = Math.hypot(ix, iy);
      if (len > 0) {
        ix /= len;
        iy /= len;
        mazeState.facingAngle = Math.atan2(iy, ix);
      }

      const moveSpeed = 5.0; // tiles per second (responsive yet readable for wall dodging)
      const targetVx = ix * moveSpeed;
      const targetVy = iy * moveSpeed;
      const accel = 1 - Math.exp(-15 * simDt);
      mazeState.vx += (targetVx - mazeState.vx) * accel;
      mazeState.vy += (targetVy - mazeState.vy) * accel;

      const nextX = mazeState.px + mazeState.vx * simDt;
      const nextY = mazeState.py + mazeState.vy * simDt;

      if (!canCircleStandAt(mazeState.grid, nextX, nextY, playerRadius, mazeState.gatePhase)) {
        if (mazeState.spawnGraceSec <= 0) {
          mazeState.px = nextX;
          mazeState.py = nextY;
          triggerMazeCrash(mazeState);
          return;
        }
        // During brief spawn grace, hold safely inside starting bay
        mazeState.vx = 0;
        mazeState.vy = 0;
      } else {
        mazeState.px = nextX;
        mazeState.py = nextY;
      }

      // Update motion trail
      if (Math.hypot(mazeState.vx, mazeState.vy) > 0.6) {
        mazeState.trail.push({ x: mazeState.px, y: mazeState.py, alpha: 0.75 });
        if (mazeState.trail.length > 18) mazeState.trail.shift();
      }
      for (let i = mazeState.trail.length - 1; i >= 0; i--) {
        mazeState.trail[i].alpha -= simDt * 2.2;
        if (mazeState.trail[i].alpha <= 0) {
          mazeState.trail.splice(i, 1);
        }
      }

      const metrics = getMazeMetrics(mazeState.grid);

      // Collect orbs
      for (const orb of mazeState.grid.orbs) {
        if (orb.collected) continue;
        const dist = Math.hypot(mazeState.px - (orb.col + 0.5), mazeState.py - (orb.row + 0.5));
        if (dist < 0.52) {
          orb.collected = true;
          mazeState.orbsCollected += 1;
          mazeState.score += 220;
          arcadeAudio.playOrbPickup();
          const ox = metrics.originX + (orb.col + 0.5) * metrics.cellSize;
          const oy = metrics.originY + (orb.row + 0.5) * metrics.cellSize;
          effects.spawnBurst(ox, oy, '#f5b700', 14, 70, 200);
          effects.spawnPopup(ox, oy - 8, '+220', 'DATA ORB', '#f5b700');
          emitHud(true);
        }
      }

      // Goal reached
      const goalDist = Math.hypot(
        mazeState.px - (mazeState.grid.goalCol + 0.5),
        mazeState.py - (mazeState.grid.goalRow + 0.5),
      );
      if (goalDist < 0.5) {
        const finalScore = scoreMazeClear(
          mazeState.timeRemaining,
          mazeState.totalTime,
          mazeState.orbsCollected,
          propsRef.current.level,
          mazeState.crashes,
        );
        mazeState.score = finalScore;
        const gx = metrics.originX + (mazeState.grid.goalCol + 0.5) * metrics.cellSize;
        const gy = metrics.originY + (mazeState.grid.goalRow + 0.5) * metrics.cellSize;
        effects.spawnBurst(gx, gy, '#2ee59d', 28, 90, 280);
        if (mazeState.crashes === 0) {
          effects.spawnPopup(gx, gy - 14, '+350', 'CLEAN RUN', '#f5b700');
        }
        const passed = didPassLevel(finalScore, mazeState.passScore);
        const clearSec = Number(mazeState.elapsedSec.toFixed(1));
        completeRun({
          mode: 'maze',
          level: propsRef.current.level,
          passed,
          score: finalScore,
          passScore: mazeState.passScore,
          bestScore: Math.max(propsRef.current.bestScoreForMode, finalScore),
          isNewBest: finalScore > propsRef.current.bestScoreForMode,
          accuracyPercent: Math.round(
            (mazeState.orbsCollected / Math.max(1, mazeState.grid.orbs.length)) * 100,
          ),
          avgReactionMs: Math.round(mazeState.elapsedSec * 1000),
          clearTimeSec: clearSec,
          bullseyesOrOrbs: mazeState.orbsCollected,
          bestStreak: mazeState.grid.orbs.length,
          precisionMetric: Math.max(1, Math.round(mazeState.elapsedSec)),
          precisionLabel: 'CLEAR SEC',
        });
        return;
      }

      // Time expired
      if (mazeState.timeRemaining <= 0) {
        completeRun({
          mode: 'maze',
          level: propsRef.current.level,
          passed: false,
          score: mazeState.score,
          passScore: mazeState.passScore,
          bestScore: Math.max(propsRef.current.bestScoreForMode, mazeState.score),
          isNewBest: mazeState.score > propsRef.current.bestScoreForMode,
          accuracyPercent: Math.round(
            (mazeState.orbsCollected / Math.max(1, mazeState.grid.orbs.length)) * 100,
          ),
          avgReactionMs: Math.round(mazeState.totalTime * 1000),
          clearTimeSec: mazeState.totalTime,
          bullseyesOrOrbs: mazeState.orbsCollected,
          bestStreak: mazeState.grid.orbs.length,
          precisionMetric: Math.round(mazeState.totalTime),
          precisionLabel: 'TIME OUT',
        });
      }
    };

    const advanceVectorPrompt = (state: VectorRuntime) => {
      state.promptIndex += 1;
      if (state.promptIndex >= state.totalPrompts) {
        const total = state.hits + state.misses;
        const acc = total > 0 ? Math.round((state.hits / total) * 100) : 0;
        const avgMs =
          state.reactionCount > 0 ? Math.round(state.reactionSumMs / state.reactionCount) : 0;
        const passed = didPassLevel(state.score, state.passScore);
        completeRun({
          mode: 'vector',
          level: propsRef.current.level,
          passed,
          score: state.score,
          passScore: state.passScore,
          bestScore: Math.max(propsRef.current.bestScoreForMode, state.score),
          isNewBest: state.score > propsRef.current.bestScoreForMode,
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
      state.currentDir = pickNextDirection(state.currentDir, state.diagonalChance);
      state.isReverse = state.reverseChance > 0 && Math.random() < state.reverseChance;
      state.promptAgeMs = 0;
      state.cooldownSec = 0.14;
      state.waitingRelease = heldKeysRef.current.size > 0;
      emitHud(true);
    };

    const updateVectorMode = (simDt: number) => {
      if (!vectorState || runFinished) return;
      vectorState.elapsedSec += simDt;
      vectorState.wrongFlashSec = Math.max(0, vectorState.wrongFlashSec - simDt);
      vectorState.matchFlashSec = Math.max(0, vectorState.matchFlashSec - simDt);

      if (vectorState.cooldownSec > 0) {
        vectorState.cooldownSec = Math.max(0, vectorState.cooldownSec - simDt);
        return;
      }

      if (vectorState.waitingRelease) {
        if (heldKeysRef.current.size === 0) {
          vectorState.waitingRelease = false;
        }
      }

      vectorState.promptAgeMs += simDt * 1000;
      const cx = width * 0.5;
      const cy = height * 0.44;
      const requiredDir = vectorState.isReverse
        ? getOppositeDirection(vectorState.currentDir)
        : vectorState.currentDir;
      const requiredMeta = DIRECTION_META[requiredDir];

      if (!vectorState.waitingRelease) {
        const evaluation = evaluateVectorInput(requiredDir, heldKeysRef.current);
        if (evaluation === 'MATCH') {
          const reactionMs = Math.max(45, Math.round(vectorState.promptAgeMs));
          const pts = scoreVectorInput(
            reactionMs,
            vectorState.promptWindowMs,
            requiredMeta.isDiagonal,
            vectorState.streak,
            vectorState.isReverse,
          );
          vectorState.score += pts;
          vectorState.hits += 1;
          vectorState.streak += 1;
          vectorState.bestStreak = Math.max(vectorState.bestStreak, vectorState.streak);
          vectorState.reactionSumMs += reactionMs;
          vectorState.reactionCount += 1;
          vectorState.lastReactionMs = reactionMs;
          vectorState.matchFlashSec = 0.24;

          arcadeAudio.playVectorLock(requiredMeta.isDiagonal || vectorState.isReverse, vectorState.streak);
          const overdrive = vectorState.streak >= 5;
          const accent = overdrive || requiredMeta.isDiagonal ? '#f5b700' : '#2ee59d';
          effects.spawnRing(cx, cy, accent, overdrive ? 142 : 120);
          effects.spawnBurst(
            cx + requiredMeta.dx * 72,
            cy + requiredMeta.dy * 72,
            accent,
            overdrive ? 24 : requiredMeta.isDiagonal ? 20 : 14,
            90,
            overdrive ? 290 : 250,
          );
          effects.spawnPopup(
            cx,
            cy - 115,
            `+${pts}`,
            overdrive
              ? `OVERDRIVE · ${reactionMs}ms`
              : `${requiredMeta.label} · ${reactionMs}ms`,
            accent,
          );
          effects.triggerHitstop(0.028);
          effects.addTrauma(0.18);
          advanceVectorPrompt(vectorState);
          return;
        }

        if (evaluation === 'WRONG') {
          vectorState.misses += 1;
          vectorState.streak = 0;
          vectorState.wrongFlashSec = 0.3;
          arcadeAudio.playMiss();
          effects.addTrauma(0.24);
          effects.spawnPopup(cx, cy - 115, 'WRONG KEY', requiredMeta.label, '#e8453c');
          vectorState.waitingRelease = true;
          emitHud(true);
        }
      }

      if (vectorState.promptAgeMs >= vectorState.promptWindowMs) {
        vectorState.misses += 1;
        vectorState.streak = 0;
        vectorState.wrongFlashSec = 0.28;
        arcadeAudio.playMiss();
        effects.addTrauma(0.18);
        effects.spawnPopup(cx, cy - 115, 'TOO SLOW', requiredMeta.label, '#e8453c');
        advanceVectorPrompt(vectorState);
      }
    };

    // --- RENDER HELPERS ---

    const renderArcadeGrid = (time: number) => {
      ctx.fillStyle = '#101319';
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural CRT grid
      const gridStep = 48;
      ctx.strokeStyle = 'rgba(243, 239, 230, 0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = (gridStep / 2) % gridStep; x < width; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = (gridStep / 2) % gridStep; y < height; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Subtle corner framing ticks (industrial cabinet glass feel)
      ctx.strokeStyle = 'rgba(245, 183, 0, 0.14)';
      ctx.lineWidth = 2;
      const m = 18;
      const tick = 16;
      const corners = [
        [m, m, 1, 1],
        [width - m, m, -1, 1],
        [m, height - m, 1, -1],
        [width - m, height - m, -1, -1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * tick);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * tick, cy);
        ctx.stroke();
      }

      // Faint horizon pulse line on title screen
      if (propsRef.current.phase === 'title') {
        const yPulse = (time * 36) % height;
        ctx.fillStyle = 'rgba(46, 229, 157, 0.025)';
        ctx.fillRect(0, yPulse, width, 2);
      }
    };

    const renderTitleBackdrop = (time: number) => {
      const pxOffset = pointer.inside ? ((pointer.x / width) - 0.5) * 18 : 0;
      const pyOffset = pointer.inside ? ((pointer.y / height) - 0.5) * 12 : 0;

      // Subtle drifting preview targets in calm right & lower margins
      for (const item of ambientTargets) {
        const x = item.xFrac * width + Math.sin(time * item.speed + item.phase) * 14 - pxOffset;
        const y = item.yFrac * height + Math.cos(time * item.speed * 0.8 + item.phase) * 10 - pyOffset;
        const pulse = 0.88 + Math.sin(time * 2.2 + item.phase) * 0.12;
        const r = item.r * pulse;

        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = '#f3efe6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#e8453c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#f5b700';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Decorative subtle 8-direction vector compass on far right
      const rx = width * 0.82 - pxOffset * 0.6;
      const ry = height * 0.45 - pyOffset * 0.6;
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.strokeStyle = '#4da3ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rx, ry, 118, 0, Math.PI * 2);
      ctx.stroke();
      for (const dir of ALL_DIRECTIONS) {
        const a = DIRECTION_META[dir].angleRad;
        ctx.beginPath();
        ctx.moveTo(rx + Math.cos(a) * 100, ry + Math.sin(a) * 100);
        ctx.lineTo(rx + Math.cos(a) * 124, ry + Math.sin(a) * 124);
        ctx.stroke();
      }
      ctx.restore();
    };

    const renderTargetMode = () => {
      if (!targetState) return;

      // Fading teleport warp ghost rings left behind by blinker targets
      for (const wg of targetState.warpGhosts) {
        const ratio = Math.max(0, wg.lifeSec / wg.maxLifeSec);
        ctx.save();
        ctx.strokeStyle = '#f472b6';
        ctx.globalAlpha = ratio * 0.72;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(wg.x, wg.y, wg.radius * (1.35 - ratio * 0.35), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Grounded shadow pass + shared high-craft vector target sprites
      for (const t of targetState.targets) {
        ctx.save();
        ctx.fillStyle = 'rgba(6, 8, 12, 0.5)';
        ctx.beginPath();
        ctx.arc(t.x, t.y + 4, t.radius + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawTargetSprite(ctx, t, true);
      }

      // Precision retro reticle with firing recoil kick & hover lock-on tint
      if (pointer.inside && propsRef.current.phase === 'playing') {
        const x = pointer.x;
        const y = pointer.y;
        const hoveredHazard = targetState.targets.some(
          (t) => t.kind === 'hazard' && Math.hypot(x - t.x, y - t.y) <= t.radius + 4,
        );
        const hoveredValid = !hoveredHazard && targetState.targets.some(
          (t) => t.kind !== 'hazard' && Math.hypot(x - t.x, y - t.y) <= t.radius + 4,
        );
        const retR = 13 + targetState.reticleRecoil * 7;
        const ringColor = hoveredHazard ? '#e8453c' : hoveredValid ? '#2ee59d' : '#f3efe6';

        ctx.save();
        ctx.strokeStyle = '#0c0f15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, retR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = ringColor;
        ctx.lineWidth = hoveredValid || hoveredHazard ? 2.4 : 1.8;
        ctx.beginPath();
        ctx.arc(x, y, retR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = hoveredHazard ? '#e8453c' : hoveredValid ? '#2ee59d' : '#f5b700';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - (retR + 7), y);
        ctx.lineTo(x - Math.max(6, retR - 5), y);
        ctx.moveTo(x + Math.max(6, retR - 5), y);
        ctx.lineTo(x + (retR + 7), y);
        ctx.moveTo(x, y - (retR + 7));
        ctx.lineTo(x, y - Math.max(6, retR - 5));
        ctx.moveTo(x, y + Math.max(6, retR - 5));
        ctx.lineTo(x, y + (retR + 7));
        ctx.stroke();

        ctx.fillStyle = hoveredValid ? '#f5b700' : '#e8453c';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const sens = clampFpsSensitivity(propsRef.current.aimSensitivity);
      const needsLockPrompt =
        Math.abs(sens - 1) >= 1e-4 && document.pointerLockElement !== canvas;

      if (propsRef.current.level === 1 && targetState.hits === 0 && targetState.elapsedSec < 5) {
        ctx.save();
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#9aa3b5';
        ctx.fillText(
          needsLockPrompt
            ? `CLICK ARENA TO ENGAGE ${sens.toFixed(2)}× SENSITIVITY LOCK`
            : 'CLICK NEAR THE GOLD BULLSEYE FASTER FOR HIGHER MULTIPLIERS',
          width * 0.5,
          height - 26,
        );
        ctx.restore();
      } else if (propsRef.current.level >= 2) {
        const parts = ['BLUE: 2×', 'CYAN: 1.55×'];
        if (propsRef.current.level >= 3) parts.push('VIOLET: ZIGZAG', 'PINK: BLINK', 'RED X: AVOID');
        if (propsRef.current.level >= 4) parts.push('ORANGE: SHRINK', 'TEAL: SPLIT');
        parts.push('GOLD STAR: 1.8×');
        if (needsLockPrompt) parts.push(`CLICK TO LOCK ${sens.toFixed(2)}× AIM`);
        ctx.save();
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#9aa3b5';
        ctx.fillText(parts.join('  ·  '), width * 0.5, height - 22);
        ctx.restore();
      } else if (needsLockPrompt) {
        ctx.save();
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#9aa3b5';
        ctx.fillText(
          `CLICK ARENA TO ENGAGE ${sens.toFixed(2)}× SENSITIVITY LOCK`,
          width * 0.5,
          height - 22,
        );
        ctx.restore();
      }
    };

    const drawKeycap = (
      x: number,
      y: number,
      size: number,
      label: string,
      state: 'idle' | 'active' | 'hint' | 'wrong',
    ) => {
      const fill =
        state === 'active'
          ? '#2ee59d'
          : state === 'wrong'
            ? '#e8453c'
            : state === 'hint'
              ? '#2a2414'
              : '#181c25';
      const border =
        state === 'active'
          ? '#a7f9d7'
          : state === 'wrong'
            ? '#ff938c'
            : state === 'hint'
              ? '#f5b700'
              : '#363f54';
      const textCol =
        state === 'active' || state === 'wrong'
          ? '#101319'
          : state === 'hint'
            ? '#f5b700'
            : '#f3efe6';

      ctx.save();
      const pressOffset = state === 'active' ? 2 : 0;
      // Shadow base
      ctx.fillStyle = '#080a0f';
      ctx.beginPath();
      ctx.roundRect(x, y + 4, size, size, 7);
      ctx.fill();

      // Key top
      ctx.fillStyle = fill;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y + pressOffset, size, size, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textCol;
      ctx.font = `700 ${Math.round(size * 0.44)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + size / 2, y + pressOffset + size / 2 + 1);
      ctx.restore();
    };

    const renderMazeMode = (time: number) => {
      if (!mazeState) return;
      const { grid } = mazeState;
      const { cellSize, boardW, boardH, originX, originY } = getMazeMetrics(grid);
      const isTelegraphing = mazeState.shiftTimer <= mazeState.telegraphSec;
      const blink = isTelegraphing ? Math.sin(time * 24) > 0 : false;

      // Board bezel plate
      ctx.save();
      ctx.fillStyle = '#0c0f15';
      ctx.strokeStyle = isTelegraphing ? '#f5b700' : '#2e3546';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(originX - 8, originY - 8, boardW + 16, boardH + 16, 10);
      ctx.fill();
      ctx.stroke();

      // Shift countdown strip centered directly above the maze frame
      const barW = Math.min(240, boardW * 0.55);
      const barX = originX + (boardW - barW) / 2;
      const barY = originY - 26;
      const shiftRatio = Math.max(0, Math.min(1, mazeState.shiftTimer / mazeState.shiftIntervalSec));
      ctx.fillStyle = '#181c25';
      ctx.fillRect(barX, barY, barW, 8);
      ctx.fillStyle = isTelegraphing ? '#e8453c' : mazeState.gatePhase === 'A' ? '#f5b700' : '#4da3ff';
      ctx.fillRect(barX, barY, barW * shiftRatio, 8);

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isTelegraphing ? '#f5b700' : '#9aa3b5';
      const shiftLabel = isTelegraphing
        ? `GATES SHIFTING IN ${mazeState.shiftTimer.toFixed(1)}s`
        : `PHASE ${mazeState.gatePhase} LOCKED · SHIFT ${mazeState.shiftTimer.toFixed(1)}s`;
      ctx.fillText(shiftLabel, originX + boardW / 2, barY - 6);

      // Draw cells
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const x = originX + c * cellSize;
          const y = originY + r * cellSize;
          const kind = grid.cells[r][c];

          if (kind === 'wall') {
            ctx.fillStyle = '#232938';
            ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);
            ctx.fillStyle = '#323a4f';
            ctx.fillRect(x + 2, y + 2, cellSize - 4, 4);
          } else {
            // Walkable floor tile
            ctx.fillStyle = (r + c) % 2 === 0 ? '#141822' : '#161b26';
            ctx.fillRect(x, y, cellSize, cellSize);

            if (kind === 'start') {
              ctx.strokeStyle = 'rgba(77, 163, 255, 0.45)';
              ctx.lineWidth = 2;
              ctx.strokeRect(x + 4, y + 4, cellSize - 8, cellSize - 8);
            } else if (kind === 'goal') {
              const pulse = 0.78 + Math.sin(time * 5.5) * 0.22;
              ctx.fillStyle = 'rgba(46, 229, 157, 0.18)';
              ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
              ctx.strokeStyle = '#2ee59d';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.34 * pulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = '#2ee59d';
              ctx.beginPath();
              ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.14, 0, Math.PI * 2);
              ctx.fill();
            } else if (kind === 'gateA' || kind === 'gateB') {
              const solid = isCellSolid(kind, mazeState.gatePhase);
              const gateColor = kind === 'gateA' ? '#f5b700' : '#4da3ff';
              if (solid) {
                ctx.fillStyle = blink ? '#f3efe6' : gateColor;
                ctx.globalAlpha = blink ? 0.82 : 0.88;
                ctx.fillRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
                ctx.globalAlpha = 1;
                // Inner industrial stripe
                ctx.strokeStyle = '#101319';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.moveTo(x + 6, y + cellSize / 2);
                ctx.lineTo(x + cellSize - 6, y + cellSize / 2);
                ctx.stroke();
              } else {
                // Open gate emitter slots (shows where gate will close next)
                ctx.strokeStyle = gateColor;
                ctx.globalAlpha = blink ? 0.9 : 0.35;
                ctx.lineWidth = blink ? 2.5 : 1.5;
                ctx.setLineDash([4, 4]);
                ctx.strokeRect(x + 5, y + 5, cellSize - 10, cellSize - 10);
                ctx.setLineDash([]);
                ctx.globalAlpha = 1;
              }
            }
          }
        }
      }

      // Collectible Data Orbs
      for (const orb of grid.orbs) {
        if (orb.collected) continue;
        const ox = originX + (orb.col + 0.5) * cellSize;
        const oy = originY + (orb.row + 0.5) * cellSize + Math.sin(time * 4 + orb.id) * 2.5;
        const r = cellSize * 0.2;
        ctx.fillStyle = '#f5b700';
        ctx.strokeStyle = '#0c0f15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox, oy - r);
        ctx.lineTo(ox + r, oy);
        ctx.lineTo(ox, oy + r);
        ctx.lineTo(ox - r, oy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Scorch marks where the plane previously exploded
      for (const s of mazeState.scorchMarks) {
        const sx = originX + s.x * cellSize;
        const sy = originY + s.y * cellSize;
        ctx.save();
        ctx.fillStyle = 'rgba(232, 69, 60, 0.22)';
        ctx.beginPath();
        ctx.arc(sx, sy, cellSize * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(232, 69, 60, 0.55)';
        ctx.lineWidth = 1.5;
        const cr = cellSize * 0.14;
        ctx.beginPath();
        ctx.moveTo(sx - cr, sy - cr);
        ctx.lineTo(sx + cr, sy + cr);
        ctx.moveTo(sx + cr, sy - cr);
        ctx.lineTo(sx - cr, sy + cr);
        ctx.stroke();
        ctx.restore();
      }

      // Motion stardust trail
      for (const tr of mazeState.trail) {
        ctx.fillStyle = `rgba(245, 183, 0, ${Math.max(0, tr.alpha * 0.45)})`;
        ctx.beginPath();
        ctx.arc(
          originX + tr.x * cellSize,
          originY + tr.y * cellSize,
          cellSize * 0.11,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Player Santa's sleigh (hidden briefly while exploding/respawning)
      if (mazeState.alive) {
        const px = originX + mazeState.px * cellSize;
        const py = originY + mazeState.py * cellSize;
        const speedRatio = Math.min(1, Math.hypot(mazeState.vx, mazeState.vy) / 5.0);

        if (mazeState.spawnGraceSec > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(77, 163, 255, 0.72)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(px, py, cellSize * 0.42, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(px, py);
        drawSantaSleigh(ctx, {
          radius: cellSize * 0.34,
          facingAngle: mazeState.facingAngle,
          speedRatio,
          time: performance.now() / 1000,
        });
        ctx.restore();
      }

      // Compact live WASD tactile readout in bottom-left safe area
      const keys = heldKeysRef.current;
      const ks = 32;
      const gap = 5;
      const baseX = 24;
      const baseY = height - ks - 20;
      drawKeycap(baseX + ks + gap, baseY - ks - gap, ks, 'W', keys.has('w') || keys.has('arrowup') ? 'active' : 'idle');
      drawKeycap(baseX, baseY, ks, 'A', keys.has('a') || keys.has('arrowleft') ? 'active' : 'idle');
      drawKeycap(baseX + ks + gap, baseY, ks, 'S', keys.has('s') || keys.has('arrowdown') ? 'active' : 'idle');
      drawKeycap(baseX + (ks + gap) * 2, baseY, ks, 'D', keys.has('d') || keys.has('arrowright') ? 'active' : 'idle');

      // Subtle Legend bottom-right
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9aa3b5';
      ctx.fillText(
        'AVOID WALLS & CLOSED GATES (EXPLOSION RESETS) · +350 CLEAN RUN',
        width - 24,
        height - 24,
      );
      ctx.restore();
    };

    const renderVectorMode = () => {
      if (!vectorState) return;
      const cx = width * 0.5;
      const cy = Math.min(height * 0.43, height - 230);
      const dialRadius = Math.max(96, Math.min(148, Math.min(width, height) * 0.18));
      const shownMeta = DIRECTION_META[vectorState.currentDir];
      const requiredDir = vectorState.isReverse
        ? getOppositeDirection(vectorState.currentDir)
        : vectorState.currentDir;
      const requiredMeta = DIRECTION_META[requiredDir];
      const overdrive = vectorState.streak >= 5;
      const remainRatio = Math.max(0, 1 - vectorState.promptAgeMs / vectorState.promptWindowMs);

      ctx.save();

      // Outer CRT Radar housing
      ctx.fillStyle = vectorState.isReverse ? '#211419' : '#141822';
      ctx.strokeStyle =
        vectorState.wrongFlashSec > 0 || vectorState.isReverse
          ? '#e8453c'
          : vectorState.matchFlashSec > 0
            ? '#2ee59d'
            : overdrive
              ? '#f5b700'
              : '#2e3546';
      ctx.lineWidth = overdrive || vectorState.isReverse ? 5 : 4;
      ctx.beginPath();
      ctx.arc(cx, cy, dialRadius + 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Depleting radial timer ring
      const timerColor =
        remainRatio > 0.45 ? '#2ee59d' : remainRatio > 0.22 ? '#f5b700' : '#e8453c';
      ctx.strokeStyle = timerColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        dialRadius + 8,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * remainRatio,
      );
      ctx.stroke();

      // 8 compass tick markers around the dial
      for (const dir of ALL_DIRECTIONS) {
        const dm = DIRECTION_META[dir];
        const isCurrent = dir === vectorState.currentDir;
        const inner = dialRadius - (isCurrent ? 18 : 11);
        const outer = dialRadius - 2;
        ctx.strokeStyle = isCurrent
          ? vectorState.isReverse
            ? '#e8453c'
            : dm.isDiagonal
              ? '#f5b700'
              : '#2ee59d'
          : 'rgba(154, 163, 181, 0.35)';
        ctx.lineWidth = isCurrent ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(dm.angleRad) * inner, cy + Math.sin(dm.angleRad) * inner);
        ctx.lineTo(cx + Math.cos(dm.angleRad) * outer, cy + Math.sin(dm.angleRad) * outer);
        ctx.stroke();
      }

      // Giant crisp directional vector arrow in the center
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(shownMeta.angleRad);
      const arrowLen = dialRadius * 0.62;
      const arrowColor =
        vectorState.wrongFlashSec > 0 || vectorState.isReverse
          ? '#e8453c'
          : shownMeta.isDiagonal
            ? '#f5b700'
            : '#f3efe6';

      ctx.fillStyle = arrowColor;
      ctx.strokeStyle = '#0c0f15';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(arrowLen, 0);
      ctx.lineTo(arrowLen * 0.16, -arrowLen * 0.56);
      ctx.lineTo(arrowLen * 0.16, -arrowLen * 0.22);
      ctx.lineTo(-arrowLen * 0.72, -arrowLen * 0.22);
      ctx.lineTo(-arrowLen * 0.72, arrowLen * 0.22);
      ctx.lineTo(arrowLen * 0.16, arrowLen * 0.22);
      ctx.lineTo(arrowLen * 0.16, arrowLen * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Direction & chord prompt label below dial
      const labelY = cy + dialRadius + 46;
      ctx.textAlign = 'center';
      ctx.font = '700 20px "Chakra Petch", sans-serif';
      ctx.fillStyle = vectorState.isReverse
        ? '#ff938c'
        : shownMeta.isDiagonal
          ? '#f5b700'
          : '#f3efe6';
      const showChordCoach = propsRef.current.level <= 2;
      const labelText = vectorState.isReverse
        ? `REVERSE · PRESS OPPOSITE (${requiredMeta.dir})`
        : showChordCoach
          ? `${shownMeta.dir} · PRESS ${shownMeta.label}`
          : overdrive
            ? `OVERDRIVE 1.25× · ${shownMeta.dir}`
            : `VECTOR ${shownMeta.dir}`;
      ctx.fillText(labelText, cx, labelY);

      // Interactive Tactile WASD Keycap Trainer centered below label
      const keys = heldKeysRef.current;
      const ks = 52;
      const gap = 8;
      const clusterW = ks * 3 + gap * 2;
      const startX = cx - clusterW / 2;
      const row2Y = labelY + 86;
      const row1Y = row2Y - ks - gap;

      const keyState = (k: 'w' | 'a' | 's' | 'd', arrowKey: string): 'idle' | 'active' | 'hint' | 'wrong' => {
        const pressed = keys.has(k) || keys.has(arrowKey);
        const isRequired = requiredMeta.keys.includes(k);
        if (pressed && !isRequired) return 'wrong';
        if (pressed && isRequired) return 'active';
        if (showChordCoach && isRequired) return 'hint';
        return 'idle';
      };

      drawKeycap(startX + ks + gap, row1Y, ks, 'W', keyState('w', 'arrowup'));
      drawKeycap(startX, row2Y, ks, 'A', keyState('a', 'arrowleft'));
      drawKeycap(startX + ks + gap, row2Y, ks, 'S', keyState('s', 'arrowdown'));
      drawKeycap(startX + (ks + gap) * 2, row2Y, ks, 'D', keyState('d', 'arrowright'));

      // Round counter + last reaction readout
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#9aa3b5';
      const roundText = `PROMPT ${Math.min(vectorState.promptIndex + 1, vectorState.totalPrompts)} / ${vectorState.totalPrompts}`;
      const reactText =
        vectorState.lastReactionMs > 0 ? ` · LAST ${vectorState.lastReactionMs}ms` : '';
      ctx.fillText(`${roundText}${reactText}`, cx, row2Y + ks + 26);

      ctx.restore();
    };

    // --- MAIN 60FPS SIMULATION LOOP ---

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      ambientTime += dt;

      const { phase: activePhase, mode: activeMode } = propsRef.current;

      if (activePhase === 'playing') {
        effects.update(dt);
        const simDt = effects.hitstop > 0 ? 0 : dt;
        if (simDt > 0) {
          if (activeMode === 'target') updateTargetMode(simDt);
          else if (activeMode === 'maze') updateMazeMode(simDt);
          else if (activeMode === 'vector') updateVectorMode(simDt);
          else if ((activeMode === 'crossfire' || activeMode === 'apex') && arenaState) {
            updateArenaMode(
              arenaState,
              simDt,
              width,
              height,
              heldKeysRef.current,
              effects,
              (res) =>
                completeRun({
                  ...res,
                  bestScore: Math.max(propsRef.current.bestScoreForMode, res.score),
                  isNewBest: res.score > propsRef.current.bestScoreForMode,
                }),
            );
          } else if (activeMode === 'keystone' && keystoneState) {
            updateKeystoneMode(
              keystoneState,
              simDt,
              heldKeysRef.current,
              effects,
              width,
              height,
              (res) =>
                completeRun({
                  ...res,
                  bestScore: Math.max(propsRef.current.bestScoreForMode, res.score),
                  isNewBest: res.score > propsRef.current.bestScoreForMode,
                }),
            );
          }
        }

        hudEmitTimer += dt;
        if (hudEmitTimer >= 0.085) {
          hudEmitTimer = 0;
          emitHud();
        }
      }

      // Render pass
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const shake = activePhase === 'playing' ? effects.getShakeOffset() : { x: 0, y: 0 };
      ctx.translate(shake.x, shake.y);

      renderArcadeGrid(ambientTime);

      if (activePhase === 'title') {
        renderTitleBackdrop(ambientTime);
      } else {
        if (activeMode === 'target') renderTargetMode();
        else if (activeMode === 'maze') renderMazeMode(ambientTime);
        else if (activeMode === 'vector') renderVectorMode();
        else if ((activeMode === 'crossfire' || activeMode === 'apex') && arenaState) {
          renderArenaMode(ctx, arenaState, pointer, heldKeysRef.current, ambientTime);
        } else if (activeMode === 'keystone' && keystoneState) {
          renderKeystoneMode(ctx, keystoneState, heldKeysRef.current, width, height);
        }

        effects.render(ctx);

        if (effects.flashAlpha > 0.005) {
          ctx.fillStyle = effects.flashColor;
          ctx.globalAlpha = effects.flashAlpha;
          ctx.fillRect(-16, -16, width + 32, height + 32);
          ctx.globalAlpha = 1;
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('mousemove', handleLockedMouseMove);
      canvas.removeEventListener('arcade-lock-pending', handleLockPending);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('fullscreenchange', resize);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
    };
  }, []);

  // Re-initialize simulation cleanly only when a new run begins (runNonce increments)
  useEffect(() => {
    if (runNonce > 0) {
      initRunRef.current?.();
    }
  }, [runNonce]);

  useEffect(() => {
    if (phase !== 'playing' || (mode !== 'target' && mode !== 'crossfire' && mode !== 'apex')) {
      if (phase !== 'playing') {
        heldKeysRef.current.clear();
      }
      if (document.pointerLockElement === canvasRef.current) {
        document.exitPointerLock?.();
      }
    }
  }, [phase, mode]);

  const hideNativeCursor =
    phase === 'playing' && (mode === 'target' || mode === 'crossfire' || mode === 'apex');

  return (
    <div
      ref={containerRef}
      data-testid="arcade-canvas-container"
      data-mode={mode}
      data-level={level}
      className={`fixed inset-0 w-full h-full ${hideNativeCursor ? 'cursor-none' : 'cursor-default'}`}
    >
      <canvas ref={canvasRef} data-testid="arcade-canvas" className="block w-full h-full" />
      <div className="arcade-scanlines pointer-events-none fixed inset-0" aria-hidden="true" />
    </div>
  );
};
