// ============================================================================
// Palette ("Paletten") — a user-defined collection of catalog items that
// drives the left sidebar toolbox. Palettes only reference catalog type ids;
// the catalog (frontend/src/editor/catalog.ts) is the read-only source of truth.
// ============================================================================

export type PaletteGroup = 'surfaces' | 'edges' | 'objects';

export const PALETTE_GROUPS: readonly PaletteGroup[] = ['surfaces', 'edges', 'objects'];

export const GROUP_LABEL: Record<PaletteGroup, string> = {
  surfaces: 'Flächen',
  edges: 'Kanten & Linien',
  objects: 'Objekte',
};

export interface PaletteItems {
  /** Catalog type ids, in display order. */
  surfaces: string[];
  edges: string[];
  objects: string[];
}

export interface Palette {
  id: string;
  name: string;
  isDefault: boolean;
  items: PaletteItems;
  createdAt: number;
  updatedAt: number;
}

export const emptyItems = (): PaletteItems => ({ surfaces: [], edges: [], objects: [] });

export const cloneItems = (i: PaletteItems): PaletteItems => ({
  surfaces: [...i.surfaces],
  edges: [...i.edges],
  objects: [...i.objects],
});

export const itemCount = (i: PaletteItems): number =>
  i.surfaces.length + i.edges.length + i.objects.length;
