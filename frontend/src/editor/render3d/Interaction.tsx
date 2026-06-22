'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditor, type GeomUpdate } from '../store';
import { worldToModel } from './coords';
import { snapPoint } from '../edit/snapManager';
import { constrainToAngle } from '@/geometry/snap';
import { coincidentVertices, groupByObject } from '../edit/weld';
import { translateGeometry, rotateGeometry, centroidOf, setVertices, geometryVertices, closestSegment, polygonEdge, moveEdge } from '../factory';
import { pickInRect } from '@/geometry/hittest';
import { mm } from '../scene';
import type { Geometry, Point, SceneState } from '../scene';

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const RIGHT_DRAG_PX = 6; // beyond this, a right-press is an orbit, not a menu

// Selecting a grouped object selects its whole group, so a drag moves all of it.
const idsForHit = (id: string, scene: SceneState): string[] => {
  const gid = scene.objects[id]?.groupId;
  const members = gid ? scene.groups[gid]?.members : undefined;
  return members && members.length ? members : [id];
};

// An object is editable (movable / vertex-editable) unless it or its layer is locked.
const isEditable = (scene: SceneState, id: string): boolean => {
  const o = scene.objects[id];
  if (!o || o.locked) return false;
  const layer = scene.layers[o.layerId];
  return !layer || !layer.locked;
};

