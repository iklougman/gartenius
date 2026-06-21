import { describe, it, expect } from 'vitest';
import { constrainToAngle } from './snap';
import type { Point } from '@/editor/scene';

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
