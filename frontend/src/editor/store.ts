import { create } from 'zustand';
import { produce } from 'immer';

import {
  SceneState,
  GardenObject,
  GardenObjectType,
  Geometry,
  ObjectAttributes,
  Point,
  DEFAULT_ATTRIBUTES,
  mm,
} from './scene';
import { measureGeometry } from '@/geometry/measure';
import { recomputeNetAreas } from '@/geometry/overlap';
import { onFenceOrBoundary } from '@/geometry/snap';
import { Command, History, applyCommand } from './commands';
import {
  createObject,
  deleteObject,
  deleteVertex,
  insertVertex,
  group,
  ungroup,
  makeObject,
  marker,
  setSelection,
  setAttributes,
  setDefaultAttributes,
  setLocked,
  setZIndex,
  addLayer,
  updateLayer,
  reparentLayer,
  setSite,
  translateGeometry,
  rotateGeometry,
  updateGeometry,
  defaultLayerId,
  rawBounds,
  rectRing,
  centroidOf,
  samePoint,
  uuid,
} from './factory';
import { coincidentVertices } from './edit/weld';
import { placementAt } from './edit/surfaceProbe';
import { metaFor, setRuntimeTypes, placementOf, type ToolKind } from './catalog';
import { Camera, fitBounds, panBy as camPanBy, zoomAt as camZoomAt } from './render/camera';
import { api } from '@/api/client';
import { Autosave, SaveStatus } from '@/api/autosave';
import type { CatalogBundle, Quote } from '@/api/types';

export type { ToolKind };

export interface ToolState {
  kind: ToolKind;
  objectType?: GardenObjectType;
  productId?: string;
}

export interface GeomUpdate {
  id: string;
  geometry: Geometry;
}

export interface EditorState {
  scene: SceneState;
  loaded: boolean;
  error: string | null;
  camera: Camera;
  viewport: { w: number; h: number };
  /** Top-down orthographic ("2D plan") view vs. perspective 3D. View-only pref. */
  view2d: boolean;
  /** Sun time-of-day (decimal hours, ~5–21) driving light + shadows. View pref. */
  sunHour: number;
  /** Whether the "Create new garden" dialog is open. View-only. */
  newGardenOpen: boolean;
  tool: ToolState;
  /** In-progress polygon/line vertices, in world mm. */
  draft: Point[] | null;
  /** Current snapped cursor position (overlay preview). */
  hoverSnap: Point | null;
  /** Active marquee rectangle in world mm (overlay), or null. */
  marquee: { x0: number; y0: number; x1: number; y1: number } | null;
  /** Right-click context menu anchor in client (CSS px) coords, or null. */
  contextMenu: { x: number; y: number } | null;
  /** Active "continue drawing from an endpoint" session, or null (Task 8). */
  extend: { id: string; end: 'start' | 'end' } | null;
  /** Placement-time rotation of the ghost/dropped footprint, in degrees. */
  ghostDeg: number;
  catalog: CatalogBundle | null;
  saveStatus: SaveStatus;
  quote: Quote | null;
  quoting: boolean;

  // non-reactive internals
  _history: History | null;
  _autosave: Autosave | null;
  /** Active drei OrbitControls instance (set by Scene), for imperative nav. */
  _controls: { object: unknown; target: unknown; update: () => void } | null;

  // lifecycle
  load: (projectId: string) => Promise<void>;
  setViewport: (w: number, h: number) => void;
  fitToSite: () => void;

  // view
  setView2d: (v: boolean) => void;
  setSunHour: (h: number) => void;
  setControls: (c: EditorState['_controls']) => void;

  // camera
  setCamera: (c: Camera) => void;
  panBy: (dx: number, dy: number) => void;
  zoomAt: (sx: number, sy: number, factor: number) => void;

  // site boundary
  setSiteBoundary: (ring: Point[]) => void;
  setSitePlotSize: (wMm: number, hMm: number) => void;
  /** Create a fresh garden: plot boundary + (optionally) a grass lawn filling it. */
  createGarden: (wMm: number, hMm: number, withGrass: boolean) => void;
  setNewGardenOpen: (open: boolean) => void;

