// Clean procedural materials (IKEA-style): muted base colours + drawn structure
// (tile grout, paver lines, grass/gravel speckle, wood grain) baked into small
// CanvasTextures, lit by MeshStandardMaterial. No photo assets. Materials are
// created once and shared; texture.repeat tiles per metre (ExtrudeGeometry UVs
// are in metres), so patterns stay at real-world scale at any zoom.

import * as THREE from 'three';

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

function texture(draw: Draw, repeat = 1, size = 512): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function fill(ctx: CanvasRenderingContext2D, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s, s);
}

function speckle(ctx: CanvasRenderingContext2D, s: number, colors: string[], n: number, r = 2) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.beginPath();
    ctx.arc(Math.random() * s, Math.random() * s, r * (0.5 + Math.random()), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── pattern painters ─────────────────────────────────────────────────────────

// Porcelain: a 2×2 tile of neutral stone with a recessed grout joint (drawn as
// a light + dark line for a subtle bevel) — reads clearly as tiling.
const tile: Draw = (ctx, s) => {
  fill(ctx, s, '#b7b3a9'); // neutral warm grey
  speckle(ctx, s, ['#aea99e', '#c0bcb2'], 700, 1.1);
  const grout = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.strokeStyle = '#6f6a5d'; ctx.lineWidth = s * 0.03;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#c9c5ba'; ctx.lineWidth = s * 0.012; // highlight edge
    ctx.beginPath(); ctx.moveTo(x0, y0 + 1); ctx.lineTo(x1, y1 + 1); ctx.stroke();
  };
  grout(0, 0, s, 0); grout(0, s / 2, s, s / 2);
  grout(0, 0, 0, s); grout(s / 2, 0, s / 2, s);
};

// Splitt / gravel paver: tight aggregate speckle with faint joints.
const paver: Draw = (ctx, s) => {
  fill(ctx, s, '#b9b2a0');
  speckle(ctx, s, ['#a59c85', '#cac3b1', '#9a917a', '#d2ccbb'], 2600, 1.5);
  ctx.strokeStyle = '#8f876f'; ctx.lineWidth = s * 0.018;
  ctx.strokeRect(0, 0, s, s);
};

const grass: Draw = (ctx, s) => {
  fill(ctx, s, '#5e7544');
  for (let i = 0; i < 2200; i++) {
    const g = 60 + ((Math.random() * 55) | 0);
    ctx.strokeStyle = `rgb(${g - 18},${g + 22},${g - 28})`;
    ctx.lineWidth = 1;
    const x = Math.random() * s, y = Math.random() * s, h = 2 + Math.random() * 5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (Math.random() - 0.5) * 2, y - h); ctx.stroke();
  }
};

const hedge: Draw = (ctx, s) => {
  fill(ctx, s, '#3f5a36');
  speckle(ctx, s, ['#35502c', '#4a6a3e', '#2f4827'], 1200, 2.2);
};

const soil: Draw = (ctx, s) => {
  fill(ctx, s, '#5a4634');
  speckle(ctx, s, ['#4d3b2b', '#6a5440', '#42332533'], 900, 2);
};

// Timber boards: vertical planks with seams + soft grain. Muted, not orange.
const wood: Draw = (ctx, s) => {
  fill(ctx, s, '#8c7252');
  const plank = s / 4;
  for (let x = 0; x < s; x += plank) {
    const shade = 130 + ((Math.random() * 24) | 0);
    ctx.fillStyle = `rgb(${shade},${(shade * 0.82) | 0},${(shade * 0.6) | 0})`;
    ctx.fillRect(x + 1, 0, plank - 2, s);
  }
  ctx.strokeStyle = '#5f4c34'; ctx.lineWidth = 2; // seams
  for (let x = 0; x <= s; x += plank) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
  }
  ctx.globalAlpha = 0.15; // grain
  ctx.strokeStyle = '#5f4c34'; ctx.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * s;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 4, s); ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

const concrete: Draw = (ctx, s) => {
  fill(ctx, s, '#9b958b');
  speckle(ctx, s, ['#908a80', '#a6a097'], 500, 1.4);
};

const flowerbed: Draw = (ctx, s) => {
  fill(ctx, s, '#5a4634'); // soil base
  speckle(ctx, s, ['#4d3b2b', '#6a5440'], 500, 2);
  speckle(ctx, s, ['#d46a8a', '#e0b34f', '#b76fc0', '#e88a3c'], 600, 2.4); // blooms
};

const shrub: Draw = (ctx, s) => {
  fill(ctx, s, '#37502f');
  speckle(ctx, s, ['#2c4427', '#436038', '#243b22'], 1400, 3);
};

const meadow: Draw = (ctx, s) => {
  fill(ctx, s, '#6b8048');
  speckle(ctx, s, ['#5e7340', '#7a8e50'], 900, 2);
  speckle(ctx, s, ['#e8d35a', '#f0e08a', '#d9b84a'], 350, 1.8); // wildflowers
};

const plaster: Draw = (ctx, s) => {
  fill(ctx, s, '#cdc6b6'); // structure walls (render/plaster)
  speckle(ctx, s, ['#c4bdac', '#d6cfc0'], 300, 1.2);
};

const roof: Draw = (ctx, s) => {
  fill(ctx, s, '#7a4a3a'); // muted terracotta tiles
  ctx.strokeStyle = '#5f3a2d'; ctx.lineWidth = 2;
  for (let y = 0; y < s; y += s / 6) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
  }
};

// ── material registry ────────────────────────────────────────────────────────

let cache: Partial<Record<string, THREE.Material>> | null = null;

function build(): Record<string, THREE.Material> {
  const std = (map: THREE.Texture, roughness = 0.9, metalness = 0) =>
    new THREE.MeshStandardMaterial({ map, roughness, metalness });

  return {
    // ground / plant
    grass: std(texture(grass, 3), 1),
    soil: std(texture(soil, 1), 1),
    gravel: std(texture(paver, 3), 0.85),
    concrete: std(texture(concrete, 2), 0.7),
    wood: std(texture(wood, 1), 0.8),
    water: new THREE.MeshStandardMaterial({ color: '#2f86b8', transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.1 }),
    flowerbed: std(texture(flowerbed, 1), 1),
    shrub: std(texture(shrub, 2), 1),
    meadow: std(texture(meadow, 3), 1),
    tile: std(texture(tile, 2), 0.55),
    // structures
    wall: std(texture(plaster, 1), 0.9),
    roof: std(texture(roof, 1), 0.8),
    // functional
    hedge: std(texture(hedge, 2), 1),
    fence: std(texture(wood, 1), 0.8),
    bed_soil: std(texture(soil, 1), 1),
    bed_wood: std(texture(wood, 1), 0.8),
    // markers + ground plane
    lamp_post: new THREE.MeshStandardMaterial({ color: '#3a3f3c', roughness: 0.6, metalness: 0.5 }),
    lamp_glow: new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffd766', emissiveIntensity: 1.2 }),
    marker: new THREE.MeshStandardMaterial({ color: '#caa64a', roughness: 0.6 }),
    ground: new THREE.MeshStandardMaterial({ color: '#5f7048', roughness: 1 }),
  };
}

export function mat(key: string): THREE.Material {
  if (!cache) cache = build();
  return cache[key] ?? new THREE.MeshStandardMaterial({ color: '#888' });
}
