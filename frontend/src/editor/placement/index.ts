// ============================================================================
// Placement system — public surface.
//
//   surfaces/tags  → the semantic vocabulary (extend by adding a tag row)
//   types          → PlacementRules / PlaceableObject / PlacementResult
//   objects        → the data-driven catalog (extend by adding an entry)
//   engine         → canPlace(object, surface) and friends
//   bridge         → integration with the GardenObjectType scene taxonomy
// ============================================================================

export { SurfaceTag, TAG_LABEL } from './tags';
export {
  SurfaceType,
  SURFACE_LABEL,
  SURFACE_TAGS,
  tagsOf,
  hasTag,
  surfacesWithTag,
  allSurfaces,
} from './surfaces';
export {
  ObjectCategory,
  type PlacementRules,
  type PlaceableObject,
  type PlacementResult,
} from './types';
export {
  PLACEABLE_OBJECTS,
  OBJECTS_BY_ID,
  objectsInCategory,
} from './objects';
export { canPlace, isPlaceable, placeableSurfaces } from './engine';
export {
  surfaceForGardenType,
  placeableForGardenType,
  placeableById,
  canPlaceGardenType,
} from './bridge';
