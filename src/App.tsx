import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase/config';
import {
  clearPlayerGlobalScores,
  clearStoredGuestProgress,
  createGuestProgress,
  loadFpsSensitivity,
  loadOrCreateUserProfile,
  saveFpsSensitivity,
  signInWithGoogle,
  signOutPlayer,
  submitGlobalScore,
  syncUnlockedLevelsToCloud,
  updateCloudCallsign,
} from './firebase/leaderboardService';
import { arcadeAudio } from './game/audio';
import { getTargetLevelConfig } from './game/rules';
import type {
  GameMode,
  GamePhase,
  HudSnapshot,
  PlayerProgress,
  RunSummary,
} from './game/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FpsCanvas } from './components/FpsCanvas';
import { GameCanvas } from './components/GameCanvas';
import { HudOverlay } from './components/HudOverlay';
import { LeaderboardModal } from './components/LeaderboardModal';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';

function readInitialQuery(): { autostart: boolean; mode: GameMode } {
  if (typeof window === 'undefined') return { autostart: false, mode: 'target' };
  const params = new URLSearchParams(window.location.search);
  const rawMode = params.get('mode');
  const valid: GameMode[] = ['target', 'maze', 'vector', 'crossfire', 'keystone', 'apex', 'fps'];
  const mode: GameMode = valid.includes(rawMode as GameMode) ? (rawMode as GameMode) : 'target';
  return {
    autostart: params.get('autostart') === '1',
    mode,
  };
}

function buildInitialHud(mode: GameMode, level: number): HudSnapshot {
  const cfg = getTargetLevelConfig(level);
  return {
    mode,
    level,
    score: 0,
    passScore: cfg.passScore,
    timeRemaining: cfg.durationSec,
    totalTime: cfg.durationSec,
    streak: 0,
    bestStreak: 0,
    hits: 0,
    misses: 0,
    avgReactionMs: 0,
    progressLabel: 'GOAL',
    progressCurrent: 0,
    progressTarget: cfg.passScore,
  };
}

function applyRunToProgress(
  prev: PlayerProgress,
  run: RunSummary,
  signedIn: boolean,
): PlayerProgress {
  const unlockedNext = run.passed ? run.level + 1 : run.level;
  const nextBest = signedIn ? Math.max(prev.localBestScores[run.mode], run.score) : 0;
  return {
    ...prev,
    targetHighestLevel:
      run.mode === 'target'
        ? Math.max(prev.targetHighestLevel, unlockedNext)
        : prev.targetHighestLevel,
    mazeHighestLevel:
      run.mode === 'maze'
        ? Math.max(prev.mazeHighestLevel, unlockedNext)
        : prev.mazeHighestLevel,
    vectorHighestLevel:
      run.mode === 'vector'
        ? Math.max(prev.vectorHighestLevel, unlockedNext)
        : prev.vectorHighestLevel,
    crossfireHighestLevel:
      run.mode === 'crossfire'
        ? Math.max(prev.crossfireHighestLevel, unlockedNext)
        : prev.crossfireHighestLevel,
    keystoneHighestLevel:
      run.mode === 'keystone'
        ? Math.max(prev.keystoneHighestLevel, unlockedNext)
        : prev.keystoneHighestLevel,
    apexHighestLevel:
      run.mode === 'apex'
        ? Math.max(prev.apexHighestLevel, unlockedNext)
        : prev.apexHighestLevel,
    fpsHighestLevel:
      run.mode === 'fps'
        ? Math.max(prev.fpsHighestLevel, unlockedNext)
        : prev.fpsHighestLevel,
    localBestScores: signedIn
      ? {
          ...prev.localBestScores,
          [run.mode]: nextBest,
        }
      : {
          target: 0,
          maze: 0,
          vector: 0,
          crossfire: 0,
          keystone: 0,
          apex: 0,
          fps: 0,
        },
  };
}

