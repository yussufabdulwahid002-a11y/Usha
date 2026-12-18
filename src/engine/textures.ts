import * as THREE from 'three';
import type { WeatherType } from '../types/game';

export const PITCH_LENGTH = 105; // X: -52.5 .. +52.5
export const PITCH_WIDTH = 68;   // Z: -34 .. +34
export const HALF_L = PITCH_LENGTH / 2; // 52.5
export const HALF_W = PITCH_WIDTH / 2;  // 34
export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_W = GOAL_WIDTH / 2; // 3.66
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.3;

export function createPitchTexture(
  maxAnisotropy: number,
  weather: WeatherType,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const w = canvas.width;
  const h = canvas.height;

  // Base turf palette adjusted subtly by weather
  const isSnow = weather === 'snowfall';
  const isRain = weather === 'rainy-night';
  const stripeA = isSnow ? '#2d5c48' : isRain ? '#154e2b' : '#1b6434';
  const stripeB = isSnow ? '#366852' : isRain ? '#195a32' : '#21733d';

  // Mowed grass vertical stripes (18 stripes across pitch length)
  const stripeCount = 18;
  const stripeW = w / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
  }

  // Subtle horizontal mowing bands for natural broadcast turf cross-hatch
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  const bandCount = 10;
  const bandH = h / bandCount;
  for (let j = 0; j < bandCount; j += 2) {
    ctx.fillRect(0, j * bandH, w, bandH);
  }

  // Fine organic grass grain
  for (let i = 0; i < 16000; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  if (isSnow) {
    ctx.fillStyle = 'rgba(235, 244, 255, 0.14)';
    ctx.fillRect(0, 0, w, h);
  }

  // Convert meters to canvas px
  const mx = (metersX: number) => ((metersX + HALF_L) / PITCH_LENGTH) * w;
  const mz = (metersZ: number) => ((metersZ + HALF_W) / PITCH_WIDTH) * h;
  const scaleX = w / PITCH_LENGTH;
  const scaleZ = h / PITCH_WIDTH;

  // USHA Subtle Center Pitch Crest Watermark inside center circle
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 9.15 * scaleX * 0.65, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(124, 58, 237, 0.13)';
  ctx.fill();
  ctx.font = '800 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(233, 213, 255, 0.22)';
  ctx.fillText('USHA', 0, 2);
  ctx.restore();

  // Crisp White FIFA Pitch Markings
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4.2;

  // Outer touchlines & goal lines (with small margin so edge lines stay sharp)
  const padX = mx(-HALF_L) + 6;
  const padW = mx(HALF_L) - 6 - padX;
  const padZ = mz(-HALF_W) + 6;
  const padH = mz(HALF_W) - 6 - padZ;
  ctx.strokeRect(padX, padZ, padW, padH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(w / 2, padZ);
  ctx.lineTo(w / 2, padZ + padH);
  ctx.stroke();

  // Center circle (radius 9.15m)
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 9.15 * scaleX, 9.15 * scaleZ, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
  ctx.fill();

  // Penalty Areas (16.5m deep, 40.32m wide) & 6-yard Goal Areas (5.5m deep, 18.32m wide)
  const drawBox = (side: -1 | 1) => {
    const goalX = side === -1 ? padX : padX + padW;
    const dir = -side; // inward

    // Penalty box
    const penDepth = 16.5 * scaleX;
    const penHalfH = 20.16 * scaleZ;
    ctx.strokeRect(
      dir > 0 ? goalX : goalX - penDepth,
      h / 2 - penHalfH,
      penDepth,
      penHalfH * 2,
    );

    // 6-yard box
    const sixDepth = 5.5 * scaleX;
    const sixHalfH = 9.16 * scaleZ;
    ctx.strokeRect(
      dir > 0 ? goalX : goalX - sixDepth,
      h / 2 - sixHalfH,
      sixDepth,
      sixHalfH * 2,
    );

    // Penalty spot (11m)
    const spotX = goalX + dir * 11 * scaleX;
    ctx.beginPath();
    ctx.arc(spotX, h / 2, 5, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc
    ctx.beginPath();
    const arcRx = 9.15 * scaleX;
    const arcRy = 9.15 * scaleZ;
    if (side === -1) {
      ctx.ellipse(spotX, h / 2, arcRx, arcRy, 0, -0.92, 0.92);
    } else {
      ctx.ellipse(spotX, h / 2, arcRx, arcRy, 0, Math.PI - 0.92, Math.PI + 0.92);
    }
    ctx.stroke();
  };

  drawBox(-1);
  drawBox(1);

  // Corner arcs
  const cr = 1.6 * scaleX;
  const corners: Array<[number, number, number, number]> = [
    [padX, padZ, 0, Math.PI / 2],
    [padX + padW, padZ, Math.PI / 2, Math.PI],
    [padX + padW, padZ + padH, Math.PI, Math.PI * 1.5],
    [padX, padZ + padH, Math.PI * 1.5, Math.PI * 2],
  ];
  corners.forEach(([cx, cy, a0, a1]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, a0, a1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createMatchBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Modern USHA Pro Match Ball geometric purple & obsidian panels
  const panels = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [0, 148],
    [128, 148],
    [256, 148],
    [384, 148],
    [512, 148],
    [64, 212],
    [192, 212],
    [320, 212],
    [448, 212],
  ];

  panels.forEach(([cx, cy], idx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const r = 25;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = idx % 2 === 0 ? '#110d1d' : '#7c3aed';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#c084fc';
    ctx.stroke();
    ctx.restore();
  });

  // Seam lines
  ctx.strokeStyle = 'rgba(30, 20, 50, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createLedBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#09070f');
  grad.addColorStop(0.25, '#2e1065');
  grad.addColorStop(0.5, '#09070f');
  grad.addColorStop(0.75, '#4c1d95');
  grad.addColorStop(1, '#09070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  // Purple accent top/bottom bars
  ctx.fillStyle = '#a855f7';
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillRect(0, 120, 1024, 8);

  ctx.font = '800 54px "Barlow Condensed", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const slogans = ['USHA FOOTBALL', 'CHAMPIONS ARENA', 'PLAY BEYOND', 'USHA PRO SERIES'];
  slogans.forEach((txt, i) => {
    const x = 128 + i * 256;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#e9d5ff';
    ctx.fillText(txt, x, 66);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 3;

  const step = 16;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 3);
  tex.needsUpdate = true;
  return tex;
}

export function createJerseyTexture(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  shirtNumber: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base jersey color
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  // Athletic shoulder & side sash accents
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, 256, 36);
  ctx.fillRect(0, 224, 256, 32);

  // Subtle vertical center stripe / pattern
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(96, 0, 64, 256);
  ctx.globalAlpha = 1;

  // Collar V accent
  ctx.fillStyle = accentHex;
  ctx.fillRect(108, 0, 40, 14);

  // Back number (rendered on UV back face; clean bold athletic numeral)
  const isLight = isLightColor(primaryHex);
  ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(shirtNumber), 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}
