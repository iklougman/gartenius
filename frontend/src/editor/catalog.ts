// The Gartenius object taxonomy — single source of truth for the 5 categories
// and their types. Palette, factory, 3D render and pricing all derive from here.
//
// Build model: paint GROUND zones, drop STRUCTURE blocks, draw FUNCTIONAL lines,
// fill PLANT zones, place MARKERS.

import type { Basis } from '@/pricing/engine';
import type { Category, GardenObjectType, GeometryKind } from './scene';

export type ToolKind = 'select' | 'pan' | 'draw-polygon' | 'draw-line' | 'place-point' | 'drop';

export interface TypeMeta {
  type: GardenObjectType;
  category: Category;
  label: string;
  emoji: string;
  tool: ToolKind;
  geometryKind: GeometryKind;
  /** Pricing basis, or 'none' for free markers. */
  basis: Basis | 'none';
  /** 3D extrusion height in metres. */
  height: number;
  /** Render material key for ground/plant slabs and structure walls/posts. */
  materialKey?: string;
  /** Render material key for building roofs (defaults to 'roof'). */
  roofKey?: string;
  /** Structure silhouette. */
  form?: 'building' | 'pergola' | 'platform';
  /** Default strip width (mm) for path-geometry functional types. */
  widthMm?: number;
  /** Auto-finish a draw after this many vertices (e.g. fence = 2). */
  maxVertices?: number;
  /** Default footprint (mm) for 1-click 'drop' placement (structures). */
  footprintWMm?: number;
  footprintDMm?: number;
  /** Swatch / fallback render colour (DB-driven types). */
  color?: string;
  /** Optional palette thumbnail (e.g. '/catalog/shed.png'); falls back to emoji. */
  image?: string;
  /** Placement model (DB-driven); falls back to a category default. */
  placement?: 'draw' | 'drop';
}

const m = (t: TypeMeta): [GardenObjectType, TypeMeta] => [t.type, t];

