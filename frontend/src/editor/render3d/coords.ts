// Model (integer mm, XY) ↔ world (metres, XZ plane, Y up) mapping.
// A model point p renders at world (p.x/1000, height, p.y/1000). The ground
// plane lives at Y=0; everything extrudes upward. All meshes use this mapping,
// so the scene is internally consistent with the 2D scene graph and with
// ground-plane raycasting during drawing.

import type { Point } from '../scene';

export const MM_TO_M = 0.001;

export const worldX = (p: Point) => p.x * MM_TO_M;
export const worldZ = (p: Point) => p.y * MM_TO_M;

/** Ground intersection (world metres) → model point (mm). */
export const worldToModel = (wx: number, wz: number): Point => ({
  x: (wx / MM_TO_M) as Point['x'],
  y: (wz / MM_TO_M) as Point['y'],
});

export interface Seg {
  /** midpoint in world metres */
  mx: number;
  mz: number;
  /** length in metres */
  len: number;
  /** rotation about Y so a box's +X axis runs along the segment */
  angle: number;
}

/** Per-segment transforms for a polyline (fence/path/hedge/wall). */
export function segments(points: Point[]): Seg[] {
  const out: Seg[] = [];
  for (let i = 1; i < points.length; i++) {
    const ax = worldX(points[i - 1]);
    const az = worldZ(points[i - 1]);
    const bx = worldX(points[i]);
    const bz = worldZ(points[i]);
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len === 0) continue;
    out.push({
      mx: (ax + bx) / 2,
      mz: (az + bz) / 2,
      len,
      // angle so that rotation.y = -atan2(dz, dx) aligns local +X with segment
      angle: -Math.atan2(dz, dx),
    });
  }
  return out;
}

/** Centroid of a ring in world metres (for labels). */
export function ringCentroidWorld(ring: Point[]): [number, number] {
  let x = 0;
  let z = 0;
  for (const p of ring) {
    x += worldX(p);
    z += worldZ(p);
  }
  return [x / ring.length, z / ring.length];
}
