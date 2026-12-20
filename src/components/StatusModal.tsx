import React from 'react';
import type { User } from 'firebase/auth';
import type { GamePhase, RunSummary } from '../game/types';
import { TrophyIcon } from './ArcadeEmblem';

interface StatusModalProps {
  phase: GamePhase;
  summary: RunSummary | null;
  user: User | null;
  callsign: string;
  cloudSyncNote: string;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onReturnTitle: () => void;
  onOpenLeaderboard: () => void;
  onSignIn: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  summary,
  user,
  callsign,
  cloudSyncNote,
  onResume,
  onRestart,
  onNextLevel,
  onReturnTitle,
  onOpenLeaderboard,
  onSignIn,
}) => {
  if (phase !== 'paused' && phase !== 'gameover') return null;

  if (phase === 'paused') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#090b10]/78 p-5"
      >
        <div className="arcade-panel w-full max-w-sm rounded-lg p-6 space-y-5 text-center">
          <div className="space-y-1">
            <div className="font-mono-num text-xs font-bold tracking-widest text-[#f5b700]">
              ARCADE PAUSED
            </div>
            <h2 className="font-display text-3xl font-bold text-[#f3efe6]">Take a Breather</h2>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onResume}
              className="arcade-bevel w-full py-3 px-4 rounded-md bg-[#2ee59d] hover:bg-[#49efb0] text-[#101319] font-display text-base font-bold tracking-wide transition-colors cursor-pointer"
            >
              Resume Play
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="arcade-bevel w-full py-2.5 px-4 rounded-md bg-[#181c25] hover:bg-[#232938] border-2 border-[#2e3546] text-[#f3efe6] font-display text-sm font-bold tracking-wide transition-colors cursor-pointer"
            >
              Restart Level
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2 px-4 text-xs font-mono-num font-bold text-[#9aa3b5] hover:text-[#f3efe6] transition-colors cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!summary) return null;

  const isPass = summary.passed;
  const thirdStatLabel =
    summary.mode === 'target'
      ? 'BULLSEYES'
      : summary.mode === 'maze'
        ? 'DATA ORBS'
        : summary.mode === 'fps'
          ? 'CLEARED'
          : 'BEST STREAK';
  const thirdStatValue =
    summary.mode === 'maze'
      ? `${summary.bullseyesOrOrbs}/${summary.bestStreak}`
      : String(
          summary.mode === 'target' || summary.mode === 'fps'
            ? summary.bullseyesOrOrbs
            : summary.bestStreak,
        );

  const secondStatLabel =
    summary.mode === 'target' || summary.mode === 'fps'
      ? 'ACCURACY'
      : summary.mode === 'maze'
        ? 'CLEAR TIME'
        : 'AVG REACTION';
  const secondStatValue =
    summary.mode === 'target' || summary.mode === 'fps'
      ? `${summary.accuracyPercent}%`
      : summary.mode === 'maze'
        ? `${summary.clearTimeSec.toFixed(1)}s`
        : summary.avgReactionMs > 0
          ? `${summary.avgReactionMs}ms`
          : '—';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPass ? 'Level Cleared' : 'Level Failed'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090b10]/82 p-5"
    >
      <div className="arcade-panel w-full max-w-md rounded-lg p-6 space-y-5">
        <div className="text-center space-y-1">
          <div
            className={`font-mono-num text-xs font-bold tracking-widest ${
              isPass ? 'text-[#2ee59d]' : 'text-[#e8453c]'
            }`}
          >
            {isPass
              ? `LEVEL ${summary.level} CLEARED · NEXT STAGE UNLOCKED`
              : `LEVEL ${summary.level} SHORT OF GOAL`}
          </div>
          <h2 className="font-display text-3xl font-bold text-[#f3efe6]">
            {isPass ? 'Stage Complete' : 'Try Again'}
          </h2>
          <p className="font-mono-num text-xs text-[#9aa3b5]">
            Score {summary.score.toLocaleString()} / Pass Goal {summary.passScore.toLocaleString()}
          </p>
        </div>

        {/* 3 Tabular Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-[#101319] border border-[#2e3546] rounded p-3 text-center">
            <div className="font-mono-num text-[10px] font-bold text-[#9aa3b5]">SCORE</div>
            <div className="font-mono-num text-xl font-bold text-[#f5b700] mt-0.5">
              {summary.score.toLocaleString()}
            </div>
            <div className="font-mono-num text-[10px] text-[#9aa3b5] mt-0.5">
              {summary.isNewBest ? 'NEW BEST' : `BEST ${summary.bestScore.toLocaleString()}`}
            </div>
          </div>

          <div className="bg-[#101319] border border-[#2e3546] rounded p-3 text-center">
            <div className="font-mono-num text-[10px] font-bold text-[#9aa3b5]">
              {secondStatLabel}
            </div>
            <div className="font-mono-num text-xl font-bold text-[#f3efe6] mt-0.5">
              {secondStatValue}
            </div>
            <div className="font-mono-num text-[10px] text-[#9aa3b5] mt-0.5">
              {summary.mode === 'fps'
                ? `${summary.clearTimeSec.toFixed(1)}s RUN`
                : summary.mode === 'target' && summary.avgReactionMs > 0
                  ? `${summary.avgReactionMs}ms AVG`
                  : `LVL ${summary.level}`}
            </div>
          </div>

          <div className="bg-[#101319] border border-[#2e3546] rounded p-3 text-center">
            <div className="font-mono-num text-[10px] font-bold text-[#9aa3b5]">
              {thirdStatLabel}
            </div>
            <div className="font-mono-num text-xl font-bold text-[#2ee59d] mt-0.5">
              {thirdStatValue}
            </div>
            <div className="font-mono-num text-[10px] text-[#9aa3b5] mt-0.5">
              {summary.mode === 'vector'
                ? `${summary.accuracyPercent}% HIT`
                : summary.mode === 'fps'
                  ? `${summary.bestStreak}× STREAK`
                  : 'RECORDED'}
            </div>
          </div>
        </div>

        {/* Global Leaderboard Sync Line */}
        <div className="bg-[#101319] border border-[#2e3546] rounded px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-mono-num">
          {user ? (
            <span className="text-[#2ee59d] truncate">
              {cloudSyncNote || `Signed in as ${callsign}`}
            </span>
          ) : (
            <>
              <span className="text-[#9aa3b5]">Sign in with Google to post scores globally</span>
              <button
                type="button"
                onClick={onSignIn}
                className="text-[#f5b700] hover:underline font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In with Google
              </button>
            </>
          )}
        </div>

        {/* Outcome CTAs */}
        <div className="space-y-2.5">
          {isPass ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="arcade-bevel w-full py-3 px-4 rounded-md bg-[#2ee59d] hover:bg-[#49efb0] text-[#101319] font-display text-base font-bold tracking-wide uppercase transition-colors cursor-pointer"
            >
              Continue to Level {summary.level + 1}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="arcade-bevel w-full py-3 px-4 rounded-md bg-[#e8453c] hover:bg-[#f2554c] text-[#f3efe6] font-display text-base font-bold tracking-wide uppercase transition-colors cursor-pointer"
            >
              Retry Level {summary.level}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="arcade-bevel py-2.5 px-3 rounded-md bg-[#181c25] hover:bg-[#232938] border-2 border-[#2e3546] text-[#f3efe6] font-display text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <TrophyIcon className="w-4 h-4 shrink-0" />
              Leaderboard
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="arcade-bevel py-2.5 px-3 rounded-md bg-[#181c25] hover:bg-[#232938] border-2 border-[#2e3546] text-[#f3efe6] font-display text-sm font-bold transition-colors cursor-pointer"
            >
              Title Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
