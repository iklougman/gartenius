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
  SetLockedCommand,
  SetZIndexCommand,
  SetAttributesCommand,
  SetDefaultAttributesCommand,
  AddLayerCommand,
  UpdateLayerCommand,
  ReparentLayerCommand,
  LayerPatch,
  SetSiteCommand,
  GroupCommand,
  UngroupCommand,
} from './commands';
import {
  GardenObject,
  GardenObjectType,
  Geometry,
  MilliDeg,
  Mm2,
  ObjectAttributes,
  Point,
  PolygonGeometry,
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

export const setLocked = (objectId: string, locked: boolean): SetLockedCommand => ({
  id: uuid(),
  type: 'set_locked',
  label: locked ? 'Lock' : 'Unlock',
  objectId,
  locked,
});

export const setZIndex = (objectId: string, zIndex: number): SetZIndexCommand => ({
  id: uuid(),
  type: 'set_zindex',
  label: 'Reorder',
  objectId,
  zIndex,
});

export const addLayer = (name: string, zIndex: number): AddLayerCommand => ({
  id: uuid(),
  type: 'add_layer',
  label: 'Add layer',
  layer: { id: uuid(), name, zIndex, visible: true, locked: false },
});

export const updateLayer = (layerId: string, patch: LayerPatch): UpdateLayerCommand => ({
  id: uuid(),
  type: 'update_layer',
  label: 'Update layer',
  layerId,
  patch,
});

export const reparentLayer = (objectId: string, layerId: string): ReparentLayerCommand => ({
  id: uuid(),
  type: 'reparent_layer',
  label: 'Move to layer',
  objectId,
  layerId,
});

/** Replace the site/property boundary (area is derived from the ring). */
export const setSite = (boundary: PolygonGeometry): SetSiteCommand => ({
  id: uuid(),
  type: 'set_site',
  label: 'Edit boundary',
  boundary,
  areaMm2: measureGeometry(boundary, 0).areaMm2 as Mm2,
});

export const group = (memberIds: string[], name?: string): GroupCommand => ({
  id: uuid(),
  type: 'group',
  label: name ? `Group ${name}` : 'Group',
  groupId: uuid(),
  memberIds: [...memberIds],
  name,
});

export const ungroup = (groupId: string): UngroupCommand => ({
  id: uuid(),
  type: 'ungroup',
  label: 'Ungroup',
  groupId,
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

/**
 * Replace the vertex at `index` with `p` — returns a new geometry (immutable).
 * Index is into the geometry's editable vertex list (ring / vertices / [at]).
 * Out-of-range indices are ignored.
 */
export function setVertex(geom: Geometry, index: number, p: Point): Geometry {
  const at = (pts: Point[]): Point[] =>
    index >= 0 && index < pts.length ? pts.map((q, i) => (i === index ? p : q)) : pts;
  switch (geom.kind) {
    case 'polygon':
      return { ...geom, ring: at(geom.ring) };
    case 'path':
    case 'fence':
      return { ...geom, vertices: at(geom.vertices) };
    case 'point':
      return index === 0 ? { ...geom, at: p } : geom;
  }
}

/** Set several vertex indices to the same point — returns a new geometry. */
export function setVertices(geom: Geometry, indices: number[], p: Point): Geometry {
  return indices.reduce((g, i) => setVertex(g, i, p), geom);
}

/** Exact (integer-mm) coincidence — snapped points that landed on the same
 * vertex compare equal, which is what the weld/auto-finish logic relies on. */
export const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** Minimum editable vertices a geometry needs to stay valid. */
function minVertices(kind: Geometry['kind']): number {
  return kind === 'polygon' ? 3 : kind === 'point' ? 1 : 2;
}

/**
 * Insert `p` into a polyline/polygon after segment `segIndex` (i.e. between
 * vertices segIndex and segIndex+1). Returns a new geometry; no-op for points.
 */
export function insertVertex(geom: Geometry, segIndex: number, p: Point): Geometry {
  const splice = (pts: Point[]): Point[] => {
    const out = pts.slice();
    out.splice(segIndex + 1, 0, p);
    return out;
  };
  switch (geom.kind) {
    case 'polygon':
      return { ...geom, ring: splice(geom.ring) };
    case 'path':
    case 'fence':
      return { ...geom, vertices: splice(geom.vertices) };
    case 'point':
      return geom;
  }
}

/**
 * Remove the vertex at `index`. Returns the new geometry, or `null` when the
 * removal would drop below the minimum (polygon 3, polyline 2) — callers should
 * treat null as "delete the whole object instead".
 */
export function deleteVertex(geom: Geometry, index: number): Geometry | null {
  if (geom.kind === 'point') return null;
  const pts = geom.kind === 'polygon' ? geom.ring : geom.vertices;
  if (index < 0 || index >= pts.length) return geom;
  if (pts.length - 1 < minVertices(geom.kind)) return null;
  const next = pts.filter((_, i) => i !== index);
  return geom.kind === 'polygon' ? { ...geom, ring: next } : { ...geom, vertices: next };
}

export interface SegmentHit {
  /** Start vertex index of the segment. */
  index: number;
  /** Closest point on that segment (mm). */
  point: Point;
  /** Distance from the query point (mm). */
  dist: number;
}

/** Nearest editable segment of a geometry to `p` (polygon edges are closed). */
export function closestSegment(geom: Geometry, p: Point): SegmentHit | null {
  if (geom.kind === 'point') return null;
  const pts = geom.kind === 'polygon' ? geom.ring : geom.vertices;
  const n = pts.length;
  if (n < 2) return null;
  const last = geom.kind === 'polygon' ? n : n - 1; // polygon includes closing edge
  let best: SegmentHit | null = null;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const c = { x: mm(a.x + t * dx), y: mm(a.y + t * dy) };
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (!best || d < best.dist) best = { index: i, point: c, dist: d };
  }
  return best;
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

/** Axis-aligned rectangle ring (mm), anchored at (ox,oy), width × height. */
export function rectRing(wMm: number, hMm: number, ox = 0, oy = 0): Point[] {
  const w = Math.max(1, Math.round(wMm));
  const h = Math.max(1, Math.round(hMm));
  return [
    { x: mm(ox), y: mm(oy) },
    { x: mm(ox + w), y: mm(oy) },
    { x: mm(ox + w), y: mm(oy + h) },
    { x: mm(ox), y: mm(oy + h) },
  ];
}

/** True for a polygon with exactly 4 vertices (a rectangle-like quad). */
export function isRectPolygon(geom: Geometry): boolean {
  return geom.kind === 'polygon' && geom.ring.length === 4;
}

export interface PolygonEdge {
  a: Point;
  b: Point;
  /** Unit normal pointing OUTWARD (away from the polygon centroid). */
  nx: number;
  ny: number;
}

/** Edge `i` of a polygon (between vertex i and (i+1)%n) with its outward normal. */
export function polygonEdge(geom: Geometry, i: number): PolygonEdge | null {
  if (geom.kind !== 'polygon') return null;
  const ring = geom.ring;
  const n = ring.length;
  if (i < 0 || i >= n) return null;
  const a = ring[i];
  const b = ring[(i + 1) % n];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let nx = -(b.y - a.y) / len; // perpendicular to the edge direction
  let ny = (b.x - a.x) / len;
  let cx = 0, cy = 0;
  for (const p of ring) { cx += p.x; cy += p.y; }
  cx /= n; cy /= n;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; } // orient outward
  return { a, b, nx, ny };
}

/**
 * Move polygon edge `i` outward by `dnMm` along its normal — shifts BOTH of the
 * edge's vertices, so the opposite side stays anchored (a rectangle stays
 * rectangular). No-op for non-polygons.
 */
export function moveEdge(geom: Geometry, i: number, dnMm: number): Geometry {
  if (geom.kind !== 'polygon') return geom;
  const e = polygonEdge(geom, i);
  if (!e) return geom;
  const n = geom.ring.length;
  const i2 = (i + 1) % n;
  const dx = e.nx * dnMm, dy = e.ny * dnMm;
  const ring = geom.ring.map((p, idx) =>
    idx === i || idx === i2 ? { x: mm(p.x + dx), y: mm(p.y + dy) } : p,
  );
  return { ...geom, ring };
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
