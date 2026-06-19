// ============================================================================
// Placeable object catalog — pure configuration.
// ----------------------------------------------------------------------------
// Adding an object = adding one entry here. No engine, surface, or tag code
// changes. Rules taken from the product spec; entries marked "default:" use a
// sensible rule derived from a sibling object where the spec left it open.
// ============================================================================

import { ObjectCategory, type PlaceableObject } from './types';
import { SurfaceTag as Tag } from './tags';
import { SurfaceType as S } from './surfaces';

// Small builder to keep each entry to a single readable line.
const def = (
  id: string,
  name: string,
  category: ObjectCategory,
  rules: PlaceableObject['rules'],
  gardenType?: PlaceableObject['gardenType'],
): PlaceableObject => ({ id, name, category, rules, gardenType });

const STRUCTURES: PlaceableObject[] = [
  def('carport_single', 'Carport Single', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.VEHICLE, Tag.STRUCTURAL], forbiddenTags: [Tag.WATER] }, 'carport_single'),
  def('carport_double', 'Carport Double', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.VEHICLE, Tag.STRUCTURAL], forbiddenTags: [Tag.WATER] }, 'carport_double'),
  def('garden_house', 'Garden House', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.STRUCTURAL, Tag.HARDSCAPE] }, 'garden_house'),
  // default: a shed is a small building — same footing needs as a garden house.
  def('shed', 'Shed', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.STRUCTURAL, Tag.HARDSCAPE] }, 'shed'),
  def('pergola', 'Pergola', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.PLANTED, Tag.HARDSCAPE] }, 'pergola'),
  def('outdoor_kitchen', 'Outdoor Kitchen', ObjectCategory.STRUCTURE,
    { requiresAllTags: [Tag.HARDSCAPE] }, 'outdoor_kitchen'),
  // default: a built grill station sits on hard standing or a deck.
  def('grill_station', 'Grill Station', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.HARDSCAPE, Tag.DECK] }, 'grill_station'),
  def('outdoor_living', 'Outdoor Living', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.HARDSCAPE, Tag.DECK] }, 'outdoor_living'),
  def('dining_area', 'Dining Area', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.HARDSCAPE, Tag.PLANTED] }, 'dining_area'),
  def('compost_area', 'Compost Area', ObjectCategory.STRUCTURE,
    { allowedSurfaceTypes: [S.SOIL, S.GRAVEL] }, 'compost_area'),
  // default: a storage box behaves like the other small utility buildings.
  def('storage', 'Storage', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.STRUCTURAL, Tag.HARDSCAPE] }, 'storage_utility'),
  // default: a tool area is a light platform — hardscape or deck.
  def('tool_area', 'Tool Area', ObjectCategory.STRUCTURE,
    { requiresAnyTags: [Tag.HARDSCAPE, Tag.DECK] }, 'toolbox_area'),
  def('pool', 'Pool', ObjectCategory.STRUCTURE,
    { forbiddenSurfaceTypes: [S.WATER] }, 'pool'),
];

const FUNCTIONAL: PlaceableObject[] = [
  def('driveway', 'Driveway', ObjectCategory.FUNCTIONAL,
    { allowedSurfaceTypes: [S.GRAVEL, S.CONCRETE, S.STONE_PAVERS, S.GRANITE_PAVERS, S.ASPHALT] }, 'driveway_tile'),
  def('path', 'Path', ObjectCategory.FUNCTIONAL,
    { forbiddenSurfaceTypes: [S.WATER] }, 'path_tile'),
  def('fence', 'Fence', ObjectCategory.FUNCTIONAL,
    { forbiddenSurfaceTypes: [S.WATER] }, 'fence_panel'),
  def('gate', 'Gate', ObjectCategory.FUNCTIONAL,
    { forbiddenSurfaceTypes: [S.WATER] }, 'gate_panel'),
  def('hedge', 'Hedge', ObjectCategory.FUNCTIONAL,
    { requiresAllTags: [Tag.PLANTED] }, 'hedge_block'),
  def('raised_bed', 'Raised Bed', ObjectCategory.FUNCTIONAL,
    { forbiddenSurfaceTypes: [S.WATER] }, 'raised_garden_bed'),
];

const PLANTS: PlaceableObject[] = [
  def('flower_bed', 'Flower Bed', ObjectCategory.PLANT,
    { allowedSurfaceTypes: [S.SOIL, S.MULCH] }, 'flower_bed'),
  def('flowers', 'Flowers', ObjectCategory.PLANT,
    { requiresAllTags: [Tag.PLANTED], forbiddenTags: [Tag.WATER] }, 'flower'),
  // default: grasses need a planted (growing) surface.
  def('high_grass', 'High Grass', ObjectCategory.PLANT,
    { requiresAllTags: [Tag.PLANTED] }, 'grass_high'),
  def('low_grass', 'Low Grass', ObjectCategory.PLANT,
    { requiresAllTags: [Tag.PLANTED] }, 'grass_low'),
  def('shrub_area', 'Shrub Area', ObjectCategory.PLANT,
    { requiresAllTags: [Tag.PLANTED] }, 'shrub_area'),
  def('wild_meadow', 'Wild Meadow', ObjectCategory.PLANT,
    { allowedSurfaceTypes: [S.SOIL] }, 'wild_meadow'),
];

const DECORATIONS: PlaceableObject[] = [
  def('air_pool', 'Air Pool', ObjectCategory.DECORATION,
    { requiresAnyTags: [Tag.PLANTED, Tag.HARDSCAPE, Tag.DECK] }, 'air_pool'),
  def('kids_slide', 'Kids Slide', ObjectCategory.DECORATION,
    { requiresAllTags: [Tag.PLANTED] }, 'kids_slide'),
];

const MARKERS: PlaceableObject[] = [
  def('car_position', 'Car Position', ObjectCategory.MARKER,
    { requiresAllTags: [Tag.VEHICLE] }, 'car_position'),
  def('grill_position', 'Grill Position', ObjectCategory.MARKER,
    { requiresAnyTags: [Tag.HARDSCAPE, Tag.DECK] }, 'grill_position'),
  def('light_point', 'Light Point', ObjectCategory.MARKER,
    { forbiddenSurfaceTypes: [S.WATER] }, 'light_point'),
];

/** Every placeable object, flat. */
export const PLACEABLE_OBJECTS: readonly PlaceableObject[] = [
  ...STRUCTURES,
  ...FUNCTIONAL,
  ...PLANTS,
  ...DECORATIONS,
  ...MARKERS,
];

/** Lookup by stable id. */
export const OBJECTS_BY_ID: ReadonlyMap<string, PlaceableObject> = new Map(
  PLACEABLE_OBJECTS.map((o) => [o.id, o]),
);

/** Objects in a category. */
export const objectsInCategory = (category: ObjectCategory): PlaceableObject[] =>
  PLACEABLE_OBJECTS.filter((o) => o.category === category);