function ArcadeApp() {
  const initQuery = useRef(readInitialQuery()).current;

  const [mode, setMode] = useState<GameMode>(initQuery.mode);
  const [level, setLevel] = useState<number>(1);
  const [phase, setPhase] = useState<GamePhase>(initQuery.autostart ? 'playing' : 'title');
  const [runNonce, setRunNonce] = useState<number>(initQuery.autostart ? 1 : 0);
  const [muted, setMuted] = useState<boolean>(false);
  const [musicMuted, setMusicMuted] = useState<boolean>(false);

  const [progress, setProgress] = useState<PlayerProgress>(() => {
    clearStoredGuestProgress();
    return createGuestProgress();
  });
  const [hud, setHud] = useState<HudSnapshot>(() => buildInitialHud(initQuery.mode, 1));
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardRevision, setLeaderboardRevision] = useState<number>(0);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [cloudSyncNote, setCloudSyncNote] = useState<string>('');
  const [fpsSensitivity, setFpsSensitivity] = useState<number>(() => loadFpsSensitivity());

  const handleChangeSensitivity = useCallback((nextValue: number) => {
    setFpsSensitivity(saveFpsSensitivity(nextValue));
  }, []);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const userRef = useRef(user);
  userRef.current = user;

  // Mirror state machine to document.body.dataset.state & sync procedural music mix
  useEffect(() => {
    document.body.dataset.state = phase;
    arcadeAudio.setContext(phase, mode);
  }, [phase, mode]);

  // Firebase auth state listener
  useEffect(() => {
    clearStoredGuestProgress();
    if (!auth) return;
    let active = true;
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      userRef.current = nextUser;
      if (nextUser) {
        loadOrCreateUserProfile(nextUser)
          .then((cloudProgress) => {
            if (!active) return;
            setProgress(cloudProgress);
            setCloudSyncNote('');
          })
          .catch((err) => {
            console.error('Profile sync failed:', err);
          });
      } else {
        setProgress(createGuestProgress());
        setLevel(1);
        setCloudSyncNote('');
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const blurActiveElement = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const handleSelectMode = useCallback(
    (nextMode: GameMode) => {
      arcadeAudio.playUiSelect();
      setMode(nextMode);
      const maxUnlocked =
        nextMode === 'target'
          ? progress.targetHighestLevel
          : nextMode === 'maze'
            ? progress.mazeHighestLevel
            : nextMode === 'vector'
              ? progress.vectorHighestLevel
              : nextMode === 'crossfire'
                ? progress.crossfireHighestLevel
                : nextMode === 'keystone'
                  ? progress.keystoneHighestLevel
                  : nextMode === 'apex'
                    ? progress.apexHighestLevel
                    : progress.fpsHighestLevel;
      setLevel((prev) => Math.min(prev, maxUnlocked));
    },
    [progress],
  );

  const handleSelectLevel = useCallback((nextLevel: number) => {
    arcadeAudio.playUiSelect();
    setLevel(nextLevel);
  }, []);

  const request2dPointerLock = useCallback((targetMode: GameMode) => {
    if (targetMode !== 'target' && targetMode !== 'crossfire' && targetMode !== 'apex') {
      return;
    }
    const canvasEl = document.querySelector<HTMLCanvasElement>('[data-testid="arcade-canvas"]');
    if (canvasEl && document.pointerLockElement !== canvasEl) {
      canvasEl.dispatchEvent(new Event('arcade-lock-pending'));
      try {
        const maybePromise = canvasEl.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {});
        }
      } catch {
        // Ignore pointer lock rejection in restricted contexts
      }
    }
  }, []);

  const startRun = useCallback((nextLevel?: number) => {
    blurActiveElement();
    arcadeAudio.playUiSelect();
    if (nextLevel !== undefined) {
      setLevel(nextLevel);
    }
    setSummary(null);
    setCloudSyncNote('');
    setLeaderboardOpen(false);
    document.body.dataset.state = 'playing';
    setPhase('playing');
    setRunNonce((n) => n + 1);
    request2dPointerLock(mode);
  }, [mode, request2dPointerLock]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = arcadeAudio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleToggleMusic = useCallback(() => {
    const nextMusicMuted = arcadeAudio.toggleMusic();
    setMusicMuted(nextMusicMuted);
  }, []);

  const handlePause = useCallback(() => {
    if (phase === 'playing') {
      setPhase('paused');
    } else if (phase === 'paused') {
      blurActiveElement();
      setPhase('playing');
    }
  }, [phase]);

  const handleReturnTitle = useCallback(() => {
    arcadeAudio.playUiSelect();
    setSummary(null);
    setPhase('title');
  }, []);

  const handleRunComplete = useCallback((run: RunSummary) => {
    const activeUser = userRef.current ?? auth?.currentUser ?? null;
    const signedIn = Boolean(activeUser);
    const updated = applyRunToProgress(progressRef.current, run, signedIn);

    setSummary(run);
    setPhase('gameover');
    setProgress(updated);

    if (!activeUser) {
      return;
    }

    if (run.passed) {
      void syncUnlockedLevelsToCloud(activeUser, updated).catch((err) =>
        console.error('Level sync failed:', err),
      );
    }

    if (run.score > 0) {
      if (!activeUser.emailVerified) {
        setCloudSyncNote('Verify your account email to post global scores.');
        return;
      }
      submitGlobalScore(
        activeUser,
        updated.callsign,
        run.mode,
        run.score,
        run.level,
        run.precisionMetric,
      )
        .then((status) => {
          if (status === 'CREATED' || status === 'UPDATED') {
            setCloudSyncNote(`New global record posted as ${updated.callsign}`);
            setLeaderboardRevision((v) => v + 1);
          } else if (status === 'KEPT_EXISTING') {
            setCloudSyncNote(`Higher global best kept for ${updated.callsign}`);
          }
        })
        .catch((err) => {
          console.error('Score submit failed:', err);
          setCloudSyncNote('Could not sync score to global leaderboard.');
        });
    }
  }, []);

  const handleSignIn = useCallback(async () => {
    if (!auth) {
      setCloudSyncNote('Cloud leaderboards require a Firebase config file.');
      return;
    }
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      setUser(signedInUser);
      userRef.current = signedInUser;
      const cloudProfile = await loadOrCreateUserProfile(signedInUser);
      setProgress(cloudProfile);
      setCloudSyncNote('');
      setLeaderboardRevision((v) => v + 1);
    } catch (err) {
      console.error('Google sign-in failed:', err);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutPlayer();
      setUser(null);
      userRef.current = null;
      setProgress(createGuestProgress());
      setLevel(1);
      setCloudSyncNote('');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  }, []);

  const handleSaveCallsign = useCallback(
    async (nextCallsign: string) => {
      const activeUser = user ?? auth?.currentUser ?? null;
      if (!activeUser) return;
      const saved = await updateCloudCallsign(activeUser, nextCallsign);
      setProgress((prev) => ({ ...prev, callsign: saved }));
      setLeaderboardRevision((v) => v + 1);
    },
    [user],
  );

  const handleClearMyScores = useCallback(async () => {
    const activeUser = user ?? auth?.currentUser ?? null;
    setProgress((prev) => ({
      ...prev,
      localBestScores: { target: 0, maze: 0, vector: 0, crossfire: 0, keystone: 0, apex: 0, fps: 0 },
    }));
    if (activeUser) {
      await clearPlayerGlobalScores(activeUser);
      setLeaderboardRevision((v) => v + 1);
    }
  }, [user]);

  // Global keyboard shortcuts (Enter/Space on Title, P/Esc Pause, R Restart, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;

      if (leaderboardOpen) {
        if (e.key === 'Escape') {
          setLeaderboardOpen(false);
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startRun();
        return;
      }

      if (phase === 'playing' || phase === 'paused') {
        if (e.key === 'Escape' || key === 'p') {
          e.preventDefault();
          handlePause();
        } else if (key === 'r' && !(mode === 'fps' && phase === 'playing')) {
          e.preventDefault();
          startRun();
        } else if (key === 'm') {
          e.preventDefault();
          handleToggleMute();
        } else if (key === 'n') {
          e.preventDefault();
          handleToggleMusic();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, mode, leaderboardOpen, startRun, handlePause, handleToggleMute, handleToggleMusic]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#101319]">
      {(phase === 'title' || mode !== 'fps') && (
        <GameCanvas
          mode={mode}
          level={level}
          phase={phase}
          runNonce={runNonce}
          bestScoreForMode={user ? progress.localBestScores[mode] : 0}
          aimSensitivity={fpsSensitivity}
          onHudUpdate={setHud}
          onRunComplete={handleRunComplete}
        />
      )}

      {mode === 'fps' && phase !== 'title' && (
        <FpsCanvas
          level={level}
          phase={phase}
          runNonce={runNonce}
          bestScoreForMode={user ? progress.localBestScores.fps : 0}
          fpsSensitivity={fpsSensitivity}
          onHudUpdate={setHud}
          onRunComplete={handleRunComplete}
        />
      )}

      {phase === 'title' && (
        <TitleScreen
          selectedMode={mode}
          selectedLevel={level}
          progress={progress}
          user={user}
          authLoading={authLoading}
          fpsSensitivity={fpsSensitivity}
          onChangeSensitivity={handleChangeSensitivity}
          onSelectMode={handleSelectMode}
          onSelectLevel={handleSelectLevel}
          onStart={() => startRun()}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <HudOverlay
          hud={hud}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
          onPause={handlePause}
          onRestart={() => startRun()}
        />
      )}

      <StatusModal
        phase={phase}
        summary={summary}
        user={user}
        callsign={progress.callsign}
        cloudSyncNote={cloudSyncNote}
        fpsSensitivity={fpsSensitivity}
        onChangeSensitivity={handleChangeSensitivity}
        onResume={() => {
          blurActiveElement();
          setPhase('playing');
          request2dPointerLock(mode);
        }}
        onRestart={() => startRun()}
        onNextLevel={() => startRun(level + 1)}
        onReturnTitle={handleReturnTitle}
        onOpenLeaderboard={() => setLeaderboardOpen(true)}
        onSignIn={() => void handleSignIn()}
      />

      <LeaderboardModal
        open={leaderboardOpen}
        initialMode={mode}
        refreshKey={leaderboardRevision}
        user={user}
        callsign={progress.callsign}
        onClose={() => setLeaderboardOpen(false)}
        onSignIn={() => void handleSignIn()}
        onSaveCallsign={handleSaveCallsign}
        onClearMyScores={handleClearMyScores}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ArcadeApp />
    </ErrorBoundary>
  );
}
