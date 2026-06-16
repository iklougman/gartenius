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
import { Command, History, applyCommand } from './commands';
import {
  createObject,
  deleteObject,
  makeObject,
  marker,
  setSelection,
  setAttributes,
  setDefaultAttributes,
  translateGeometry,
  updateGeometry,
  defaultLayerId,
} from './factory';
import { metaFor, type ToolKind } from './catalog';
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
  tool: ToolState;
  /** In-progress polygon/line vertices, in world mm. */
  draft: Point[] | null;
  /** Current snapped cursor position (overlay preview). */
  hoverSnap: Point | null;
  /** Active marquee rectangle in world mm (overlay), or null. */
  marquee: { x0: number; y0: number; x1: number; y1: number } | null;
  catalog: CatalogBundle | null;
  saveStatus: SaveStatus;
  quote: Quote | null;
  quoting: boolean;

  // non-reactive internals
  _history: History | null;
  _autosave: Autosave | null;

  // lifecycle
  load: (projectId: string) => Promise<void>;
  setViewport: (w: number, h: number) => void;
  fitToSite: () => void;

  // camera
  setCamera: (c: Camera) => void;
  panBy: (dx: number, dy: number) => void;
  zoomAt: (sx: number, sy: number, factor: number) => void;

  // tool
  setTool: (t: ToolState) => void;

  // editing
  dispatch: (cmd: Command) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // selection
  select: (ids: string[]) => void;
  deleteSelection: () => void;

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
  tool: { kind: 'select' },
  draft: null,
  hoverSnap: null,
  marquee: null,
  catalog: null,
  saveStatus: 'idle',
  quote: null,
  quoting: false,
  _history: null,
  _autosave: null,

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
      const autosave = new Autosave(projectId, {
        getScene: () => get().scene,
        setVersion: (v) => set((st) => ({ scene: { ...st.scene, version: v } })),
        onStatus: (s) => set({ saveStatus: s }),
        onConflict: () => void get().load(projectId), // simple reconcile: reload
      });

      set({ scene, loaded: true, error: null, _history: history, _autosave: autosave });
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

  setTool: (t) => set({ tool: t, draft: null }),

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

  deleteSelection: () => {
    const { scene } = get();
    const ids = scene.selection;
    if (ids.length === 0) return;
    const children: Command[] = ids
      .map((id) => scene.objects[id])
      .filter((o): o is GardenObject => !!o)
      .map((o) => deleteObject(o.id, o.type));
    children.push(setSelection([]));
    get().dispatch({ id: crypto.randomUUID(), type: 'compound', label: 'Delete', children });
  },

  transientSetGeometry: (updates) => {
    set((st) => ({
      scene: produce(st.scene, (d) => {
        for (const u of updates) {
          const o = d.objects[u.id];
          if (!o) continue;
          o.geometry = u.geometry;
          o.measure = measureGeometry(u.geometry, o.profile.depth ?? 0);
        }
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

  draftAddPoint: (p) =>
    set((st) => ({ draft: st.draft ? [...st.draft, p] : [p] })),

  draftFinish: () => {
    const { draft, tool, scene } = get();
    if (!draft || !tool.objectType) return get().draftCancel();
    const meta = metaFor(tool.objectType);
    const layerId = defaultLayerId(scene);
    let geom: Geometry | null = null;
    if (meta.geometryKind === 'polygon' && draft.length >= 3) {
      geom = { kind: 'polygon', ring: draft };
    } else if (meta.geometryKind === 'path' && draft.length >= 2) {
      geom = { kind: 'path', vertices: draft, width: mm(meta.widthMm ?? 800) };
    } else if (meta.geometryKind === 'fence' && draft.length >= 2) {
      geom = { kind: 'fence', vertices: draft };
    }
    if (!geom) return get().draftCancel();
    const obj = makeObject(tool.objectType, tool.productId, geom, layerId, scene.defaultAttributes, topZ(scene) + 1);
    get().dispatch(createObject(obj));
    get().select([obj.id]);
    set({ draft: null });
  },

  draftCancel: () => set({ draft: null }),

  placePoint: (p) => {
    const { tool, scene } = get();
    if (tool.kind !== 'place-point' || !tool.objectType) return;
    const layerId = defaultLayerId(scene);
    const geom: Geometry = { kind: 'point', at: p };
    const obj = makeObject(tool.objectType, tool.productId, geom, layerId, scene.defaultAttributes, topZ(scene) + 1);
    get().dispatch(createObject(obj));
    get().select([obj.id]);
  },

  loadCatalog: async (region) => {
    try {
      const catalog = await api.catalogBundle(region);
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
