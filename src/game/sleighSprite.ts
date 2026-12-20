export interface SleighSpriteOptions {
  /** Base half-length scale in pixels (22 works well for arena; ~cellSize*0.34 for maze). */
  radius: number;
  facingAngle: number;
  speedRatio: number;
  time: number;
  dashActive?: boolean;
  focusHeld?: boolean;
}

/**
 * Draws a crisp top-down Santa's Sleigh sprite facing +X in local rotated coordinates.
 * Matches Input Arcade's dark-outline vector cabinet aesthetic with gold runners,
 * crimson chassis, wrapped gift cargo, Santa hat & beard, and festive stardust trails.
 */
export function drawSantaSleigh(
  ctx: CanvasRenderingContext2D,
  opts: SleighSpriteOptions,
): void {
  const { radius, facingAngle, speedRatio, time, dashActive = false, focusHeld = false } = opts;
  const s = radius / 22;
  const flicker = 0.86 + Math.sin(time * 38) * 0.14;

  ctx.save();
  ctx.rotate(facingAngle);
  ctx.scale(s, s);

  // 1. Magic sleigh stardust / exhaust plumes behind the runners
  const flameLen = (dashActive ? 28 : 9 + speedRatio * 14) * flicker;
  const magicPrimary = dashActive ? '#2ee59d' : focusHeld ? '#f5b700' : '#7dd3fc';
  const magicSecondary = dashActive ? '#f5b700' : '#fde68a';

  for (const ry of [-10, 10]) {
    ctx.fillStyle = magicPrimary;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(-13, ry - 2.6);
    ctx.lineTo(-13 - flameLen, ry);
    ctx.lineTo(-13, ry + 2.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = magicSecondary;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(-13, ry - 1.2);
    ctx.lineTo(-13 - flameLen * 0.56, ry);
    ctx.lineTo(-13, ry + 1.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Center stardust shimmer
  if (speedRatio > 0.12 || dashActive) {
    const sparkleX = -17 - ((time * 40) % 10);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(sparkleX, Math.sin(time * 18) * 3.5, dashActive ? 2.4 : 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Twin curved gold sleigh runners with upturned front curls
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const ry = side * 12.2;
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-15.5, ry);
    ctx.lineTo(13, ry);
    ctx.quadraticCurveTo(21.5, ry, 20.5, ry - side * 5.2);
    ctx.stroke();

    ctx.strokeStyle = '#f5b700';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-15.5, ry);
    ctx.lineTo(13, ry);
    ctx.quadraticCurveTo(21.5, ry, 20.5, ry - side * 5.2);
    ctx.stroke();

    // Cross struts connecting runners to sleigh hull
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, side * 8.5);
    ctx.lineTo(-8, ry);
    ctx.moveTo(6, side * 8);
    ctx.lineTo(6, ry);
    ctx.stroke();
  }

  // 3. Crimson lacquered sleigh body with gold trim
  ctx.fillStyle = focusHeld ? '#f59e0b' : '#e8453c';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.quadraticCurveTo(17, -9.5, 6, -9.8);
  ctx.lineTo(-12.5, -10.4);
  ctx.quadraticCurveTo(-16.5, -6, -15.5, 0);
  ctx.quadraticCurveTo(-16.5, 6, -12.5, 10.4);
  ctx.lineTo(6, 9.8);
  ctx.quadraticCurveTo(17, 9.5, 21, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner dark crimson cockpit floor & gold inner rail highlight
  ctx.fillStyle = '#7f1d1d';
  ctx.strokeStyle = '#f5b700';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(14.5, 0);
  ctx.quadraticCurveTo(11, -6.5, 4, -6.8);
  ctx.lineTo(-11, -7.2);
  ctx.lineTo(-11, 7.2);
  ctx.lineTo(4, 6.8);
  ctx.quadraticCurveTo(11, 6.5, 14.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold reins leading forward to sleigh prow
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(4.5, -4.5);
  ctx.quadraticCurveTo(11, -3.5, 18.5, -1.2);
  ctx.moveTo(4.5, 4.5);
  ctx.quadraticCurveTo(11, 3.5, 18.5, 1.2);
  ctx.stroke();

  // 4. Festive cargo bay in rear: toy sack + wrapped presents
  // Burlap toy sack
  ctx.fillStyle = '#b45309';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-8, -2.2, 4.4, 3.8, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Emerald gift parcel with gold ribbon
  ctx.fillStyle = '#2ee59d';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-10.8, 1.2, 5.4, 5.2);
  ctx.strokeRect(-10.8, 1.2, 5.4, 5.2);
  ctx.fillStyle = '#f5b700';
  ctx.fillRect(-8.6, 1.2, 1.1, 5.2);
  ctx.fillRect(-10.8, 3.2, 5.4, 1.1);

  // Sky-blue gift parcel with red ribbon
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-5.8, -6.2, 4.4, 4.2);
  ctx.strokeRect(-5.8, -6.2, 4.4, 4.2);
  ctx.fillStyle = '#e8453c';
  ctx.fillRect(-4.1, -6.2, 1, 4.2);

  // 5. Santa Claus seated at the helm
  // Red shoulders & white fur cuffs
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0.5, 0, 4.6, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // White gloved hands gripping reins
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(4.8, -4.3, 1.7, 0, Math.PI * 2);
  ctx.arc(4.8, 4.3, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy white beard peeking forward under hat brim
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(3.6, 0, 3.2, 3.4, 0, -Math.PI * 0.65, Math.PI * 0.65);
  ctx.fill();

  // Santa's red hat + crisp white fur brim + trailing white pom-pom
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(1.2, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = dashActive ? '#2ee59d' : '#ef4444';
  ctx.beginPath();
  ctx.moveTo(4.2, 0);
  ctx.quadraticCurveTo(2.4, -3.5, -1.2, -2.8);
  ctx.lineTo(-4.8, 0.4 + Math.sin(time * 9) * 0.7);
  ctx.lineTo(-1.2, 2.8);
  ctx.quadraticCurveTo(2.4, 3.5, 4.2, 0);
  ctx.closePath();
  ctx.fill();

  // Hat pom-pom
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0c0f15';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-5.2, 0.5 + Math.sin(time * 9) * 0.7, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
