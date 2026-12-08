import * as THREE from 'three';
import { PITCH } from './config.js';

export function createPitchTexture() {
  const width = 2048;
  const height = 1310;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Lush stadium mowed grass stripes
  const stripeCount = 16;
  const stripeW = width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1d7a40' : '#248c4a';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, height);
  }

  // Subtle turf grain noise for tactile pitch realism
  ctx.globalAlpha = 0.055;
  for (let i = 0; i < 16000; i++) {
    const x = (i * 7919) % width;
    const y = (i * 6271) % height;
    ctx.fillStyle = i % 2 === 0 ? '#9ff59f' : '#0b381b';
    ctx.fillRect(x, y, 4, 2);
  }
  ctx.globalAlpha = 1;

  // Regulation white pitch markings
  const padX = 96;
  const padY = 82;
  const fieldW = width - padX * 2;
  const fieldH = height - padY * 2;
  const sx = fieldW / PITCH.length;
  const sy = fieldH / PITCH.width;

  ctx.strokeStyle = 'rgba(248, 252, 255, 0.94)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'miter';

  // Outer boundary
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(width / 2, padY);
  ctx.lineTo(width / 2, padY + fieldH);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, PITCH.centerCircleRadius * sx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, 6-yard boxes, penalty spots, and D-arcs
  const penW = PITCH.penaltyLength * sx;
  const penH = PITCH.penaltyWidth * sy;
  const sixW = PITCH.sixYardLength * sx;
  const sixH = PITCH.sixYardWidth * sy;
  const penSpotOffset = 9.2 * sx;
  const arcR = 6.2 * sx;

  // Left side
  ctx.strokeRect(padX, (height - penH) / 2, penW, penH);
  ctx.strokeRect(padX, (height - sixH) / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + penSpotOffset, height / 2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penSpotOffset, height / 2, arcR, -0.66, 0.66);
  ctx.stroke();

  // Right side
  ctx.strokeRect(padX + fieldW - penW, (height - penH) / 2, penW, penH);
  ctx.strokeRect(padX + fieldW - sixW, (height - sixH) / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + fieldW - penSpotOffset, height / 2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + fieldW - penSpotOffset, height / 2, arcR, Math.PI - 0.66, Math.PI + 0.66);
  ctx.stroke();

  // Corner arcs
  const cr = 1.6 * sx;
  const corners = [
    [padX, padY, 0, Math.PI / 2],
    [padX + fieldW, padY, Math.PI / 2, Math.PI],
    [padX + fieldW, padY + fieldH, Math.PI, Math.PI * 1.5],
    [padX, padY + fieldH, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, a0, a1);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createBallTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fbff';
  ctx.fillRect(0, 0, size, size);

  // High-contrast geometric pentagon patches so spin & velocity read clearly at speed
  const patches = [
    [0.5, 0.14], [0.16, 0.34], [0.5, 0.5], [0.84, 0.34],
    [0.24, 0.72], [0.76, 0.72], [0.5, 0.88], [0.04, 0.6], [0.96, 0.6],
  ];

  ctx.strokeStyle = '#d4dee8';
  ctx.lineWidth = 4;
  for (const [px, py] of patches) {
    const cx = px * size;
    const cy = py * size;
    const r = 46;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#141d29';
    ctx.fill();
    ctx.stroke();

    // Accent ring inside each patch
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#ffca3a';
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createJerseyTexture(primaryHex, secondaryHex, accentHex, number, pattern = 'sash') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  // Top & bottom hem trim
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 0, 256, 40);
  ctx.fillRect(0, 214, 256, 42);

  if (pattern === 'stripes') {
    ctx.globalAlpha = 0.42;
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 40, 22, 174);
    }
  } else if (pattern === 'hoop') {
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 96, 256, 62);
    ctx.globalAlpha = 1;
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 92, 256, 6);
    ctx.fillRect(0, 158, 256, 6);
  } else {
    ctx.globalAlpha = 0.28;
    for (let x = -64; x < 300; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x + 22, 40);
      ctx.lineTo(x + 54, 214);
      ctx.lineTo(x + 32, 214);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Collar trim
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 36, 256, 8);

  // Back & front jersey number
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = secondaryHex;
  ctx.lineWidth = 8;
  ctx.font = '900 94px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(String(number), 128, 132);
  ctx.fillText(String(number), 128, 132);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createAdboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const panels = [
    { bg: '#102033', fg: '#ffca3a', text: 'STRIKER DOME 3D' },
    { bg: '#142a1f', fg: '#5ef2a8', text: 'APEX TURF PRO' },
    { bg: '#1a152e', fg: '#42e8ff', text: 'AURORA CLOUD' },
    { bg: '#2b1b0e', fg: '#ffbe3b', text: 'SOLARIS ENERGY' },
  ];

  const pw = canvas.width / panels.length;
  panels.forEach((p, idx) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(idx * pw, 0, pw, canvas.height);
    ctx.fillStyle = p.fg;
    ctx.fillRect(idx * pw, 0, pw, 8);
    ctx.fillRect(idx * pw, canvas.height - 8, pw, 8);
    ctx.font = '900 28px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text, idx * pw + pw / 2, canvas.height / 2 + 2);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(3, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
