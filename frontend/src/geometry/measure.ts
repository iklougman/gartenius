// ============================================================================
// Geometry measurement — EXACT on integer millimetres.
// ----------------------------------------------------------------------------
// These are the only functions allowed to produce area/perimeter/length/volume.
// They operate purely on the model (mm) coordinates, so a value is identical
// before and after pan/zoom/rotate and after reload. Pricing depends on this.
// ============================================================================

import {
  Geometry,
  Measurement,
  Mm,
  Mm2,
  Point,
  emptyMeasurement,
} from '../editor/scene';

/** Shoelace area of a closed ring, in mm². Sign-independent (abs). */
function ringAreaMm2(ring: Point[]): number {
  const n = ring.length;
  if (n < 3) return 0;
  let twice = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    // (x_j * y_i) - (x_i * y_j) — all integer math, exact within int53.
    twice += ring[j].x * ring[i].y - ring[i].x * ring[j].y;
  }
  return Math.abs(twice) / 2;
}

function ringPerimeterMm(ring: Point[], closed: boolean): number {
  const n = ring.length;
  if (n < 2) return 0;
  let total = 0;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** Length (mm, rounded) of each edge of a closed ring (edge i = vertex i→i+1). */
export function edgeLengthsMm(ring: Point[]): number[] {
  const n = ring.length;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    out.push(Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
  }
  return out;
}

/**
 * Measure any geometry. Pure. Depth (for volume) is passed in from the
 * object's parametric profile because geometry alone can't know it.
 */
export function measureGeometry(geom: Geometry, depthMm = 0): Measurement {
  const m = emptyMeasurement();

  switch (geom.kind) {
    case 'polygon': {
      let area = ringAreaMm2(geom.ring);
      let perim = ringPerimeterMm(geom.ring, true);
      for (const hole of geom.holes ?? []) {
        area -= ringAreaMm2(hole); // holes subtract area
        perim += ringPerimeterMm(hole, true);
      }
      m.areaMm2 = area as Mm2;
      m.perimeterMm = Math.round(perim) as Mm;
      m.volumeMm3 = area * depthMm;
      break;
    }
    case 'path': {
      const len = ringPerimeterMm(geom.vertices, false);
      m.lengthMm = Math.round(len) as Mm;
      m.areaMm2 = (len * geom.width) as Mm2; // strip area
      m.volumeMm3 = m.areaMm2 * depthMm;
      break;
    }
    case 'fence': {
      m.lengthMm = Math.round(ringPerimeterMm(geom.vertices, false)) as Mm;
      break;
    }
    case 'point': {
      m.count = 1;
      break;
    }
  }
  // Default net (billable) area to the raw area; the scene-wide overlap pass
  // (geometry/overlap.ts) lowers it for objects covered from above.
  m.netAreaMm2 = m.areaMm2;
  return m;
}

// Presentation-edge converters — the ONLY place mm becomes metres.
export const toM2 = (a: Mm2): number => a / 1_000_000;
export const toM = (l: Mm): number => l / 1000;
export const toM3 = (v: number): number => v / 1_000_000_000;

/** e.g. 37_500_000 mm² -> "37.5 m²" */
export const fmtArea = (a: Mm2): string => `${toM2(a).toFixed(1)} m²`;
export const fmtLength = (l: Mm): string => `${toM(l).toFixed(1)} m`;
