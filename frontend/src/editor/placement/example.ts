// ============================================================================
// Example usage — illustrative, not imported by the app. Run with:
//   npx tsx src/editor/placement/example.ts
// ============================================================================

import {
  canPlace,
  placeableSurfaces,
  OBJECTS_BY_ID,
  SurfaceType,
  SURFACE_LABEL,
} from './index';

const show = (objectId: string, surface: SurfaceType) => {
  const obj = OBJECTS_BY_ID.get(objectId)!;
  const r = canPlace(obj, surface);
  const mark = r.allowed ? '✓' : '✗';
  console.log(`${mark} ${obj.name} on ${SURFACE_LABEL[surface]}${r.reason ? ` — ${r.reason}` : ''}`);
};

// Single checks (each prints allowed/▸reason):
show('flowers', SurfaceType.LAWN); //   ✓ Flowers on lawn
show('flowers', SurfaceType.WATER); //  ✗ Flowers on water — Cannot place on water.
show('flowers', SurfaceType.CONCRETE); // ✗ Flowers on concrete — Requires planted surface.
show('outdoor_kitchen', SurfaceType.LAWN); // ✗ — Requires hardscape surface.
show('outdoor_kitchen', SurfaceType.STONE_PAVERS); // ✓
show('driveway', SurfaceType.SOIL); // ✗ — Requires gravel, concrete, …
show('driveway', SurfaceType.ASPHALT); // ✓
show('car_position', SurfaceType.GRAVEL); // ✓ (gravel is VEHICLE-tagged)
show('car_position', SurfaceType.WOOD_DECK); // ✗ — Requires vehicle-rated surface.

// Where can a pergola go? (data-driven — no list maintained by hand)
const pergola = OBJECTS_BY_ID.get('pergola')!;
console.log(
  `\nPergola fits on: ${placeableSurfaces(pergola).map((s) => SURFACE_LABEL[s]).join(', ')}`,
);
