// ============================================================================
// Scene graph domain model
// ----------------------------------------------------------------------------
// The scene graph is the single source of truth for the drawing. The renderer
// (PixiJS) is a *projection* of this model — it never owns geometry.
//
// COORDINATES: all geometry is in integer MILLIMETRES, planar Cartesian,
// origin at the site's corner. Never store floats here. Convert to metres /
// pixels only at the presentation edge. See geometry.ts for the rationale.
// ============================================================================

/** Integer millimetres. Branded so a raw number can't be passed by accident. */
export type Mm = number & { readonly __brand: 'Mm' };
/** Integer square millimetres (areas can exceed int32 → keep as JS number/int53). */
export type Mm2 = number & { readonly __brand: 'Mm2' };
/** Angle in milli-degrees (1/1000°) — exact, avoids radian float drift. */
export type MilliDeg = number & { readonly __brand: 'MilliDeg' };

export const mm = (n: number): Mm => Math.round(n) as Mm;
export const milliDeg = (n: number): MilliDeg => Math.round(n) as MilliDeg;

export interface Point {
  x: Mm;
  y: Mm;
}

// ----------------------------------------------------------------------------
// Object types
// ----------------------------------------------------------------------------

// The object categories. Every object belongs to exactly one. 'decoration'
// items are presentational props (no pricing). 'utility' is retained as a
// legacy alias so older persisted docs keep rendering.
export type Category =
  | 'ground'
  | 'structure'
  | 'functional'
  | 'plant'
  | 'decoration'
  | 'marker'
  | 'utility';

export type GardenObjectType =
  // ground (polygon zones, priced by area; floorings carry a sub-base assembly)
  | 'grass' | 'soil' | 'gravel' | 'concrete' | 'wood_decking' | 'water'
  | 'paving' | 'stone_slabs'
  // structure (footprint blocks, priced fixed per block)
  | 'shed' | 'garden_house' | 'carport_single' | 'carport_double'
  | 'outdoor_living' | 'grill_station' | 'outdoor_kitchen' | 'dining_area'
  | 'pergola' | 'storage_utility' | 'toolbox_area' | 'compost_area' | 'pool'
  // functional (lines/zones, priced by length or perimeter)
  | 'path_tile' | 'driveway_tile' | 'fence_panel' | 'fence_privacy'
  | 'stone_wall' | 'gate_panel' | 'gate_double'
  | 'hedge_block' | 'hedge_thuja' | 'hedge_buchs' | 'hedge_eibe' | 'hedge_kirschlorbeer'
  | 'raised_garden_bed'
  // plant (soft-fill zones, priced by area; tree/bush are point-placed props)
  | 'grass_low' | 'grass_high' | 'flower_bed' | 'shrub_area' | 'wild_meadow'
  | 'tree' | 'bush'
  // marker (points)
  | 'light_point' | 'grill_position' | 'car_position'
  // utility (presentational props, points, never priced)
  | 'air_pool' | 'kids_slide' | 'flower';

export type GeometryKind = 'polygon' | 'path' | 'fence' | 'point';

// Attributes apply globally (project default) or per object, and multiply cost.
export type MaterialTier = 'basic' | 'standard' | 'premium';
export type Quality = 'cheap' | 'medium' | 'high';
export type Maintenance = 'low' | 'medium' | 'high';

export interface ObjectAttributes {
  material: MaterialTier;
  quality: Quality;
  maintenance: Maintenance;
}

export const DEFAULT_ATTRIBUTES: ObjectAttributes = {
  material: 'standard',
  quality: 'medium',
  maintenance: 'low',
};

/** A closed ring. First vertex is NOT repeated at the end. */
export interface PolygonGeometry {
  kind: 'polygon';
  ring: Point[];
  /** Optional interior holes (e.g. a planter inside a terrace). */
  holes?: Point[][];
}

/** An open polyline (paths). */
export interface PathGeometry {
  kind: 'path';
  vertices: Point[];
  /** Constant width in mm → area = length * width. */
  width: Mm;
}

/** A fence is an open polyline measured by length only. */
export interface FenceGeometry {
  kind: 'fence';
  vertices: Point[];
}

/** A single placed item (lighting fixture, etc.) measured by count. */
export interface PointGeometry {
  kind: 'point';
  at: Point;
}

export type Geometry =
  | PolygonGeometry
  | PathGeometry
  | FenceGeometry
  | PointGeometry;

/**
 * Parametric profile carries non-geometric inputs that pricing needs,
 * e.g. excavation/base depth for volume calculations.
 */
export interface ObjectProfile {
  /** Depth in mm for volume-priced work (excavation, pool, base layer). */
  depth?: Mm;
  /** Free-form, validated per object type. */
  [key: string]: number | string | boolean | undefined;
}

export interface GardenObject {
  id: string;
  category: Category;
  type: GardenObjectType;
  layerId: string;
  groupId?: string;
  productId?: string;
  geometry: Geometry;
  rotation: MilliDeg;
  locked: boolean;
  zIndex: number;
  /** Material/quality/maintenance — multiply cost. */
  attributes: ObjectAttributes;
  profile: ObjectProfile;
  /**
   * Cached, DERIVED measurements. Never authoritative — recomputed by the
   * geometry engine on every geometry change. Stored so pricing/UI don't
   * recompute on every read.
   */
  measure: Measurement;
}

export interface Measurement {
  /** Raw area of this object's own geometry (shoelace). Reports true size. */
  areaMm2: Mm2;
  /**
   * Billable area after subtracting the footprints of everything stacked above
   * (overlap netting), so any region is counted exactly once. Equal to areaMm2
   * when nothing overlaps. Pricing and the live estimate read THIS field.
   * Computed scene-wide (depends on other objects), not from geometry alone.
   */
  netAreaMm2: Mm2;
  perimeterMm: Mm;
  lengthMm: Mm;
  /** count is 1 for point objects, else 0 (used by `unit` pricing basis). */
  count: number;
  /** volumeMm3 = areaMm2 * depth (when profile.depth set). */
  volumeMm3: number;
}

// ----------------------------------------------------------------------------
// Layers, groups, site
// ----------------------------------------------------------------------------

export interface Layer {
  id: string;
  name: string;
  zIndex: number;
  visible: boolean;
  locked: boolean;
}

export interface Group {
  id: string;
  name?: string;
  /** Member object ids. */
  members: string[];
  locked: boolean;
}

export interface Site {
  /** Property boundary polygon (mm). */
  boundary: PolygonGeometry;
  areaMm2: Mm2;
  origin?: { lat: number; lng: number };
}

// ----------------------------------------------------------------------------
// The scene state — a single normalized tree, edited via commands only.
// ----------------------------------------------------------------------------

export interface SceneState {
  projectId: string;
  /** Monotonic version; bumped by the server on each accepted command batch. */
  version: number;
  region: string;
  /** Default attributes new objects inherit (overridable per object). */
  defaultAttributes: ObjectAttributes;
  site: Site;
  layers: Record<string, Layer>;
  groups: Record<string, Group>;
  objects: Record<string, GardenObject>;
  /** Render/z order of object ids (within layer ordering). */
  order: string[];
  /** Current selection — UI state, but kept here so it participates in undo. */
  selection: string[];
}

export const emptyMeasurement = (): Measurement => ({
  areaMm2: 0 as Mm2,
  netAreaMm2: 0 as Mm2,
  perimeterMm: 0 as Mm,
  lengthMm: 0 as Mm,
  count: 0,
  volumeMm3: 0,
});
