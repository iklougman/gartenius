// Hit-testing in world (mm) space. Pure functions; used by the select tool and
// marquee. Linear scan is fine for real gardens (tens of objects); swap in an
// R-tree (rbush) when pushing toward the 10k-object target.

import type { GardenObject, Geometry, Point, SceneState } from '@/editor/scene';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function geometryBounds(geom: Geometry): Bounds {
  const pts: Point[] =
    geom.kind === 'polygon'
      ? geom.ring
      : geom.kind === 'point'
        ? [geom.at]
        : geom.vertices;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  // expand by half-width for strips, and give points a clickable box
  const pad = geom.kind === 'path' ? geom.width / 2 : geom.kind === 'point' ? 500 : 0;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

/** Ray-casting point-in-polygon (ring not closed). */
export function pointInPolygon(p: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, yi = ring[i].y;
    const xj = ring[j].x, yj = ring[j].y;
    const intersect =
      yi > p.y !== yj > p.y &&
      p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Distance from point p to segment ab. */
export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distToPolyline(p: Point, pts: Point[]): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    best = Math.min(best, distToSegment(p, pts[i - 1], pts[i]));
  }
  return best;
}

/** Whether a world point hits an object, within tolMm slack for thin shapes. */
export function hitTest(geom: Geometry, p: Point, tolMm: number): boolean {
  switch (geom.kind) {
    case 'polygon':
      return pointInPolygon(p, geom.ring);
    case 'path':
      return distToPolyline(p, geom.vertices) <= geom.width / 2 + tolMm;
    case 'fence':
      return distToPolyline(p, geom.vertices) <= tolMm;
    case 'point':
      return Math.hypot(p.x - geom.at.x, p.y - geom.at.y) <= tolMm + 400;
  }
}

/** Top-most (highest z) object hit at a world point, or null. */
export function pickTop(scene: SceneState, p: Point, tolMm: number): GardenObject | null {
  const objs = scene.order
    .map((id) => scene.objects[id])
    .filter((o): o is GardenObject => !!o && isLayerInteractive(scene, o))
    .sort((a, b) => b.zIndex - a.zIndex);
  for (const o of objs) {
    if (hitTest(o.geometry, p, tolMm)) return o;
  }
  return null;
}

/** Object ids fully inside a marquee rectangle (world mm). */
export function pickInRect(scene: SceneState, r: Bounds): string[] {
  const out: string[] = [];
  for (const id of scene.order) {
    const o = scene.objects[id];
    if (!o || !isLayerInteractive(scene, o)) continue;
    const b = geometryBounds(o.geometry);
    if (b.minX >= r.minX && b.maxX <= r.maxX && b.minY >= r.minY && b.maxY <= r.maxY) {
      out.push(id);
    }
  }
  return out;
}

function isLayerInteractive(scene: SceneState, o: GardenObject): boolean {
  if (o.locked) return false;
  const layer = scene.layers[o.layerId];
  return !layer || (layer.visible && !layer.locked);
}
