// ============================================================================
// Command pattern: undo/redo, coalescing, compound transactions, autosave.
// ----------------------------------------------------------------------------
// Every mutation to SceneState goes through a Command. Commands are:
//   - applied via an Immer draft (structural sharing → cheap snapshots)
//   - invertible (apply ∘ invert == identity), property-tested
//   - serializable (they ARE the autosave/collaboration stream)
//
// Invariant we test in CI:  invert(apply(state, cmd)) deep-equals state.
// ============================================================================

import { produce, Draft } from 'immer';
import { GardenObject, Geometry, Group, Layer, MilliDeg, Mm2, ObjectAttributes, PolygonGeometry, SceneState } from './scene';
import { measureGeometry } from '../geometry/measure';
import { recomputeNetAreas } from '../geometry/overlap';

// ----------------------------------------------------------------------------
// Serializable command envelope (this is what hits the wire / command log).
// ----------------------------------------------------------------------------

export type CommandType =
  | 'create_object'
  | 'delete_object'
  | 'update_geometry'
  | 'set_rotation'
  | 'set_product'
  | 'set_locked'
  | 'set_zindex'
  | 'set_attributes'
  | 'set_default_attributes'
  | 'reparent_layer'
  | 'add_layer'
  | 'update_layer'
  | 'set_site'
  | 'group'
  | 'ungroup'
  | 'set_selection'
  | 'compound';

export interface BaseCommand {
  /** Client-generated id (idempotency key for the server). */
  id: string;
  type: CommandType;
  /**
   * Same coalesceKey within the coalesce window merges into one history entry
   * (e.g. a continuous drag emits many, one Ctrl+Z undoes the whole gesture).
   */
  coalesceKey?: string;
  label: string; // shown in undo UI: "Move 3 objects"
}

export interface CreateObjectCommand extends BaseCommand {
  type: 'create_object';
  object: GardenObject;
}
export interface DeleteObjectCommand extends BaseCommand {
  type: 'delete_object';
  objectId: string;
  /** Captured on apply so invert can restore exactly. */
  _before?: GardenObject;
}
export interface UpdateGeometryCommand extends BaseCommand {
  type: 'update_geometry';
  objectId: string;
  geometry: Geometry;
  _before?: Geometry;
}
export interface SetRotationCommand extends BaseCommand {
  type: 'set_rotation';
  objectId: string;
  rotation: MilliDeg;
  _before?: MilliDeg;
}
export interface SetProductCommand extends BaseCommand {
  type: 'set_product';
  objectId: string;
  productId?: string;
  _before?: string;
}
export interface SetLockedCommand extends BaseCommand {
  type: 'set_locked';
  objectId: string;
  locked: boolean;
  _before?: boolean;
}
export interface SetZIndexCommand extends BaseCommand {
  type: 'set_zindex';
  objectId: string;
  zIndex: number;
  _before?: number;
}
export interface SetAttributesCommand extends BaseCommand {
  type: 'set_attributes';
  objectId: string;
  attributes: ObjectAttributes;
  _before?: ObjectAttributes;
}
export interface SetDefaultAttributesCommand extends BaseCommand {
  type: 'set_default_attributes';
  attributes: ObjectAttributes;
  _before?: ObjectAttributes;
}
export interface SetSelectionCommand extends BaseCommand {
  type: 'set_selection';
  selection: string[];
  _before?: string[];
}
export interface AddLayerCommand extends BaseCommand {
  type: 'add_layer';
  layer: Layer;
}
export type LayerPatch = Partial<Pick<Layer, 'visible' | 'locked' | 'name' | 'zIndex'>>;
export interface UpdateLayerCommand extends BaseCommand {
  type: 'update_layer';
  layerId: string;
  patch: LayerPatch;
  _before?: LayerPatch;
}
export interface ReparentLayerCommand extends BaseCommand {
  type: 'reparent_layer';
  objectId: string;
  layerId: string;
  _before?: string;
}
export interface SetSiteCommand extends BaseCommand {
  type: 'set_site';
  boundary: PolygonGeometry;
  areaMm2: Mm2;
  _before?: { boundary: PolygonGeometry; areaMm2: Mm2 };
}
export interface GroupCommand extends BaseCommand {
  type: 'group';
  groupId: string;
  memberIds: string[];
  name?: string;
}
export interface UngroupCommand extends BaseCommand {
  type: 'ungroup';
  groupId: string;
  /** Captured on apply so invert restores the group and members' groupId. */
  _before?: Group;
}
export interface CompoundCommand extends BaseCommand {
  type: 'compound';
  children: Command[]; // applied in order, inverted in reverse
}

export type Command =
  | CreateObjectCommand
  | DeleteObjectCommand
  | UpdateGeometryCommand
  | SetRotationCommand
  | SetProductCommand
  | SetLockedCommand
  | SetZIndexCommand
  | SetAttributesCommand
  | SetDefaultAttributesCommand
  | SetSelectionCommand
  | AddLayerCommand
  | UpdateLayerCommand
  | ReparentLayerCommand
  | SetSiteCommand
  | GroupCommand
  | UngroupCommand
  | CompoundCommand;