  // tool
  setTool: (t: ToolState) => void;
  /** Rotate the placement ghost by `deltaDeg` (keyboard, while placing). */
  rotateGhost: (deltaDeg: number) => void;

  // editing
  dispatch: (cmd: Command) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // selection
  select: (ids: string[]) => void;
  selectAll: () => void;
  deleteSelection: () => void;
  duplicateSelection: (offsetMm?: number) => void;
  copySelection: () => void;
  pasteClipboard: (offsetMm?: number) => void;

  // object ops
  setLocked: (ids: string[], locked: boolean) => void;
  bringToFront: () => void;
  sendToBack: () => void;
  rotateSelection: (deg: number) => void;

  // layers
  addLayer: (name?: string) => void;
  setLayerVisible: (layerId: string, visible: boolean) => void;
  setLayerLocked: (layerId: string, locked: boolean) => void;
  renameLayer: (layerId: string, name: string) => void;
  moveSelectionToLayer: (layerId: string) => void;

  // groups
  groupSelection: () => void;
  ungroupSelection: () => void;
  selectGroup: (groupId: string) => void;

  // vertex editing
  editVertexInsert: (id: string, segIndex: number, p: Point) => void;
  editVertexDelete: (id: string, index: number) => void;

  // extend (continue drawing an existing polyline from an endpoint)
  beginExtend: (id: string, end: 'start' | 'end') => void;
  extendAddPoint: (p: Point) => void;
  endExtend: () => void;

  setContextMenu: (m: EditorState['contextMenu']) => void;

  // attributes
  setObjectAttributes: (id: string, attributes: ObjectAttributes) => void;
  setDefaultAttributes: (attributes: ObjectAttributes) => void;

  // transient drag (live preview, single committed command)
  transientSetGeometry: (updates: GeomUpdate[]) => void;
  commitGeometry: (originals: GeomUpdate[], finals: GeomUpdate[], label: string) => void;
  /** Replace one object's geometry as a single undoable command (exact resize). */
  commitObjectGeometry: (id: string, geometry: Geometry, label: string) => void;

  setMarquee: (m: EditorState['marquee']) => void;

  // draft drawing
  setHoverSnap: (p: Point | null) => void;
  draftAddPoint: (p: Point) => void;
  draftFinish: () => void;
  draftCancel: () => void;
  placePoint: (p: Point) => void;
  dropObject: (p: Point) => void;

  // catalog / quote
  loadCatalog: (region: string) => Promise<void>;
  generateQuote: () => Promise<void>;
}

