import type { GameMode, GamePhase } from './types';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface MusicTrackProfile {
  bpm: number;
  chords: readonly (readonly number[])[];
  bass: readonly (number | null)[];
  arp: readonly (number | null)[];
  kickSteps: readonly number[];
  hatGain: number;
  padGain: number;
  leadGain: number;
  filterHz: number;
}

// Mode-specific harmonic grooves (MIDI note numbers)
const TRACK_PROFILES: Record<'title' | GameMode, MusicTrackProfile> = {
  // Calm ambient lounge pad + sparse warm keys (A minor9 / Fmaj7 / Cmaj7 / G6)
  title: {
    bpm: 92,
    chords: [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64, 69],
      [48, 52, 55, 59, 62],
      [55, 59, 62, 64, 69],
    ],
    bass: [45, null, null, null, 41, null, null, null, 36, null, null, null, 43, null, null, null],
    arp: [76, null, 72, null, 79, null, 71, null, 76, null, 74, null, 72, null, 67, null],
    kickSteps: [],
    hatGain: 0.012,
    padGain: 0.055,
    leadGain: 0.032,
    filterHz: 1100,
  },
  // Crisp upbeat lo-fi electro pulse for Target Blitz
  target: {
    bpm: 118,
    chords: [
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 67], // G
      [52, 55, 59, 62], // Em7
      [57, 60, 64, 67], // Am7
    ],
    bass: [41, null, 41, null, 43, null, 43, null, 40, null, 40, null, 45, null, 48, 45],
    arp: [72, 76, null, 79, 74, null, 79, 76, 71, 74, null, 76, 72, 76, 79, 81],
    kickSteps: [0, 4, 8, 12],
    hatGain: 0.026,
    padGain: 0.04,
    leadGain: 0.042,
    filterHz: 1650,
  },
  // Focused atmospheric pulse for Shift Maze
  maze: {
    bpm: 122,
    chords: [
      [50, 53, 57, 60], // Dm7
      [48, 52, 55, 59], // Cmaj7
      [46, 50, 53, 57], // Bbmaj7
      [45, 48, 52, 55], // Am7
    ],
    bass: [38, null, 38, 38, 36, null, 36, null, 34, null, 34, 34, 33, null, 33, 36],
    arp: [69, null, 72, null, 67, null, 71, null, 65, null, 69, null, 64, null, 67, 69],
    kickSteps: [0, 4, 8, 12, 14],
    hatGain: 0.03,
    padGain: 0.052,
    leadGain: 0.038,
    filterHz: 1380,
  },
  // Tight driving electronic pulse for Vector Rush
  vector: {
    bpm: 128,
    chords: [
      [52, 55, 59, 62], // Em7
      [48, 52, 55, 59], // Cmaj7
      [55, 59, 62, 66], // Gmaj7
      [50, 54, 57, 62], // D
    ],
    bass: [40, 40, null, 40, 36, 36, null, 36, 43, 43, null, 43, 38, 38, null, 42],
    arp: [76, 79, 83, null, 79, 76, 72, null, 79, 83, 86, null, 81, 78, 74, null],
    kickSteps: [0, 3, 4, 8, 10, 12, 14],
    hatGain: 0.032,
    padGain: 0.038,
    leadGain: 0.048,
    filterHz: 1950,
  },
  // Kinetic hybrid groove for Crossfire (WASD + Mouse Aim)
  crossfire: {
    bpm: 124,
    chords: [
      [50, 53, 57, 62], // Dm
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 60], // C
      [55, 59, 62, 67], // G
    ],
    bass: [38, null, 38, 41, 41, null, 41, null, 36, null, 36, 39, 43, null, 43, 41],
    arp: [74, null, 77, 81, 72, null, 76, 79, 72, 76, null, 79, 74, null, 79, 83],
    kickSteps: [0, 4, 8, 11, 12],
    hatGain: 0.032,
    padGain: 0.042,
    leadGain: 0.044,
    filterHz: 1850,
  },
  // Crisp mechanical-chill groove for Keystone (WASD + Action Keys)
  keystone: {
    bpm: 120,
    chords: [
      [57, 60, 64, 69], // Am
      [55, 59, 62, 67], // G
      [53, 57, 60, 64], // Fmaj7
      [52, 55, 59, 64], // Em
    ],
    bass: [45, null, 45, null, 43, null, 43, null, 41, null, 41, 43, 40, null, 40, 43],
    arp: [76, 72, null, 76, 74, 71, null, 74, 72, 69, null, 72, 71, 74, 76, null],
    kickSteps: [0, 4, 8, 12],
    hatGain: 0.028,
    padGain: 0.046,
    leadGain: 0.04,
    filterHz: 1700,
  },
  // Full high-energy focus soundtrack for Apex Ops
  apex: {
    bpm: 132,
    chords: [
      [48, 55, 60, 63], // Cm
      [46, 53, 58, 62], // Bb
      [44, 51, 56, 60], // Abmaj7
      [43, 50, 55, 58], // Gm7
    ],
    bass: [36, 36, null, 36, 34, 34, null, 34, 32, 32, null, 32, 31, 31, 34, 35],
    arp: [72, 75, 79, null, 70, 74, 77, null, 72, 75, 80, null, 79, 77, 74, 70],
    kickSteps: [0, 2, 4, 8, 10, 12, 14],
    hatGain: 0.036,
    padGain: 0.046,
    leadGain: 0.048,
    filterHz: 2150,
  },
  // Tight tactical 3D range groove for FPS Range
  fps: {
    bpm: 126,
    chords: [
      [45, 52, 57, 60], // Am
      [48, 55, 60, 64], // C
      [43, 50, 55, 59], // G
      [41, 48, 53, 57], // F
    ],
    bass: [33, null, 33, 36, 36, null, 36, null, 31, null, 31, 33, 29, null, 29, 31],
    arp: [69, null, 72, 76, 67, null, 71, 74, 69, null, 74, 79, 64, null, 69, 72],
    kickSteps: [0, 4, 7, 8, 12, 15],
    hatGain: 0.034,
    padGain: 0.042,
    leadGain: 0.044,
    filterHz: 2050,
  },
};

