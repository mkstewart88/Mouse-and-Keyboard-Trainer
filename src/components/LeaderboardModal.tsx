import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { firebaseConfigured } from '../firebase/config';
import {
  CALLSIGN_MAX_LENGTH,
  CALLSIGN_MIN_LENGTH,
  isValidCallsign,
} from '../firebase/validation';
import { fetchGlobalLeaderboard } from '../firebase/leaderboardService';
import type { GameMode, LeaderboardRecord } from '../game/types';
import { TrophyIcon } from './ArcadeEmblem';

interface LeaderboardModalProps {
  open: boolean;
  initialMode: GameMode;
  refreshKey?: number;
  user: User | null;
  callsign: string;
  onClose: () => void;
  onSignIn: () => void;
  onSaveCallsign: (nextCallsign: string) => Promise<void>;
  onClearMyScores: () => Promise<void>;
}

const MODE_TABS: { id: GameMode; label: string; metricHeader: string; formatMetric: (n: number) => string }[] = [
  { id: 'target', label: 'Target Blitz', metricHeader: 'ACC', formatMetric: (n) => `${n}%` },
  { id: 'maze', label: 'Shift Maze', metricHeader: 'TIME', formatMetric: (n) => `${n}s` },
  { id: 'vector', label: 'Vector Rush', metricHeader: 'SPEED', formatMetric: (n) => `${n}ms` },
  { id: 'crossfire', label: 'Crossfire', metricHeader: 'ACC', formatMetric: (n) => `${n}%` },
  { id: 'keystone', label: 'Keystone', metricHeader: 'SPEED', formatMetric: (n) => `${n}ms` },
  { id: 'apex', label: 'Apex Ops', metricHeader: 'ACC', formatMetric: (n) => `${n}%` },
  { id: 'fps', label: 'FPS Range', metricHeader: 'ACC', formatMetric: (n) => `${n}%` },
];

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  initialMode,
  refreshKey = 0,
  user,
  callsign,
  onClose,
  onSignIn,
  onSaveCallsign,
  onClearMyScores,
}) => {
  const [activeMode, setActiveMode] = useState<GameMode>(initialMode);
  const [entries, setEntries] = useState<LeaderboardRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draftCallsign, setDraftCallsign] = useState(callsign);
  const [savingCallsign, setSavingCallsign] = useState(false);
  const [clearingScores, setClearingScores] = useState(false);
  const [callsignError, setCallsignError] = useState<string | null>(null);
  const [callsignSaved, setCallsignSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveMode(initialMode);
      setDraftCallsign(callsign);
      setCallsignError(null);
      setCallsignSaved(false);
    }
  }, [open, initialMode, callsign]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    fetchGlobalLeaderboard(activeMode)
      .then((rows) => {
        if (!cancelled) {
          setEntries(rows);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load leaderboard.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeMode, refreshKey]);

  if (!open) return null;

  const activeTabMeta = MODE_TABS.find((t) => t.id === activeMode) ?? MODE_TABS[0];

  const handleCallsignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftCallsign.trim();
    if (!isValidCallsign(trimmed)) {
      setCallsignError(
        `Use ${CALLSIGN_MIN_LENGTH}-${CALLSIGN_MAX_LENGTH} letters, numbers, spaces, - or _.`,
      );
      return;
    }
    setCallsignError(null);
    setSavingCallsign(true);
    setCallsignSaved(false);
    try {
      await onSaveCallsign(trimmed);
      setCallsignSaved(true);
      const refreshed = await fetchGlobalLeaderboard(activeMode);
      setEntries(refreshed);
    } catch (err) {
      setCallsignError(err instanceof Error ? err.message : 'Could not update callsign.');
    } finally {
      setSavingCallsign(false);
    }
  };

  const handleClearScores = async () => {
    setCallsignError(null);
    setCallsignSaved(false);
    setClearingScores(true);
    try {
      await onClearMyScores();
      const refreshed = await fetchGlobalLeaderboard(activeMode);
      setEntries(refreshed);
    } catch (err) {
      setCallsignError(err instanceof Error ? err.message : 'Could not clear global scores.');
    } finally {
      setClearingScores(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Leaderboard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090b10]/85 p-4 sm:p-6"
    >
      <div className="arcade-panel w-full max-w-2xl max-h-[88vh] rounded-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#2e3546]">
          <div className="flex items-center gap-2.5">
            <TrophyIcon className="w-5 h-5 shrink-0" />
            <h2 className="font-display text-2xl font-bold text-[#f3efe6]">
              Global Leaderboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="px-3 py-1.5 rounded bg-[#181c25] border border-[#2e3546] hover:border-[#f5b700] font-mono-num text-xs font-bold text-[#f3efe6] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        {/* Mode Segmented Filter Controls */}
        <div className="px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#101319] border border-[#2e3546] rounded-md">
            {MODE_TABS.map((tab) => {
              const selected = tab.id === activeMode;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveMode(tab.id)}
                  className={`px-3.5 py-1.5 rounded text-xs font-display font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-[#f5b700] text-[#101319]'
                      : 'text-[#9aa3b5] hover:text-[#f3efe6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono-num text-xs text-[#9aa3b5]">
            {user
              ? `Global Top 10 · Signed in as ${callsign}`
              : 'Global Top 10 · Sign In to Save Scores'}
          </span>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-4">
          {loading ? (
            <div className="py-12 text-center font-mono-num text-xs text-[#9aa3b5]">
              Loading global standings...
            </div>
          ) : errorMsg ? (
            <div className="py-8 text-center font-mono-num text-xs text-[#e8453c]">
              {errorMsg}
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center font-mono-num text-xs text-[#9aa3b5]">
              {firebaseConfigured
                ? user
                  ? 'No global scores recorded for this mode yet. Complete a run to claim #1!'
                  : 'No global scores recorded yet. Play anytime as a guest, or sign in with Google to save scores.'
                : 'Global leaderboard offline. Configure Firebase to load and post global scores.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2e3546] font-mono-num text-[11px] text-[#9aa3b5]">
                  <th className="py-2 pr-3 w-12">RANK</th>
                  <th className="py-2 px-3">CALLSIGN</th>
                  <th className="py-2 px-3 text-right">LVL</th>
                  <th className="py-2 px-3 text-right">{activeTabMeta.metricHeader}</th>
                  <th className="py-2 pl-3 text-right">SCORE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232938] font-mono-num text-sm">
                {entries.map((entry, idx) => {
                  const isSelf = user && entry.userId === user.uid;
                  return (
                    <tr
                      key={entry.id}
                      className={isSelf ? 'bg-[#2ee59d]/12' : 'hover:bg-[#1a1f2b]'}
                    >
                      <td className="py-2.5 pr-3 font-bold text-[#9aa3b5]">
                        <span
                          className={
                            idx === 0
                              ? 'text-[#f5b700]'
                              : idx === 1
                                ? 'text-[#f3efe6]'
                                : idx === 2
                                  ? 'text-[#e8453c]'
                                  : 'text-[#9aa3b5]'
                          }
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-display font-bold text-[#f3efe6]">
                            {entry.callsign}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] font-bold text-[#2ee59d]">YOU</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#9aa3b5]">L{entry.level}</td>
                      <td className="py-2.5 px-3 text-right text-[#9aa3b5]">
                        {activeTabMeta.formatMetric(entry.precisionMetric)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-bold text-[#f5b700]">
                        {entry.score.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer: Callsign Editor or Sign In */}
        <div className="px-5 py-3.5 bg-[#101319] border-t border-[#2e3546]">
          {user ? (
            <form onSubmit={handleCallsignSubmit} className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="arcade-callsign-input"
                className="font-mono-num text-xs font-bold text-[#9aa3b5] whitespace-nowrap"
              >
                YOUR CALLSIGN
              </label>
              <input
                id="arcade-callsign-input"
                type="text"
                value={draftCallsign}
                maxLength={CALLSIGN_MAX_LENGTH}
                onChange={(e) => {
                  setDraftCallsign(e.target.value);
                  setCallsignSaved(false);
                }}
                className="flex-1 min-w-[140px] px-3 py-1.5 rounded bg-[#181c25] border border-[#2e3546] focus:border-[#f5b700] focus:outline-none font-mono-num text-sm text-[#f3efe6]"
              />
              <button
                type="submit"
                disabled={savingCallsign}
                className="arcade-bevel px-4 py-1.5 rounded bg-[#2ee59d] hover:bg-[#49efb0] text-[#101319] font-display text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {savingCallsign ? 'Saving...' : 'Save Callsign'}
              </button>
              <button
                type="button"
                disabled={clearingScores}
                onClick={() => void handleClearScores()}
                className="px-2.5 py-1.5 rounded border border-[#2e3546] hover:border-[#e8453c] text-[#9aa3b5] hover:text-[#e8453c] font-mono-num text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {clearingScores ? 'Clearing...' : 'Clear My Scores'}
              </button>
              {callsignError && (
                <p className="w-full font-mono-num text-xs text-[#e8453c]">{callsignError}</p>
              )}
              {callsignSaved && (
                <p className="w-full font-mono-num text-xs text-[#2ee59d]">
                  Callsign updated across global boards.
                </p>
              )}
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9aa3b5]">
                Sign in with Google to appear on the global leaderboard and save unlocked levels.
              </span>
              <button
                type="button"
                disabled={!firebaseConfigured}
                onClick={onSignIn}
                className="arcade-bevel px-4 py-2 rounded bg-[#e8453c] hover:bg-[#f2554c] text-[#f3efe6] font-display text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                Sign In with Google
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
