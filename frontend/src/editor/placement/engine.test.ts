import { describe, it, expect } from 'vitest';
import { canPlace, isPlaceable, placeableSurfaces } from './engine';
import { OBJECTS_BY_ID, PLACEABLE_OBJECTS } from './objects';
import { SurfaceType, SURFACE_TAGS, hasTag } from './surfaces';
import { SurfaceTag } from './tags';
import type { PlaceableObject } from './types';

const obj = (id: string): PlaceableObject => {
  const o = OBJECTS_BY_ID.get(id);
  if (!o) throw new Error(`no object ${id}`);
  return o;
};

describe('canPlace — spec examples', () => {
  it('flowers: planted yes, water/hardscape no with the right reasons', () => {
    expect(canPlace(obj('flowers'), SurfaceType.LAWN).allowed).toBe(true);
    expect(canPlace(obj('flowers'), SurfaceType.SOIL).allowed).toBe(true);
    expect(canPlace(obj('flowers'), SurfaceType.WATER)).toEqual({
      allowed: false,
      reason: 'Cannot place on water.',
    });
    expect(canPlace(obj('flowers'), SurfaceType.CONCRETE)).toEqual({
      allowed: false,
      reason: 'Requires planted surface.',
    });
  });

  it('outdoor kitchen requires hardscape', () => {
    expect(canPlace(obj('outdoor_kitchen'), SurfaceType.STONE_PAVERS).allowed).toBe(true);
    expect(canPlace(obj('outdoor_kitchen'), SurfaceType.LAWN)).toEqual({
      allowed: false,
      reason: 'Requires hardscape surface.',
    });
  });

  it('flower bed is whitelisted to soil/mulch', () => {
    expect(isPlaceable(obj('flower_bed'), SurfaceType.SOIL)).toBe(true);
    expect(isPlaceable(obj('flower_bed'), SurfaceType.MULCH)).toBe(true);
    expect(isPlaceable(obj('flower_bed'), SurfaceType.LAWN)).toBe(false);
    expect(canPlace(obj('flower_bed'), SurfaceType.LAWN).reason).toBe('Requires soil or mulch.');
  });

  it('driveway whitelist incl. asphalt, excl. soil/water', () => {
    for (const s of [SurfaceType.GRAVEL, SurfaceType.CONCRETE, SurfaceType.STONE_PAVERS, SurfaceType.GRANITE_PAVERS, SurfaceType.ASPHALT]) {
      expect(isPlaceable(obj('driveway'), s)).toBe(true);
    }
    expect(isPlaceable(obj('driveway'), SurfaceType.SOIL)).toBe(false);
    expect(isPlaceable(obj('driveway'), SurfaceType.WATER)).toBe(false);
  });

  it('carport: any of vehicle/structural, never water', () => {
    expect(isPlaceable(obj('carport_single'), SurfaceType.GRAVEL)).toBe(true); // VEHICLE
    expect(isPlaceable(obj('carport_single'), SurfaceType.PORCELAIN_PAVERS)).toBe(true); // STRUCTURAL
    expect(isPlaceable(obj('carport_single'), SurfaceType.LAWN)).toBe(false);
    expect(canPlace(obj('carport_single'), SurfaceType.WATER).reason).toBe('Cannot place on water.');
  });

  it('car position requires a vehicle-rated surface', () => {
    expect(isPlaceable(obj('car_position'), SurfaceType.GRAVEL)).toBe(true);
    expect(isPlaceable(obj('car_position'), SurfaceType.CONCRETE)).toBe(true);
    expect(isPlaceable(obj('car_position'), SurfaceType.WOOD_DECK)).toBe(false);
    expect(canPlace(obj('car_position'), SurfaceType.WOOD_DECK).reason).toBe(
      'Requires vehicle-rated surface.',
    );
  });

  it('path/fence/gate/light only forbid water', () => {
    for (const id of ['path', 'fence', 'gate', 'light_point']) {
      expect(isPlaceable(obj(id), SurfaceType.LAWN)).toBe(true);
      expect(isPlaceable(obj(id), SurfaceType.CONCRETE)).toBe(true);
      expect(canPlace(obj(id), SurfaceType.WATER).reason).toBe('Cannot place on water.');
    }
  });
});

describe('placeableSurfaces', () => {
  it('lists exactly the passing surfaces', () => {
    const got = placeableSurfaces(obj('outdoor_kitchen'));
    // every hardscape surface, nothing planted/water
    expect(got).toContain(SurfaceType.CONCRETE);
    expect(got).toContain(SurfaceType.WOOD_DECK); // wood deck is HARDSCAPE-tagged
    expect(got).not.toContain(SurfaceType.LAWN);
    expect(got).not.toContain(SurfaceType.WATER);
    expect(got.every((s) => isPlaceable(obj('outdoor_kitchen'), s))).toBe(true);
  });
});

describe('integrity', () => {
  it('every object id is unique', () => {
    const ids = PLACEABLE_OBJECTS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every surface declares at least one tag', () => {
    for (const s of Object.values(SurfaceType).filter((v) => typeof v === 'number') as SurfaceType[]) {
      expect(SURFACE_TAGS[s].size).toBeGreaterThan(0);
    }
  });
});

describe('extensibility: a new surface needs only tags', () => {
  it('Artificial Turf modelled purely as tags works with existing rules', () => {
    // Simulate adding ARTIFICIAL_TURF without touching any object rule or the
    // engine: it is "planted-like" but not permeable/natural.
    const ARTIFICIAL_TURF = 999 as unknown as SurfaceType;
    const tags = new Set([SurfaceTag.PLANTED, SurfaceTag.HARDSCAPE]);
    // Patch the lookup the engine reads (what a real new enum row would do).
    (SURFACE_TAGS as Record<number, ReadonlySet<SurfaceTag>>)[ARTIFICIAL_TURF] = tags;

    expect(hasTag(ARTIFICIAL_TURF, SurfaceTag.PLANTED)).toBe(true);
    // Flowers (requiresAll PLANTED, forbid WATER) now place on turf — no rule change.
    expect(isPlaceable(obj('flowers'), ARTIFICIAL_TURF)).toBe(true);
    // Outdoor kitchen (requiresAll HARDSCAPE) also accepts it.
    expect(isPlaceable(obj('outdoor_kitchen'), ARTIFICIAL_TURF)).toBe(true);

    delete (SURFACE_TAGS as Record<number, ReadonlySet<SurfaceTag>>)[ARTIFICIAL_TURF];
  });
});
