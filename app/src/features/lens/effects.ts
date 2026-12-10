/**
 * Effets dessinés sur le visage (canvas 2D), à partir des 478 points de MediaPipe Face Landmarker
 * convertis en pixels de sortie. Toutes les tailles sont relatives à la largeur du visage :
 * l'effet suit la tête (position, taille, inclinaison) et la bouche (ouverture).
 */
import type { FaceEffect, Mood } from './filters';

type P = { x: number; y: number };

export interface Face {
  center: P;
  top: P;
  chin: P;
  nose: P;
  eyeL: P;
  eyeR: P;
  cheekL: P;
  cheekR: P;
  mouthTop: P;
  mouthBottom: P;
  width: number;
  angle: number;
  mouthOpen: number;
}

const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

export function faceFrame(pts: P[]): Face {
  let eyeA = pts.length > 473 ? pts[468] : mid(pts[33], pts[133]);
  let eyeB = pts.length > 473 ? pts[473] : mid(pts[263], pts[362]);
  let cheekA = pts[234];
  let cheekB = pts[454];
  if (eyeA.x > eyeB.x) [eyeA, eyeB] = [eyeB, eyeA];
  if (cheekA.x > cheekB.x) [cheekA, cheekB] = [cheekB, cheekA];
  const width = dist(pts[234], pts[454]);
  return {
    center: mid(eyeA, eyeB),
    top: pts[10],
    chin: pts[152],
    nose: pts[4],
    eyeL: eyeA,
    eyeR: eyeB,
    cheekL: cheekA,
    cheekR: cheekB,
    mouthTop: pts[13],
    mouthBottom: pts[14],
    width,
    angle: Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x),
    mouthOpen: dist(pts[13], pts[14]) / Math.max(1, width),
  };
}

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

/** Place l'origine en `p`, tournée comme la tête. */
function at(ctx: CanvasRenderingContext2D, p: P, angle: number, draw: () => void) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  draw();
  ctx.restore();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), rot, 0, Math.PI * 2);
}

