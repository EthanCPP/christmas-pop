// Shared sticker-style drawing helpers: thick dark purple outline, bright
// flat colours, one white highlight, simple shading, standard face.

export const OUTLINE = '#33204a';

export function outlineWidth(r: number): number {
  // About 5% of the object width.
  return Math.max(2, r * 2 * 0.05);
}

export function stickerPath(
  ctx: CanvasRenderingContext2D,
  path: () => void,
  fill: string | CanvasGradient,
  r: number,
): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = outlineWidth(r);
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

// One white highlight blob, upper-left.
export function highlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = -0.6,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  ctx.restore();
}

// Simple shading: a darker arc along the bottom.
export function shade(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.45, r * 0.72, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) * (1 - amount));
  const g = Math.max(0, ((n >> 8) & 255) * (1 - amount));
  const b = Math.max(0, (n & 255) * (1 - amount));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Faces: two oval eyes with a white glint, pink cheeks, a small smile.
export function face(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  opts: { smile?: boolean; eyesClosed?: boolean } = {},
): void {
  const eyeR = r * 0.11;
  const dx = r * 0.32;
  const dy = -r * 0.08;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    if (opts.eyesClosed) {
      ctx.moveTo(x + s * dx - eyeR, y + dy);
      ctx.quadraticCurveTo(x + s * dx, y + dy + eyeR, x + s * dx + eyeR, y + dy);
      ctx.lineWidth = eyeR * 0.7;
      ctx.strokeStyle = OUTLINE;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      ctx.ellipse(x + s * dx, y + dy, eyeR * 0.8, eyeR * 1.15, 0, 0, Math.PI * 2);
      ctx.fillStyle = OUTLINE;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + s * dx - eyeR * 0.25, y + dy - eyeR * 0.4, eyeR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }
  // Pink cheeks.
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + s * r * 0.52, y + r * 0.16, r * 0.13, r * 0.09, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,140,170,0.55)';
    ctx.fill();
  }
  // Small smile.
  if (opts.smile !== false) {
    ctx.beginPath();
    ctx.arc(x, y + r * 0.18, r * 0.2, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.lineWidth = r * 0.07;
    ctx.strokeStyle = OUTLINE;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

export function starPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  points = 5,
  rot = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}