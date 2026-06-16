// Factories for garden objects and commands. Object measurements are ALWAYS
// computed here via the geometry engine — never hand-set — so a terrace reads
// its true area the instant it's created and after every edit.

import { measureGeometry } from '@/geometry/measure';
import type {
  Command,
  CreateObjectCommand,
  DeleteObjectCommand,
  UpdateGeometryCommand,
  SetRotationCommand,
  SetSelectionCommand,
  SetAttributesCommand,
  SetDefaultAttributesCommand,
} from './commands';
import {
  GardenObject,
  GardenObjectType,
  Geometry,
  MilliDeg,
  ObjectAttributes,
  Point,
  SceneState,
  mm,
} from './scene';
import { metaFor } from './catalog';

const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(16).slice(2).padEnd(32, '0');

export function makeObject(
  type: GardenObjectType,
  productId: string | undefined,
  geometry: Geometry,
  layerId: string,
  attributes: ObjectAttributes,
  zIndex = 1,
): GardenObject {
  return {
    id: uuid(),
    category: metaFor(type).category,
    type,
    layerId,
    productId,
    geometry,
    rotation: 0 as MilliDeg,
    locked: false,
    zIndex,
    attributes: { ...attributes },
    profile: {},
    measure: measureGeometry(geometry, 0),
  };
}

/** First layer id in z-order, or a synthesized one if the scene has none. */
export function defaultLayerId(scene: SceneState): string {
  const layers = Object.values(scene.layers);
  if (layers.length === 0) return 'default-layer';
  return layers.sort((a, b) => a.zIndex - b.zIndex)[0].id;
}

// ── command factories ────────────────────────────────────────────────────────

export const createObject = (object: GardenObject): CreateObjectCommand => ({
  id: uuid(),
  type: 'create_object',
  label: `Add ${object.type.replace('_', ' ')}`,
  object,
});

export const deleteObject = (objectId: string, type: string): DeleteObjectCommand => ({
  id: uuid(),
  type: 'delete_object',
  label: `Delete ${type.replace('_', ' ')}`,
  objectId,
});

export const updateGeometry = (
  objectId: string,
  geometry: Geometry,
  coalesceKey?: string,
): UpdateGeometryCommand => ({
  id: uuid(),
  type: 'update_geometry',
  label: 'Move',
  objectId,
  geometry,
  coalesceKey,
});

export const setRotation = (
  objectId: string,
  rotation: MilliDeg,
  coalesceKey?: string,
): SetRotationCommand => ({
  id: uuid(),
  type: 'set_rotation',
  label: 'Rotate',
  objectId,
  rotation,
  coalesceKey,
});

export const setSelection = (selection: string[]): SetSelectionCommand => ({
  id: uuid(),
  type: 'set_selection',
  label: 'Select',
  selection,
});

export const setAttributes = (
  objectId: string,
  attributes: ObjectAttributes,
): SetAttributesCommand => ({
  id: uuid(),
  type: 'set_attributes',
  label: 'Change attributes',
  objectId,
  attributes,
});

export const setDefaultAttributes = (
  attributes: ObjectAttributes,
): SetDefaultAttributesCommand => ({
  id: uuid(),
  type: 'set_default_attributes',
  label: 'Set default attributes',
  attributes,
});

/** A no-op marker so undo/redo still persist the resulting doc via autosave. */
export const marker = (label: string): Command => ({
  id: uuid(),
  type: 'compound',
  label,
  children: [],
});

/** Translate a geometry by (dx,dy) mm — returns a new geometry (immutable). */
export function translateGeometry(geom: Geometry, dx: number, dy: number): Geometry {
  return mapPoints(geom, (p) => ({ x: mm(p.x + dx), y: mm(p.y + dy) }));
}

/** Rotate a geometry by `rad` around (cx,cy) mm — returns a new geometry. */
export function rotateGeometry(geom: Geometry, cx: number, cy: number, rad: number): Geometry {
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return mapPoints(geom, (p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return { x: mm(cx + dx * cos - dy * sin), y: mm(cy + dx * sin + dy * cos) };
  });
}

function mapPoints(geom: Geometry, f: (p: Point) => Point): Geometry {
  switch (geom.kind) {
    case 'polygon':
      return { ...geom, ring: geom.ring.map(f), holes: geom.holes?.map((h) => h.map(f)) };
    case 'path':
    case 'fence':
      return { ...geom, vertices: geom.vertices.map(f) };
    case 'point':
      return { ...geom, at: f(geom.at) };
  }
}

/** All vertices of a geometry (for centroid/bounds). */
export function geometryVertices(geom: Geometry): Point[] {
  switch (geom.kind) {
    case 'polygon':
      return geom.ring;
    case 'path':
    case 'fence':
      return geom.vertices;
    case 'point':
      return [geom.at];
  }
}

export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

/** Tight (un-padded) vertex bounding box in mm. */
export function rawBounds(geom: Geometry): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of geometryVertices(geom)) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Resize a shape so its bounding box becomes exactly newW × newH (mm),
 * anchored at its min corner. Exact to the millimetre for axis-aligned shapes.
 */
export function resizeBox(geom: Geometry, newWmm: number, newHmm: number): Geometry {
  const b = rawBounds(geom);
  const oldW = b.maxX - b.minX;
  const oldH = b.maxY - b.minY;
  const sx = oldW > 0 ? newWmm / oldW : 1;
  const sy = oldH > 0 ? newHmm / oldH : 1;
  return mapPoints(geom, (p) => ({
    x: mm(b.minX + (p.x - b.minX) * sx),
    y: mm(b.minY + (p.y - b.minY) * sy),
  }));
}

/** Scale a polyline (fence/path) so its total length is exactly newLenMm. */
export function resizeLength(geom: Geometry, newLenMm: number): Geometry {
  if (geom.kind !== 'fence' && geom.kind !== 'path') return geom;
  const vs = geom.vertices;
  let cur = 0;
  for (let i = 1; i < vs.length; i++) cur += Math.hypot(vs[i].x - vs[i - 1].x, vs[i].y - vs[i - 1].y);
  if (cur <= 0) return geom;
  const s = newLenMm / cur;
  const o = vs[0];
  return mapPoints(geom, (p) => ({ x: mm(o.x + (p.x - o.x) * s), y: mm(o.y + (p.y - o.y) * s) }));
}

/** Set a path's strip width (mm). */
export function setPathWidth(geom: Geometry, wMm: number): Geometry {
  return geom.kind === 'path' ? { ...geom, width: mm(Math.max(1, wMm)) } : geom;
}

/** Centroid (mm) of a set of objects' vertices. */
export function centroidOf(geoms: Geometry[]): Point {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const g of geoms) {
    for (const p of geometryVertices(g)) {
      sx += p.x;
      sy += p.y;
      n++;
    }
  }
  if (n === 0) return { x: 0 as Point['x'], y: 0 as Point['y'] };
  return { x: mm(sx / n), y: mm(sy / n) };
}

export { uuid };
