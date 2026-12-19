import * as THREE from 'three';
import type { TreeKind } from '../game/types';

export type GroundKind = 'hub' | TreeKind;

export interface TextureLib {
  ground: Record<GroundKind, THREE.CanvasTexture>;
  bark: Record<string, THREE.CanvasTexture>;
  canopy: Record<string, THREE.CanvasTexture>;
  stone: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  rune: THREE.CanvasTexture;
  plaid: THREE.CanvasTexture;
  cliff: THREE.CanvasTexture;
}

let cached: TextureLib | null = null;

function canvas(size = 256): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas');
  el.width = size;
  el.height = size;
  const ctx = el.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is required for procedural textures');
  return { canvas: el, ctx };
}

function tex(el: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(el);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function fill(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function speckles(ctx: CanvasRenderingContext2D, count: number, color: string, size: number, seed: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = hash(seed + i * 3.1) * ctx.canvas.width;
    const y = hash(seed + i * 7.7) * ctx.canvas.height;
    const s = size * (0.45 + hash(seed + i * 1.9));
    ctx.globalAlpha = 0.18 + hash(seed + i) * 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.55, hash(i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function tufts(ctx: CanvasRenderingContext2D, color: string, count: number, seed: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = hash(seed + i * 2.2) * 256;
    const y = hash(seed + i * 5.4) * 256;
    ctx.globalAlpha = 0.35 + hash(i + seed) * 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 2, y - 7, x + (hash(i) - 0.5) * 6, y - 12);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintHub(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#6fbf4e');
  speckles(ctx, 90, '#4e9a38', 10, 2);
  speckles(ctx, 50, '#9adf6a', 7, 9);
  speckles(ctx, 28, '#3d7a32', 14, 4);
  tufts(ctx, '#d8f0a0', 70, 11);
}

function paintPine(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#5eae45');
  speckles(ctx, 80, '#3f8a34', 11, 3);
  speckles(ctx, 40, '#8fd46a', 8, 8);
  tufts(ctx, '#c8ee8a', 80, 5);
  speckles(ctx, 18, '#2f6a2c', 16, 14);
}

function paintOak(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#c4843a');
  speckles(ctx, 70, '#a86a28', 12, 6);
  speckles(ctx, 40, '#e0a04a', 8, 12);
  const leaves = ['#d4652a', '#e8a03a', '#b84a22', '#f0c060'];
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = leaves[i % leaves.length];
    ctx.globalAlpha = 0.55;
    ctx.save();
    ctx.translate(hash(i * 4.2) * 256, hash(i * 6.1) * 256);
    ctx.rotate(hash(i) * 6);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function paintBirch(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#cbb84e');
  speckles(ctx, 60, '#b39a32', 10, 7);
  speckles(ctx, 36, '#efe08a', 7, 15);
  tufts(ctx, '#f6e7a0', 50, 18);
  speckles(ctx, 22, '#fff4c4', 4, 21);
}

function paintRedwood(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#b5523a');
  for (let y = 0; y < 256; y += 10) {
    ctx.strokeStyle = y % 20 === 0 ? '#8a3428' : '#d46a4a';
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y + Math.sin(y) * 3);
    ctx.bezierCurveTo(80, y + 6, 160, y - 5, 256, y + 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  speckles(ctx, 40, '#7a2c24', 9, 8);
}

function paintFrost(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#d7e8f2');
  speckles(ctx, 50, '#c2d8e8', 14, 4);
  speckles(ctx, 40, '#ffffff', 10, 10);
  speckles(ctx, 24, '#9fc4d8', 8, 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.ellipse(hash(i * 3) * 256, hash(i * 5) * 256, 22, 8, hash(i), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paintEmber(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#2c2228');
  speckles(ctx, 50, '#1a1418', 12, 3);
  ctx.strokeStyle = '#ff6a2a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    ctx.globalAlpha = 0.45 + hash(i) * 0.4;
    ctx.beginPath();
    let x = hash(i * 2.4) * 256;
    let y = hash(i * 4.8) * 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (hash(i + s) - 0.5) * 28;
      y += 10 + hash(i * s + 2) * 16;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  speckles(ctx, 20, '#ffb060', 3, 19);
}

function paintAstral(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#241c4e');
  speckles(ctx, 40, '#3a2a78', 12, 5);
  ctx.strokeStyle = 'rgba(196,181,253,0.55)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const x = 20 + (i % 5) * 48;
    const y = 24 + Math.floor(i / 5) * 110;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x, y + 18);
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x + 18, y);
    ctx.stroke();
  }
  speckles(ctx, 36, '#f5e6ff', 2.2, 22);
}

function paintBark(ctx: CanvasRenderingContext2D, base: string, grain: string, dark: string): void {
  fill(ctx, base);
  for (let x = 0; x < 256; x += 7) {
    ctx.strokeStyle = x % 14 === 0 ? dark : grain;
    ctx.globalAlpha = 0.35 + hash(x) * 0.3;
    ctx.lineWidth = 2 + hash(x + 3) * 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 4, 80, x - 5, 170, x + 2, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  speckles(ctx, 30, dark, 3, 9);
}

function paintCanopy(ctx: CanvasRenderingContext2D, base: string, light: string, shade: string): void {
  fill(ctx, base);
  speckles(ctx, 70, shade, 14, 4);
  speckles(ctx, 50, light, 9, 11);
  speckles(ctx, 24, '#ffffff', 3, 17);
}

function paintStone(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#8d97a2');
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const ox = (y / 32) % 2 === 0 ? 0 : 16;
      ctx.fillStyle = hash(x + y) > 0.5 ? '#a7b1ba' : '#7d8792';
      ctx.fillRect(x + ox + 2, y + 2, 28, 28);
      ctx.strokeStyle = '#5d6772';
      ctx.strokeRect(x + ox + 2, y + 2, 28, 28);
    }
  }
}

function paintTimber(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#8a5a32');
  paintBark(ctx, '#8a5a32', '#a56b3c', '#5c3a22');
  ctx.strokeStyle = 'rgba(255, 214, 140, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.beginPath();
  ctx.arc(128, 128, 46, 0, Math.PI * 2);
  ctx.stroke();
}

function paintRune(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#3a3358');
  ctx.strokeStyle = '#ff7a90';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 128, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 42, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 42, 128 + Math.sin(a) * 42);
    ctx.lineTo(128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78);
    ctx.stroke();
  }
}

function paintPlaid(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#c0392b');
  ctx.fillStyle = 'rgba(90, 18, 16, 0.55)';
  for (let i = 0; i < 256; i += 28) {
    ctx.fillRect(i, 0, 8, 256);
    ctx.fillRect(0, i, 256, 8);
  }
  ctx.fillStyle = 'rgba(255, 214, 170, 0.18)';
  for (let i = 12; i < 256; i += 28) {
    ctx.fillRect(i, 0, 3, 256);
    ctx.fillRect(0, i, 256, 3);
  }
}

function paintCliff(ctx: CanvasRenderingContext2D): void {
  fill(ctx, '#c6a36e');
  speckles(ctx, 40, '#a78452', 12, 2);
  speckles(ctx, 24, '#e0c08a', 8, 8);
}

function groundTex(paint: (ctx: CanvasRenderingContext2D) => void, repeat: number): THREE.CanvasTexture {
  const { canvas: el, ctx } = canvas();
  paint(ctx);
  return tex(el, repeat);
}

export function textures(): TextureLib {
  if (cached) return cached;
  const bark = (base: string, grain: string, dark: string) => {
    const { canvas: el, ctx } = canvas();
    paintBark(ctx, base, grain, dark);
    return tex(el, 1);
  };
  const canopy = (base: string, light: string, shade: string) => {
    const { canvas: el, ctx } = canvas();
    paintCanopy(ctx, base, light, shade);
    return tex(el, 1);
  };
  cached = {
    ground: {
      hub: groundTex(paintHub, 6),
      pine: groundTex(paintPine, 5),
      oak: groundTex(paintOak, 5),
      birch: groundTex(paintBirch, 5),
      redwood: groundTex(paintRedwood, 4),
      frost: groundTex(paintFrost, 4),
      ember: groundTex(paintEmber, 4),
      astral: groundTex(paintAstral, 4),
      crystal: groundTex(paintAstral, 4),
      immortal: groundTex(paintHub, 6),
    },
    bark: {
      pine: bark('#6b4428', '#8a5a32', '#3e2616'),
      oak: bark('#5c3a22', '#7a4e2c', '#3a2414'),
      birch: bark('#f3f0e6', '#d8d2c4', '#2a2a2a'),
      redwood: bark('#6a2a28', '#8a3a34', '#3e1816'),
      frost: bark('#e7f4fb', '#c5dce8', '#8fb4c8'),
      ember: bark('#2a2428', '#3a3034', '#120e10'),
      astral: bark('#3a2a78', '#5a48a8', '#1c1440'),
      immortal: bark('#6a3d1d', '#8a5430', '#3a2010'),
    },
    canopy: {
      pine: canopy('#2f8a3a', '#57b048', '#1d5c28'),
      oak: canopy('#d4652a', '#f0a04a', '#a33c1c'),
      birch: canopy('#f5c542', '#ffe08a', '#c49220'),
      redwood: canopy('#c4453a', '#e07060', '#8a2824'),
      frost: canopy('#9fe7ff', '#e8fbff', '#6ab8d4'),
      ember: canopy('#ff6a2a', '#ffb060', '#a83210'),
      astral: canopy('#c084fc', '#f0d8ff', '#7c3aed'),
      immortal: canopy('#2f8f45', '#c6e25a', '#1d5c28'),
    },
    stone: (() => {
      const { canvas: el, ctx } = canvas();
      paintStone(ctx);
      return tex(el, 1);
    })(),
    timber: (() => {
      const { canvas: el, ctx } = canvas();
      paintTimber(ctx);
      return tex(el, 1);
    })(),
    rune: (() => {
      const { canvas: el, ctx } = canvas();
      paintRune(ctx);
      return tex(el, 1);
    })(),
    plaid: (() => {
      const { canvas: el, ctx } = canvas();
      paintPlaid(ctx);
      return tex(el, 2);
    })(),
    cliff: (() => {
      const { canvas: el, ctx } = canvas();
      paintCliff(ctx);
      return tex(el, 3);
    })(),
  };
  return cached;
}
