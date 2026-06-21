import { describe, it, expect } from 'vitest';
import {
  applyCommand,
  invertCommand,
  type UpdateGeometryCommand,
  type Command,
} from './commands';
import { makeObject, createObject, translateGeometry, group, ungroup, setSite, rectRing } from './factory';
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

describe('set_zindex / set_locked', () => {
  it('set_zindex inverts exactly', () => {
    const obj = square();
    const s0 = applyCommand(baseScene(), createObject(obj));
    const cmd: Command = { id: 'z', type: 'set_zindex', label: 'Reorder', objectId: obj.id, zIndex: 99 };
    const s1 = applyCommand(s0, cmd);
    expect(s1.objects[obj.id].zIndex).toBe(99);
    expect(invertCommand(s1, cmd)).toEqual(s0);
  });

  it('set_locked inverts exactly', () => {
    const obj = square();
    const s0 = applyCommand(baseScene(), createObject(obj));
    const cmd: Command = { id: 'l', type: 'set_locked', label: 'Lock', objectId: obj.id, locked: true };
    const s1 = applyCommand(s0, cmd);
    expect(s1.objects[obj.id].locked).toBe(true);
    expect(invertCommand(s1, cmd)).toEqual(s0);
  });
});

describe('create garden (rectRing + boundary + grass)', () => {
  it('builds a plot of the requested size and a matching grass lawn', () => {
    const ring = rectRing(12000, 9000); // 12 × 9 m
    expect(ring).toHaveLength(4);

    // Mirror store.createGarden's compound: set the boundary, then a grass fill.
    const grass = makeObject('grass', undefined, { kind: 'polygon', ring }, 'L', DEFAULT_ATTRIBUTES);
    const cmd: Command = {
      id: 'g', type: 'compound', label: 'Create garden',
      children: [setSite({ kind: 'polygon', ring }), createObject(grass)],
    };

    const s = applyCommand(baseScene(), cmd);
    expect(s.site.areaMm2).toBe(108_000_000); // 108 m²
    expect(s.objects[grass.id].type).toBe('grass');
    expect(s.objects[grass.id].measure.areaMm2).toBe(108_000_000); // lawn fills the plot

    // One undo reverts the whole creation.
    expect(invertCommand(s, cmd)).toEqual(baseScene());
  });
});

describe('layers', () => {
  it('add_layer / update_layer / reparent_layer each invert exactly', () => {
    const obj = square();
    const s0 = applyCommand(baseScene(), createObject(obj));

    const add: Command = { id: 'a', type: 'add_layer', label: 'Add layer', layer: { id: 'L2', name: 'Plants', zIndex: 1, visible: true, locked: false } };
    const s1 = applyCommand(s0, add);
    expect(s1.layers.L2.name).toBe('Plants');
    expect(invertCommand(s1, add)).toEqual(s0);

    const upd: Command = { id: 'u', type: 'update_layer', label: 'Update layer', layerId: 'L', patch: { visible: false, locked: true } };
    const s2 = applyCommand(s0, upd);
    expect(s2.layers.L.visible).toBe(false);
    expect(s2.layers.L.locked).toBe(true);
    expect(invertCommand(s2, upd)).toEqual(s0);

    const rep: Command = { id: 'r', type: 'reparent_layer', label: 'Move to layer', objectId: obj.id, layerId: 'L2' };
    const s3 = applyCommand(applyCommand(s0, add), rep);
    expect(s3.objects[obj.id].layerId).toBe('L2');
    expect(invertCommand(s3, rep).objects[obj.id].layerId).toBe('L');
  });
});

describe('set_site (boundary)', () => {
  it('sets the boundary + derived area and inverts exactly', () => {
    const s0 = baseScene();
    const cmd = setSite({ kind: 'polygon', ring: [p(0, 0), p(5000, 0), p(5000, 4000), p(0, 4000)] });
    expect(cmd.areaMm2).toBe(20_000_000); // 5×4 m = 20 m²

    const s1 = applyCommand(s0, cmd);
    expect(s1.site.boundary.ring).toHaveLength(4);
    expect(s1.site.areaMm2).toBe(20_000_000);

    const back = invertCommand(s1, cmd);
    expect(back).toEqual(s0); // round-trip identity (restores empty boundary + 0 area)
  });
});

describe('group / ungroup', () => {
  // Two objects in a scene, returns [scene, idA, idB].
  function twoObjectScene(): [SceneState, string, string] {
    const a = square();
    // Offset b so the two don't overlap — otherwise net (billable) area becomes
    // order-dependent (the lower one nets to 0), and delete/restore reorders.
    const b = makeObject('concrete', 'prod', { kind: 'polygon', ring: [p(10000, 0), p(14000, 0), p(14000, 2000), p(10000, 2000)] }, 'L', DEFAULT_ATTRIBUTES);
    let s = applyCommand(baseScene(), createObject(a));
    s = applyCommand(s, createObject(b));
    return [s, a.id, b.id];
  }

  it('group sets members + groupId, and invert is exactly reversible', () => {
    const [s0, idA, idB] = twoObjectScene();
    const cmd = group([idA, idB], 'Group 1');

    const s1 = applyCommand(s0, cmd);
    expect(s1.groups[cmd.groupId].members).toEqual([idA, idB]);
    expect(s1.groups[cmd.groupId].name).toBe('Group 1');
    expect(s1.objects[idA].groupId).toBe(cmd.groupId);
    expect(s1.objects[idB].groupId).toBe(cmd.groupId);

    const back = invertCommand(s1, cmd);
    expect(back).toEqual(s0); // round-trip identity
  });

  it('ungroup removes the group + groupId, and invert restores it', () => {
    const [s0, idA, idB] = twoObjectScene();
    const g = group([idA, idB], 'Group 1');
    const grouped = applyCommand(s0, g);

    const cmd = ungroup(g.groupId);
    const s2 = applyCommand(grouped, cmd);
    expect(s2.groups[g.groupId]).toBeUndefined();
    expect(s2.objects[idA].groupId).toBeUndefined();
    expect(s2.objects[idB].groupId).toBeUndefined();

    const back = invertCommand(s2, cmd);
    expect(back).toEqual(grouped); // round-trip identity (restores group + groupId)
  });

  it('deleting a 2-member group via compound (ungroup + deletes) is reversible', () => {
    const [s0, idA, idB] = twoObjectScene();
    const g = group([idA, idB], 'Group 1');
    const grouped = applyCommand(s0, g);

    // Mirror store.deleteSelection: dissolve the group, then delete its members.
    const compound: Command = {
      id: 'c',
      type: 'compound',
      label: 'Delete',
      children: [
        ungroup(g.groupId),
        { id: 'd1', type: 'delete_object', label: 'Delete', objectId: idA },
        { id: 'd2', type: 'delete_object', label: 'Delete', objectId: idB },
      ],
    };

    const after = applyCommand(grouped, compound);
    expect(after.objects[idA]).toBeUndefined();
    expect(after.objects[idB]).toBeUndefined();
    expect(after.groups[g.groupId]).toBeUndefined();

    const back = invertCommand(after, compound);
    // Group, members and groupId are all restored. (order membership is restored;
    // delete_object's invert appends, so sequence may differ — pre-existing.)
    expect(back.groups[g.groupId]).toEqual(grouped.groups[g.groupId]);
    expect(back.objects[idA]).toEqual(grouped.objects[idA]);
    expect(back.objects[idB]).toEqual(grouped.objects[idB]);
    expect([...back.order].sort()).toEqual([...grouped.order].sort());
  });
});
