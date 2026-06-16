// The Gartenius object taxonomy — single source of truth for the 5 categories
// and their types. Palette, factory, 3D render and pricing all derive from here.
//
// Build model: paint GROUND zones, drop STRUCTURE blocks, draw FUNCTIONAL lines,
// fill PLANT zones, place MARKERS.

import type { Basis } from '@/pricing/engine';
import type { Category, GardenObjectType, GeometryKind } from './scene';

export type ToolKind = 'select' | 'pan' | 'draw-polygon' | 'draw-line' | 'place-point';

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
  /** Render material key for ground/plant slabs. */
  materialKey?: string;
  /** Structure silhouette. */
  form?: 'building' | 'pergola' | 'platform';
  /** Default strip width (mm) for path-geometry functional types. */
  widthMm?: number;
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
  m({ type: 'shed', category: 'structure', label: 'Shed', emoji: '🏚️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building' }),
  m({ type: 'garden_house', category: 'structure', label: 'Garden house', emoji: '🏡', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.6, form: 'building' }),
  m({ type: 'carport_single', category: 'structure', label: 'Carport (single)', emoji: '🚗', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola' }),
  m({ type: 'carport_double', category: 'structure', label: 'Carport (double)', emoji: '🚙', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola' }),
  m({ type: 'outdoor_living', category: 'structure', label: 'Outdoor living', emoji: '🛋️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.12, form: 'platform' }),
  m({ type: 'grill_station', category: 'structure', label: 'Grill station', emoji: '🔥', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.9, form: 'platform' }),
  m({ type: 'outdoor_kitchen', category: 'structure', label: 'Outdoor kitchen', emoji: '🍳', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.95, form: 'platform' }),
  m({ type: 'dining_area', category: 'structure', label: 'Dining area', emoji: '🍽️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.1, form: 'platform' }),
  m({ type: 'pergola', category: 'structure', label: 'Pergola', emoji: '⛱️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.3, form: 'pergola' }),
  m({ type: 'storage_utility', category: 'structure', label: 'Storage / utility', emoji: '📦', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building' }),
  m({ type: 'toolbox_area', category: 'structure', label: 'Tool box area', emoji: '🧰', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform' }),
  m({ type: 'compost_area', category: 'structure', label: 'Compost area', emoji: '♻️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform' }),

  // ── functional (lines / framed zones, €/m) ──
  m({ type: 'path_tile', category: 'functional', label: 'Path', emoji: '🛤️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.05, widthMm: 800 }),
  m({ type: 'driveway_tile', category: 'functional', label: 'Driveway', emoji: '🛣️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.06, widthMm: 3000 }),
  m({ type: 'fence_panel', category: 'functional', label: 'Fence', emoji: '🚧', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.2 }),
  m({ type: 'gate_panel', category: 'functional', label: 'Gate', emoji: '🚪', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.4 }),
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
  { category: 'marker', label: 'Markers', hint: 'Optional positions' },
];

export const metaFor = (t: GardenObjectType): TypeMeta => TYPES[t];

export const typesByCategory = (c: Category): TypeMeta[] =>
  Object.values(TYPES).filter((t) => t.category === c);
