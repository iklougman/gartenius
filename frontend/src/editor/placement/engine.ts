// ============================================================================
// Placement engine — one generic validator over PlacementRules.
// ----------------------------------------------------------------------------
// No object types are switched on; the engine only knows rules, surfaces and
// tags. Each constraint is a small, ordered predicate that yields a reason when
// it fails; `canPlace` returns the first failure. Order is chosen so the most
// intuitive message wins when several constraints fail at once (a hard "no" on
// water beats a generic "requires …").
// ============================================================================

import { SurfaceTag, TAG_LABEL } from './tags';
import { SurfaceType, SURFACE_LABEL, hasTag, tagsOf } from './surfaces';
import type { PlaceableObject, PlacementResult, PlacementRules } from './types';

const ALLOWED: PlacementResult = { allowed: true };
const deny = (reason: string): PlacementResult => ({ allowed: false, reason });

const list = (items: string[]): string =>
  items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;

// A single rule check: returns a deny-reason, or null if it passes / is absent.
type Check = (rules: PlacementRules, surface: SurfaceType) => string | null;

const CHECKS: Check[] = [
  // Blacklisted surface — strongest, most specific "no".
  (r, s) =>
    r.forbiddenSurfaceTypes?.includes(s)
      ? s === SurfaceType.WATER
        ? 'Cannot place on water.'
        : `Cannot place on ${SURFACE_LABEL[s]}.`
      : null,

  // Forbidden tag present.
  (r, s) => {
    const hit = r.forbiddenTags?.find((t) => hasTag(s, t));
    if (hit === undefined) return null;
    return hit === SurfaceTag.WATER
      ? 'Cannot place on water.'
      : `Cannot place on ${TAG_LABEL[hit]} surface.`;
  },

  // Whitelist of surface types.
  (r, s) =>
    r.allowedSurfaceTypes && !r.allowedSurfaceTypes.includes(s)
      ? `Requires ${list(r.allowedSurfaceTypes.map((t) => SURFACE_LABEL[t]))}.`
      : null,

  // Must carry every required tag.
  (r, s) => {
    const missing = r.requiresAllTags?.find((t) => !hasTag(s, t));
    return missing === undefined ? null : `Requires ${TAG_LABEL[missing]} surface.`;
  },

  // Must carry at least one of these tags.
  (r, s) =>
    r.requiresAnyTags && !r.requiresAnyTags.some((t) => hasTag(s, t))
      ? `Requires ${list(r.requiresAnyTags.map((t) => TAG_LABEL[t]))} surface.`
      : null,
];

/**
 * Validate placing `object` on `surface`. Accepts either a full
 * PlaceableObject or a bare PlacementRules set (handy for ad-hoc checks).
 */
export function canPlace(
  object: PlaceableObject | PlacementRules,
  surface: SurfaceType,
): PlacementResult {
  const rules: PlacementRules = 'rules' in object ? object.rules : object;
  for (const check of CHECKS) {
    const reason = check(rules, surface);
    if (reason) return deny(reason);
  }
  return ALLOWED;
}

/** Convenience boolean. */
export const isPlaceable = (
  object: PlaceableObject | PlacementRules,
  surface: SurfaceType,
): boolean => canPlace(object, surface).allowed;

/** Every surface an object may be placed on — useful for UI highlighting. */
export function placeableSurfaces(object: PlaceableObject | PlacementRules): SurfaceType[] {
  return (Object.values(SurfaceType).filter((v) => typeof v === 'number') as SurfaceType[]).filter(
    (s) => isPlaceable(object, s),
  );
}

// Re-export so callers can `import { tagsOf } from '.../engine'` if they prefer.
export { tagsOf };
