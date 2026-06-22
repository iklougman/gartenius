// The Gartenius object taxonomy — single source of truth for the 5 categories
// and their types. Palette, factory, 3D render and pricing all derive from here.
//
// Build model: paint GROUND zones, drop STRUCTURE blocks, draw FUNCTIONAL lines,
// fill PLANT zones, place MARKERS.

import type { Basis } from '@/pricing/engine';
import type { Category, GardenObjectType, GeometryKind } from './scene';

export type ToolKind = 'select' | 'pan' | 'draw-polygon' | 'draw-rect' | 'draw-line' | 'place-point' | 'drop' | 'draw-boundary';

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
  // ── Boden (ground, polygon zones, €/m²) ──
  // Hard/soft floorings carry a mandatory sub-base assembly (priced server-side
  // via component rules: surface + Schotter-Tragschicht + Splitt-Bettung, …).
  m({ type: 'grass', category: 'ground', label: 'Rasen', emoji: '🌱', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.04, materialKey: 'grass' }),
  m({ type: 'soil', category: 'ground', label: 'Mutterboden', emoji: '🟫', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.04, materialKey: 'soil' }),
  // Pflaster/Platten werden als Rechteck-Feld gesetzt (kein Lasso) und in 3D als
  // echtes Plattenraster dargestellt.
  m({ type: 'paving', category: 'ground', label: 'Pflastersteine', emoji: '🧱', tool: 'draw-rect', geometryKind: 'polygon', basis: 'area', height: 0.06, materialKey: 'paving' }),
  m({ type: 'stone_slabs', category: 'ground', label: 'Terrassenplatten', emoji: '⬛', tool: 'draw-rect', geometryKind: 'polygon', basis: 'area', height: 0.05, materialKey: 'slab' }),
  m({ type: 'gravel', category: 'ground', label: 'Kies', emoji: '🪨', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.06, materialKey: 'gravel' }),
  m({ type: 'concrete', category: 'ground', label: 'Beton', emoji: '⬜', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.08, materialKey: 'concrete' }),
  m({ type: 'wood_decking', category: 'ground', label: 'Holzterrasse', emoji: '🪵', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.12, materialKey: 'wood' }),
  m({ type: 'water', category: 'ground', label: 'Wasser', emoji: '💧', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.4, materialKey: 'water' }),

  // ── structure (footprint blocks, fixed €/block) ──
  m({ type: 'shed', category: 'structure', label: 'Geräteschuppen', emoji: '🏚️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building', footprintWMm: 2000, footprintDMm: 1500, materialKey: 'wood', roofKey: 'roof' }),
  m({ type: 'garden_house', category: 'structure', label: 'Gartenhaus', emoji: '🏡', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.6, form: 'building', footprintWMm: 3000, footprintDMm: 2500, materialKey: 'brick', roofKey: 'slate' }),
  m({ type: 'carport_single', category: 'structure', label: 'Carport (einzeln)', emoji: '🚗', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola', footprintWMm: 3000, footprintDMm: 5000, materialKey: 'steel' }),
  m({ type: 'carport_double', category: 'structure', label: 'Carport (doppelt)', emoji: '🚙', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.4, form: 'pergola', footprintWMm: 5500, footprintDMm: 5000, materialKey: 'steel' }),
  m({ type: 'outdoor_living', category: 'structure', label: 'Lounge-Bereich', emoji: '🛋️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.12, form: 'platform', footprintWMm: 3500, footprintDMm: 3000, materialKey: 'wood' }),
  m({ type: 'grill_station', category: 'structure', label: 'Grillstation', emoji: '🔥', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.9, form: 'platform', footprintWMm: 1500, footprintDMm: 700, materialKey: 'stone' }),
  m({ type: 'outdoor_kitchen', category: 'structure', label: 'Außenküche', emoji: '🍳', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.95, form: 'platform', footprintWMm: 2500, footprintDMm: 700, materialKey: 'stone' }),
  m({ type: 'dining_area', category: 'structure', label: 'Essbereich', emoji: '🍽️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.1, form: 'platform', footprintWMm: 3000, footprintDMm: 2500, materialKey: 'wood' }),
  m({ type: 'pergola', category: 'structure', label: 'Pergola', emoji: '⛱️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.3, form: 'pergola', footprintWMm: 3500, footprintDMm: 3000, materialKey: 'wood' }),
  m({ type: 'storage_utility', category: 'structure', label: 'Lager / Technik', emoji: '📦', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 2.2, form: 'building', footprintWMm: 2000, footprintDMm: 1500, materialKey: 'wood', roofKey: 'roof' }),
  m({ type: 'toolbox_area', category: 'structure', label: 'Geräteecke', emoji: '🧰', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform', footprintWMm: 1000, footprintDMm: 600, materialKey: 'wood' }),
  m({ type: 'compost_area', category: 'structure', label: 'Kompost', emoji: '♻️', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, form: 'platform', footprintWMm: 1200, footprintDMm: 800, materialKey: 'wood' }),
  m({ type: 'pool', category: 'structure', label: 'Pool', emoji: '🏊', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'fixed', height: 0.8, footprintWMm: 4000, footprintDMm: 2500, materialKey: 'tile', color: '#3f9fd0' }),

  // ── functional (lines / framed zones, €/m) ──
  m({ type: 'path_tile', category: 'functional', label: 'Weg', emoji: '🛤️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.05, widthMm: 800 }),
  m({ type: 'driveway_tile', category: 'functional', label: 'Einfahrt', emoji: '🛣️', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.06, widthMm: 3000 }),
  // Zäune sind mehrteilige Polylinien (kein maxVertices → mehrere Stützpunkte).
  m({ type: 'fence_panel', category: 'functional', label: 'Zaun (offen)', emoji: '🚧', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.2 }),
  m({ type: 'fence_privacy', category: 'functional', label: 'Zaun mit Sichtschutz', emoji: '🛡️', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.4, color: '#7a6347' }),
  // Steinmauer: zaunähnliche, mehrteilige Mauer mit Breite + Stein-Optik.
  m({ type: 'stone_wall', category: 'functional', label: 'Steinmauer', emoji: '🧱', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.6, widthMm: 300, materialKey: 'stone' }),
  // Tor: ein einzelner Spann (maxVertices: 2), nur auf Zaun/Grenze platzierbar.
  m({ type: 'gate_panel', category: 'functional', label: 'Tor (einflügelig)', emoji: '🚪', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.4, maxVertices: 2 }),
  m({ type: 'gate_double', category: 'functional', label: 'Tor (zweiflügelig)', emoji: '🚪', tool: 'draw-line', geometryKind: 'fence', basis: 'perimeter', height: 1.4, maxVertices: 2 }),
  // Hecken: wie Zaun verlaufende, breite (path) Grünvolumen — je Pflanze ein Typ.
  m({ type: 'hedge_block', category: 'functional', label: 'Hecke (Liguster)', emoji: '🌳', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 1.0, widthMm: 500, materialKey: 'hedge' }),
  m({ type: 'hedge_thuja', category: 'functional', label: 'Hecke (Thuja)', emoji: '🌲', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 1.8, widthMm: 600, materialKey: 'hedge' }),
  m({ type: 'hedge_buchs', category: 'functional', label: 'Hecke (Buchsbaum)', emoji: '🌳', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 0.6, widthMm: 400, materialKey: 'hedge' }),
  m({ type: 'hedge_eibe', category: 'functional', label: 'Hecke (Eibe)', emoji: '🌲', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 1.5, widthMm: 600, materialKey: 'hedge' }),
  m({ type: 'hedge_kirschlorbeer', category: 'functional', label: 'Hecke (Kirschlorbeer)', emoji: '🌳', tool: 'draw-line', geometryKind: 'path', basis: 'perimeter', height: 1.8, widthMm: 700, materialKey: 'hedge' }),
  m({ type: 'raised_garden_bed', category: 'functional', label: 'Hochbeet', emoji: '🪴', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'perimeter', height: 0.4 }),

  // ── plant (soft-fill zones, €/m²) ──
  m({ type: 'grass_low', category: 'plant', label: 'Rasen (kurz)', emoji: '🌿', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.05, materialKey: 'grass' }),
  m({ type: 'grass_high', category: 'plant', label: 'Rasen (hoch)', emoji: '🌾', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.12, materialKey: 'grass' }),
  m({ type: 'flower_bed', category: 'plant', label: 'Blumenbeet', emoji: '🌸', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.25, materialKey: 'flowerbed' }),
  m({ type: 'shrub_area', category: 'plant', label: 'Sträucher', emoji: '🍃', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.6, materialKey: 'shrub' }),
  m({ type: 'wild_meadow', category: 'plant', label: 'Wildwiese', emoji: '🌼', tool: 'draw-polygon', geometryKind: 'polygon', basis: 'area', height: 0.45, materialKey: 'meadow' }),
  // Point-placed planting props (recognizable 3D plants, not zones).
  m({ type: 'tree', category: 'plant', label: 'Baum', emoji: '🌳', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 4.0, color: '#3f7a37' }),
  m({ type: 'bush', category: 'plant', label: 'Strauch', emoji: '🌿', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.8, color: '#436038' }),

  // ── marker (points) ──
  m({ type: 'light_point', category: 'marker', label: 'Leuchte', emoji: '💡', tool: 'place-point', geometryKind: 'point', basis: 'unit', height: 0.8 }),
  m({ type: 'grill_position', category: 'marker', label: 'Grillplatz', emoji: '🍖', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.1 }),
  m({ type: 'car_position', category: 'marker', label: 'Stellplatz', emoji: '🅿️', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.05 }),

  // ── decoration (presentational props, points, never priced) ──
  m({ type: 'air_pool', category: 'decoration', label: 'Aufstellpool', emoji: '🛟', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.6, color: '#3f9fd0' }),
  m({ type: 'kids_slide', category: 'decoration', label: 'Kinderrutsche', emoji: '🛝', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 1.2, color: '#e0b34f' }),
  // Flowers are a planting prop (point-placed cluster).
  m({ type: 'flower', category: 'plant', label: 'Blumen', emoji: '🌷', tool: 'place-point', geometryKind: 'point', basis: 'none', height: 0.4, color: '#d46a8a' }),
]) as Record<GardenObjectType, TypeMeta>;

export interface CategoryMeta {
  category: Category;
  label: string;
  hint: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { category: 'ground', label: 'Boden', hint: 'Fläche anlegen' },
  { category: 'structure', label: 'Bauwerke', hint: 'Bauwerke setzen' },
  { category: 'functional', label: 'Funktional', hint: 'Wege, Zäune, Beete zeichnen' },
  { category: 'plant', label: 'Pflanzen', hint: 'Grünflächen füllen' },
  { category: 'decoration', label: 'Dekoration', hint: 'Deko — ohne Kosten' },
  { category: 'marker', label: 'Markierungen', hint: 'Optionale Positionen' },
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
  // Seed from the static catalog so built-in types (e.g. tree/bush) stay
  // available even when the DB bundle ships only a subset; DB entries
  // override/extend their static counterparts.
  const reg: Record<string, TypeMeta> = { ...TYPES };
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