// ----------------------------------------------------------------------------
// apply / invert — pure transitions over an Immer draft.
// `_before` fields are populated during apply so invert is exact even for
// destructive ops. Re-measure happens centrally after geometry-affecting ops.
// ----------------------------------------------------------------------------

// Deep clone via JSON. Unlike structuredClone, this reads through Immer draft
// proxies (which structuredClone rejects with DataCloneError) and our scene
// data is pure JSON, so it round-trips exactly. Used to capture command
// snapshots (_before) and detach payloads from drafts.
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function remeasure(draft: Draft<SceneState>, objectId: string): void {
  const obj = draft.objects[objectId];
  if (!obj) return;
  obj.measure = measureGeometry(obj.geometry, obj.profile.depth ?? 0);
}

function applyOne(draft: Draft<SceneState>, cmd: Command): void {
  switch (cmd.type) {
    case 'create_object':
      draft.objects[cmd.object.id] = clone(cmd.object);
      draft.order.push(cmd.object.id);
      remeasure(draft, cmd.object.id);
      break;

    case 'delete_object': {
      cmd._before = clone(draft.objects[cmd.objectId]);
      delete draft.objects[cmd.objectId];
      draft.order = draft.order.filter((id) => id !== cmd.objectId);
      draft.selection = draft.selection.filter((id) => id !== cmd.objectId);
      break;
    }

    case 'update_geometry': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = clone(obj.geometry);
      obj.geometry = clone(cmd.geometry);
      remeasure(draft, cmd.objectId);
      break;
    }

    case 'set_rotation': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = obj.rotation;
      obj.rotation = cmd.rotation;
      break;
    }

    case 'set_product': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = obj.productId;
      obj.productId = cmd.productId;
      break;
    }

    case 'set_locked': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = obj.locked;
      obj.locked = cmd.locked;
      break;
    }

    case 'set_zindex': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = obj.zIndex;
      obj.zIndex = cmd.zIndex;
      break;
    }

    case 'set_attributes': {
      const obj = draft.objects[cmd.objectId];
      cmd._before = clone(obj.attributes);
      obj.attributes = clone(cmd.attributes);
      break;
    }

    case 'set_default_attributes':
      cmd._before = clone(draft.defaultAttributes);
      draft.defaultAttributes = clone(cmd.attributes);
      break;

    case 'set_selection':
      cmd._before = [...draft.selection];
      draft.selection = [...cmd.selection];
      break;

    case 'add_layer':
      draft.layers[cmd.layer.id] = clone(cmd.layer);
      break;

    case 'update_layer': {
      const layer = draft.layers[cmd.layerId];
      if (layer) {
        const before: LayerPatch = {};
        for (const k of Object.keys(cmd.patch) as (keyof LayerPatch)[]) {
          (before[k] as Layer[typeof k]) = layer[k];
        }
        cmd._before = before;
        Object.assign(layer, cmd.patch);
      }
      break;
    }

    case 'reparent_layer': {
      const obj = draft.objects[cmd.objectId];
      if (obj) {
        cmd._before = obj.layerId;
        obj.layerId = cmd.layerId;
      }
      break;
    }

    case 'set_site':
      cmd._before = { boundary: clone(draft.site.boundary), areaMm2: draft.site.areaMm2 };
      draft.site.boundary = clone(cmd.boundary);
      draft.site.areaMm2 = cmd.areaMm2;
      break;

    case 'group':
      draft.groups[cmd.groupId] = {
        id: cmd.groupId,
        name: cmd.name,
        members: [...cmd.memberIds],
        locked: false,
      };
      for (const m of cmd.memberIds) {
        const o = draft.objects[m];
        if (o) o.groupId = cmd.groupId;
      }
      break;

    case 'ungroup': {
      const g = draft.groups[cmd.groupId];
      if (g) {
        cmd._before = clone(g);
        for (const m of g.members) {
          const o = draft.objects[m];
          if (o) delete o.groupId;
        }
        delete draft.groups[cmd.groupId];
      }
      break;
    }

    case 'compound':
      for (const child of cmd.children) applyOne(draft, child);
      break;
  }
}

