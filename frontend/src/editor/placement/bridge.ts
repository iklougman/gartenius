// ============================================================================
// Bridge: connect the placement system to the live scene taxonomy.
// ----------------------------------------------------------------------------
// The placement model is self-contained, but the editor works in
// GardenObjectType. These maps let real placed objects (and the ground zones
// they sit on) be validated by the engine without leaking either model into the
// other. Surfaces not yet represented in the scene (mulch, paver variants,
// asphalt) simply have no GardenObjectType — that is fine and forward-looking.
// ============================================================================

import type { GardenObjectType } from '../scene';
import { SurfaceType } from './surfaces';
import { canPlace } from './engine';
import { OBJECTS_BY_ID, PLACEABLE_OBJECTS } from './objects';
import type { PlaceableObject, PlacementResult } from './types';

/** Ground GardenObjectTypes → the surface they present to objects above. */
const GROUND_SURFACE: Partial<Record<GardenObjectType, SurfaceType>> = {
  grass: SurfaceType.LAWN,
  soil: SurfaceType.SOIL,
  gravel: SurfaceType.GRAVEL,
  concrete: SurfaceType.CONCRETE,
  wood_decking: SurfaceType.WOOD_DECK,
  water: SurfaceType.WATER,
};

/** The surface a ground GardenObjectType represents, if any. */
export const surfaceForGardenType = (type: GardenObjectType): SurfaceType | undefined =>
  GROUND_SURFACE[type];

// Reverse index: GardenObjectType → its PlaceableObject config.
const BY_GARDEN_TYPE: ReadonlyMap<GardenObjectType, PlaceableObject> = new Map(
  PLACEABLE_OBJECTS.filter((o) => o.gardenType).map((o) => [o.gardenType!, o]),
);

/** The placement config for a scene object type, if one exists. */
export const placeableForGardenType = (type: GardenObjectType): PlaceableObject | undefined =>
  BY_GARDEN_TYPE.get(type);

export const placeableById = (id: string): PlaceableObject | undefined => OBJECTS_BY_ID.get(id);

/**
 * Validate one scene object type onto another (the surface it would rest on).
 * Returns `allowed: true` when either side is unknown to the placement system,
 * so unmodelled objects never block the user.
 */
export function canPlaceGardenType(
  object: GardenObjectType,
  surfaceType: GardenObjectType,
): PlacementResult {
  const obj = placeableForGardenType(object);
  const surface = surfaceForGardenType(surfaceType);
  if (!obj || surface === undefined) return { allowed: true };
  return canPlace(obj, surface);
}