export const useEditor = create<EditorState>((set, get) => ({
  scene: emptyScene(),
  loaded: false,
  error: null,
  camera: { scale: 0.05, tx: 0, ty: 0 },
  viewport: { w: 800, h: 600 },
  view2d: false,
  sunHour: 13,
  newGardenOpen: false,
  tool: { kind: 'select' },
  draft: null,
  hoverSnap: null,
  marquee: null,
  contextMenu: null,
  extend: null,
  ghostDeg: 0,
  catalog: null,
  saveStatus: 'idle',
  quote: null,
  quoting: false,
  _history: null,
  _autosave: null,
  _controls: null,

  setView2d: (v) => set({ view2d: v }),
  setSunHour: (h) => set({ sunHour: Math.max(5, Math.min(21, h)) }),
  setNewGardenOpen: (open) => set({ newGardenOpen: open }),
  setControls: (c) => set({ _controls: c }),

  load: async (projectId) => {
    try {
      const res = await api.openProject(projectId);
      const scene = normalizeScene(res.doc as SceneState);
      scene.version = res.version;

      const history = new History(
        () => get().scene,
        (s) => set({ scene: s }),
        (cmd) => get()._autosave?.enqueue(cmd),
      );
      get()._autosave?.stop(); // discard any prior heartbeat (e.g. on reload)
      const autosave = new Autosave(projectId, {
        getScene: () => get().scene,
        setVersion: (v) => set((st) => ({ scene: { ...st.scene, version: v } })),
        onStatus: (s) => set({ saveStatus: s }),
        onConflict: () => void get().load(projectId), // simple reconcile: reload
      });

      set({
        scene,
        loaded: true,
        error: null,
        _history: history,
        _autosave: autosave,
        // First-run onboarding: a project with no plot yet opens the create dialog.
        newGardenOpen: scene.site.boundary.ring.length < 3,
      });
      get().fitToSite();
      void get().loadCatalog(scene.region);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'failed to load project' });
    }
  },

  setViewport: (w, h) => {
    set({ viewport: { w, h } });
  },

  fitToSite: () => {
    const { scene, viewport } = get();
    const ring = scene.site.boundary.ring;
    if (ring.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of ring) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
    set({ camera: fitBounds(minX, minY, maxX, maxY, viewport.w, viewport.h) });
  },

  setCamera: (c) => set({ camera: c }),
  panBy: (dx, dy) => set((st) => ({ camera: camPanBy(st.camera, dx, dy) })),
  zoomAt: (sx, sy, factor) => set((st) => ({ camera: camZoomAt(st.camera, sx, sy, factor) })),

  setSiteBoundary: (ring) => {
    if (ring.length < 3) return;
    get().dispatch(setSite({ kind: 'polygon', ring: ring.map((p) => ({ x: mm(p.x), y: mm(p.y) })) }));
    get().fitToSite();
  },
  setSitePlotSize: (wMm, hMm) => {
    const w = Math.max(1, Math.round(wMm));
    const h = Math.max(1, Math.round(hMm));
    const cur = get().scene.site.boundary.ring;
    const b = cur.length ? rawBounds({ kind: 'polygon', ring: cur }) : { minX: 0, minY: 0 };
    const ring = rectRing(w, h, b.minX, b.minY);
    get().dispatch(setSite({ kind: 'polygon', ring }));
    get().fitToSite();
  },

  createGarden: (wMm, hMm, withGrass) => {
    // Anchor the plot at the world origin (matches the seeded gardens).
    const ring = rectRing(wMm, hMm);
    const children: Command[] = [setSite({ kind: 'polygon', ring })];
    if (withGrass) {
      const { scene } = get();
      const grass = makeObject(
        'grass',
        undefined,
        { kind: 'polygon', ring: ring.map((p) => ({ ...p })) },
        defaultLayerId(scene),
        scene.defaultAttributes,
        topZ(scene) + 1,
      );
      children.push(createObject(grass));
      children.push(setSelection([grass.id]));
    }
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Create garden', children });
    set({ newGardenOpen: false });
    get().fitToSite();
  },

  setTool: (t) => {
    set({ tool: t, draft: null, ghostDeg: 0 });
    // Activating a drawing/placement tool clears any lingering selection, so the
    // previously selected object's handles/labels disappear (it's deselected).
    if (t.kind !== 'select' && t.kind !== 'pan' && get().scene.selection.length) get().select([]);
  },
  rotateGhost: (deltaDeg) => set((st) => ({ ghostDeg: st.ghostDeg + deltaDeg })),

  dispatch: (cmd) => {
    get()._history?.do(cmd);
  },
  undo: () => {
    const h = get()._history;
    if (!h || !h.canUndo()) return;
    h.undo();
    get()._autosave?.enqueue(marker('Undo'));
  },
  redo: () => {
    const h = get()._history;
    if (!h || !h.canRedo()) return;
    h.redo();
    get()._autosave?.enqueue(marker('Redo'));
  },
  canUndo: () => get()._history?.canUndo() ?? false,
  canRedo: () => get()._history?.canRedo() ?? false,

  select: (ids) => {
    const cur = get().scene.selection;
    if (cur.length === ids.length && cur.every((id, i) => id === ids[i])) return;
    get().dispatch(setSelection(ids));
  },

  selectAll: () => get().select(get().scene.order.filter((id) => get().scene.objects[id])),

  duplicateSelection: (offsetMm = 300) => {
    const { scene } = get();
    const objs = scene.selection
      .map((id) => scene.objects[id])
      .filter((o): o is GardenObject => !!o);
    if (objs.length === 0) return;
    const base = topZ(scene);
    const clones = objs.map((o, i) => cloneOffset(o, offsetMm, offsetMm, base + 1 + i));
    const children: Command[] = clones.map((c) => createObject(c));
    children.push(setSelection(clones.map((c) => c.id)));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Duplicate', children });
  },

  copySelection: () => {
    const { scene } = get();
    clipboard = scene.selection
      .map((id) => scene.objects[id])
      .filter((o): o is GardenObject => !!o)
      .map((o) => JSON.parse(JSON.stringify(o)) as GardenObject);
  },

  pasteClipboard: (offsetMm = 300) => {
    if (clipboard.length === 0) return;
    const { scene } = get();
    const base = topZ(scene);
    const clones = clipboard.map((o, i) => cloneOffset(o, offsetMm, offsetMm, base + 1 + i));
    const children: Command[] = clones.map((c) => createObject(c));
    children.push(setSelection(clones.map((c) => c.id)));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Paste', children });
  },

  deleteSelection: () => {
    const { scene } = get();
    const ids = scene.selection;
    if (ids.length === 0) return;
    const deletedSet = new Set(ids);
    const children: Command[] = ids
      .map((id) => scene.objects[id])
      .filter((o): o is GardenObject => !!o)
      .map((o) => deleteObject(o.id, o.type));
    // Dissolve any group that would be left with fewer than 2 surviving members
    // (and clears members' groupId), so undo restores everything atomically.
    for (const g of Object.values(scene.groups)) {
      const survivors = g.members.filter((m) => !deletedSet.has(m) && scene.objects[m]);
      if (survivors.length < 2) children.unshift(ungroup(g.id));
    }
    children.push(setSelection([]));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Delete', children });
  },

  setLocked: (ids, locked) => {
    const { scene } = get();
    const targets = ids.filter((id) => scene.objects[id] && scene.objects[id].locked !== locked);
    if (targets.length === 0) return;
    const children: Command[] = targets.map((id) => setLocked(id, locked));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: locked ? 'Lock' : 'Unlock', children });
  },

  bringToFront: () => {
    const { scene } = get();
    const sel = scene.selection.filter((id) => scene.objects[id]);
    if (sel.length === 0) return;
    let z = topZ(scene);
    const children: Command[] = sel.map((id) => setZIndex(id, ++z));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Bring to front', children });
  },

  sendToBack: () => {
    const { scene } = get();
    const sel = scene.selection.filter((id) => scene.objects[id]);
    if (sel.length === 0) return;
    let z = 0;
    for (const id of scene.order) z = Math.min(z, scene.objects[id]?.zIndex ?? 0);
    const children: Command[] = sel.map((id) => setZIndex(id, --z));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Send to back', children });
  },

  rotateSelection: (deg) => {
    const { scene } = get();
    const objs = scene.selection
      .map((id) => scene.objects[id])
      .filter((o): o is GardenObject => !!o && !o.locked);
    if (objs.length === 0) return;
    const c = centroidOf(objs.map((o) => o.geometry));
    const rad = (deg * Math.PI) / 180;
    const originals = objs.map((o) => ({ id: o.id, geometry: o.geometry }));
    const finals = objs.map((o) => ({ id: o.id, geometry: rotateGeometry(o.geometry, c.x, c.y, rad) }));
    get().commitGeometry(originals, finals, `Rotate ${deg}°`);
  },

  addLayer: (name) => {
    const { scene } = get();
    const n = Object.keys(scene.layers).length;
    let z = 0;
    for (const l of Object.values(scene.layers)) z = Math.max(z, l.zIndex);
    get().dispatch(addLayer(name ?? `Ebene ${n + 1}`, z + 1));
  },
  setLayerVisible: (layerId, visible) => {
    if (get().scene.layers[layerId]) get().dispatch(updateLayer(layerId, { visible }));
  },
  setLayerLocked: (layerId, locked) => {
    if (get().scene.layers[layerId]) get().dispatch(updateLayer(layerId, { locked }));
  },
  renameLayer: (layerId, name) => {
    if (get().scene.layers[layerId]) get().dispatch(updateLayer(layerId, { name }));
  },
  moveSelectionToLayer: (layerId) => {
    const { scene } = get();
    if (!scene.layers[layerId]) return;
    const ids = scene.selection.filter((id) => scene.objects[id] && scene.objects[id].layerId !== layerId);
    if (ids.length === 0) return;
    const children: Command[] = ids.map((id) => reparentLayer(id, layerId));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Move to layer', children });
  },

  groupSelection: () => {
    const { scene } = get();
    const ids = scene.selection.filter((id) => scene.objects[id]);
    if (ids.length < 2) return;
    const n = Object.keys(scene.groups).length + 1;
    get().dispatch(group(ids, `Gruppe ${n}`));
  },

  ungroupSelection: () => {
    const { scene } = get();
    const gids = [
      ...new Set(
        scene.selection
          .map((id) => scene.objects[id]?.groupId)
          .filter((g): g is string => !!g && !!scene.groups[g]),
      ),
    ];
    if (gids.length === 0) return;
    const children: Command[] = gids.map((g) => ungroup(g));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Ungroup', children });
  },

  selectGroup: (groupId) => {
    const g = get().scene.groups[groupId];
    if (g) get().select(g.members.filter((m) => get().scene.objects[m]));
  },

  setContextMenu: (m) => set({ contextMenu: m }),

  editVertexInsert: (id, segIndex, p) => {
    const o = get().scene.objects[id];
    if (!o) return;
    get().commitObjectGeometry(id, insertVertex(o.geometry, segIndex, p), 'Insert point');
  },

  editVertexDelete: (id, index) => {
    const { scene } = get();
    const o = scene.objects[id];
    if (!o) return;
    const next = deleteVertex(o.geometry, index);
    if (next) {
      get().commitObjectGeometry(id, next, 'Delete point');
      return;
    }
    // Removing the point would break the minimum vertex count → delete the
    // whole object (and drop it from the selection) as one undoable step.
    const children: Command[] = [deleteObject(o.id, o.type)];
    if (scene.selection.includes(id)) {
      children.push(setSelection(scene.selection.filter((s) => s !== id)));
    }
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Delete point', children });
  },

  beginExtend: (id, end) => {
    const g = get().scene.objects[id]?.geometry;
    if (g && (g.kind === 'path' || g.kind === 'fence')) set({ extend: { id, end } });
  },

  extendAddPoint: (p) => {
    const { extend, scene } = get();
    if (!extend) return;
    const o = scene.objects[extend.id];
    if (!o || (o.geometry.kind !== 'path' && o.geometry.kind !== 'fence')) return get().endExtend();
    const verts = o.geometry.vertices;
    const opposite = extend.end === 'end' ? verts[0] : verts[verts.length - 1];
    const next = extend.end === 'end' ? [...verts, p] : [p, ...verts];
    get().commitObjectGeometry(extend.id, { ...o.geometry, vertices: next }, 'Extend');
    // Finish when the new point lands on the object's other end (closed loop) or
    // on any other existing vertex/endpoint (merge).
    const mergesOther = coincidentVertices(scene, p).some((r) => r.id !== extend.id);
    if (mergesOther || samePoint(p, opposite)) get().endExtend();
  },

  endExtend: () => set({ extend: null }),

  transientSetGeometry: (updates) => {
    set((st) => ({
      scene: produce(st.scene, (d) => {
        for (const u of updates) {
          const o = d.objects[u.id];
          if (!o) continue;
          o.geometry = u.geometry;
          o.measure = measureGeometry(u.geometry, o.profile.depth ?? 0);
        }
        recomputeNetAreas(d); // keep billable area live during a drag
      }),
    }));
  },

  commitGeometry: (originals, finals, label) => {
    // Restore originals so the command captures the correct _before, then apply
    // the move as ONE compound command (single undo entry, single autosave).
    get().transientSetGeometry(originals);
    const children: Command[] = finals.map((f) => updateGeometry(f.id, f.geometry));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label, children });
  },

  commitObjectGeometry: (id, geometry, label) => {
    const cur = get().scene.objects[id];
    if (!cur) return;
    get().commitGeometry([{ id, geometry: cur.geometry }], [{ id, geometry }], label);
  },

  setObjectAttributes: (id, attributes) => {
    if (!get().scene.objects[id]) return;
    get().dispatch(setAttributes(id, attributes));
  },
  setDefaultAttributes: (attributes) => {
    get().dispatch(setDefaultAttributes(attributes));
  },

  setMarquee: (m) => set({ marquee: m }),

  setHoverSnap: (p) => set({ hoverSnap: p }),

  draftAddPoint: (p) => {
    const { tool, draft, scene } = get();
    // Starting a fresh shape deselects whatever was selected (e.g. the object
    // just drawn) — clicking elsewhere with a tool active clears the selection.
    if ((!draft || draft.length === 0) && scene.selection.length) get().select([]);
    const cur = draft ?? [];
    // Rectangle tool (paving/slabs): 1st click = a corner, 2nd click = the
    // opposite corner → finalize an axis-aligned rectangle.
    if (tool.kind === 'draw-rect') {
      const next = [...cur, p];
      set({ draft: next });
      if (next.length >= 2) get().draftFinish();
      return;
    }
    // Auto-finish without a Finish button (Task 7): clicking the first point
    // closes the shape; clicking any existing committed vertex/endpoint merges
    // there and finishes (shared coordinates → weld-on-edit keeps them joined).
    if (tool.objectType && cur.length >= 1) {
      const isPoly = metaFor(tool.objectType).geometryKind === 'polygon';
      if (isPoly) {
        if (cur.length >= 3 && samePoint(p, cur[0])) return get().draftFinish();
      } else {
        if (cur.length >= 2 && samePoint(p, cur[0])) {
          set({ draft: [...cur, p] }); // close the loop
          return get().draftFinish();
        }
        if (coincidentVertices(scene, p).length > 0) {
          set({ draft: [...cur, p] }); // merge onto the existing endpoint
          return get().draftFinish();
        }
      }
    }
    set((st) => ({ draft: st.draft ? [...st.draft, p] : [p] }));
    // Auto-finish after maxVertices (e.g. a gate is one 2-point span).
    const max = tool.objectType ? metaFor(tool.objectType).maxVertices : undefined;
    if (max && (get().draft?.length ?? 0) >= max) get().draftFinish();
  },

  draftFinish: () => {
    const { draft, tool, scene } = get();
    if (tool.kind === 'draw-boundary') {
      if (draft && draft.length >= 3) get().setSiteBoundary(draft);
      set({ draft: null, tool: { kind: 'select' } });
      return;
    }
    if (!draft || !tool.objectType) return get().draftCancel();
    const meta = metaFor(tool.objectType);
    const layerId = defaultLayerId(scene);
    let geom: Geometry | null = null;
    if (tool.kind === 'draw-rect' && draft.length >= 2) {
      const a = draft[0];
      const b = draft[draft.length - 1];
      if (a.x === b.x || a.y === b.y) return get().draftCancel(); // zero-area
      const x0 = mm(Math.min(a.x, b.x)), y0 = mm(Math.min(a.y, b.y));
      const x1 = mm(Math.max(a.x, b.x)), y1 = mm(Math.max(a.y, b.y));
      geom = { kind: 'polygon', ring: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] };
    } else if (meta.geometryKind === 'polygon' && draft.length >= 3) {
      geom = { kind: 'polygon', ring: draft };
    } else if (meta.geometryKind === 'path' && draft.length >= 2) {
      geom = { kind: 'path', vertices: draft, width: mm(meta.widthMm ?? 800) };
    } else if (meta.geometryKind === 'fence' && draft.length >= 2) {
      geom = { kind: 'fence', vertices: draft };
    }
    if (!geom) return get().draftCancel();
    // A gate may only sit on a fence line or the property boundary (hard rule).
    if (isGateType(tool.objectType) && geom.kind === 'fence') {
      const vs = geom.vertices;
      const ok =
        onFenceOrBoundary(scene, vs[0], GATE_SNAP_TOL_MM) &&
        onFenceOrBoundary(scene, vs[vs.length - 1], GATE_SNAP_TOL_MM);
      if (!ok) {
        set({ draft: null, error: 'Tor nur auf einem Zaun oder der Grundstücksgrenze platzierbar.' });
        return;
      }
    }
    const obj = makeObject(tool.objectType, tool.productId, geom, layerId, scene.defaultAttributes, topZ(scene) + 1);
    get().dispatch(createObject(obj));
    get().select([obj.id]);
    set({ draft: null });
  },

  draftCancel: () => set({ draft: null }),

  placePoint: (p) => {
    const { tool, scene } = get();
    if (tool.kind !== 'place-point' || !tool.objectType) return;
    if (!placementAt(scene, tool.objectType, p).allowed) return; // invalid surface
    const layerId = defaultLayerId(scene);
    const geom: Geometry = { kind: 'point', at: p };
    const obj = makeObject(tool.objectType, tool.productId, geom, layerId, scene.defaultAttributes, topZ(scene) + 1);
    get().dispatch(createObject(obj));
    get().select([obj.id]);
  },

  // 1-click drop of a default-size footprint (structures), then resize.
  dropObject: (p) => {
    const { tool, scene, ghostDeg } = get();
    if (tool.kind !== 'drop' || !tool.objectType) return;
    if (!placementAt(scene, tool.objectType, p).allowed) return; // invalid surface
    const meta = metaFor(tool.objectType);
    const w = meta.footprintWMm ?? 3000;
    const d = meta.footprintDMm ?? 3000;
    const x0 = p.x - w / 2;
    const y0 = p.y - d / 2;
    const ring: Point[] = [
      { x: mm(x0), y: mm(y0) },
      { x: mm(x0 + w), y: mm(y0) },
      { x: mm(x0 + w), y: mm(y0 + d) },
      { x: mm(x0), y: mm(y0 + d) },
    ];
    let geom: Geometry = { kind: 'polygon', ring };
    if (ghostDeg) geom = rotateGeometry(geom, p.x, p.y, (ghostDeg * Math.PI) / 180);
    const obj = makeObject(
      tool.objectType,
      tool.productId,
      geom,
      defaultLayerId(scene),
      scene.defaultAttributes,
      topZ(scene) + 1,
    );
    get().dispatch(createObject(obj));
    get().select([obj.id]);
  },

  loadCatalog: async (region) => {
    try {
      const catalog = await api.catalogBundle(region);
      setRuntimeTypes(catalog.types);
      set({ catalog });
    } catch {
      set({ catalog: null }); // pricing/quote degrade gracefully if unavailable
    }
  },

  generateQuote: async () => {
    const { scene, _autosave } = get();
    set({ quoting: true });
    try {
      await _autosave?.flush(); // ensure server has the latest doc before freezing
      const quote = await api.createQuote(scene.projectId, {});
      set({ quote });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'failed to create quote' });
    } finally {
      set({ quoting: false });
    }
  },
}));

