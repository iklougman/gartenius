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

// Single pflaster cell, drawn to fill the canvas; tiled ~5×/m → 20×20 cm stones.
// The dark base shows through as the mortar joint grid between repeated cells.
const pavingCell: Draw = (ctx, s) => {
  fill(ctx, s, '#6f685d'); // mortar joint (becomes the grid line when tiled)
  const gap = s * 0.08;
  ctx.fillStyle = '#a89a86'; // stone face
  ctx.fillRect(gap, gap, s - 2 * gap, s - 2 * gap);
  speckle(ctx, s, ['#9c8e7a', '#b4a892', '#8f8270'], 420, 1.2);
  ctx.strokeStyle = '#bdb09c'; ctx.lineWidth = s * 0.02; // top/left bevel highlight
  ctx.beginPath(); ctx.moveTo(gap, s - gap); ctx.lineTo(gap, gap); ctx.lineTo(s - gap, gap); ctx.stroke();
};

// Single terrace slab, lighter; tiled ~2.5×/m → 40×40 cm plates.
const slabCell: Draw = (ctx, s) => {
  fill(ctx, s, '#7c766c'); // joint
  const gap = s * 0.05;
  ctx.fillStyle = '#bdb7ad'; // plate face
  ctx.fillRect(gap, gap, s - 2 * gap, s - 2 * gap);
  speckle(ctx, s, ['#b2aca1', '#c8c2b8', '#a8a297'], 360, 1.3);
  ctx.strokeStyle = '#d0cabf'; ctx.lineWidth = s * 0.015;
  ctx.beginPath(); ctx.moveTo(gap, s - gap); ctx.lineTo(gap, gap); ctx.lineTo(s - gap, gap); ctx.stroke();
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

// Running-bond brick: warm clay courses offset by half a brick, light mortar.
const brick: Draw = (ctx, s) => {
  fill(ctx, s, '#9a9088'); // mortar base
  const rows = 8;
  const bh = s / rows;
  const bw = s / 4;
  for (let r = 0; r < rows; r++) {
    const y = r * bh;
    const offset = (r % 2) * (bw / 2);
    for (let x = -bw; x < s; x += bw) {
      const shade = 150 + ((Math.random() * 28) | 0);
      ctx.fillStyle = `rgb(${shade},${(shade * 0.55) | 0},${(shade * 0.42) | 0})`;
      ctx.fillRect(x + offset + 1.5, y + 1.5, bw - 3, bh - 3);
    }
  }
};

// Brushed steel: cool neutral grey with faint vertical streaks.
const steel: Draw = (ctx, s) => {
  fill(ctx, s, '#9fa4a8');
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 120; i++) {
    const g = 150 + ((Math.random() * 70) | 0);
    ctx.strokeStyle = `rgb(${g},${g + 4},${g + 8})`;
    ctx.lineWidth = 1;
    const x = Math.random() * s;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

// Slate roof: cool dark-grey overlapping courses.
const slate: Draw = (ctx, s) => {
  fill(ctx, s, '#414750');
  speckle(ctx, s, ['#3a4048', '#4a5159', '#353a42'], 500, 1.4);
  ctx.strokeStyle = '#2c3138'; ctx.lineWidth = 2;
  for (let y = 0; y < s; y += s / 7) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
  }
};

// Natural stone: grey aggregate with irregular jointing.
const stone: Draw = (ctx, s) => {
  fill(ctx, s, '#8d8880');
  speckle(ctx, s, ['#7c776e', '#9b968c', '#6f6a61', '#a7a298'], 1800, 2);
  ctx.strokeStyle = '#6a655c'; ctx.lineWidth = s * 0.02;
  ctx.strokeRect(0, 0, s, s);
};

// Glass: pale cool tint (rendered translucent in the registry).
const glass: Draw = (ctx, s) => {
  fill(ctx, s, '#cfe0e4');
  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.04;
  ctx.beginPath(); ctx.moveTo(0, s * 0.7); ctx.lineTo(s * 0.7, 0); ctx.stroke(); // soft glare streak
  ctx.globalAlpha = 1;
};

// ── painter registry ─────────────────────────────────────────────────────────
// Exposed so the 2D palette can paint material thumbnails from the SAME source
// as the 3D scene (one definition of what each material looks like).

export type MaterialPainter = Draw;

export const PAINTERS: Record<string, MaterialPainter> = {
  tile, paver, paving: pavingCell, slab: slabCell, grass, hedge, soil, wood, concrete,
  flowerbed, shrub, meadow, plaster, roof, brick, steel, slate, stone, glass,
};

/** Paint a material's pattern onto a 2D canvas context at size×size. */
export function paintMaterial(name: string, ctx: CanvasRenderingContext2D, size: number): boolean {
  const draw = PAINTERS[name];
  if (!draw) return false;
  draw(ctx, size);
  return true;
}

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
    paving: std(texture(pavingCell, 5), 0.7), // 20×20 cm pflaster grid
    slab: std(texture(slabCell, 2.5), 0.6), // 40×40 cm terrace plates
    // structures
    wall: std(texture(plaster, 1), 0.9),
    roof: std(texture(roof, 1), 0.8),
    brick: std(texture(brick, 1), 0.85),
    steel: std(texture(steel, 1), 0.45, 0.6),
    slate: std(texture(slate, 1), 0.7),
    stone: std(texture(stone, 1), 0.8),
    glass: new THREE.MeshStandardMaterial({ map: texture(glass, 1), transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.1 }),
    // functional
    hedge: std(texture(hedge, 2), 1),
    fence: std(texture(wood, 1), 0.8),
    bed_soil: std(texture(soil, 1), 1),
    bed_wood: std(texture(wood, 1), 0.8),
    // utility props (presentational)
    pool_liner: new THREE.MeshStandardMaterial({ color: '#2f9ad6', roughness: 0.4 }),
    plastic_blue: new THREE.MeshStandardMaterial({ color: '#3a7bd5', roughness: 0.5 }),
    plastic_yellow: new THREE.MeshStandardMaterial({ color: '#e0b34f', roughness: 0.5 }),
    plastic_red: new THREE.MeshStandardMaterial({ color: '#d6534a', roughness: 0.5 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#3f7a37', roughness: 0.9 }),
    bark: new THREE.MeshStandardMaterial({ color: '#5b4632', roughness: 0.95 }),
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
