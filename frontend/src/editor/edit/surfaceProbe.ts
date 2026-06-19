// ============================================================================
// Surface probe — what ground surface is under a point, and may an object be
// placed there. Bridges the live scene to the placement engine (Task 12).
// ============================================================================

import type { GardenObjectType, Point, SceneState } from '../scene';
import { canPlaceGardenType } from '../placement';
import type { PlacementResult } from '../placement';

/** Even–odd point-in-polygon test (ring in mm). */
function pointInRing(p: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const intersects =
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * The GardenObjectType of the top-most ground surface containing `p`, or
 * undefined when the point isn't over any drawn surface (e.g. bare site).
 */
export function surfaceTypeUnder(scene: SceneState, p: Point): GardenObjectType | undefined {
  let best: GardenObjectType | undefined;
  let bestZ = -Infinity;
  for (const id of scene.order) {
    const o = scene.objects[id];
    if (!o || o.category !== 'ground' || o.geometry.kind !== 'polygon') continue;
    if (o.zIndex >= bestZ && pointInRing(p, o.geometry.ring)) {
      best = o.type;
      bestZ = o.zIndex;
    }
  }
  return best;
}

/**
 * Can `type` be placed at point `p`? When there's no surface beneath the point
 * we allow it (nothing to validate against), matching canPlaceGardenType.
 */
export function placementAt(scene: SceneState, type: GardenObjectType, p: Point): PlacementResult {
  const surface = surfaceTypeUnder(scene, p);
  if (!surface) return { allowed: true };
  return canPlaceGardenType(type, surface);
}
