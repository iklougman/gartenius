// ============================================================================
// SnapManager — the single entry point for resolving a raw cursor point to a
// clean snapped target. Wraps geometry/snap with editor defaults so every
// caller (drawing, object move, vertex editing) snaps identically and we can
// evolve snap rules (endpoint priority, configurable distance) in one place.
//
// This is the seed of the reusable editing architecture (Task 13): drawing,
// the polyline editor, and placement all route through here.
// ============================================================================

import type { Point, SceneState } from '../scene';
import { snap, GRID_STEP_MM, type SnapResult } from '@/geometry/snap';

/** Default snap radius in mm — "slightly sticky". */
export const SNAP_TOL_MM = 450;

export interface SnapOptions {
  /** Snap radius in mm (defaults to SNAP_TOL_MM). */
  tolMm?: number;
  /** Grid step in mm (defaults to GRID_STEP_MM). */
  gridMm?: number;
  /** Object ids to ignore — e.g. the object whose vertex is being dragged. */
  excludeIds?: ReadonlySet<string>;
}

/** Resolve a raw world-mm point to a snapped target (vertex → edge → grid). */
export function snapPoint(scene: SceneState, raw: Point, opts: SnapOptions = {}): SnapResult {
  return snap(raw, scene, opts.gridMm ?? GRID_STEP_MM, opts.tolMm ?? SNAP_TOL_MM, opts.excludeIds);
}

export type { SnapResult };