function topZ(scene: SceneState): number {
  let z = 0;
  for (const id of scene.order) z = Math.max(z, scene.objects[id]?.zIndex ?? 0);
  return z;
}

// Gates snap onto / are validated against a fence or the site boundary within
// this radius (mm) — matches the editor snap tolerance.
const GATE_SNAP_TOL_MM = 450;
const isGateType = (t: GardenObjectType): boolean => t === 'gate_panel' || t === 'gate_double';

// In-memory clipboard for copy/paste across the session (not persisted).
let clipboard: GardenObject[] = [];

// A fresh object: new id, no group membership, geometry shifted by (dx,dy) mm,
// stacked above existing objects. Measurement is recomputed on create.
function cloneOffset(o: GardenObject, dx: number, dy: number, zIndex: number): GardenObject {
  return {
    ...(JSON.parse(JSON.stringify(o)) as GardenObject),
    id: uuid(),
    groupId: undefined,
    geometry: translateGeometry(o.geometry, dx, dy),
    zIndex,
  };
}

function emptyScene(): SceneState {
  return {
    projectId: '',
    version: 0,
    region: '',
    defaultAttributes: { ...DEFAULT_ATTRIBUTES },
    site: { boundary: { kind: 'polygon', ring: [] }, areaMm2: 0 as SceneState['site']['areaMm2'] },
    layers: {},
    groups: {},
    objects: {},
    order: [],
    selection: [],
  };
}

// Backfill new fields on a loaded doc (category/attributes/defaultAttributes),
// so older or partial documents stay valid after the taxonomy change.
function normalizeScene(scene: SceneState): SceneState {
  scene.defaultAttributes ??= { ...DEFAULT_ATTRIBUTES };
  for (const id of scene.order ?? []) {
    const o = scene.objects[id];
    if (!o) continue;
    o.attributes ??= { ...scene.defaultAttributes };
    if (!o.category) o.category = metaFor(o.type).category;
  }
  return scene;
}

// Re-export for convenience in components.
export type { SaveStatus };
export { mm };
