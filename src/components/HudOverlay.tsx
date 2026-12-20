import React from 'react';
import type { HudSnapshot } from '../game/types';
import {
  ApexIcon,
  CrossfireIcon,
  FpsIcon,
  KeystoneIcon,
  MazeIcon,
  MusicOffIcon,
  MusicOnIcon,
  PauseIcon,
  RestartIcon,
  SoundOffIcon,
  SoundOnIcon,
  TargetIcon,
  VectorIcon,
} from './ArcadeEmblem';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  musicMuted: boolean;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const MODE_LABELS = {
  target: 'TARGET BLITZ',
  maze: 'SHIFT MAZE',
  vector: 'VECTOR RUSH',
  crossfire: 'CROSSFIRE',
  keystone: 'KEYSTONE',
  apex: 'APEX OPS',
  fps: 'FPS RANGE',
} as const;

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  onPause,
  onRestart,
}) => {
  const goalPct = Math.min(100, Math.round((hud.score / Math.max(1, hud.passScore)) * 100));
  const goalMet = hud.score >= hud.passScore;
  const timeText =
    hud.timeRemaining < 5
      ? hud.timeRemaining.toFixed(1)
      : String(Math.ceil(hud.timeRemaining));
  const lowTime =
    hud.mode === 'vector' || hud.mode === 'keystone'
      ? hud.timeRemaining <= Math.max(0.4, hud.totalTime * 0.32)
      : hud.timeRemaining <= 5;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Perimeter Arcade HUD Strip */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Primary Score & Level Pass Goal Bar */}
        <div
          className="bg-[#141821]/92 border-2 border-[#2e3546] rounded-md px-4 py-2 min-w-[215px]"
          style={{ boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)' }}
        >
          <div className="flex items-baseline justify-between gap-4">
            <span className="font-mono-num text-[11px] font-bold tracking-wider text-[#9aa3b5]">
              SCORE
            </span>
            <span
              className={`font-mono-num text-[11px] font-bold tracking-wider ${
                goalMet ? 'text-[#2ee59d]' : 'text-[#f5b700]'
              }`}
            >
              {goalMet ? 'PASS MET' : `GOAL ${hud.passScore.toLocaleString()}`}
            </span>
          </div>
          <div
            data-testid="hud-score"
            className="font-display arcade-stroke text-3xl font-bold leading-none text-[#f3efe6] font-mono-num mt-0.5"
          >
            {Math.round(hud.score).toLocaleString()}
          </div>
          <div className="mt-2 h-2 w-full bg-[#0b0e14] rounded-sm overflow-hidden border border-[#2e3546]">
            <div
              className={`h-full transition-transform duration-150 origin-left ${
                goalMet ? 'bg-[#2ee59d]' : 'bg-[#f5b700]'
              }`}
              style={{ transform: `scaleX(${goalPct / 100})` }}
            />
          </div>
        </div>

        {/* Top-Center: Mode, Level, Countdown & Streak */}
        <div
          className="hidden sm:flex items-center gap-6 bg-[#141821]/92 border-2 border-[#2e3546] rounded-md px-5 py-2.5"
          style={{ boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)' }}
        >
          <div className="flex items-center gap-2.5">
            {hud.mode === 'target' && <TargetIcon className="w-5 h-5" />}
            {hud.mode === 'maze' && <MazeIcon className="w-5 h-5" />}
            {hud.mode === 'vector' && <VectorIcon className="w-5 h-5" />}
            {hud.mode === 'crossfire' && <CrossfireIcon className="w-5 h-5" />}
            {hud.mode === 'keystone' && <KeystoneIcon className="w-5 h-5" />}
            {hud.mode === 'apex' && <ApexIcon className="w-5 h-5" />}
            {hud.mode === 'fps' && <FpsIcon className="w-5 h-5" />}
            <div>
              <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
                {MODE_LABELS[hud.mode]}
              </div>
              <div className="font-display text-lg font-bold leading-tight text-[#f3efe6]">
                LVL {hud.level}
              </div>
            </div>
          </div>

          <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />

          <div className="text-center min-w-[64px]">
            <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
              {hud.mode === 'vector' || hud.mode === 'keystone' ? 'WINDOW' : 'TIME'}
            </div>
            <div
              data-testid="hud-timer"
              className={`font-mono-num arcade-stroke text-2xl font-bold leading-tight ${
                lowTime ? 'text-[#e8453c]' : 'text-[#f3efe6]'
              }`}
            >
              {timeText}s
            </div>
          </div>

          <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />

          <div className="text-center min-w-[68px]">
            <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
              {hud.mode === 'maze'
                ? 'ORBS'
                : hud.mode === 'vector' || hud.mode === 'keystone'
                  ? 'ROUND'
                  : hud.mode === 'fps'
                    ? 'TARGETS'
                    : 'STREAK'}
            </div>
            <div
              className={`font-mono-num arcade-stroke text-2xl font-bold leading-tight ${
                hud.overdrive ? 'text-[#f5b700]' : 'text-[#2ee59d]'
              }`}
            >
              {hud.mode === 'maze' || hud.mode === 'vector' || hud.mode === 'keystone' || hud.mode === 'fps'
                ? `${hud.progressCurrent}/${hud.progressTarget}`
                : `${hud.streak}x`}
            </div>
          </div>

          {hud.mode === 'maze' && (
            <>
              <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />
              <div className="text-center min-w-[60px]">
                <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
                  CRASHES
                </div>
                <div
                  data-testid="hud-crashes"
                  className={`font-mono-num arcade-stroke text-2xl font-bold leading-tight ${
                    (hud.crashes ?? 0) > 0 ? 'text-[#e8453c]' : 'text-[#f3efe6]'
                  }`}
                >
                  {hud.crashes ?? 0}
                </div>
              </div>
            </>
          )}

          {hud.shields !== undefined && (
            <>
              <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />
              <div className="text-center min-w-[60px]">
                <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
                  SHIELD
                </div>
                <div
                  data-testid="hud-shields"
                  className={`font-mono-num arcade-stroke text-2xl font-bold leading-tight ${
                    hud.shields <= 1 ? 'text-[#e8453c]' : 'text-[#4da3ff]'
                  }`}
                >
                  {hud.shields}
                </div>
              </div>
            </>
          )}

          {hud.mode === 'fps' && (
            <>
              <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />
              <div className="text-center min-w-[68px]">
                <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
                  ACCURACY
                </div>
                <div
                  data-testid="hud-accuracy"
                  className="font-mono-num arcade-stroke text-2xl font-bold leading-tight text-[#38bdf8]"
                >
                  {hud.hits + hud.misses > 0
                    ? `${Math.round((hud.hits / (hud.hits + hud.misses)) * 100)}%`
                    : '100%'}
                </div>
              </div>
            </>
          )}

          {hud.ammo !== undefined && hud.maxAmmo !== undefined && (
            <>
              <div className="h-8 w-px bg-[#2e3546]" aria-hidden="true" />
              <div className="text-center min-w-[58px]">
                <div className="font-mono-num text-[10px] font-bold tracking-wider text-[#9aa3b5]">
                  CLIP
                </div>
                <div
                  data-testid="hud-ammo"
                  className={`font-mono-num arcade-stroke text-2xl font-bold leading-tight ${
                    hud.ammo === 0 ? 'text-[#e8453c]' : 'text-[#f5b700]'
                  }`}
                >
                  {hud.ammo}/{hud.maxAmmo}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Top-Right: Compact Square Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMusic();
            }}
            aria-label={musicMuted || muted ? 'Unmute music (N)' : 'Mute music (N)'}
            title={musicMuted || muted ? 'Music Off (N)' : 'Music On (N)'}
            className="arcade-bevel w-10 h-10 flex items-center justify-center rounded-md bg-[#181c25] border-2 border-[#2e3546] hover:border-[#2ee59d] transition-colors cursor-pointer"
          >
            {musicMuted || muted ? (
              <MusicOffIcon className="w-5 h-5" />
            ) : (
              <MusicOnIcon className="w-5 h-5" />
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
            className="arcade-bevel w-10 h-10 flex items-center justify-center rounded-md bg-[#181c25] border-2 border-[#2e3546] hover:border-[#f5b700] transition-colors cursor-pointer"
          >
            {muted ? <SoundOffIcon className="w-5 h-5" /> : <SoundOnIcon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Restart level (R)"
            title="Restart (R)"
            className="arcade-bevel w-10 h-10 flex items-center justify-center rounded-md bg-[#181c25] border-2 border-[#2e3546] hover:border-[#f5b700] transition-colors cursor-pointer"
          >
            <RestartIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game (P or Escape)"
            title="Pause (P / Esc)"
            className="arcade-bevel w-10 h-10 flex items-center justify-center rounded-md bg-[#181c25] border-2 border-[#2e3546] hover:border-[#e8453c] transition-colors cursor-pointer"
          >
            <PauseIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Level/Time Strip */}
      <div className="sm:hidden flex justify-center">
        <div className="bg-[#141821]/92 border border-[#2e3546] rounded px-3 py-1 font-mono-num text-xs text-[#f3efe6] flex items-center gap-3">
          <span>LVL {hud.level}</span>
          <span aria-hidden="true">·</span>
          <span className={lowTime ? 'text-[#e8453c]' : 'text-[#f3efe6]'}>{timeText}s</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#2ee59d]">
            {hud.mode === 'maze'
              ? `${hud.progressCurrent}/${hud.progressTarget} ORBS`
              : `${hud.streak}x`}
          </span>
        </div>
      </div>
    </div>
  );
};
