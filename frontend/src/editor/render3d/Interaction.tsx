'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditor, type GeomUpdate } from '../store';
import { worldToModel } from './coords';
import { snap, GRID_STEP_MM } from '@/geometry/snap';
import { translateGeometry, rotateGeometry, centroidOf } from '../factory';
import type { Geometry, Point } from '../scene';

const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const VERTEX_SNAP_MM = 300;

// All editor pointer/keyboard input, via manual raycasting so clicks land on
// the ground plane even when they pass over existing meshes (needed to draw a
// terrace overlapping the lawn, etc.). Left button is the editor's; OrbitControls
// uses right (rotate) and middle (pan).
export function Interaction() {
  const { gl, camera, scene, raycaster } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    const drag = {
      mode: 'none' as 'none' | 'move' | 'rotate',
      start: { x: 0, y: 0 } as Point,
      center: { x: 0, y: 0 } as Point,
      startAngle: 0,
      origins: [] as GeomUpdate[],
    };
    const ROT_STEP = Math.PI / 12; // 15° snap

    const ndc = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect();
      return new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
    };

    const groundModel = (e: PointerEvent | MouseEvent): Point | null => {
      raycaster.setFromCamera(ndc(e), camera);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(GROUND, hit)) return null;
      const raw = worldToModel(hit.x, hit.z);
      return snap(raw, useEditor.getState().scene, GRID_STEP_MM, VERTEX_SNAP_MM).point;
    };

    // Returns the rotate handle (if hit first) or the top-most object id.
    const pickHit = (e: PointerEvent): { kind: 'rotate' } | { kind: 'object'; id: string } | null => {
      raycaster.setFromCamera(ndc(e), camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o) {
          if (o.userData?.rotateHandle) return { kind: 'rotate' };
          if (o.userData?.objectId) return { kind: 'object', id: o.userData.objectId as string };
          o = o.parent;
        }
      }
      return null;
    };

    const selectionOrigins = (): GeomUpdate[] =>
      useEditor.getState().scene.selection
        .map((oid) => useEditor.getState().scene.objects[oid])
        .filter((o) => !!o)
        .map((o) => ({ id: o!.id, geometry: o!.geometry }));

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return; // left only; right/middle drive OrbitControls
      const s = useEditor.getState();
      const m = groundModel(e);
      if (!m) return;

      if (s.tool.kind === 'draw-polygon' || s.tool.kind === 'draw-line') {
        s.draftAddPoint(m);
        return;
      }
      if (s.tool.kind === 'place-point') {
        s.placePoint(m);
        return;
      }
      if (s.tool.kind !== 'select') return; // 'pan' etc. → OrbitControls only

      const hit = pickHit(e);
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
        if (!s.scene.selection.includes(hit.id)) s.select([hit.id]);
        drag.mode = 'move';
        drag.start = m;
        drag.origins = selectionOrigins();
        el.setPointerCapture(e.pointerId);
        return;
      }
      s.select([]);
    };

    const rotatedFinals = (deltaRaw: number, shift: boolean): { updates: GeomUpdate[]; delta: number } => {
      const delta = shift ? deltaRaw : Math.round(deltaRaw / ROT_STEP) * ROT_STEP;
      const updates = drag.origins.map((o) => ({
        id: o.id,
        geometry: rotateGeometry(o.geometry as Geometry, drag.center.x, drag.center.y, delta),
      }));
      return { updates, delta };
    };

    const onMove = (e: PointerEvent) => {
      const s = useEditor.getState();
      const m = groundModel(e);
      if (!m) return;
      s.setHoverSnap(m);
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

    const onDbl = () => {
      const s = useEditor.getState();
      if (s.tool.kind === 'draw-polygon' || s.tool.kind === 'draw-line') s.draftFinish();
    };

    const onKey = (e: KeyboardEvent) => {
      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? s.redo() : s.undo();
        return;
      }
      if (e.key === 'Escape') s.draft ? s.draftCancel() : s.select([]);
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.scene.selection.length) {
        e.preventDefault();
        s.deleteSelection();
      } else if (e.key === 'v' || e.key === 'V') s.setTool({ kind: 'select' });
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('dblclick', onDbl);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('dblclick', onDbl);
      window.removeEventListener('keydown', onKey);
    };
  }, [gl, camera, scene, raycaster]);

  return null;
}
