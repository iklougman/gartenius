// ============================================================================
// Surface tags — the semantic vocabulary the placement engine reasons over.
// ----------------------------------------------------------------------------
// Objects never name surfaces directly; they require/forbid *tags*. This is the
// single indirection that makes the whole system extensible: a new surface only
// has to declare which tags it carries (see ./surfaces) and every existing
// object's rules keep working unchanged.
// ============================================================================

export enum SurfaceTag {
  NATURAL,
  PLANTED,
  HARDSCAPE,
  PAVED,
  VEHICLE,
  STRUCTURAL,
  PERMEABLE,
  DECK,
  WATER,
}

// Human-readable labels, kept as data (not a switch) so reason strings and UI
// stay consistent and a new tag is one line here.
export const TAG_LABEL: Readonly<Record<SurfaceTag, string>> = {
  [SurfaceTag.NATURAL]: 'natural',
  [SurfaceTag.PLANTED]: 'planted',
  [SurfaceTag.HARDSCAPE]: 'hardscape',
  [SurfaceTag.PAVED]: 'paved',
  [SurfaceTag.VEHICLE]: 'vehicle-rated',
  [SurfaceTag.STRUCTURAL]: 'structural',
  [SurfaceTag.PERMEABLE]: 'permeable',
  [SurfaceTag.DECK]: 'deck',
  [SurfaceTag.WATER]: 'water',
};
