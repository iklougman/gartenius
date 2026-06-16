// Camera: maps world millimetres ↔ screen pixels. The SAME transform drives the
// Pixi world container and the SVG overlay, so handles and labels line up with
// the rendered geometry exactly. Geometry is never mutated by the camera.
//
//   screenX = world.x * scale + tx        (scale = pixels per millimetre)

import type { Point } from '../scene';

export interface Camera {
  scale: number; // px per mm
  tx: number;
  ty: number;
}

const MIN_SCALE = 0.004; // ~ whole 10,000 m² site visible
const MAX_SCALE = 0.5; // 1 mm = 0.5 px (very close)

export const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

export const worldToScreen = (c: Camera, p: { x: number; y: number }) => ({
  x: p.x * c.scale + c.tx,
  y: p.y * c.scale + c.ty,
});

export const screenToWorld = (c: Camera, sx: number, sy: number): Point => ({
  x: ((sx - c.tx) / c.scale) as Point['x'],
  y: ((sy - c.ty) / c.scale) as Point['y'],
});

/** Zoom by `factor` while keeping the world point under (sx,sy) fixed. */
export function zoomAt(c: Camera, sx: number, sy: number, factor: number): Camera {
  const scale = clampScale(c.scale * factor);
  // world under cursor before zoom must stay under cursor after.
  const wx = (sx - c.tx) / c.scale;
  const wy = (sy - c.ty) / c.scale;
  return { scale, tx: sx - wx * scale, ty: sy - wy * scale };
}

export const panBy = (c: Camera, dxPx: number, dyPx: number): Camera => ({
  ...c,
  tx: c.tx + dxPx,
  ty: c.ty + dyPx,
});

/** Fit a world-space bounding box into the viewport with pixel padding. */
export function fitBounds(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  vw: number,
  vh: number,
  pad = 48,
): Camera {
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const scale = clampScale(Math.min((vw - 2 * pad) / w, (vh - 2 * pad) / h));
  // centre the box in the viewport
  const tx = (vw - (minX + maxX) * scale) / 2;
  const ty = (vh - (minY + maxY) * scale) / 2;
  return { scale, tx, ty };
}