class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private unlocked = false;

  private phase: GamePhase = 'title';
  private mode: GameMode = 'target';
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.unlocked = true;
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume();
        }
        this.updateMixTargets();
        this.startScheduler();
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    this.updateMixTargets();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.updateMixTargets();
    return this.muted;
  }

  public toggleMusic(): boolean {
    this.musicMuted = !this.musicMuted;
    this.updateMixTargets();
    return this.musicMuted;
  }

  public setContext(phase: GamePhase, mode: GameMode): void {
    const modeChanged = this.mode !== mode;
    this.phase = phase;
    this.mode = mode;
    if (modeChanged && this.ctx) {
      this.stepIndex = 0;
      this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.08);
    }
    this.updateMixTargets();
  }

  private ensureContext(): AudioContext | null {
    if (!this.unlocked || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Master bus with soft compressor so SFX & music glue cleanly without clipping
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime);
      this.sfxGain.gain.setValueAtTime(0.95, this.ctx.currentTime);
      this.musicGain.gain.setValueAtTime(this.targetMusicGain(), this.ctx.currentTime);

      // Cached 1.5s white-noise buffer for organic clicks, cracks, hats, and explosions
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private targetMusicGain(): number {
    if (this.muted || this.musicMuted) return 0;
    if (this.phase === 'playing') return 0.36;
    if (this.phase === 'title') return 0.24;
    if (this.phase === 'gameover') return 0.14;
    return 0.08; // gently ducked while paused
  }

  private updateMixTargets(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.04);
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(this.targetMusicGain(), now, 0.12);
  }

  private startScheduler(): void {
    if (this.schedulerId !== null || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.schedulerId = window.setInterval(() => this.tickMusic(), 50);
  }

  private tickMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    if (this.muted || this.musicMuted) {
      this.nextStepTime = ctx.currentTime + 0.12;
      return;
    }

    const trackKey = this.phase === 'title' ? 'title' : this.mode;
    const profile = TRACK_PROFILES[trackKey];
    const stepDuration = 60 / profile.bpm / 4; // 16th notes
    const scheduleAhead = 0.16;

    // Reset if tab was backgrounded
    if (this.nextStepTime < ctx.currentTime - 0.1) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }

    while (this.nextStepTime < ctx.currentTime + scheduleAhead) {
      this.scheduleMusicStep(ctx, this.musicGain, profile, this.stepIndex, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    bus: GainNode,
    profile: MusicTrackProfile,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const bar = Math.floor(step / 16) % profile.chords.length;
    const beatStep = step % 16;

    // Warm chord pad swell on bar downbeat
    if (beatStep === 0) {
      const chord = profile.chords[bar];
      const padDur = stepDur * 15.5;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(profile.filterHz * 0.55, time);
      filter.frequency.linearRampToValueAtTime(profile.filterHz * 0.78, time + padDur * 0.45);
      filter.frequency.linearRampToValueAtTime(profile.filterHz * 0.45, time + padDur);
      filter.connect(bus);

      chord.forEach((note, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(note), time);
        osc.detune.setValueAtTime((idx - 2) * 3.5, time);

        const peak = profile.padGain / Math.sqrt(chord.length);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(peak, time + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

        osc.connect(g);
        g.connect(filter);
        osc.start(time);
        osc.stop(time + padDur + 0.05);
      });
    }

    // Warm muted analog bassline
    const bassNote = profile.bass[beatStep];
    if (bassNote !== null) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassNote), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, time);
      filter.frequency.exponentialRampToValueAtTime(140, time + stepDur * 1.4);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.16, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.6);

      osc.connect(filter);
      filter.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + stepDur * 1.7);
    }

    // Soft plucked melodic pulse (ducked subtly on title)
    const arpNote = profile.arp[beatStep];
    if (arpNote !== null && (this.phase === 'playing' || beatStep % 2 === 0)) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(arpNote), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(profile.filterHz, time);

      const dur = stepDur * (this.phase === 'title' ? 2.4 : 1.35);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(profile.leadGain, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(filter);
      filter.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    }

    // Soft modern punch kick
    if (this.phase === 'playing' && profile.kickSteps.includes(beatStep)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.24, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

      osc.connect(g);
      g.connect(bus);
      osc.start(time);
      osc.stop(time + 0.18);
    }

    // Subtle brushed shaker / hi-hat on off-beats
    if (this.noiseBuffer && beatStep % 2 === 1 && profile.hatGain > 0) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(6200, time);

      const g = ctx.createGain();
      const accent = beatStep % 4 === 2 ? 1.2 : 0.72;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(profile.hatGain * accent, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

      src.connect(filter);
      filter.connect(g);
      g.connect(bus);
      src.start(time);
      src.stop(time + 0.05);
    }
  }

  private getSfxBus(): { ctx: AudioContext; bus: GainNode } | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    return { ctx, bus: this.sfxGain };
  }

  private playFilteredTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    options?: {
      endFreq?: number;
      filterHz?: number;
      filterEndHz?: number;
      delaySec?: number;
      attackSec?: number;
    },
  ): void {
    const out = this.getSfxBus();
    if (!out) return;
    const { ctx, bus } = out;

    const now = ctx.currentTime + (options?.delaySec ?? 0);
    const attack = options?.attackSec ?? 0.005;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (options?.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, options.endFreq), now + durationSec);
    }

    filter.type = 'lowpass';
    const startCut = options?.filterHz ?? 3200;
    filter.frequency.setValueAtTime(startCut, now);
    if (options?.filterEndHz !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(120, options.filterEndHz),
        now + durationSec,
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  private playNoiseBurst(
    durationSec: number,
    volume: number,
    filterType: BiquadFilterType,
    freq: number,
    options?: { endFreq?: number; q?: number; delaySec?: number },
  ): void {
    const out = this.getSfxBus();
    if (!out || !this.noiseBuffer) return;
    const { ctx, bus } = out;

    const now = ctx.currentTime + (options?.delaySec ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    if (options?.endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, options.endFreq), now + durationSec);
    }
    if (options?.q !== undefined) {
      filter.Q.setValueAtTime(options.q, now);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  private jitter(base: number, amount = 0.045): number {
    return base * (1 + (Math.random() * 2 - 1) * amount);
  }

  // Soft woody air-pop when a target enters the board
  public playTargetSpawn(): void {
    this.playFilteredTone(this.jitter(290), 0.075, 'sine', 0.06, {
      endFreq: 420,
      filterHz: 1100,
    });
    this.playNoiseBurst(0.032, 0.025, 'bandpass', 1400, { q: 1.4 });
  }

  // Crisp, tactile modern hit feedback — warm chime + muted click snap
  public playTargetHit(zone: 'BULLSEYE' | 'INNER' | 'OUTER', streak: number): void {
    const pentatonic = [0, 2, 4, 7, 9, 12, 14, 16];
    const semi = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, streak % pentatonic.length))];
    const boost = Math.pow(2, semi / 12);

    // Subtle percussive transient click
    this.playNoiseBurst(0.024, 0.09, 'bandpass', 2200, { q: 1.2 });

    if (zone === 'BULLSEYE') {
      this.playFilteredTone(this.jitter(523.25 * Math.min(1.5, boost), 0.015), 0.16, 'sine', 0.16, {
        filterHz: 3400,
      });
      this.playFilteredTone(this.jitter(783.99 * Math.min(1.5, boost), 0.015), 0.2, 'triangle', 0.11, {
        filterHz: 2600,
        delaySec: 0.03,
      });
      this.playFilteredTone(150, 0.06, 'sine', 0.14, { endFreq: 72 });
    } else if (zone === 'INNER') {
      this.playFilteredTone(this.jitter(392 * Math.min(1.5, boost), 0.02), 0.12, 'triangle', 0.13, {
        filterHz: 2200,
      });
      this.playFilteredTone(135, 0.055, 'sine', 0.1, { endFreq: 68 });
    } else {
      this.playFilteredTone(this.jitter(293.66 * Math.min(1.4, boost), 0.025), 0.09, 'sine', 0.11, {
        endFreq: 240,
        filterHz: 1400,
      });
    }
  }

  // Soft muted low thump instead of harsh buzzer
  public playMiss(): void {
    this.playFilteredTone(165, 0.14, 'sine', 0.14, { endFreq: 86, filterHz: 420 });
    this.playNoiseBurst(0.06, 0.045, 'lowpass', 520);
  }

  // Warm crystalline kalimba double-chime for Data Orbs
  public playOrbPickup(): void {
    this.playFilteredTone(this.jitter(659.25, 0.02), 0.14, 'sine', 0.12, { filterHz: 3200 });
    this.playFilteredTone(this.jitter(987.77, 0.02), 0.22, 'sine', 0.1, {
      filterHz: 3600,
      delaySec: 0.055,
    });
  }

  // Understated mechanical click for gate shift warning
  public playGateTelegraph(): void {
    this.playNoiseBurst(0.018, 0.06, 'bandpass', 2900, { q: 3.5 });
    this.playFilteredTone(480, 0.04, 'sine', 0.04, { endFreq: 420 });
  }

  // Smooth hydraulic swoosh when maze gates toggle
  public playGateShift(): void {
    this.playNoiseBurst(0.22, 0.085, 'bandpass', 920, { endFreq: 240, q: 1.1 });
    this.playFilteredTone(115, 0.16, 'sine', 0.11, { endFreq: 56, filterHz: 320 });
  }

  // Cinematic layered impact boom + filtered roar + debris crackle
  public playExplosion(): void {
    this.playFilteredTone(128, 0.52, 'sine', 0.34, { endFreq: 28, filterHz: 360 });
    this.playNoiseBurst(0.46, 0.28, 'lowpass', 1100, { endFreq: 140 });
    this.playNoiseBurst(0.18, 0.16, 'bandpass', 1900, { endFreq: 420, q: 0.9, delaySec: 0.02 });
    this.playNoiseBurst(0.12, 0.11, 'highpass', 2600, { delaySec: 0.09 });
    this.playNoiseBurst(0.08, 0.08, 'highpass', 3200, { delaySec: 0.19 });
  }

  // Heavy dull warning thud for decoy mines
  public playHazardHit(): void {
    this.playFilteredTone(145, 0.22, 'triangle', 0.18, { endFreq: 68, filterHz: 460 });
    this.playFilteredTone(108, 0.24, 'sine', 0.16, { endFreq: 54, delaySec: 0.02 });
    this.playNoiseBurst(0.12, 0.1, 'lowpass', 620);
  }

  // Ceramic/metallic crack on the first hit of an armored target
  public playArmorCrack(): void {
    this.playNoiseBurst(0.055, 0.16, 'highpass', 2200);
    this.playFilteredTone(this.jitter(880, 0.04), 0.09, 'triangle', 0.1, {
      endFreq: 490,
      filterHz: 2800,
    });
    this.playFilteredTone(this.jitter(1340, 0.04), 0.075, 'sine', 0.07, {
      endFreq: 820,
      delaySec: 0.015,
    });
  }

  // Airy cascading glass-pluck trio when a splitter bursts
  public playTargetSplit(): void {
    this.playNoiseBurst(0.045, 0.09, 'bandpass', 2400, { q: 1.5 });
    this.playFilteredTone(this.jitter(523.25, 0.03), 0.1, 'sine', 0.11, { endFreq: 659.25 });
    this.playFilteredTone(this.jitter(659.25, 0.03), 0.11, 'sine', 0.1, {
      endFreq: 783.99,
      delaySec: 0.03,
    });
    this.playFilteredTone(this.jitter(783.99, 0.03), 0.13, 'sine', 0.09, {
      endFreq: 1046.5,
      delaySec: 0.06,
    });
  }

  // Tactile mechanical key-switch lock + warm interval chime for Vector Rush
  public playVectorLock(isDiagonal: boolean, streak: number): void {
    const scale = Math.min(1.38, 1 + streak * 0.028);
    this.playNoiseBurst(0.018, 0.095, 'bandpass', 2600, { q: 2.0 });
    this.playFilteredTone(this.jitter(440 * scale, 0.015), 0.12, 'triangle', 0.12, {
      filterHz: 2200,
    });
    if (isDiagonal) {
      this.playFilteredTone(this.jitter(554.37 * scale, 0.015), 0.15, 'sine', 0.11, {
        filterHz: 2600,
        delaySec: 0.028,
      });
    }
  }

  // Warm electric-piano Cmaj9 arpeggio chord on level clear
  public playLevelClear(): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((n, idx) => {
      this.playFilteredTone(n, 0.42, 'sine', 0.11, {
        filterHz: 2600,
        delaySec: idx * 0.075,
        attackSec: 0.014,
      });
      this.playFilteredTone(n * 0.5, 0.36, 'triangle', 0.045, {
        filterHz: 1400,
        delaySec: idx * 0.075,
        attackSec: 0.018,
      });
    });
  }

  // Calm descending warm minor-7th cadence on run fail/timeout
  public playGameOver(): void {
    const notes = [440, 392, 329.63, 261.63];
    notes.forEach((n, idx) => {
      this.playFilteredTone(n, 0.34, 'triangle', 0.095, {
        filterHz: 1200,
        endFreq: n * 0.985,
        delaySec: idx * 0.1,
        attackSec: 0.015,
      });
    });
  }

  // Crisp subtle UI tap
  public playUiSelect(): void {
    this.playNoiseBurst(0.016, 0.055, 'bandpass', 2100, { q: 2.2 });
    this.playFilteredTone(520, 0.05, 'sine', 0.065, { endFreq: 640 });
  }

  // Agile air whoosh for Shift Dash
  public playDash(): void {
    this.playNoiseBurst(0.18, 0.14, 'bandpass', 1800, { endFreq: 480, q: 1.0 });
    this.playFilteredTone(320, 0.12, 'sine', 0.09, { endFreq: 140 });
  }

  // Resonant shockwave pulse for Spacebar Pulse/Jump
  public playPulse(): void {
    this.playFilteredTone(220, 0.24, 'sine', 0.18, { endFreq: 75, filterHz: 900 });
    this.playNoiseBurst(0.14, 0.09, 'lowpass', 950, { endFreq: 240 });
  }

  // Crisp mechanical slide-click reload for E key
  public playReload(): void {
    this.playNoiseBurst(0.03, 0.1, 'bandpass', 2800, { q: 2.5 });
    this.playFilteredTone(380, 0.06, 'triangle', 0.09, { endFreq: 520, delaySec: 0.045 });
    this.playFilteredTone(640, 0.075, 'sine', 0.1, { endFreq: 780, delaySec: 0.11 });
  }

  // Expanding sub + shimmer for Q EMP blast
  public playEmp(): void {
    this.playFilteredTone(520, 0.36, 'sine', 0.16, { endFreq: 64, filterHz: 2400 });
    this.playFilteredTone(1040, 0.28, 'triangle', 0.09, { endFreq: 240, delaySec: 0.02 });
    this.playNoiseBurst(0.28, 0.14, 'bandpass', 2200, { endFreq: 360, q: 0.8 });
  }

  // Subtle empty-clip mechanical click when shooting at 0 ammo
  public playDryClick(): void {
    this.playNoiseBurst(0.015, 0.085, 'highpass', 3400);
    this.playFilteredTone(340, 0.028, 'triangle', 0.06, { endFreq: 180 });
  }

  // Uplifting three-note chime for F supply beacon interaction
  public playHackSuccess(): void {
    this.playFilteredTone(587.33, 0.12, 'sine', 0.12);
    this.playFilteredTone(783.99, 0.14, 'sine', 0.11, { delaySec: 0.05 });
    this.playFilteredTone(1174.66, 0.22, 'sine', 0.11, { delaySec: 0.1 });
  }

  // Crisp mechanical click-clack when swapping FPS weapons [1-3]
  public playWeaponSwitch(slot: 1 | 2 | 3): void {
    const base = slot === 1 ? 460 : slot === 2 ? 320 : 620;
    this.playNoiseBurst(0.02, 0.09, 'bandpass', 2400, { q: 2.4 });
    this.playFilteredTone(base, 0.055, 'triangle', 0.08, { endFreq: base * 1.25 });
  }

  // Punchy tactical carbine / shotgun / railgun shot transients for FPS Range
  public playFpsShot(weaponId: 1 | 2 | 3): void {
    if (weaponId === 1) {
      this.playNoiseBurst(0.06, 0.16, 'bandpass', 1800, { endFreq: 420, q: 0.9 });
      this.playFilteredTone(190, 0.075, 'triangle', 0.14, { endFreq: 68 });
    } else if (weaponId === 2) {
      this.playNoiseBurst(0.14, 0.24, 'lowpass', 2200, { endFreq: 210 });
      this.playFilteredTone(140, 0.14, 'sine', 0.22, { endFreq: 42 });
    } else {
      this.playNoiseBurst(0.09, 0.16, 'highpass', 2600);
      this.playFilteredTone(980, 0.18, 'sine', 0.18, { endFreq: 180, filterHz: 3600 });
    }
  }

  // Resonant sonar recon sweep [Q]
  public playSonarPing(): void {
    this.playFilteredTone(740, 0.28, 'sine', 0.13, { endFreq: 1180, filterHz: 3400 });
    this.playFilteredTone(1480, 0.36, 'sine', 0.07, { endFreq: 980, delaySec: 0.06 });
  }

  // Jump hop / spring impulse [Space]
  public playJump(): void {
    this.playNoiseBurst(0.04, 0.05, 'bandpass', 900, { q: 1.2 });
    this.playFilteredTone(210, 0.09, 'sine', 0.08, { endFreq: 340 });
  }
}

export const arcadeAudio = new ArcadeAudioEngine();
