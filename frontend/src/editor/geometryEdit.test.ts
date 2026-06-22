import { describe, it, expect } from 'vitest';
import {
  setVertex,
  setVertices,
  insertVertex,
  deleteVertex,
  closestSegment,
  samePoint,
  polygonEdge,
  moveEdge,
  isRectPolygon,
} from './factory';
import { edgeLengthsMm } from '@/geometry/measure';
import type { Geometry, Point } from './scene';

const p = (x: number, y: number): Point => ({ x: x as Point['x'], y: y as Point['y'] });

const fence = (pts: Point[]): Geometry => ({ kind: 'fence', vertices: pts });
const poly = (pts: Point[]): Geometry => ({ kind: 'polygon', ring: pts });

describe('setVertex / setVertices', () => {
  it('replaces one vertex immutably', () => {
    const g = fence([p(0, 0), p(1000, 0)]);
    const next = setVertex(g, 1, p(2000, 500));
    expect((next as { vertices: Point[] }).vertices[1]).toEqual(p(2000, 500));
    expect((g as { vertices: Point[] }).vertices[1]).toEqual(p(1000, 0)); // original untouched
  });

  it('sets several indices to the same point (weld)', () => {
    const g = poly([p(0, 0), p(1000, 0), p(1000, 1000), p(0, 1000)]);
    const next = setVertices(g, [0, 2], p(50, 50));
    const ring = (next as { ring: Point[] }).ring;
    expect(ring[0]).toEqual(p(50, 50));
    expect(ring[2]).toEqual(p(50, 50));
    expect(ring[1]).toEqual(p(1000, 0));
  });
});

describe('insertVertex', () => {
  it('inserts after the given segment index', () => {
    const g = fence([p(0, 0), p(2000, 0)]);
    const next = insertVertex(g, 0, p(1000, 0));
    expect((next as { vertices: Point[] }).vertices).toEqual([p(0, 0), p(1000, 0), p(2000, 0)]);
  });
});

describe('deleteVertex', () => {
  it('removes a vertex when above the minimum', () => {
    const g = fence([p(0, 0), p(1000, 0), p(2000, 0)]);
    const next = deleteVertex(g, 1);
    expect((next as { vertices: Point[] }).vertices).toEqual([p(0, 0), p(2000, 0)]);
  });

  it('returns null when removal would break the minimum (fence < 2, polygon < 3)', () => {
    expect(deleteVertex(fence([p(0, 0), p(1000, 0)]), 0)).toBeNull();
    expect(deleteVertex(poly([p(0, 0), p(1000, 0), p(1000, 1000)]), 0)).toBeNull();
  });
});

describe('closestSegment', () => {
  it('finds the nearest segment and the point on it', () => {
    const g = fence([p(0, 0), p(2000, 0), p(2000, 2000)]);
    const hit = closestSegment(g, p(1000, 100))!;
    expect(hit.index).toBe(0);
    expect(hit.point).toEqual(p(1000, 0));
    expect(hit.dist).toBeCloseTo(100, 5);
  });

  it('includes the closing edge for polygons', () => {
    const g = poly([p(0, 0), p(2000, 0), p(2000, 2000), p(0, 2000)]);
    // nearest to the left edge (from v3 back to v0), the closing segment is v3→v0
    const hit = closestSegment(g, p(-50, 1000))!;
    expect(hit.index).toBe(3);
    expect(hit.point).toEqual(p(0, 1000));
  });
});

describe('samePoint', () => {
  it('compares exact integer-mm coordinates', () => {
    expect(samePoint(p(5, 5), p(5, 5))).toBe(true);
    expect(samePoint(p(5, 5), p(5, 6))).toBe(false);
  });
});

// 4×3 m rectangle (ring CCW): edge 0 = bottom (y=0), edge 2 = top (y=3000).
const rect = () => poly([p(0, 0), p(4000, 0), p(4000, 3000), p(0, 3000)]);

describe('isRectPolygon', () => {
  it('is true only for 4-vertex polygons', () => {
    expect(isRectPolygon(rect())).toBe(true);
    expect(isRectPolygon(poly([p(0, 0), p(1000, 0), p(1000, 1000)]))).toBe(false);
    expect(isRectPolygon(fence([p(0, 0), p(1000, 0)]))).toBe(false);
  });
});

describe('polygonEdge', () => {
  it('returns an outward unit normal (away from centroid)', () => {
    const e0 = polygonEdge(rect(), 0)!; // bottom edge → outward normal points -Y
    expect(e0.nx).toBeCloseTo(0, 6);
    expect(e0.ny).toBeCloseTo(-1, 6);
    const e2 = polygonEdge(rect(), 2)!; // top edge → outward normal points +Y
    expect(e2.ny).toBeCloseTo(1, 6);
  });
});

describe('moveEdge', () => {
  it('moves only the dragged edge outward, leaving the opposite side anchored', () => {
    const next = moveEdge(rect(), 2, 1000); // grow the top edge outward by 1 m
    const ring = (next as { ring: Point[] }).ring;
    expect(ring[0]).toEqual(p(0, 0)); // bottom anchored
    expect(ring[1]).toEqual(p(4000, 0));
    expect(ring[2]).toEqual(p(4000, 4000)); // top moved +1 m
    expect(ring[3]).toEqual(p(0, 4000));
    // stays an axis-aligned rectangle
    expect(edgeLengthsMm(ring)).toEqual([4000, 4000, 4000, 4000]);
  });
});

describe('edgeLengthsMm', () => {
  it('returns each side length of a rectangle ring', () => {
    expect(edgeLengthsMm((rect() as { ring: Point[] }).ring)).toEqual([4000, 3000, 4000, 3000]);
  });
});
