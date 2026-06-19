import { describe, it, expect } from 'vitest';
import {
  footprintOf,
  multiPolygonArea,
  recomputeNetAreas,
} from './overlap';
import { measureGeometry } from './measure';
import {
  type GardenObject,
  type Geometry,
  type SceneState,
  DEFAULT_ATTRIBUTES,
  mm,
  type Mm,
} from '../editor/scene';

// ── helpers ──────────────────────────────────────────────────────────────────

const square = (x0: number, y0: number, side: number): Geometry => ({
  kind: 'polygon',
  ring: [
    { x: mm(x0), y: mm(y0) },
    { x: mm(x0 + side), y: mm(y0) },
    { x: mm(x0 + side), y: mm(y0 + side) },
    { x: mm(x0), y: mm(y0 + side) },
  ],
});

const path = (pts: [number, number][], width: number): Geometry => ({
  kind: 'path',
  vertices: pts.map(([x, y]) => ({ x: mm(x), y: mm(y) })),
  width: mm(width) as Mm,
});

function obj(id: string, geometry: Geometry, zIndex: number): GardenObject {
  return {
    id,
    category: 'ground',
    type: 'grass',
    layerId: 'L',
    geometry,
    rotation: mm(0) as never,
    locked: false,
    zIndex,
    attributes: DEFAULT_ATTRIBUTES,
    profile: {},
    measure: measureGeometry(geometry, 0),
  };
}

function scene(...objects: GardenObject[]): SceneState {
  return {
    projectId: 'p',
    version: 0,
    region: 'de',
    defaultAttributes: DEFAULT_ATTRIBUTES,
    site: { boundary: square(0, 0, 100000) as never, areaMm2: 0 as never },
    layers: {},
    groups: {},
    objects: Object.fromEntries(objects.map((o) => [o.id, o])),
    order: objects.map((o) => o.id),
    selection: [],
  };
}

const net = (s: SceneState, id: string) => s.objects[id].measure.netAreaMm2;
const raw = (s: SceneState, id: string) => s.objects[id].measure.areaMm2;

// ── tests ────────────────────────────────────────────────────────────────────

describe('recomputeNetAreas', () => {
  it('fully covers the element below an identical stacked square', () => {
    const s = scene(
      obj('bottom', square(0, 0, 10000), 0),
      obj('top', square(0, 0, 10000), 1),
    );
    recomputeNetAreas(s);
    expect(net(s, 'top')).toBe(raw(s, 'top')); // top untouched
    expect(net(s, 'bottom')).toBe(0); // bottom fully covered
  });

  it('subtracts only the overlapping region on a partial overlap', () => {
    // bottom 0..10000, top 5000..15000 → overlap 5000×10000 = 5e7 mm²
    const s = scene(
      obj('bottom', square(0, 0, 10000), 0),
      obj('top', square(5000, 0, 10000), 1),
    );
    recomputeNetAreas(s);
    expect(net(s, 'top')).toBe(raw(s, 'top'));
    expect(net(s, 'bottom')).toBe(raw(s, 'bottom') - 50_000_000);
  });

  it('carves any footprint above out of the surface below (cross-type)', () => {
    // a small "shed" footprint sitting inside a large grass polygon
    const grass = obj('grass', square(0, 0, 20000), 0);
    const shed = obj('shed', square(5000, 5000, 4000), 5);
    shed.category = 'structure';
    shed.type = 'shed';
    const s = scene(grass, shed);
    recomputeNetAreas(s);
    expect(net(s, 'grass')).toBe(raw(s, 'grass') - 16_000_000); // 4000×4000
  });

  it('counts a self-crossing path overlap once', () => {
    // A path that crosses itself: area = length×width double-counts the cross.
    const cross = path([[0, 0], [10000, 0], [10000, 10000], [0, 0]], 1000);
    const s = scene(obj('p', cross, 0));
    recomputeNetAreas(s);
    expect(net(s, 'p')).toBeLessThan(raw(s, 'p'));
    expect(net(s, 'p')).toBeGreaterThan(0);
  });

  it('leaves net == raw when nothing overlaps', () => {
    const s = scene(
      obj('a', square(0, 0, 5000), 0),
      obj('b', square(20000, 20000, 5000), 1),
    );
    recomputeNetAreas(s);
    expect(net(s, 'a')).toBe(raw(s, 'a'));
    expect(net(s, 'b')).toBe(raw(s, 'b'));
  });
});

describe('footprintOf', () => {
  it('returns null for fence and point geometry', () => {
    expect(footprintOf({ kind: 'point', at: { x: mm(0), y: mm(0) } })).toBeNull();
    expect(
      footprintOf({ kind: 'fence', vertices: [{ x: mm(0), y: mm(0) }, { x: mm(1), y: mm(1) }] }),
    ).toBeNull();
  });

  it('measures a simple polygon footprint at its shoelace area', () => {
    const fp = footprintOf(square(0, 0, 10000));
    expect(fp).not.toBeNull();
    expect(Math.round(multiPolygonArea(fp!))).toBe(100_000_000);
  });
});