export const TYPES: Record<GardenObjectType, TypeMeta> = Object.fromEntries([
  // ── ground (polygon zones, €/m²) ──
  m({ type: 'grass', category: 'ground', label: 'Grass', emoji: '🌱', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.04, materialKey: 'grass' }),
  m({ type: 'soil', category: 'ground', label: 'Soil', emoji: '🟫', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.04, materialKey: 'soil' }),
  m({ type: 'gravel', category: 'ground', label: 'Gravel', emoji: '🪨', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.06, materialKey: 'gravel' }),
  m({ type: 'concrete', category: 'ground', label: 'Concrete', emoji: '⬜', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.08, materialKey: 'concrete' }),
  m({ type: 'wood_decking', category: 'ground', label: 'Wood decking', emoji: '🪵', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.12, materialKey: 'wood' }),
  m({ type: 'water', category: 'ground', label: 'Water', emoji: '💧', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.4, materialKey: 'water' }),

  // ── structure (footprint blocks, fixed €/block) ──
  m({ type: 'shed', category: 'structure', label: 'Shed', emoji: '🏚️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building', footprintWMm: 2000, footprintDMm: 1500, materialKey: 'wood', roofKey: 'roof' }),
  m({ type: 'garden_house', category: 'structure', label: 'Garden house', emoji: '🏡', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.6, form: 'building', footprintWMm: 3000, footprintDMm: 2500, materialKey: 'brick', roofKey: 'slate' }),
  m({ type: 'carport_single', category: 'structure', label: 'Carport (single)', emoji: '🚗', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola', footprintWMm: 3000, footprintDMm: 5000, materialKey: 'steel' }),
  m({ type: 'carport_double', category: 'structure', label: 'Carport (double)', emoji: '🚙', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola', footprintWMm: 5500, footprintDMm: 5000, materialKey: 'steel' }),
  m({ type: 'outdoor_living', category: 'structure', label: 'Outdoor living', emoji: '🛋️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.12, form: 'platform', footprintWMm: 3500, footprintDMm: 3000, materialKey: 'wood' }),
  m({ type: 'grill_station', category: 'structure', label: 'Grill station', emoji: '🔥', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.9, form: 'platform', footprintWMm: 1500, footprintDMm: 700, materialKey: 'stone' }),
  m({ type: 'outdoor_kitchen', category: 'structure', label: 'Outdoor kitchen', emoji: '🍳', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.95, form: 'platform', footprintWMm: 2500, footprintDMm: 700, materialKey: 'stone' }),
  m({ type: 'dining_area', category: 'structure', label: 'Dining area', emoji: '🍽️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.1, form: 'platform', footprintWMm: 3000, footprintDMm: 2500, materialKey: 'wood' }),
  m({ type: 'pergola', category: 'structure', label: 'Pergola', emoji: '⛱️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.3, form: 'pergola', footprintWMm: 3500, footprintDMm: 3000, materialKey: 'wood' }),
  m({ type: 'storage_utility', category: 'structure', label: 'Storage / utility', emoji: '📦', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building', footprintWMm: 2000, footprintDMm: 1500, materialKey: 'wood', roofKey: 'roof' }),
  m({ type: 'toolbox_area', category: 'structure', label: 'Tool box area', emoji: '🧰', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform', footprintWMm: 1000, footprintDMm: 600, materialKey: 'wood' }),
  m({ type: 'compost_area', category: 'structure', label: 'Compost area', emoji: '♻️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform', footprintWMm: 1200, footprintDMm: 800, materialKey: 'wood' }),
  m({ type: 'pool', category: 'structure', label: 'Pool', emoji: '🏊', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, footprintWMm: 4000, footprintDMm: 2500, materialKey: 'tile', color: '#3f9fd0' }),

  // ── functional (lines / framed zones, €/m) ──
  m({ type: 'path_tile', category: 'functional', label: 'Path', emoji: '🛤️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.05, widthMm: 800 }),
  m({ type: 'driveway_tile', category: 'functional', label: 'Driveway', emoji: '🛣️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.06, widthMm: 3000 }),
  m({ type: 'fence_panel', category: 'functional', label: 'Fence', emoji: '🚧', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.2 }),
  m({ type: 'gate_panel', category: 'functional', label: 'Gate', emoji: '🚪', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.4, maxVertices: 2 }),
  m({ type: 'hedge_block', category: 'functional', label: 'Hedge', emoji: '🌳', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.0 }),
  m({ type: 'raised_garden_bed', category: 'functional', label: 'Raised bed', emoji: '🪴', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'perimeter', height: 0.4 }),

  // ── plant (soft-fill zones, €/m²) ──
  m({ type: 'grass_low', category: 'plant', label: 'Grass (low)', emoji: '🌿', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.05, materialKey: 'grass' }),
  m({ type: 'grass_high', category: 'plant', label: 'Grass (high)', emoji: '🌾', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.12, materialKey: 'grass' }),
  m({ type: 'flower_bed', category: 'plant', label: 'Flower bed', emoji: '🌸', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.25, materialKey: 'flowerbed' }),
  m({ type: 'shrub_area', category: 'plant', label: 'Shrub area', emoji: '🍃', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.6, materialKey: 'shrub' }),
  m({ type: 'wild_meadow', category: 'plant', label: 'Wild meadow', emoji: '🌼', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.45, materialKey: 'meadow' }),

  // ── marker (points) ──
  m({ type: 'light_point', category: 'marker', label: 'Light point', emoji: '💡', tool: 'place-point', geometryKind: 'point', basis: 'unit', height: 0.8 }),
  m({ type: 'grill_position', category: 'marker', label: 'Grill position', emoji: '🍖', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.1 }),
  m({ type: 'car_position', category: 'marker', label: 'Car position', emoji: '🅿️', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.05 }),

  // ── decoration (presentational props, points, never priced) ──
  m({ type: 'air_pool', category: 'decoration', label: 'Air pool', emoji: '🛟', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.6, color: '#3f9fd0' }),
  m({ type: 'kids_slide', category: 'decoration', label: 'Kids slide', emoji: '🛝', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 1.2, color: '#e0b34f' }),
  // Flowers are a planting prop (point-placed cluster).
  m({ type: 'flower', category: 'plant', label: 'Flowers', emoji: '🌷', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.4, color: '#d46a8a' }),
]) as Record<GardenObjectType, TypeMeta>;

export interface CategoryMeta {
  category: Category;
  label: string;
  hint: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { category: 'ground', label: 'Ground', hint: 'Paint the surface' },
  { category: 'structure', label: 'Structures', hint: 'Drop big blocks' },
  { category: 'functional', label: 'Functional', hint: 'Draw paths, fences, beds' },
  { category: 'plant', label: 'Plants', hint: 'Green fill zones' },
  { category: 'decoration', label: 'Decorations', hint: 'Decorative props — not costed' },
  { category: 'marker', label: 'Markers', hint: 'Optional positions' },
];

// ── runtime registry (DB-driven) ─────────────────────────────────────────────
// The catalog bundle (GET /v1/catalog/bundle) can override/extend the static
// TYPES at runtime, so the palette/render/pricing are dynamic. The static table
// above stays as an offline fallback. `metaFor`, `typesByCategory` and
// `categoryList` read the runtime registry first.

let runtime: Record<string, TypeMeta> | null = null;

/** Replace the runtime registry from the catalog bundle's `types`. */
export function setRuntimeTypes(types: TypeMeta[] | undefined): void {
  if (!types || types.length === 0) {
    runtime = null;
    return;
  }
  const reg: Record<string, TypeMeta> = {};
  for (const t of types) reg[t.type] = { ...TYPES[t.type], ...t };
  runtime = reg;
}

const active = (): Record<string, TypeMeta> => runtime ?? TYPES;

export const metaFor = (t: GardenObjectType): TypeMeta =>
  active()[t] ?? TYPES[t];

export const typesByCategory = (c: Category): TypeMeta[] =>
  Object.values(active())
    .filter((t) => t.category === c)
    .sort((a, b) => a.label.localeCompare(b.label));

/** Every type in the active registry (master catalog source of truth). */
export const allTypes = (): TypeMeta[] => Object.values(active());

/** Categories that actually have types in the active registry. */
export const categoryList = (): CategoryMeta[] =>
  CATEGORIES.filter((c) => typesByCategory(c.category).length > 0);

/** Placement model: DB value, else structures/markers/props = drop, else draw. */
export function placementOf(meta: TypeMeta): 'draw' | 'drop' {
  if (meta.placement) return meta.placement;
  if (
    meta.category === 'structure' ||
    meta.category === 'marker' ||
    meta.category === 'decoration' ||
    meta.category === 'utility'
  )
    return 'drop';
  return 'draw';
}