function emoji(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, size: number, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `${Math.round(size)}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, 0, 0);
  ctx.restore();
}

function softShadow(ctx: CanvasRenderingContext2D, s: number) {
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = s * 0.04;
  ctx.shadowOffsetY = s * 0.01;
}

function triangleEar(ctx: CanvasRenderingContext2D, side: 1 | -1, s: number, outer: string, inner: string, tip?: string) {
  const bx = side * 0.33 * s;
  ctx.save();
  ctx.translate(bx, -0.02 * s);
  ctx.rotate(side * 0.28);
  ctx.beginPath();
  ctx.moveTo(-0.17 * s, 0);
  ctx.quadraticCurveTo(-0.08 * s, -0.3 * s, 0, -0.42 * s);
  ctx.quadraticCurveTo(0.08 * s, -0.3 * s, 0.17 * s, 0);
  ctx.closePath();
  ctx.fillStyle = outer;
  ctx.fill();
  if (tip) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = tip;
    ctx.fillRect(-0.2 * s, -0.45 * s, 0.4 * s, 0.13 * s);
    ctx.restore();
  }
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.moveTo(-0.09 * s, -0.02 * s);
  ctx.quadraticCurveTo(-0.04 * s, -0.22 * s, 0, -0.3 * s);
  ctx.quadraticCurveTo(0.04 * s, -0.22 * s, 0.09 * s, -0.02 * s);
  ctx.closePath();
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.restore();
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.45);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.closePath();
}

export function drawFace(ctx: CanvasRenderingContext2D, fx: FaceEffect, f: Face, time: number) {
  const s = f.width;
  const a = f.angle;
  const t = time / 1000;
  ctx.save();
  softShadow(ctx, s);
  switch (fx) {
    case 'dog': {
      at(ctx, f.top, a, () => {
        for (const side of [-1, 1] as const) {
          ctx.save();
          ctx.translate(side * 0.42 * s, 0.02 * s);
          ctx.rotate(side * (0.38 + Math.sin(t * 3) * 0.04));
          const gr = ctx.createLinearGradient(0, -0.3 * s, 0, 0.3 * s);
          gr.addColorStop(0, '#B07636');
          gr.addColorStop(1, '#6B3F17');
          ellipse(ctx, 0, 0.05 * s, 0.17 * s, 0.31 * s);
          ctx.fillStyle = gr;
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ellipse(ctx, 0, 0.08 * s, 0.09 * s, 0.2 * s);
          ctx.fillStyle = '#E9A3B0';
          ctx.fill();
          ctx.restore();
        }
      });
      at(ctx, f.nose, a, () => {
        ellipse(ctx, 0, 0.06 * s, 0.2 * s, 0.13 * s);
        ctx.fillStyle = 'rgba(201,149,96,0.92)';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ellipse(ctx, 0, -0.005 * s, 0.1 * s, 0.07 * s);
        ctx.fillStyle = '#2B1B14';
        ctx.fill();
        ellipse(ctx, -0.03 * s, -0.03 * s, 0.03 * s, 0.017 * s);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fill();
      });
      if (f.mouthOpen > 0.07) {
        at(ctx, f.mouthBottom, a, () => {
          const len = Math.min(0.32, 0.1 + f.mouthOpen * 1.6) * s;
          ctx.beginPath();
          ctx.moveTo(-0.08 * s, -0.02 * s);
          ctx.lineTo(-0.08 * s, len - 0.08 * s);
          ctx.quadraticCurveTo(-0.08 * s, len, 0, len);
          ctx.quadraticCurveTo(0.08 * s, len, 0.08 * s, len - 0.08 * s);
          ctx.lineTo(0.08 * s, -0.02 * s);
          ctx.closePath();
          ctx.fillStyle = '#F06A8A';
          ctx.fill();
          ctx.strokeStyle = '#C94468';
          ctx.lineWidth = 0.01 * s;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, len * 0.6);
          ctx.stroke();
        });
      }
      break;
    }
    case 'cat': {
      at(ctx, f.top, a, () => {
        triangleEar(ctx, -1, s, '#8A7A73', '#F5A9B8');
        triangleEar(ctx, 1, s, '#8A7A73', '#F5A9B8');
      });
      at(ctx, f.nose, a, () => {
        ctx.beginPath();
        ctx.moveTo(-0.05 * s, -0.02 * s);
        ctx.lineTo(0.05 * s, -0.02 * s);
        ctx.lineTo(0, 0.035 * s);
        ctx.closePath();
        ctx.fillStyle = '#F08AA0';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 0.011 * s;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          for (const k of [-1, 0, 1]) {
            ctx.beginPath();
            ctx.moveTo(side * 0.12 * s, 0.05 * s + k * 0.025 * s);
            ctx.lineTo(side * 0.46 * s, 0.03 * s + k * 0.07 * s);
            ctx.stroke();
          }
        }
      });
      break;
    }
    case 'bunny': {
      at(ctx, f.top, a, () => {
        for (const side of [-1, 1] as const) {
          ctx.save();
          ctx.translate(side * 0.17 * s, -0.36 * s);
          ctx.rotate(side * (0.12 + Math.sin(t * 2 + side) * 0.05));
          ellipse(ctx, 0, 0, 0.1 * s, 0.4 * s);
          ctx.fillStyle = '#F7F2F4';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ellipse(ctx, 0, 0.04 * s, 0.05 * s, 0.29 * s);
          ctx.fillStyle = '#F4A6B8';
          ctx.fill();
          ctx.restore();
        }
      });
      at(ctx, f.nose, a, () => {
        ellipse(ctx, 0, 0, 0.045 * s, 0.032 * s);
        ctx.fillStyle = '#F48AA6';
        ctx.fill();
      });
      if (f.mouthOpen > 0.05) {
        at(ctx, f.mouthTop, a, () => {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#D9D2D6';
          ctx.lineWidth = 0.006 * s;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.roundRect(side > 0 ? 0.004 * s : -0.054 * s, 0, 0.05 * s, 0.08 * s, 0.01 * s);
            ctx.fill();
            ctx.stroke();
          }
        });
      }
      break;
    }
    case 'fox': {
      at(ctx, f.top, a, () => {
        triangleEar(ctx, -1, s, '#E8742A', '#FFF4EA', '#2A1A12');
        triangleEar(ctx, 1, s, '#E8742A', '#FFF4EA', '#2A1A12');
      });
      at(ctx, f.nose, a, () => {
        ellipse(ctx, 0, 0, 0.065 * s, 0.045 * s);
        ctx.fillStyle = '#1D1311';
        ctx.fill();
      });
      for (const [cheek, side] of [
        [f.cheekL, -1],
        [f.cheekR, 1],
      ] as const) {
        at(ctx, cheek, a, () => {
          ctx.beginPath();
          ctx.moveTo(0, -0.08 * s);
          ctx.lineTo(side * 0.1 * s, 0.02 * s);
          ctx.lineTo(0, 0.12 * s);
          ctx.closePath();
          ctx.fillStyle = 'rgba(255,246,238,0.9)';
          ctx.fill();
        });
      }
      break;
    }
    case 'panda': {
      at(ctx, f.top, a, () => {
        for (const side of [-1, 1]) {
          ellipse(ctx, side * 0.4 * s, 0.02 * s, 0.14 * s, 0.14 * s);
          ctx.fillStyle = '#141214';
          ctx.fill();
        }
      });
      for (const [eye, side] of [
        [f.eyeL, -1],
        [f.eyeR, 1],
      ] as const) {
        at(ctx, eye, a, () => {
          ctx.beginPath();
          ctx.ellipse(0, 0.01 * s, 0.13 * s, 0.09 * s, side * -0.5, 0, Math.PI * 2);
          ctx.ellipse(0, 0, 0.065 * s, 0.035 * s, 0, 0, Math.PI * 2, true);
          ctx.fillStyle = 'rgba(20,18,20,0.86)';
          ctx.fill('evenodd');
        });
      }
      at(ctx, f.nose, a, () => {
        ellipse(ctx, 0, 0, 0.06 * s, 0.04 * s);
        ctx.fillStyle = '#141214';
        ctx.fill();
      });
      break;
    }
    case 'glasses':
    case 'heartGlasses': {
      at(ctx, f.center, a, () => {
        const d = dist(f.eyeL, f.eyeR) / 2;
        const r = 0.14 * s;
        for (const side of [-1, 1]) {
          if (fx === 'heartGlasses') {
            heart(ctx, side * d, 0.02 * s, r * 0.85);
            ctx.fillStyle = 'rgba(255,80,140,0.72)';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = '#FF2E7E';
          } else {
            ctx.beginPath();
            ctx.roundRect(side * d - r, -r * 0.78, r * 2, r * 1.56, r * 0.6);
            const gr = ctx.createLinearGradient(0, -r, 0, r);
            gr.addColorStop(0, 'rgba(30,20,45,0.85)');
            gr.addColorStop(1, 'rgba(70,40,110,0.75)');
            ctx.fillStyle = gr;
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = '#0B0910';
          }
          ctx.lineWidth = 0.025 * s;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(side * d - r * 0.5, -r * 0.4);
          ctx.lineTo(side * d - r * 0.1, -r * 0.55);
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 0.012 * s;
          ctx.stroke();
        }
        ctx.strokeStyle = fx === 'heartGlasses' ? '#FF2E7E' : '#0B0910';
        ctx.lineWidth = 0.022 * s;
        ctx.beginPath();
        ctx.moveTo(-d + r, -0.02 * s);
        ctx.quadraticCurveTo(0, -0.07 * s, d - r, -0.02 * s);
        ctx.stroke();
      });
      break;
    }
    case 'crown': {
      at(ctx, f.top, a, () => {
        const w = 0.62 * s;
        const h = 0.3 * s;
        const y0 = -0.06 * s;
        const gr = ctx.createLinearGradient(0, y0 - h, 0, y0);
        gr.addColorStop(0, '#FFE58A');
        gr.addColorStop(1, '#D69A1C');
        ctx.beginPath();
        ctx.moveTo(-w / 2, y0);
        ctx.lineTo(-w / 2, y0 - h * 0.55);
        ctx.lineTo(-w / 4, y0 - h * 0.25);
        ctx.lineTo(0, y0 - h);
        ctx.lineTo(w / 4, y0 - h * 0.25);
        ctx.lineTo(w / 2, y0 - h * 0.55);
        ctx.lineTo(w / 2, y0);
        ctx.closePath();
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#A66E0E';
        ctx.lineWidth = 0.012 * s;
        ctx.stroke();
        const gems: [number, string][] = [
          [-w / 4, '#FF4D6D'],
          [0, '#8545EF'],
          [w / 4, '#36C2FF'],
        ];
        for (const [x, col] of gems) {
          ellipse(ctx, x, y0 - h * 0.12, 0.035 * s, 0.035 * s);
          ctx.fillStyle = col;
          ctx.fill();
        }
        ellipse(ctx, 0, y0 - h, 0.03 * s, 0.03 * s);
        ctx.fillStyle = '#FFF6D0';
        ctx.fill();
      });
      break;
    }
    case 'flowers': {
      at(ctx, f.top, a, () => {
        const list = ['🌸', '🌼', '🌺', '🌷', '🌺', '🌼', '🌸'];
        list.forEach((e, i) => {
          const k = i / (list.length - 1) - 0.5;
          emoji(ctx, e, k * 0.95 * s, 0.02 * s - Math.cos(k * 2.4) * 0.1 * s + 0.08 * s, 0.17 * s, k * 0.8);
        });
      });
      break;
    }
    case 'butterflies': {
      for (let i = 0; i < 3; i++) {
        const ang = t * 0.9 + (i * Math.PI * 2) / 3;
        const x = f.center.x + Math.cos(ang) * 0.75 * s;
        const y = f.top.y + Math.sin(ang) * 0.25 * s - 0.05 * s;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(0.7 + 0.3 * Math.abs(Math.sin(t * 8 + i)), 1);
        emoji(ctx, '🦋', 0, 0, 0.2 * s);
        ctx.restore();
      }
      break;
    }
    case 'hearts': {
      for (let i = 0; i < 7; i++) {
        const phase = (t * 0.35 + i / 7) % 1;
        const x = f.center.x + Math.sin(i * 2.1 + t) * 0.7 * s;
        const y = f.top.y + 0.2 * s - phase * 0.9 * s;
        ctx.globalAlpha = Math.sin(phase * Math.PI);
        emoji(ctx, i % 2 ? '💕' : '💜', x, y, (0.1 + (i % 3) * 0.03) * s);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'stars': {
      for (let i = 0; i < 6; i++) {
        const ang = -t * 1.2 + (i * Math.PI * 2) / 6;
        emoji(ctx, i % 2 ? '✨' : '⭐', f.center.x + Math.cos(ang) * 0.62 * s, f.top.y - 0.05 * s + Math.sin(ang) * 0.16 * s, 0.13 * s);
      }
      break;
    }
    case 'mask': {
      at(ctx, f.center, a, () => {
        const d = dist(f.eyeL, f.eyeR) / 2;
        const gr = ctx.createLinearGradient(-0.5 * s, 0, 0.5 * s, 0);
        gr.addColorStop(0, '#5A1FC7');
        gr.addColorStop(0.5, '#AD75FF');
        gr.addColorStop(1, '#5A1FC7');
        ctx.beginPath();
        ctx.moveTo(-0.48 * s, -0.06 * s);
        ctx.quadraticCurveTo(-0.3 * s, -0.24 * s, 0, -0.1 * s);
        ctx.quadraticCurveTo(0.3 * s, -0.24 * s, 0.48 * s, -0.06 * s);
        ctx.quadraticCurveTo(0.42 * s, 0.16 * s, 0.12 * s, 0.12 * s);
        ctx.quadraticCurveTo(0, 0.03 * s, -0.12 * s, 0.12 * s);
        ctx.quadraticCurveTo(-0.42 * s, 0.16 * s, -0.48 * s, -0.06 * s);
        ctx.closePath();
        ctx.ellipse(-d, 0, 0.09 * s, 0.055 * s, 0.1, 0, Math.PI * 2, true);
        ctx.ellipse(d, 0, 0.09 * s, 0.055 * s, -0.1, 0, Math.PI * 2, true);
        ctx.fillStyle = gr;
        ctx.fill('evenodd');
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#F5C451';
        ctx.lineWidth = 0.014 * s;
        ctx.stroke();
        emoji(ctx, '🪶', 0.5 * s, -0.22 * s, 0.22 * s, 0.4);
      });
      break;
    }
    case 'cartoon': {
      for (const cheek of [f.cheekL, f.cheekR]) {
        const p = { x: cheek.x + (f.nose.x - cheek.x) * 0.35, y: cheek.y + (f.nose.y - cheek.y) * 0.35 + 0.04 * s };
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.1 * s);
        gr.addColorStop(0, 'rgba(255,110,150,0.55)');
        gr.addColorStop(1, 'rgba(255,110,150,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(p.x - 0.1 * s, p.y - 0.1 * s, 0.2 * s, 0.2 * s);
      }
      for (const eye of [f.eyeL, f.eyeR]) {
        ellipse(ctx, eye.x - 0.02 * s, eye.y - 0.025 * s, 0.018 * s, 0.018 * s);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/** Nombre pseudo-aléatoire stable pour la particule `i`. */
const rnd = (i: number, k = 1) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function drawMood(ctx: CanvasRenderingContext2D, mood: Mood, W: number, H: number, time: number) {
  const t = time / 1000;
  ctx.save();
  switch (mood) {
    case 'sparkles':
      for (let i = 0; i < 44; i++) {
        const x = rnd(i) * W;
        const y = ((rnd(i, 2) + t * 0.02 * (0.5 + rnd(i, 3))) % 1) * H;
        const a = 0.5 + 0.5 * Math.sin(t * (2 + rnd(i, 4) * 3) + i);
        const r = (0.006 + rnd(i, 5) * 0.012) * W * a;
        ctx.fillStyle = i % 3 ? `rgba(255,255,255,${a})` : `rgba(190,140,255,${a})`;
        ctx.beginPath();
        ctx.moveTo(x, y - r * 2);
        ctx.quadraticCurveTo(x, y, x + r * 2, y);
        ctx.quadraticCurveTo(x, y, x, y + r * 2);
        ctx.quadraticCurveTo(x, y, x - r * 2, y);
        ctx.quadraticCurveTo(x, y, x, y - r * 2);
        ctx.fill();
      }
      break;
    case 'hearts':
      for (let i = 0; i < 16; i++) {
        const x = rnd(i) * W + Math.sin(t + i) * 0.03 * W;
        const y = ((rnd(i, 2) + t * 0.08 * (0.6 + rnd(i, 3))) % 1.1) * H - 0.05 * H;
        emoji(ctx, i % 2 ? '💗' : '💜', x, y, (0.04 + rnd(i, 4) * 0.04) * W, Math.sin(t + i) * 0.3);
      }
      break;
    case 'snow':
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 90; i++) {
        const x = (rnd(i) * W + Math.sin(t * 0.8 + i) * 0.02 * W + W) % W;
        const y = ((rnd(i, 2) + t * 0.06 * (0.5 + rnd(i, 3))) % 1) * H;
        ellipse(ctx, x, y, (0.002 + rnd(i, 4) * 0.005) * W, (0.002 + rnd(i, 4) * 0.005) * W);
        ctx.fill();
      }
      break;
    case 'glow': {
      ctx.globalCompositeOperation = 'screen';
      const pts: [number, number, string][] = [
        [0.1 + 0.05 * Math.sin(t * 0.7), 0.15, 'rgba(133,69,239,0.55)'],
        [0.95, 0.8 + 0.05 * Math.cos(t * 0.6), 'rgba(255,111,168,0.35)'],
      ];
      for (const [px, py, col] of pts) {
        const gr = ctx.createRadialGradient(px * W, py * H, 0, px * W, py * H, 0.7 * W);
        gr.addColorStop(0, col);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'stars':
      for (let i = 0; i < 70; i++) {
        const a = 0.3 + 0.7 * Math.abs(Math.sin(t * (1 + rnd(i, 3) * 2) + i));
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ellipse(ctx, rnd(i) * W, rnd(i, 2) * H * 0.55, (0.001 + rnd(i, 4) * 0.003) * W, (0.001 + rnd(i, 4) * 0.003) * W);
        ctx.fill();
      }
      {
        const p = (t * 0.25) % 1;
        if (p < 0.25) {
          const k = p / 0.25;
          const x = W * (0.9 - k * 0.6);
          const y = H * (0.05 + k * 0.2);
          const gr = ctx.createLinearGradient(x, y, x + 0.15 * W, y - 0.05 * H);
          gr.addColorStop(0, 'rgba(255,255,255,0.95)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = gr;
          ctx.lineWidth = 0.004 * W;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.15 * W, y - 0.05 * H);
          ctx.stroke();
        }
      }
      break;
  }
  ctx.restore();
}

/** Cadre Polaroid : bordures blanches, bas plus large. */
export function drawFrame(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const side = Math.round(W * 0.05);
  const bottom = Math.round(H * 0.14);
  ctx.save();
  ctx.fillStyle = '#FBFAF6';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(side, side, W - side * 2, H - side - bottom);
  ctx.fill('evenodd');
  ctx.restore();
}
