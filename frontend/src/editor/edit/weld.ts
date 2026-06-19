// ============================================================================
// Weld-on-edit shared vertices (Task 9), without a shared-vertex schema.
// ----------------------------------------------------------------------------
// Per-object geometries stay independent. When vertices are *coincident* (the
// snap engine lands clicks exactly on existing vertices, so connected fences
// share integer-mm coordinates), dragging one moves all of them. This gives the
// "drag B, every connected fence follows" behaviour while preserving the
// current architecture. Reused by any edge-based object (fence/hedge/path/…).
// ============================================================================

import type { Point, SceneState } from '../scene';
import { geometryVertices, samePoint } from '../factory';

/** A reference to one editable vertex of one object. */
export interface WeldRef {
  id: string;
  index: number;
}

/**
 * Every editable vertex in the scene that is coincident with `at`. Point
 * geometries (markers) are excluded — they are moved by their body, not welded.
 */
export function coincidentVertices(scene: SceneState, at: Point): WeldRef[] {
  const refs: WeldRef[] = [];
  for (const id of scene.order) {
    const o = scene.objects[id];
    if (!o || o.geometry.kind === 'point') continue;
    geometryVertices(o.geometry).forEach((v, i) => {
      if (samePoint(v, at)) refs.push({ id, index: i });
    });
  }
  return refs;
}

/** Group weld refs by object id → the vertex indices to move together. */
export function groupByObject(refs: WeldRef[]): Map<string, number[]> {
  const m = new Map<string, number[]>();
  for (const r of refs) {
    const arr = m.get(r.id);
    if (arr) arr.push(r.index);
    else m.set(r.id, [r.index]);
  }
  return m;
}