// All editor pointer/keyboard input, via manual raycasting so clicks land on
// the ground plane even when they pass over existing meshes (needed to draw a
// terrace overlapping the lawn, etc.). Left button is the editor's; OrbitControls
// uses right (rotate) and middle (pan).
export function Interaction() {
  const { gl, camera, scene, raycaster } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    const drag = {
      mode: 'none' as 'none' | 'move' | 'rotate' | 'vertex' | 'edge' | 'marquee',
      start: { x: 0, y: 0 } as Point,
      center: { x: 0, y: 0 } as Point,
      startAngle: 0,
      marqueeAdditive: false,
      origins: [] as GeomUpdate[],
      // edge-resize state: the object whose side is dragged, its original
      // geometry, the edge index and that edge's outward unit normal.
      edge: null as { id: string; geometry: Geometry; index: number; nx: number; ny: number } | null,
      // vertex-edit state: per welded object, its original geometry + the
      // vertex indices that move together (coincident vertices across objects).
      weld: [] as { id: string; geometry: Geometry; indices: number[] }[],
      weldIds: new Set<string>(),
      // the specific handle that was pressed (for click-to-extend on endpoints)
      vPrimary: null as { id: string; index: number } | null,
    };
    const ROT_STEP = Math.PI / 12; // 15° snap
    // Right-press tracking: distinguishes a click (→ context menu) from an
    // orbit drag (→ OrbitControls). Screen-px deltas from pointerdown.
    const right = { down: false, sx: 0, sy: 0, moved: false };

    const ndc = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect();
      return new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
    };

    // The vertex we're drawing away from (last draft point, or the endpoint being
    // extended), used to lock the angle while Shift is held.
    const drawAnchor = (st: ReturnType<typeof useEditor.getState>): Point | null => {
      if (st.extend) {
        const o = st.scene.objects[st.extend.id]?.geometry;
        if (o && (o.kind === 'path' || o.kind === 'fence'))
          return st.extend.end === 'end' ? o.vertices[o.vertices.length - 1] : o.vertices[0];
      }
      if (
        (st.tool.kind === 'draw-polygon' || st.tool.kind === 'draw-line' || st.tool.kind === 'draw-boundary') &&
        st.draft && st.draft.length
      )
        return st.draft[st.draft.length - 1];
      return null;
    };

    const groundModel = (e: PointerEvent | MouseEvent, exclude?: ReadonlySet<string>): Point | null => {
      raycaster.setFromCamera(ndc(e), camera);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(GROUND, hit)) return null;
      let raw = worldToModel(hit.x, hit.z);
      const st = useEditor.getState();
      // Shift locks the new segment to a 45° increment from the previous point.
      if (e.shiftKey) {
        const anchor = drawAnchor(st);
        if (anchor) raw = constrainToAngle(anchor, raw);
      }
      return snapPoint(st.scene, raw, { excludeIds: exclude }).point;
    };

    // Hit priority: a vertex handle first (most specific), then the rotate ring,
    // then the top-most object. Lets vertex editing take precedence over move.
    type Hit =
      | { kind: 'vertex'; id: string; index: number }
      | { kind: 'edge'; id: string; index: number }
      | { kind: 'rotate' }
      | { kind: 'object'; id: string };
    const pickHit = (e: PointerEvent | MouseEvent): Hit | null => {
      raycaster.setFromCamera(ndc(e), camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o) {
          if (o.userData?.vertexHandle)
            return { kind: 'vertex', id: o.userData.objectId as string, index: o.userData.vertexIndex as number };
          if (o.userData?.edgeHandle)
            return { kind: 'edge', id: o.userData.objectId as string, index: o.userData.edgeIndex as number };
          if (o.userData?.rotateHandle) return { kind: 'rotate' };
          if (o.userData?.objectId) return { kind: 'object', id: o.userData.objectId as string };
          o = o.parent;
        }
      }
      return null;
    };

    // Transform origins exclude locked objects (object- or layer-locked) so a
    // drag/rotate leaves them put.
    const selectionOrigins = (): GeomUpdate[] => {
      const sc = useEditor.getState().scene;
      return sc.selection
        .filter((id) => isEditable(sc, id))
        .map((id) => ({ id, geometry: sc.objects[id].geometry }));
    };

    const onDown = (e: PointerEvent) => {
      if (e.button === 2) {
        right.down = true;
        right.sx = e.clientX;
        right.sy = e.clientY;
        right.moved = false;
      }
      if (e.button !== 0) return; // left only; right/middle drive OrbitControls
      const s = useEditor.getState();
      if (s.contextMenu) s.setContextMenu(null); // any left click dismisses the menu
      const m = groundModel(e);
      if (!m) return;

      // Continuing an existing polyline from an endpoint (Task 8): each click
      // appends to that same object until it finishes.
      if (s.extend) {
        s.extendAddPoint(m);
        return;
      }
      if (
        s.tool.kind === 'draw-polygon' ||
        s.tool.kind === 'draw-rect' ||
        s.tool.kind === 'draw-line' ||
        s.tool.kind === 'draw-boundary'
      ) {
        s.draftAddPoint(m);
        return;
      }
      if (s.tool.kind === 'place-point') {
        s.placePoint(m);
        return;
      }
      if (s.tool.kind === 'drop') {
        s.dropObject(m);
        return;
      }
      if (s.tool.kind !== 'select') return; // 'pan' etc. → OrbitControls only

      const hit = pickHit(e);
      if (hit?.kind === 'vertex') {
        const obj = s.scene.objects[hit.id];
        if (!isEditable(s.scene, hit.id)) return; // locked object/layer → not vertex-editable
        // Ctrl/Cmd + drag on a point → rotate the selection about its centroid.
        if ((e.ctrlKey || e.metaKey) && s.scene.selection.length) {
          const origins = selectionOrigins();
          drag.mode = 'rotate';
          drag.origins = origins;
          drag.center = centroidOf(origins.map((o) => o.geometry));
          drag.startAngle = Math.atan2(m.y - drag.center.y, m.x - drag.center.x);
          el.setPointerCapture(e.pointerId);
          return;
        }
        const at = obj && obj.geometry.kind !== 'point' ? geometryVertices(obj.geometry)[hit.index] : null;
        if (obj && at) {
          // Move every vertex coincident with this one, across all objects.
          const groups = groupByObject(coincidentVertices(s.scene, at));
          drag.mode = 'vertex';
          drag.weld = [...groups.entries()].map(([id, indices]) => ({
            id,
            geometry: s.scene.objects[id].geometry,
            indices,
          }));
          drag.weldIds = new Set(groups.keys());
          drag.vPrimary = { id: hit.id, index: hit.index };
          el.setPointerCapture(e.pointerId);
        }
        return;
      }
      if (hit?.kind === 'edge') {
        if (!isEditable(s.scene, hit.id)) return; // locked → not resizable
        const geom = s.scene.objects[hit.id]?.geometry;
        const e0 = geom ? polygonEdge(geom, hit.index) : null;
        if (geom && e0) {
          drag.mode = 'edge';
          drag.start = m;
          drag.edge = { id: hit.id, geometry: geom, index: hit.index, nx: e0.nx, ny: e0.ny };
          el.setPointerCapture(e.pointerId);
        }
        return;
      }
      if (hit?.kind === 'rotate' && s.scene.selection.length) {
        const origins = selectionOrigins();
        drag.mode = 'rotate';
        drag.origins = origins;
        drag.center = centroidOf(origins.map((o) => o.geometry));
        drag.startAngle = Math.atan2(m.y - drag.center.y, m.x - drag.center.x);
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (hit?.kind === 'object') {
        const mod = e.ctrlKey || e.metaKey;
        const targets = idsForHit(hit.id, s.scene);
        if (mod) {
          // Toggle the hit (whole group if grouped) in/out of the selection;
          // no drag — Ctrl-click is a pure selection edit.
          const cur = new Set(s.scene.selection);
          const allIn = targets.every((id) => cur.has(id));
          if (allIn) targets.forEach((id) => cur.delete(id));
          else targets.forEach((id) => cur.add(id));
          s.select([...cur]);
          return;
        }
        // Plain click: keep an existing multi-selection if the hit is already
        // part of it (so we can drag the whole set), else select the target.
        if (!s.scene.selection.includes(hit.id)) s.select(targets);
        // Alt-drag duplicates: clone the selection in place, then drag the copies.
        if (e.altKey) s.duplicateSelection(0);
        drag.mode = 'move';
        drag.start = m;
        drag.origins = selectionOrigins();
        el.setPointerCapture(e.pointerId);
        return;
      }
      // Empty ground → start a box (marquee) selection (Ctrl/Cmd adds to selection).
      drag.mode = 'marquee';
      drag.start = m;
      drag.marqueeAdditive = e.ctrlKey || e.metaKey;
      el.setPointerCapture(e.pointerId);
    };

    const rotatedFinals = (deltaRaw: number, shift: boolean): { updates: GeomUpdate[]; delta: number } => {
      const delta = shift ? deltaRaw : Math.round(deltaRaw / ROT_STEP) * ROT_STEP;
      const updates = drag.origins.map((o) => ({
        id: o.id,
        geometry: rotateGeometry(o.geometry as Geometry, drag.center.x, drag.center.y, delta),
      }));
      return { updates, delta };
    };

    const MIN_DIM_MM = 250; // a side can't be resized below 25 cm
    const BOUNDARY_STICKY_MM = 700; // property line grabs the dragged edge from further away
    // Resize the dragged edge: move it along its normal by the cursor's
    // perpendicular travel, sticky-snapped to grid + neighbours (not itself) and
    // — extra sticky — flush to a parallel property-boundary line; clamped so the
    // opposite (anchored) side keeps a minimum gap.
    const computeEdge = (m: Point): { geometry: Geometry; snapped: Point } | null => {
      const ed = drag.edge;
      if (!ed || ed.geometry.kind !== 'polygon') return null;
      const sc = useEditor.getState().scene;
      const ring = ed.geometry.ring;
      const n = ring.length;
      const a = ring[ed.index], b = ring[(ed.index + 1) % n];
      const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
      const dPerp = (m.x - drag.start.x) * ed.nx + (m.y - drag.start.y) * ed.ny;
      const desired = { x: mm(midX + ed.nx * dPerp), y: mm(midY + ed.ny * dPerp) } as Point;
      const snapped = snapPoint(sc, desired, { excludeIds: new Set([ed.id]) }).point;
      let dn = (snapped.x - midX) * ed.nx + (snapped.y - midY) * ed.ny;
      // Extra-sticky to the property boundary: align the dragged edge flush onto
      // a (near-)parallel boundary segment when within BOUNDARY_STICKY_MM.
      const bring = sc.site.boundary.ring;
      let bestAlign: number | null = null;
      for (let i = 0; i < bring.length; i++) {
        const q1 = bring[i], q2 = bring[(i + 1) % bring.length];
        const el2 = Math.hypot(q2.x - q1.x, q2.y - q1.y) || 1;
        // parallel to the dragged edge ⇔ boundary direction ⟂ edge normal
        if (Math.abs(((q2.x - q1.x) / el2) * ed.nx + ((q2.y - q1.y) / el2) * ed.ny) > 0.09) continue;
        const dnAlign = (q1.x - midX) * ed.nx + (q1.y - midY) * ed.ny;
        if (Math.abs(dnAlign - dPerp) <= BOUNDARY_STICKY_MM &&
            (bestAlign === null || Math.abs(dnAlign - dPerp) < Math.abs(bestAlign - dPerp))) {
          bestAlign = dnAlign;
        }
      }
      if (bestAlign !== null) dn = bestAlign;
      const oi = (ed.index + 2) % n; // opposite (anchored) edge
      const oa = ring[oi], ob = ring[(oi + 1) % n];
      const oppMidX = (oa.x + ob.x) / 2, oppMidY = (oa.y + ob.y) / 2;
      const origDim = Math.abs((midX - oppMidX) * ed.nx + (midY - oppMidY) * ed.ny);
      if (origDim + dn < MIN_DIM_MM) dn = MIN_DIM_MM - origDim;
      const finalSnapped = { x: mm(midX + ed.nx * dn), y: mm(midY + ed.ny * dn) } as Point;
      return { geometry: moveEdge(ed.geometry, ed.index, dn), snapped: finalSnapped };
    };

    const onMove = (e: PointerEvent) => {
      if (right.down && !right.moved) {
        if (Math.hypot(e.clientX - right.sx, e.clientY - right.sy) > RIGHT_DRAG_PX)
          right.moved = true;
      }
      const s = useEditor.getState();
      if (drag.mode === 'vertex' && drag.weld.length) {
        // Snap to everything EXCEPT the welded objects, so the dragged vertex
        // never snaps to itself but can still latch onto other geometry.
        const vm = groundModel(e, drag.weldIds);
        if (!vm) return;
        s.setHoverSnap(vm);
        s.transientSetGeometry(
          drag.weld.map((w) => ({ id: w.id, geometry: setVertices(w.geometry, w.indices, vm) })),
        );
        return;
      }
      if (drag.mode === 'edge' && drag.edge) {
        const raw = groundModel(e, new Set([drag.edge.id]));
        if (!raw) return;
        const res = computeEdge(raw);
        if (res) {
          s.setHoverSnap(res.snapped);
          s.transientSetGeometry([{ id: drag.edge.id, geometry: res.geometry }]);
        }
        return;
      }
      const m = groundModel(e);
      if (!m) return;
      s.setHoverSnap(m);
      if (drag.mode === 'marquee') {
        s.setMarquee({ x0: drag.start.x, y0: drag.start.y, x1: m.x, y1: m.y });
        return;
      }
      if (drag.mode === 'move' && drag.origins.length) {
        const dx = m.x - drag.start.x;
        const dy = m.y - drag.start.y;
        s.transientSetGeometry(
          drag.origins.map((o) => ({ id: o.id, geometry: translateGeometry(o.geometry, dx, dy) })),
        );
      } else if (drag.mode === 'rotate' && drag.origins.length) {
        const cur = Math.atan2(m.y - drag.center.y, m.x - drag.center.x);
        s.transientSetGeometry(rotatedFinals(cur - drag.startAngle, e.shiftKey).updates);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (drag.mode === 'none') return;
      const s = useEditor.getState();
      if (drag.mode === 'marquee') {
        const mq = s.marquee;
        if (mq) {
          const r = {
            minX: Math.min(mq.x0, mq.x1), maxX: Math.max(mq.x0, mq.x1),
            minY: Math.min(mq.y0, mq.y1), maxY: Math.max(mq.y0, mq.y1),
          };
          const ids = pickInRect(s.scene, r);
          if (drag.marqueeAdditive) {
            const cur = new Set(s.scene.selection);
            ids.forEach((id) => cur.add(id));
            s.select([...cur]);
          } else {
            s.select(ids);
          }
        } else if (!drag.marqueeAdditive) {
          s.select([]); // plain click on empty ground → deselect
        }
        s.setMarquee(null);
        drag.mode = 'none';
        return;
      }
      if (drag.mode === 'vertex' && drag.weld.length) {
        const vm = groundModel(e, drag.weldIds);
        const originals = drag.weld.map((w) => ({ id: w.id, geometry: w.geometry }));
        if (vm) {
          const finals = drag.weld.map((w) => ({
            id: w.id,
            geometry: setVertices(w.geometry, w.indices, vm),
          }));
          if (JSON.stringify(finals) !== JSON.stringify(originals)) {
            s.commitGeometry(originals, finals, 'Edit vertex');
          } else {
            s.transientSetGeometry(originals); // no movement → a click
            // Click (no drag) on an OPEN polyline endpoint → continue drawing it.
            const pr = drag.vPrimary;
            const obj = pr ? s.scene.objects[pr.id] : null;
            if (pr && obj && (obj.geometry.kind === 'path' || obj.geometry.kind === 'fence')) {
              const n = obj.geometry.vertices.length;
              if (pr.index === 0) s.beginExtend(pr.id, 'start');
              else if (pr.index === n - 1) s.beginExtend(pr.id, 'end');
            }
          }
        } else {
          s.transientSetGeometry(originals);
        }
        drag.mode = 'none';
        drag.weld = [];
        drag.weldIds = new Set();
        drag.vPrimary = null;
        return;
      }
      if (drag.mode === 'edge' && drag.edge) {
        const ed = drag.edge;
        const raw = groundModel(e, new Set([ed.id]));
        const original = [{ id: ed.id, geometry: ed.geometry }];
        const res = raw ? computeEdge(raw) : null;
        if (res && JSON.stringify(res.geometry) !== JSON.stringify(ed.geometry)) {
          s.commitGeometry(original, [{ id: ed.id, geometry: res.geometry }], 'Kante anpassen');
        } else {
          s.transientSetGeometry(original);
        }
        drag.mode = 'none';
        drag.edge = null;
        return;
      }
      const m = groundModel(e);
      if (m && drag.origins.length) {
        if (drag.mode === 'move') {
          const dx = m.x - drag.start.x;
          const dy = m.y - drag.start.y;
          if (dx !== 0 || dy !== 0) {
            s.commitGeometry(
              drag.origins,
              drag.origins.map((o) => ({ id: o.id, geometry: translateGeometry(o.geometry, dx, dy) })),
              'Move',
            );
          }
        } else if (drag.mode === 'rotate') {
          const cur = Math.atan2(m.y - drag.center.y, m.x - drag.center.x);
          const { updates, delta } = rotatedFinals(cur - drag.startAngle, e.shiftKey);
          if (delta !== 0) s.commitGeometry(drag.origins, updates, 'Rotate');
        }
      }
      drag.mode = 'none';
      drag.origins = [];
    };

    const INSERT_TOL_MM = 400; // how near an edge a double-click inserts a point
    const onDbl = (e: MouseEvent) => {
      const s = useEditor.getState();
      if (s.extend) {
        s.endExtend();
        return;
      }
      if (
        s.tool.kind === 'draw-polygon' ||
        s.tool.kind === 'draw-rect' ||
        s.tool.kind === 'draw-line' ||
        s.tool.kind === 'draw-boundary'
      ) {
        s.draftFinish();
        return;
      }
      if (s.tool.kind !== 'select') return;
      // Double-click a vertex handle → delete it; double-click the selected
      // object's edge → insert a new control point there (CAD-style, Task 11).
      const hit = pickHit(e);
      if (hit?.kind === 'vertex') {
        s.editVertexDelete(hit.id, hit.index);
        return;
      }
      const sel = s.scene.selection;
      if (sel.length !== 1) return;
      const obj = s.scene.objects[sel[0]];
      if (!obj || obj.geometry.kind === 'point') return;
      const m = groundModel(e, new Set([obj.id]));
      if (!m) return;
      const seg = closestSegment(obj.geometry, m);
      if (seg && seg.dist <= INSERT_TOL_MM) s.editVertexInsert(obj.id, seg.index, seg.point);
    };

    // Right-click: always suppress the browser menu. A right-DRAG orbits (handled
    // by OrbitControls) and shows nothing. A right-CLICK finishes an active
    // drawing, otherwise opens the editor context menu over the selection.
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      const wasOrbit = right.moved;
      right.down = false;
      right.moved = false;
      if (wasOrbit) return;

      const s = useEditor.getState();
      if (s.extend) {
        s.endExtend();
        return;
      }
      if (s.draft) {
        s.draftFinish();
        return;
      }
      // Select what's under the cursor (group-aware) if it isn't already, so the
      // menu acts on a sensible target.
      const hit = pickHit(e as unknown as PointerEvent);
      if (hit?.kind === 'object' && !s.scene.selection.includes(hit.id)) {
        s.select(idsForHit(hit.id, s.scene));
      }
      if (useEditor.getState().scene.selection.length === 0) {
        s.setContextMenu(null);
        return;
      }
      s.setContextMenu({ x: e.clientX, y: e.clientY });
    };

    const onKey = (e: KeyboardEvent) => {
      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? s.redo() : s.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        e.shiftKey ? s.ungroupSelection() : s.groupSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        s.selectAll();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && s.scene.selection.length) {
        e.preventDefault();
        s.duplicateSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c' && s.scene.selection.length) {
        e.preventDefault();
        s.copySelection();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        s.pasteClipboard();
        return;
      }
      // Rotate the placement ghost while placing a footprint/point (Task 12).
      if ((s.tool.kind === 'drop' || s.tool.kind === 'place-point') && (e.key === '[' || e.key === ']')) {
        e.preventDefault();
        s.rotateGhost(e.key === ']' ? 15 : -15);
        return;
      }
      if (e.key === 'Escape') {
        if (s.contextMenu) s.setContextMenu(null);
        else if (s.extend) s.endExtend();
        else if (s.draft) s.draftCancel();
        else s.select([]);
      }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.scene.selection.length) {
        e.preventDefault();
        s.deleteSelection();
      } else if (e.key === 'v' || e.key === 'V') s.setTool({ kind: 'select' });
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('dblclick', onDbl);
    el.addEventListener('contextmenu', onContext);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('dblclick', onDbl);
      el.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKey);
    };
  }, [gl, camera, scene, raycaster]);

  return null;
}
