// Snapping in world (mm) space. Resolves a raw cursor world-point to a clean
// target so elements stick together: nearest existing VERTEX first, then the
// nearest point on an existing EDGE (makes objects "sticky"), otherwise the
// grid. Keeps committed geometry on tidy integer-mm coordinates.

import type { Point, SceneState } from '@/editor/scene';
import { mm } from '@/editor/scene';

export interface SnapResult {
  point: Point;
  kind: 'vertex' | 'edge' | 'grid';
}

function toGrid(p: Point, stepMm: number): Point {
  return {
    x: mm(Math.round(p.x / stepMm) * stepMm),
    y: mm(Math.round(p.y / stepMm) * stepMm),
  };
}

function* allVertices(scene: SceneState, exclude?: ReadonlySet<string>): Generator<Point> {
  for (const id of scene.order) {
    if (exclude?.has(id)) continue;
    const o = scene.objects[id];
    if (!o) continue;
    const g = o.geometry;
    if (g.kind === 'polygon') yield* g.ring;
    else if (g.kind === 'point') yield g.at;
    else yield* g.vertices;
  }
  yield* scene.site.boundary.ring;
}

/** Every edge segment [a,b] of polygons (closed), polylines (open) + the site. */
function* allEdges(scene: SceneState, exclude?: ReadonlySet<string>): Generator<[Point, Point]> {
  const ring = (pts: Point[], closed: boolean) => {
    const out: [Point, Point][] = [];
    const n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) out.push([pts[i], pts[(i + 1) % n]]);
    return out;
  };
  for (const id of scene.order) {
    if (exclude?.has(id)) continue;
    const o = scene.objects[id];
    if (!o) continue;
    const g = o.geometry;
    if (g.kind === 'polygon') yield* ring(g.ring, true);
    else if (g.kind === 'path' || g.kind === 'fence') yield* ring(g.vertices, false);
  }
  yield* ring(scene.site.boundary.ring, true);
}

/** Closest point on segment ab to p (mm). */
function closestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: a.x, y: a.y };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: mm(a.x + t * dx), y: mm(a.y + t * dy) };
}

/**
 * @param gridMm  grid step in mm (e.g. 250)
 * @param tolMm   snap radius in mm (derive from pixels / camera distance)
 * @param exclude object ids to ignore (e.g. the object whose vertex is being
 *                dragged, so it never snaps to itself)
 */
export function snap(
  world: Point,
  scene: SceneState,
  gridMm: number,
  tolMm: number,
  exclude?: ReadonlySet<string>,
): SnapResult {
  // 1) nearest vertex
  let bestV: Point | null = null;
  let bestVD = tolMm;
  for (const v of allVertices(scene, exclude)) {
    const d = Math.hypot(v.x - world.x, v.y - world.y);
    if (d <= bestVD) {
      bestVD = d;
      bestV = v;
    }
  }
  if (bestV) return { point: { x: bestV.x, y: bestV.y }, kind: 'vertex' };

  // 2) nearest point on an edge (sticky)
  let bestE: Point | null = null;
  let bestED = tolMm;
  for (const [a, b] of allEdges(scene, exclude)) {
    const c = closestOnSegment(world, a, b);
    const d = Math.hypot(c.x - world.x, c.y - world.y);
    if (d <= bestED) {
      bestED = d;
      bestE = c;
    }
  }
  if (bestE) return { point: bestE, kind: 'edge' };

  // 3) grid
  return { point: toGrid(world, gridMm), kind: 'grid' };
}

/**
 * True when `p` lies on (within `tolMm` of) a FENCE segment or the site
 * boundary. Used to constrain gate placement: a gate may only sit on a fence
 * line or the property boundary.
 */
export function onFenceOrBoundary(scene: SceneState, p: Point, tolMm: number): boolean {
  const near = (a: Point, b: Point) => {
    const c = closestOnSegment(p, a, b);
    return Math.hypot(c.x - p.x, c.y - p.y) <= tolMm;
  };
  const ringEdges = (pts: Point[], closed: boolean) => {
    const n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (near(pts[i], pts[(i + 1) % n])) return true;
    }
    return false;
  };
  for (const id of scene.order) {
    const g = scene.objects[id]?.geometry;
    if (g?.kind === 'fence' && ringEdges(g.vertices, false)) return true;
  }
  return ringEdges(scene.site.boundary.ring, true);
}

export const GRID_STEP_MM = 250; // 25 cm

/**
 * Constrain `p` so the segment from `prev` to it lies on the nearest `stepRad`
 * angle increment (default 45°), preserving the distance. Used for Shift-to-lock
 * "ortho" drawing. Returns integer-mm coordinates.
 */
export function constrainToAngle(prev: Point, p: Point, stepRad = Math.PI / 4): Point {
  const dx = p.x - prev.x;
  const dy = p.y - prev.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return p;
  const snapped = Math.round(Math.atan2(dy, dx) / stepRad) * stepRad;
  return { x: mm(prev.x + Math.cos(snapped) * dist), y: mm(prev.y + Math.sin(snapped) * dist) };
}