function invertOne(draft: Draft<SceneState>, cmd: Command): void {
  switch (cmd.type) {
    case 'create_object':
      delete draft.objects[cmd.object.id];
      draft.order = draft.order.filter((id) => id !== cmd.object.id);
      break;

    case 'delete_object':
      if (cmd._before) {
        draft.objects[cmd.objectId] = clone(cmd._before);
        draft.order.push(cmd.objectId);
      }
      break;

    case 'update_geometry':
      if (cmd._before) {
        draft.objects[cmd.objectId].geometry = clone(cmd._before);
        remeasure(draft, cmd.objectId);
      }
      break;

    case 'set_rotation':
      if (cmd._before !== undefined)
        draft.objects[cmd.objectId].rotation = cmd._before;
      break;

    case 'set_product':
      draft.objects[cmd.objectId].productId = cmd._before;
      break;

    case 'set_locked':
      if (cmd._before !== undefined)
        draft.objects[cmd.objectId].locked = cmd._before;
      break;

    case 'set_zindex':
      if (cmd._before !== undefined)
        draft.objects[cmd.objectId].zIndex = cmd._before;
      break;

    case 'set_attributes':
      if (cmd._before) draft.objects[cmd.objectId].attributes = clone(cmd._before);
      break;

    case 'set_default_attributes':
      if (cmd._before) draft.defaultAttributes = clone(cmd._before);
      break;

    case 'set_selection':
      if (cmd._before) draft.selection = [...cmd._before];
      break;

    case 'add_layer':
      delete draft.layers[cmd.layer.id];
      break;

    case 'update_layer':
      if (cmd._before && draft.layers[cmd.layerId])
        Object.assign(draft.layers[cmd.layerId], cmd._before);
      break;

    case 'reparent_layer':
      if (cmd._before !== undefined && draft.objects[cmd.objectId])
        draft.objects[cmd.objectId].layerId = cmd._before;
      break;

    case 'set_site':
      if (cmd._before) {
        draft.site.boundary = clone(cmd._before.boundary);
        draft.site.areaMm2 = cmd._before.areaMm2;
      }
      break;

    case 'group':
      for (const m of cmd.memberIds) {
        const o = draft.objects[m];
        if (o) delete o.groupId;
      }
      delete draft.groups[cmd.groupId];
      break;

    case 'ungroup':
      if (cmd._before) {
        draft.groups[cmd.groupId] = clone(cmd._before);
        for (const m of cmd._before.members) {
          const o = draft.objects[m];
          if (o) o.groupId = cmd.groupId;
        }
      }
      break;

    case 'compound':
      // invert children in REVERSE order
      for (let i = cmd.children.length - 1; i >= 0; i--)
        invertOne(draft, cmd.children[i]);
      break;
  }
}

export const applyCommand = (state: SceneState, cmd: Command): SceneState =>
  produce(state, (d) => {
    applyOne(d, cmd);
    recomputeNetAreas(d); // overlap netting depends on the whole scene
  });

export const invertCommand = (state: SceneState, cmd: Command): SceneState =>
  produce(state, (d) => {
    invertOne(d, cmd);
    recomputeNetAreas(d);
  });

// ----------------------------------------------------------------------------
// History controller — two stacks + coalescing + autosave hook.
// ----------------------------------------------------------------------------

export interface HistoryEntry {
  cmd: Command;
  at: number;
}

const COALESCE_WINDOW_MS = 400;

export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  constructor(
    private getState: () => SceneState,
    private setState: (s: SceneState) => void,
    /** Called with every accepted command for autosave / wire transport. */
    private onCommit: (cmd: Command) => void,
  ) {}

  /** Execute a new command (clears redo, may coalesce with the last entry). */
  do(cmd: Command): void {
    const now = Date.now();
    this.setState(applyCommand(this.getState(), cmd));
    this.redoStack = [];

    const last = this.undoStack[this.undoStack.length - 1];
    const canCoalesce =
      last &&
      cmd.coalesceKey &&
      last.cmd.coalesceKey === cmd.coalesceKey &&
      now - last.at < COALESCE_WINDOW_MS;

    if (canCoalesce) {
      // Merge: keep the FIRST entry's `_before`, adopt the latest target.
      // Simplest correct approach: wrap both into a compound preserving order.
      last.cmd = mergeCoalesced(last.cmd, cmd);
      last.at = now;
    } else {
      this.undoStack.push({ cmd, at: now });
    }
    this.onCommit(cmd);
  }

  undo(): void {
    const entry = this.undoStack.pop();
    if (!entry) return;
    this.setState(invertCommand(this.getState(), entry.cmd));
    this.redoStack.push(entry);
  }

  redo(): void {
    const entry = this.redoStack.pop();
    if (!entry) return;
    this.setState(applyCommand(this.getState(), entry.cmd));
    this.undoStack.push(entry);
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}

/**
 * Coalescing for continuous gestures (drag/nudge). For idempotent absolute
 * setters (geometry/rotation), the merged command keeps the ORIGINAL pre-state
 * and the LATEST post-state, so one undo reverts the whole gesture.
 */
function mergeCoalesced(prev: Command, next: Command): Command {
  if (
    prev.type === next.type &&
    (prev.type === 'update_geometry' || prev.type === 'set_rotation')
  ) {
    // keep prev (already holds the true _before), swap in next's target value
    return { ...prev, ...stripBefore(next) } as Command;
  }
  // Fallback: wrap as compound so correctness never depends on merge heuristics.
  return {
    id: next.id,
    type: 'compound',
    label: next.label,
    coalesceKey: next.coalesceKey,
    children: [prev, next],
  };
}

function stripBefore(cmd: Command): Partial<Command> {
  const { _before, ...rest } = cmd as Command & { _before?: unknown };
  return rest;
}

// Re-exported for the property test:  apply then invert is identity.
export function assertRoundTrip(state: SceneState, cmd: Command): boolean {
  const after = applyCommand(state, cmd);
  // invert must use the SAME command instance (it carries captured _before).
  const back = invertCommand(after, cmd);
  return JSON.stringify(back) === JSON.stringify(state);
}
