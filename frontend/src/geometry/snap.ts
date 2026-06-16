// Snapping in world (mm) space. Resolves a raw cursor world-point to a clean
// target: nearest existing vertex first (within a screen-space tolerance),
// otherwise the grid. Keeps committed geometry on tidy integer-mm coordinates.

import type { Point, SceneState } from '@/editor/scene';
import { mm } from '@/editor/scene';

export interface SnapResult {
  point: Point;
  kind: 'vertex' | 'grid';
}

/** Quantize to the nearest grid step (mm). */
function toGrid(p: Point, stepMm: number): Point {
  return {
    x: mm(Math.round(p.x / stepMm) * stepMm),
    y: mm(Math.round(p.y / stepMm) * stepMm),
  };
}

function* allVertices(scene: SceneState): Generator<Point> {
  for (const id of scene.order) {
    const o = scene.objects[id];
    if (!o) continue;
    const g = o.geometry;
    if (g.kind === 'polygon') yield* g.ring;
    else if (g.kind === 'point') yield g.at;
    else yield* g.vertices;
  }
  yield* scene.site.boundary.ring;
}

/**
 * @param world   raw cursor position in mm
 * @param scene   current scene (for vertex targets)
 * @param gridMm  grid step in mm (e.g. 250)
 * @param tolMm   snap radius in mm (derive from pixels / camera.scale)
 */
export function snap(
  world: Point,
  scene: SceneState,
  gridMm: number,
  tolMm: number,
): SnapResult {
  let bestV: Point | null = null;
  let bestD = tolMm;
  for (const v of allVertices(scene)) {
    const d = Math.hypot(v.x - world.x, v.y - world.y);
    if (d <= bestD) {
      bestD = d;
      bestV = v;
    }
  }
  if (bestV) return { point: { x: bestV.x, y: bestV.y }, kind: 'vertex' };
  return { point: toGrid(world, gridMm), kind: 'grid' };
}

export const GRID_STEP_MM = 250; // 25 cm
