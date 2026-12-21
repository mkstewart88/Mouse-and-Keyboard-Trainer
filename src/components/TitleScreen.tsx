import React from 'react';
import type { User } from 'firebase/auth';
import type { GameMode, PlayerProgress } from '../game/types';
import {
  MAX_FPS_SENSITIVITY,
  MIN_FPS_SENSITIVITY,
  clampFpsSensitivity,
  getApexLevelConfig,
  getCrossfireLevelConfig,
  getFpsLevelConfig,
  getKeystoneLevelConfig,
  getMazeLevelConfig,
  getTargetLevelConfig,
  getVectorLevelConfig,
} from '../game/rules';
import {
  ApexIcon,
  ArcadeTitleEmblem,
  CrossfireIcon,
  FpsIcon,
  KeystoneIcon,
  MazeIcon,
  TargetIcon,
  TrophyIcon,
  VectorIcon,
} from './ArcadeEmblem';

interface TitleScreenProps {
  selectedMode: GameMode;
  selectedLevel: number;
  progress: PlayerProgress;
  user: User | null;
  authLoading: boolean;
  fpsSensitivity: number;
  onChangeSensitivity: (val: number) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectLevel: (level: number) => void;
  onStart: () => void;
  onOpenLeaderboard: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const MODE_CARDS: {
  id: GameMode;
  title: string;
  control: string;
  summary: string;
}[] = [
  {
    id: 'target',
    title: 'Target Blitz',
    control: 'Mouse Aim',
    summary: 'Hit bullseyes fast before targets expire. Shorter timers each level.',
  },
  {
    id: 'maze',
    title: 'Shift Maze',
    control: 'WASD Navigation',
    summary: 'Race to the goal while timed energy gates shift corridors.',
  },
  {
    id: 'vector',
    title: 'Vector Rush',
    control: '8-Way Speed',
    summary: 'Match 8-direction arrows with single keys and diagonal chords.',
  },
  {
    id: 'crossfire',
    title: 'Crossfire',
    control: 'WASD + Click',
    summary: 'Dodge incoming drones with WASD while clicking targets on the move.',
  },
  {
    id: 'keystone',
    title: 'Keystone',
    control: 'Action Combos',
    summary: 'Chain WASD with SPACE, SHIFT, E, Q, F, C, G, and V gaming keys.',
  },
  {
    id: 'apex',
    title: 'Apex Ops',
    control: 'All Inputs',
    summary: 'Full tactical arena: strafe, dash, pulse, reload [E], EMP [Q], and aim.',
  },
  {
    id: 'fps',
    title: 'FPS Range',
    control: '3D Tactical Course',
    summary: 'Match gun colors & shapes: Yellow Triangle [1], Blue Circle [2], Green Square [3], Red Pentagon [G].',
  },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  selectedLevel,
  progress,
  user,
  authLoading,
  fpsSensitivity,
  onChangeSensitivity,
  onSelectMode,
  onSelectLevel,
  onStart,
  onOpenLeaderboard,
  onSignIn,
  onSignOut,
}) => {
  const highestUnlocked =
    selectedMode === 'target'
      ? progress.targetHighestLevel
      : selectedMode === 'maze'
        ? progress.mazeHighestLevel
        : selectedMode === 'vector'
          ? progress.vectorHighestLevel
          : selectedMode === 'crossfire'
            ? progress.crossfireHighestLevel
            : selectedMode === 'keystone'
              ? progress.keystoneHighestLevel
              : selectedMode === 'apex'
                ? progress.apexHighestLevel
                : progress.fpsHighestLevel;

  const levelCap = Math.max(5, highestUnlocked);
  const levelSlots = Array.from({ length: Math.min(8, levelCap) }, (_, i) => i + 1);

  const selectedConfigSummary = (() => {
    if (selectedMode === 'target') {
      const cfg = getTargetLevelConfig(selectedLevel);
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${(cfg.targetLifetimeMs / 1000).toFixed(2)}s target window`;
    }
    if (selectedMode === 'maze') {
      const cfg = getMazeLevelConfig(selectedLevel);
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · Gates shift every ${cfg.shiftIntervalSec.toFixed(1)}s`;
    }
    if (selectedMode === 'crossfire') {
      const cfg = getCrossfireLevelConfig(selectedLevel);
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${cfg.shields} shields · +25% strafe aim bonus`;
    }
    if (selectedMode === 'keystone') {
      const cfg = getKeystoneLevelConfig(selectedLevel);
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${cfg.totalPrompts} action combos (${(cfg.promptWindowMs / 1000).toFixed(2)}s each)`;
    }
    if (selectedMode === 'apex') {
      const cfg = getApexLevelConfig(selectedLevel);
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${cfg.clipSize}-round clip · Full tactical kit`;
    }
    if (selectedMode === 'fps') {
      const cfg = getFpsLevelConfig(selectedLevel);
      const kitLabel =
        cfg.level === 1
          ? 'Carbine [1]'
          : cfg.level === 2
            ? 'Carbine + Shotgun [1-2]'
            : cfg.level === 3
              ? 'Rifle + Shotgun + Sniper [1-3]'
              : 'Full Arsenal + Frag [1-3, G]';
      return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${cfg.totalTargets} targets · ${kitLabel}`;
    }
    const cfg = getVectorLevelConfig(selectedLevel);
    return `Pass Goal ${cfg.passScore.toLocaleString()} pts · ${cfg.totalPrompts} speed prompts (${(cfg.promptWindowMs / 1000).toFixed(2)}s each)`;
  })();

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 lg:px-10 lg:py-5 overflow-y-auto">
      {/* Top Safe Strip: Account Action Only (No Website Navbar) */}
      <div className="flex items-center justify-end gap-3">
        {user ? (
          <div className="flex items-center gap-3 text-xs font-mono-num text-[#9aa3b5]">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="text-[#2ee59d] hover:text-[#f3efe6] font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {progress.callsign}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onSignOut}
              className="text-[#9aa3b5] hover:text-[#f3efe6] underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={authLoading}
            onClick={onSignIn}
            className="arcade-bevel px-3.5 py-2 rounded-md bg-[#181c25] border-2 border-[#2e3546] hover:border-[#f5b700] text-xs font-mono-num font-bold text-[#f3efe6] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {authLoading ? 'Connecting...' : 'Sign In with Google'}
          </button>
        )}
      </div>

      {/* Main Left-Anchored Title Lockup & 7-Mode Selector */}
      <main className="w-full max-w-[1040px] my-auto space-y-3">
        <ArcadeTitleEmblem />

        {/* 7 Arcade Mode Selectors (4x2 grid on desktop) */}
        <div
          role="radiogroup"
          aria-label="Training Mode"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {MODE_CARDS.map((card) => {
            const active = selectedMode === card.id;
            const best = progress.localBestScores[card.id];
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectMode(card.id)}
                className={`text-left p-2.5 rounded-lg border-2 transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'bg-[#1d2330] border-[#f5b700] shadow-[0_6px_20px_rgba(0,0,0,0.5)]'
                    : 'bg-[#141821]/95 border-[#2e3546] hover:border-[#515d78]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    {card.id === 'target' && <TargetIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'maze' && <MazeIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'vector' && <VectorIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'crossfire' && <CrossfireIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'keystone' && <KeystoneIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'apex' && <ApexIcon className="w-5 h-5 shrink-0" />}
                    {card.id === 'fps' && <FpsIcon className="w-5 h-5 shrink-0" />}
                    <span className="font-mono-num text-[10px] font-bold text-[#9aa3b5] whitespace-nowrap">
                      {card.control}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#f3efe6] leading-tight">
                    {card.title}
                  </h2>
                  <p className="text-[11px] leading-snug text-[#9aa3b5]">{card.summary}</p>
                </div>

                <div className="pt-1.5 border-t border-[#2e3546] flex items-center justify-between text-[11px] font-mono-num text-[#9aa3b5]">
                  <span>BEST</span>
                  <span className={user && best > 0 ? 'text-[#2ee59d] font-bold' : 'text-[#9aa3b5]'}>
                    {user ? (best > 0 ? best.toLocaleString() : '—') : 'UNSAVED'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Stage / Level Selector Strip */}
        <div className="arcade-panel rounded-lg p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-num text-xs font-bold tracking-wider text-[#f3efe6]">
              SELECT LEVEL
            </span>
            <span className="font-mono-num text-xs text-[#f5b700]">
              {selectedConfigSummary}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {levelSlots.map((lvl) => {
                const locked = lvl > highestUnlocked;
                const active = lvl === selectedLevel;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectLevel(lvl)}
                    aria-label={locked ? `Level ${lvl} locked` : `Select Level ${lvl}`}
                    className={`min-w-[44px] h-9 px-3 rounded font-mono-num text-sm font-bold border-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#f5b700] text-[#101319] border-[#f5b700] cursor-pointer'
                        : locked
                          ? 'bg-[#101319] text-[#4b5468] border-[#222836] cursor-not-allowed'
                          : 'bg-[#181c25] text-[#f3efe6] border-[#2e3546] hover:border-[#f5b700] cursor-pointer'
                    }`}
                  >
                    {locked ? `L${lvl} ×` : `L${lvl}`}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 bg-[#101319] border border-[#2e3546] rounded px-3 py-1.5">
              <label
                htmlFor="title-fps-sensitivity"
                className="font-mono-num text-[11px] font-bold tracking-wider text-[#9aa3b5] whitespace-nowrap"
              >
                AIM SENS
              </label>
              <button
                type="button"
                aria-label="Decrease sensitivity"
                onClick={() => onChangeSensitivity(clampFpsSensitivity(fpsSensitivity - 0.1))}
                className="w-6 h-6 rounded bg-[#181c25] border border-[#2e3546] hover:border-[#f5b700] font-mono-num text-xs font-bold text-[#f3efe6] cursor-pointer shrink-0"
              >
                -
              </button>
              <input
                id="title-fps-sensitivity"
                type="range"
                min={MIN_FPS_SENSITIVITY}
                max={MAX_FPS_SENSITIVITY}
                step={0.05}
                value={fpsSensitivity}
                onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                className="w-24 sm:w-28 accent-[#f5b700] cursor-pointer"
              />
              <button
                type="button"
                aria-label="Increase sensitivity"
                onClick={() => onChangeSensitivity(clampFpsSensitivity(fpsSensitivity + 0.1))}
                className="w-6 h-6 rounded bg-[#181c25] border border-[#2e3546] hover:border-[#f5b700] font-mono-num text-xs font-bold text-[#f3efe6] cursor-pointer shrink-0"
              >
                +
              </button>
              <span
                data-testid="title-sensitivity-value"
                className="font-mono-num text-xs font-bold text-[#f5b700] min-w-[42px] text-right"
              >
                {fpsSensitivity.toFixed(2)}×
              </span>
            </div>
          </div>
        </div>

        {/* Primary Action Row (<= 2 main buttons) */}
        <div className="flex flex-wrap items-center gap-3.5 pt-0.5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="arcade-bevel px-8 py-3 rounded-md bg-[#e8453c] hover:bg-[#f2554c] text-[#f3efe6] font-display text-lg font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Start Level {selectedLevel}
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="arcade-bevel px-5 py-3 rounded-md bg-[#181c25] hover:bg-[#212633] border-2 border-[#2e3546] hover:border-[#f5b700] text-[#f3efe6] font-display text-base font-bold tracking-wide flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <TrophyIcon className="w-4 h-4 shrink-0" />
            Global Leaderboard
          </button>
        </div>
      </main>

      {/* Bottom Safe Margin: Single Flat Borderless Control Hint Line */}
      <div className="pt-2 text-xs font-mono-num text-[#9aa3b5] tracking-wide">
        v1.0.0 · Mouse Aim &amp; Shoot · WASD + [1-3] Guns · SPACE / SHIFT / C / R / Q / E / F / G · P / Esc Pause · N Music · M Mute
      </div>
    </div>
  );
};
