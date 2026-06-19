// ============================================================================
// Master-catalog adapter: maps the editor's catalog into the three palette
// groups, and builds the (computed, never-stored) Default palette.
// ============================================================================

import type { Category, GardenObjectType } from '@/editor/scene';
import { allTypes, metaFor, type TypeMeta } from '@/editor/catalog';
import type { Palette, PaletteGroup } from './types';

export const DEFAULT_PALETTE_ID = 'default';

/** Catalog metadata for a palette item id (palettes store plain strings). */
export const metaForId = (id: string): TypeMeta | undefined => metaFor(id as GardenObjectType);

/** Which palette group a catalog category belongs to. */
export function groupForCategory(c: Category): PaletteGroup {
  if (c === 'ground') return 'surfaces';
  if (c === 'functional') return 'edges';
  return 'objects'; // structure | plant | decoration | marker | utility
}

export interface GroupedTypes {
  surfaces: TypeMeta[];
  edges: TypeMeta[];
  objects: TypeMeta[];
}

/** The full catalog, bucketed into palette groups and sorted by label. */
export function masterCatalog(): GroupedTypes {
  const g: GroupedTypes = { surfaces: [], edges: [], objects: [] };
  for (const t of allTypes()) g[groupForCategory(t.category)].push(t);
  (Object.keys(g) as PaletteGroup[]).forEach((k) =>
    g[k].sort((a, b) => a.label.localeCompare(b.label)),
  );
  return g;
}

/**
 * The Default palette is COMPUTED from the live catalog (not persisted), so it
 * always exists, can never be deleted, and automatically reflects every catalog
 * item. It is the fallback whenever no custom palette is active.
 */
export function buildDefaultPalette(now = Date.now()): Palette {
  const m = masterCatalog();
  return {
    id: DEFAULT_PALETTE_ID,
    name: 'Default',
    isDefault: true,
    items: {
      surfaces: m.surfaces.map((t) => t.type),
      edges: m.edges.map((t) => t.type),
      objects: m.objects.map((t) => t.type),
    },
    createdAt: now,
    updatedAt: now,
  };
}
