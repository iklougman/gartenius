import { describe, it, expect } from 'vitest';
import { applyCommand, invertCommand, type UpdateGeometryCommand } from './commands';
import { makeObject, createObject, translateGeometry } from './factory';
import { DEFAULT_ATTRIBUTES, type SceneState, type Point, type Mm2 } from './scene';

function baseScene(): SceneState {
  return {
    projectId: 'p',
    version: 0,
    region: 'DE-BY',
    defaultAttributes: { ...DEFAULT_ATTRIBUTES },
    site: { boundary: { kind: 'polygon', ring: [] }, areaMm2: 0 as Mm2 },
    layers: { L: { id: 'L', name: 'base', zIndex: 0, visible: true, locked: false } },
    groups: {},
    objects: {},
    order: [],
    selection: [],
  };
}

const p = (x: number, y: number): Point => ({ x: x as Point['x'], y: y as Point['y'] });

// 4×2 m concrete ground zone (8 m²) as a polygon.
const square = () =>
  makeObject('concrete', 'prod', { kind: 'polygon', ring: [p(0, 0), p(4000, 0), p(4000, 2000), p(0, 2000)] }, 'L', DEFAULT_ATTRIBUTES);

describe('command apply/invert', () => {
  it('creates an object and measures it', () => {
    const s = applyCommand(baseScene(), createObject(square()));
    const obj = Object.values(s.objects)[0];
    expect(obj.measure.areaMm2).toBe(8_000_000); // 8 m²
    expect(s.order).toHaveLength(1);
  });

  it('move (update_geometry) is exactly reversible — guards the Immer-draft clone fix', () => {
    const obj = square();
    let s = applyCommand(baseScene(), createObject(obj));

    const moved = translateGeometry(obj.geometry, 1000, 500);
    const cmd: UpdateGeometryCommand = {
      id: 'c', type: 'update_geometry', label: 'Move', objectId: obj.id, geometry: moved,
    };
    s = applyCommand(s, cmd); // must NOT throw (DataCloneError regression)
    expect((s.objects[obj.id].geometry as { ring: Point[] }).ring[0]).toEqual(p(1000, 500));
    expect(s.objects[obj.id].measure.areaMm2).toBe(8_000_000); // area preserved by translation

    const back = invertCommand(s, cmd);
    expect((back.objects[obj.id].geometry as { ring: Point[] }).ring[0]).toEqual(p(0, 0));
    expect(back.objects[obj.id].measure.areaMm2).toBe(8_000_000);
  });
});
