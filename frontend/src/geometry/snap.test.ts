import { describe, it, expect } from 'vitest';
import { constrainToAngle, onFenceOrBoundary } from './snap';
import type { Point, SceneState } from '@/editor/scene';

const p = (x: number, y: number): Point => ({ x: x as Point['x'], y: y as Point['y'] });

describe('constrainToAngle (Shift ortho lock)', () => {
  it('snaps a near-horizontal segment to exactly horizontal, keeping length', () => {
    const out = constrainToAngle(p(0, 0), p(1000, 80));
    expect(out.y).toBe(0);
    expect(out.x).toBeGreaterThan(900); // length ~hypot(1000,80) ≈ 1003 along +X
  });

  it('snaps to 45° when the cursor is near the diagonal', () => {
    const out = constrainToAngle(p(0, 0), p(1000, 900));
    expect(out.x).toBe(out.y); // 45° → equal components
  });

  it('returns the point unchanged at zero distance', () => {
    expect(constrainToAngle(p(500, 500), p(500, 500))).toEqual(p(500, 500));
  });
});

describe('onFenceOrBoundary (gate placement rule)', () => {
  // A 10 m fence along y=0 inside a 20×20 m property.
  const scene = {
    order: ['f1'],
    objects: { f1: { geometry: { kind: 'fence', vertices: [p(0, 0), p(10000, 0)] } } },
    site: { boundary: { kind: 'polygon', ring: [p(0, 0), p(20000, 0), p(20000, 20000), p(0, 20000)] } },
  } as unknown as SceneState;
  const TOL = 450;

  it('accepts a point on a fence segment', () => {
    expect(onFenceOrBoundary(scene, p(5000, 200), TOL)).toBe(true);
  });

  it('accepts a point on the property boundary edge', () => {
    expect(onFenceOrBoundary(scene, p(19900, 12000), TOL)).toBe(true); // right edge x=20000
  });

  it('rejects a point in open ground away from fence and boundary', () => {
    expect(onFenceOrBoundary(scene, p(10000, 10000), TOL)).toBe(false);
  });
});
