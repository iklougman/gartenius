// ============================================================================
// Overlap-aware (net / billable) area.
// ----------------------------------------------------------------------------
// Each object's `measure.areaMm2` is the raw area of its own geometry. But when
// elements overlap, the covered region must be counted ONCE — the element below
// an overlap should drop the area it shares with anything stacked above it.
//
// `recomputeNetAreas` walks every footprint top→bottom, subtracting the union of
// everything above, and writes the result to `measure.netAreaMm2`. This is the
// quantity pricing reads. It is scene-wide (depends on other objects), so it is
// recomputed centrally after every command — see editor/commands.ts.
//
// Polygon boolean ops come from `polygon-clipping` (robust, handles holes and
// self-intersection). All coordinates stay in integer millimetres.
// ============================================================================

import * as polygonClipping from 'polygon-clipping';
import type { MultiPolygon, Polygon, Ring } from 'polygon-clipping';
import type { Geometry, Point, SceneState } from '../editor/scene';

// ── footprints ──────────────────────────────────────────────────────────────

/** Close a ring (repeat the first point) as polygon-clipping expects. */
function closed(pts: Point[]): Ring {
  const r: Ring = pts.map((p) => [p.x, p.y]);
  if (r.length > 0) r.push([pts[0].x, pts[0].y]);
  return r;
}

/**
 * The areal footprint of an object as a multipolygon in mm, or null for
 * geometry with no area (fence, point). A path becomes a buffered strip: one
 * rectangle per segment plus a square at each interior joint, all unioned — so
 * a self-crossing path ("Z") counts its overlap exactly once.
 */
export function footprintOf(geom: Geometry): MultiPolygon | null {
  switch (geom.kind) {
    case 'polygon': {
      if (geom.ring.length < 3) return null;
      const poly: Polygon = [closed(geom.ring), ...(geom.holes ?? []).map(closed)];
      return [poly];
    }
    case 'path':
      return stripFootprint(geom.vertices, geom.width);
    case 'fence':
    case 'point':
      return null;
  }
}

function stripFootprint(vertices: Point[], width: number): MultiPolygon | null {
  const half = width / 2;
  if (half <= 0 || vertices.length < 2) return null;
  const parts: Polygon[] = [];

  for (let i = 1; i < vertices.length; i++) {
    const a = vertices[i - 1];
    const b = vertices[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const nx = (-dy / len) * half;
    const ny = (dx / len) * half;
    parts.push([
      [
        [a.x + nx, a.y + ny],
        [b.x + nx, b.y + ny],
        [b.x - nx, b.y - ny],
        [a.x - nx, a.y - ny],
        [a.x + nx, a.y + ny],
      ],
    ]);
  }
  // Fill mitre gaps at interior joints with a square centred on the vertex.
  for (let i = 1; i < vertices.length - 1; i++) {
    const v = vertices[i];
    parts.push([
      [
        [v.x - half, v.y - half],
        [v.x + half, v.y - half],
        [v.x + half, v.y + half],
        [v.x - half, v.y + half],
        [v.x - half, v.y - half],
      ],
    ]);
  }
  if (parts.length === 0) return null;
  return polygonClipping.union(parts[0], ...parts.slice(1));
}

// ── area of a multipolygon (exact shoelace, mm²) ────────────────────────────

function ringArea(ring: Ring): number {
  let twice = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    twice += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(twice) / 2;
}

/** Area of a multipolygon: outer rings minus holes. */
export function multiPolygonArea(mp: MultiPolygon): number {
  let total = 0;
  for (const poly of mp) {
    for (let i = 0; i < poly.length; i++) {
      const a = ringArea(poly[i]);
      total += i === 0 ? a : -a; // ring 0 is the outer boundary; rest are holes
    }
  }
  return total;
}

// ── stacking order (mirror of hittest.ts pickTop) ───────────────────────────
// Higher zIndex is above; tie-break by later position in `order`.

function stackComparator(scene: SceneState): (a: string, b: string) => number {
  const orderIndex = new Map<string, number>();
  scene.order.forEach((id, i) => orderIndex.set(id, i));
  return (a, b) => {
    const za = scene.objects[a]?.zIndex ?? 0;
    const zb = scene.objects[b]?.zIndex ?? 0;
    if (za !== zb) return za - zb;
    return (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0);
  };
}

// ── the scene-wide pass ──────────────────────────────────────────────────────

/**
 * Recompute `measure.netAreaMm2` for every object, subtracting the footprints
 * of everything stacked above. Mutates the passed scene/draft in place.
 */
export function recomputeNetAreas(scene: SceneState): void {
  type Item = { id: string; footprint: MultiPolygon };
  const items: Item[] = [];

  for (const id of Object.keys(scene.objects)) {
    const o = scene.objects[id];
    const footprint = footprintOf(o.geometry);
    if (footprint) items.push({ id, footprint });
    else o.measure.netAreaMm2 = o.measure.areaMm2; // no area to net (fence/point)
  }

  // Top → bottom: accumulate the union of everything seen so far (i.e. above),
  // and net each object against it.
  const cmp = stackComparator(scene);
  items.sort((p, q) => cmp(q.id, p.id)); // descending = top first

  let above: MultiPolygon = [];
  for (const it of items) {
    const o = scene.objects[it.id];
    const net = above.length === 0 ? it.footprint : polygonClipping.difference(it.footprint, above);
    o.measure.netAreaMm2 = Math.round(multiPolygonArea(net)) as typeof o.measure.netAreaMm2;
    above = above.length === 0 ? it.footprint : polygonClipping.union(above, it.footprint);
  }
}
