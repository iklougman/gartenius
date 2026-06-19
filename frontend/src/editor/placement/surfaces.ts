// ============================================================================
// Surface types and their tag sets.
// ----------------------------------------------------------------------------
// This is the ONLY place a surface's semantics live. Adding a surface (Clay
// Pavers, Cobblestone, Resin Gravel, Artificial Turf, Rubber Playground…) means
// adding one enum member + one row in SURFACE_TAGS. No object rule and no engine
// code changes — that is the whole point of the tag indirection.
// ============================================================================

import { SurfaceTag } from './tags';

export enum SurfaceType {
  SOIL,
  LAWN,
  MULCH,
  GRAVEL,

  CONCRETE,
  STONE_PAVERS,
  GRANITE_PAVERS,
  PORCELAIN_PAVERS,
  ASPHALT,

  WOOD_DECK,

  WATER,
}

/** Display labels (data, not a switch) for reason strings and UI. */
export const SURFACE_LABEL: Readonly<Record<SurfaceType, string>> = {
  [SurfaceType.SOIL]: 'soil',
  [SurfaceType.LAWN]: 'lawn',
  [SurfaceType.MULCH]: 'mulch',
  [SurfaceType.GRAVEL]: 'gravel',
  [SurfaceType.CONCRETE]: 'concrete',
  [SurfaceType.STONE_PAVERS]: 'stone pavers',
  [SurfaceType.GRANITE_PAVERS]: 'granite pavers',
  [SurfaceType.PORCELAIN_PAVERS]: 'porcelain pavers',
  [SurfaceType.ASPHALT]: 'asphalt',
  [SurfaceType.WOOD_DECK]: 'wood deck',
  [SurfaceType.WATER]: 'water',
};

const T = SurfaceTag;

/**
 * Surface → tags. The single source of truth the engine reads.
 * Frozen sets keep lookups O(1) and prevent accidental mutation at runtime.
 */
export const SURFACE_TAGS: Readonly<Record<SurfaceType, ReadonlySet<SurfaceTag>>> = {
  [SurfaceType.SOIL]: new Set([T.NATURAL, T.PLANTED, T.PERMEABLE]),
  [SurfaceType.LAWN]: new Set([T.NATURAL, T.PLANTED, T.PERMEABLE]),
  [SurfaceType.MULCH]: new Set([T.NATURAL, T.PLANTED, T.PERMEABLE]),
  [SurfaceType.GRAVEL]: new Set([T.HARDSCAPE, T.PERMEABLE, T.VEHICLE]),

  [SurfaceType.CONCRETE]: new Set([T.HARDSCAPE, T.PAVED, T.VEHICLE, T.STRUCTURAL]),
  [SurfaceType.STONE_PAVERS]: new Set([T.HARDSCAPE, T.PAVED, T.VEHICLE, T.STRUCTURAL]),
  [SurfaceType.GRANITE_PAVERS]: new Set([T.HARDSCAPE, T.PAVED, T.VEHICLE, T.STRUCTURAL]),
  [SurfaceType.PORCELAIN_PAVERS]: new Set([T.HARDSCAPE, T.PAVED, T.STRUCTURAL]),
  [SurfaceType.ASPHALT]: new Set([T.HARDSCAPE, T.PAVED, T.VEHICLE]),

  [SurfaceType.WOOD_DECK]: new Set([T.HARDSCAPE, T.DECK]),

  [SurfaceType.WATER]: new Set([T.WATER]),
};

// ── helpers ─────────────────────────────────────────────────────────────────

/** The tag set of a surface. */
export const tagsOf = (surface: SurfaceType): ReadonlySet<SurfaceTag> => SURFACE_TAGS[surface];

/** Does a surface carry a given tag? */
export const hasTag = (surface: SurfaceType, tag: SurfaceTag): boolean =>
  SURFACE_TAGS[surface].has(tag);

/** Every surface carrying a tag — handy for palette filtering / highlighting. */
export const surfacesWithTag = (tag: SurfaceTag): SurfaceType[] =>
  allSurfaces().filter((s) => hasTag(s, tag));

/** All surface types, as values (enum reverse-mapping safe). */
export const allSurfaces = (): SurfaceType[] =>
  Object.values(SurfaceType).filter((v): v is SurfaceType => typeof v === 'number');
