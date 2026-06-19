// ============================================================================
// Placement contracts — the data shapes the engine consumes.
// ============================================================================

import type { GardenObjectType } from '../scene';
import type { SurfaceTag } from './tags';
import type { SurfaceType } from './surfaces';

/** The six placeable-object families. */
export enum ObjectCategory {
  SURFACE,
  STRUCTURE,
  FUNCTIONAL,
  PLANT,
  DECORATION,
  MARKER,
}

/**
 * What a surface must satisfy for an object to sit on it. Every field is
 * optional and additive — an object only declares the constraints it cares
 * about. All declared constraints must pass (logical AND between fields):
 *
 *   requiresAllTags     — surface must carry *every* listed tag
 *   requiresAnyTags     — surface must carry *at least one* listed tag
 *   forbiddenTags       — surface must carry *none* of these tags
 *   allowedSurfaceTypes — whitelist; surface must be one of these
 *   forbiddenSurfaceTypes — blacklist; surface must not be one of these
 */
export interface PlacementRules {
  requiresAllTags?: SurfaceTag[];
  requiresAnyTags?: SurfaceTag[];
  forbiddenTags?: SurfaceTag[];
  allowedSurfaceTypes?: SurfaceType[];
  forbiddenSurfaceTypes?: SurfaceType[];
}

/** A configured, placeable catalog object. Pure data — no behaviour. */
export interface PlaceableObject {
  /** Stable machine id, e.g. 'flowers'. */
  id: string;
  /** Display name, e.g. 'Flowers'. */
  name: string;
  category: ObjectCategory;
  rules: PlacementRules;
  /**
   * Optional link to the scene-graph taxonomy so the engine can validate real
   * placed objects (see ./bridge). Objects without a 1:1 scene type omit this.
   */
  gardenType?: GardenObjectType;
}

/** Result of a placement check. `reason` is set only when `allowed` is false. */
export interface PlacementResult {
  allowed: boolean;
  reason?: string;
}
