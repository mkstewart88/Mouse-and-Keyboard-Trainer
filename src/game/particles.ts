export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'square' | 'ring';
}

export interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext: string;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 180;
const MAX_POPUPS = 32;

export class ArcadeEffectsPool {
  public readonly particles: Particle[];
  public readonly popups: ScorePopup[];
  private particleCursor = 0;
  private popupCursor = 0;
  public trauma = 0;
  public hitstop = 0;
  public flashAlpha = 0;
  public flashColor = '#f3efe6';

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 0.4,
      color: '#f5b700',
      shape: 'square',
    }));

    this.popups = Array.from({ length: MAX_POPUPS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -48,
      text: '',
      subtext: '',
      color: '#f3efe6',
      life: 0,
      maxLife: 0.75,
    }));
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < MAX_POPUPS; i++) {
      this.popups[i].active = false;
    }
    this.trauma = 0;
    this.hitstop = 0;
    this.flashAlpha = 0;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public triggerHitstop(sec: number): void {
    this.hitstop = Math.max(this.hitstop, sec);
  }

  public triggerFlash(color: string, alpha = 0.22): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin = 70,
    speedMax = 240,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = 3 + Math.random() * 4;
      p.maxLife = 0.28 + Math.random() * 0.28;
      p.life = p.maxLife;
      p.color = color;
      p.shape = 'square';
    }
  }

  public spawnRing(x: number, y: number, color: string, size = 46): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = size;
    p.maxLife = 0.34;
    p.life = 0.34;
    p.color = color;
    p.shape = 'ring';
  }

  public spawnPopup(
    x: number,
    y: number,
    text: string,
    subtext: string,
    color: string,
  ): void {
    const pop = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.vy = -52;
    pop.text = text;
    pop.subtext = subtext;
    pop.color = color;
    pop.maxLife = 0.8;
    pop.life = 0.8;
  }

  public update(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.hitstop = Math.max(0, this.hitstop - dt);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.shape === 'square') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - Math.min(0.9, dt * 4.5);
        p.vy *= 1 - Math.min(0.9, dt * 4.5);
      }
    }

    for (let i = 0; i < MAX_POPUPS; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 1 - Math.min(0.9, dt * 2.2);
    }
  }

  public getShakeOffset(): { x: number; y: number } {
    if (this.trauma <= 0.001) return { x: 0, y: 0 };
    const mag = this.trauma * this.trauma * 10;
    return {
      x: (Math.random() * 2 - 1) * mag,
      y: (Math.random() * 2 - 1) * mag,
    };
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const ratio = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ratio);
      if (p.shape === 'ring') {
        const radius = p.size * (1.35 - ratio * 0.75);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (0.4 + ratio * 0.6);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      ctx.restore();
    }

    for (let i = 0; i < MAX_POPUPS; i++) {
      const pop = this.popups[i];
      if (!pop.active) continue;
      const ratio = pop.life / pop.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 18px "Chakra Petch", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0c0f15';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      if (pop.subtext) {
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.strokeText(pop.subtext, pop.x, pop.y + 16);
        ctx.fillStyle = '#f3efe6';
        ctx.fillText(pop.subtext, pop.x, pop.y + 16);
      }
      ctx.restore();
    }
  }
}
