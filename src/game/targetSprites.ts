import { getTargetPopScale } from './rules';
import type { TargetKind } from './types';

export interface TargetSpriteInput {
  kind: TargetKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  ageMs: number;
  lifetimeMs: number;
  phase: number;
}

/**
 * Shared retro-modern vector target sprite renderer for Target Blitz, Crossfire, and Apex Ops.
 * Includes spring pop-in animation, low-time urgency pulse, and crisp silhouette differentiation.
 */
export function drawTargetSprite(
  ctx: CanvasRenderingContext2D,
  t: TargetSpriteInput,
  showLabel = true,
): void {
  const remainRatio = Math.max(0, 1 - t.ageMs / Math.max(1, t.lifetimeMs));
  const scale = getTargetPopScale(t.ageMs, t.lifetimeMs);
  const r = t.radius;

  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.scale(scale, scale);

  // Soft grounded glow halo under active high-value targets
  if (t.kind === 'bonus' || t.kind === 'sniper' || t.kind === 'blinker') {
    const glowColor =
      t.kind === 'bonus'
        ? 'rgba(245, 183, 0, 0.22)'
        : t.kind === 'sniper'
          ? 'rgba(56, 189, 248, 0.22)'
          : 'rgba(236, 72, 153, 0.22)';
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
    ctx.fill();
  }

  if (t.kind === 'hazard') {
    // Pulsing spiked decoy mine (DO NOT CLICK)
    const spin = t.ageMs * 0.0022 + t.phase;
    const pulse = 0.94 + Math.sin(t.ageMs * 0.015) * 0.06;
    ctx.save();
    ctx.rotate(spin);
    ctx.fillStyle = '#5e1a22';
    ctx.strokeStyle = '#e8453c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes;
      const sr = i % 2 === 0 ? r * 1.12 * pulse : r * 0.86;
      if (i === 0) ctx.moveTo(Math.cos(a) * sr, Math.sin(a) * sr);
      else ctx.lineTo(Math.cos(a) * sr, Math.sin(a) * sr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#240b0e';
    ctx.strokeStyle = '#e8453c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ff6b63';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    const xr = r * 0.39;
    ctx.beginPath();
    ctx.moveTo(-xr, -xr);
    ctx.lineTo(xr, xr);
    ctx.moveTo(xr, -xr);
    ctx.lineTo(-xr, xr);
    ctx.stroke();

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff938c';
      ctx.fillText('AVOID', 0, r + 24);
    }
  } else if (t.kind === 'bonus') {
    // Rotating golden starburst emblem (1.8×)
    const rot = t.ageMs * 0.0028 + t.phase;
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#ffe88a');
    grad.addColorStop(0.6, '#f5b700');
    grad.addColorStop(1, '#c47b00');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const sr = i % 2 === 0 ? r * 0.66 : r * 0.26;
      if (i === 0) ctx.moveTo(Math.cos(ang) * sr, Math.sin(ang) * sr);
      else ctx.lineTo(Math.cos(ang) * sr, Math.sin(ang) * sr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#101319';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5b700';
      ctx.fillText('1.8×', 0, r + 23);
    }
  } else if (t.kind === 'sniper') {
    // Precision cyan crystal diamond with rotating corner sight brackets (1.55×)
    const rot = t.ageMs * 0.002 + t.phase;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    const b = r * 1.06;
    const bl = r * 0.34;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx * (b - bl), sy * b);
      ctx.lineTo(sx * b, sy * b);
      ctx.lineTo(sx * b, sy * (b - bl));
      ctx.stroke();
    }
    ctx.restore();

    // Faceted diamond body
    ctx.fillStyle = '#0f2736';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96);
    ctx.lineTo(r * 0.96, 0);
    ctx.lineTo(0, r * 0.96);
    ctx.lineTo(-r * 0.96, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.56);
    ctx.lineTo(r * 0.56, 0);
    ctx.lineTo(0, r * 0.56);
    ctx.lineTo(-r * 0.56, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f5b700';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r * 0.24), 0, Math.PI * 2);
    ctx.fill();

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('1.55×', 0, r + 24);
    }
  } else if (t.kind === 'blinker') {
    // Phase-shift holographic orb that teleports once mid-life
    const flicker = 0.86 + Math.sin(t.ageMs * 0.024) * 0.14;
    ctx.globalAlpha = flicker;

    ctx.fillStyle = '#2d1230';
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner dashed phase ring
    ctx.save();
    ctx.rotate(-t.ageMs * 0.005);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f9a8d4';
      ctx.fillText('BLINK', 0, r + 23);
    }
  } else if (t.kind === 'shrinker') {
    // Contracting mechanical iris target
    ctx.fillStyle = '#1f1c16';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 6 rotating shutter blades closing inward
    ctx.save();
    ctx.rotate(t.ageMs * 0.0022 + (1 - remainRatio) * 1.4);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      ctx.lineTo(Math.cos(a + 0.45) * r * 0.94, Math.sin(a + 0.45) * r * 0.94);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fill();

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fdba74';
      ctx.fillText('SHRINK', 0, r + 23);
    }
  } else if (t.kind === 'armored') {
    const intact = t.hp > 1;
    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0c0f15';
    ctx.stroke();

    ctx.fillStyle = intact ? '#2b4a6e' : '#e8453c';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f5b700';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Rotating segmented outer armor ring
    ctx.save();
    ctx.rotate(t.ageMs * (intact ? 0.0014 : -0.002));
    ctx.strokeStyle = intact ? '#4da3ff' : '#f5b700';
    ctx.lineWidth = intact ? 6 : 3;
    ctx.setLineDash(intact ? [14, 6] : [8, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (!intact) {
      ctx.strokeStyle = '#0c0f15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, -r * 0.42);
      ctx.lineTo(-r * 0.1, -r * 0.08);
      ctx.lineTo(r * 0.22, r * 0.18);
      ctx.lineTo(r * 0.62, r * 0.52);
      ctx.stroke();
    }

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = intact ? '#7cc0ff' : '#f5b700';
      ctx.fillText(intact ? '2× HIT' : '1 LEFT', 0, r + 24);
    }
  } else if (t.kind === 'erratic') {
    const spin = t.ageMs * 0.008 + t.phase;
    ctx.fillStyle = 'rgba(197, 128, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(Math.cos(spin) * 5, Math.sin(spin) * 5, r * 0.98, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#261838';
    ctx.strokeStyle = '#c580ff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c580ff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      const a = spin + k * Math.PI;
      ctx.fillStyle = '#e7c6ff';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d8a6ff';
      ctx.fillText('ZIGZAG', 0, r + 23);
    }
  } else if (t.kind === 'splitter') {
    ctx.fillStyle = '#112a24';
    ctx.strokeStyle = '#2ee59d';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const orbSpin = t.ageMs * 0.0042 + t.phase;
    // Energy tether lines linking the 3 cluster cores
    ctx.strokeStyle = 'rgba(46, 229, 157, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = orbSpin + (k * Math.PI * 2) / 3;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r * 0.44), Math.sin(a) * (r * 0.44));
    }
    ctx.stroke();

    for (let k = 0; k < 3; k++) {
      const a = orbSpin + (k * Math.PI * 2) / 3;
      const px = Math.cos(a) * (r * 0.44);
      const py = Math.sin(a) * (r * 0.44);
      ctx.fillStyle = '#f3efe6';
      ctx.strokeStyle = '#0c0f15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2ee59d';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#f5b700';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (showLabel) {
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2ee59d';
      ctx.fillText('SPLIT', 0, r + 23);
    }
  } else if (t.kind === 'mini') {
    ctx.fillStyle = '#f3efe6';
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2ee59d';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f5b700';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Standard crisp retro bullseye with subtle top-left sheen
    ctx.fillStyle = '#f3efe6';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0c0f15';
    ctx.stroke();

    ctx.fillStyle = '#e8453c';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0c0f15';
    ctx.stroke();

    ctx.fillStyle = '#f5b700';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle specular highlight arc
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, -Math.PI * 0.82, -Math.PI * 0.42);
    ctx.stroke();

    ctx.fillStyle = '#101319';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Depleting lifetime halo arc
  const ringColor =
    t.kind === 'hazard'
      ? '#6d768a'
      : remainRatio > 0.5
        ? '#2ee59d'
        : remainRatio > 0.25
          ? '#f5b700'
          : '#e8453c';
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.arc(0, 0, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remainRatio);
  ctx.stroke();

  ctx.restore();
}
