'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useEditor } from '../store';
import { metaFor } from '../catalog';
import { worldX, worldZ, segments } from './coords';
import { placementAt } from '../edit/surfaceProbe';
import type { Point } from '../scene';

const INVALID_COLOR = '#e0584a';

// Translucent 3D preview that follows the cursor while placing — the
// drag-and-drop feel. Tinted GREEN when the spot is valid, RED with a reason
// when the surface beneath rejects the object (Task 12). Geometry is rebuilt as
// the cursor/draft change; we dispose the extruded polygon + materials.
export function Ghost() {
  const tool = useEditor((s) => s.tool);
  const hover = useEditor((s) => s.hoverSnap);
  const draft = useEditor((s) => s.draft);
  const scene = useEditor((s) => s.scene);
  const ghostDeg = useEditor((s) => s.ghostDeg);

  const meta = tool.objectType ? metaFor(tool.objectType) : null;
  const baseColor = meta?.color ?? '#9fe6b4';

  // Footprint/point placement is validated against the surface under the cursor;
  // free-draw tools (surfaces, paths) aren't gated by a single point.
  const placement =
    hover && tool.objectType && (tool.kind === 'drop' || tool.kind === 'place-point')
      ? placementAt(scene, tool.objectType, hover)
      : { allowed: true as const };
  const valid = placement.allowed;

  const validMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: baseColor, transparent: true, opacity: 0.45, depthWrite: false, roughness: 1 }),
    [baseColor],
  );
  const invalidMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: INVALID_COLOR, transparent: true, opacity: 0.5, depthWrite: false, roughness: 1 }),
    [],
  );
  useEffect(() => () => { validMat.dispose(); invalidMat.dispose(); }, [validMat, invalidMat]);
  const material = valid ? validMat : invalidMat;
  const yaw = (-ghostDeg * Math.PI) / 180;

  const ring = useMemo<Point[]>(
    () => (hover ? [...(draft ?? []), hover] : []),
    [draft, hover],
  );
  // Rectangle preview: first corner (draft[0]) + current hover → axis-aligned box.
  const rectRing = useMemo<Point[] | null>(() => {
    if (tool.kind !== 'draw-rect' || !draft || draft.length < 1 || !hover) return null;
    const a = draft[0];
    const x0 = Math.min(a.x, hover.x), y0 = Math.min(a.y, hover.y);
    const x1 = Math.max(a.x, hover.x), y1 = Math.max(a.y, hover.y);
    return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] as Point[];
  }, [tool.kind, draft, hover]);
  const polyGeo = useMemo(() => {
    if (tool.kind === 'draw-polygon' && ring.length >= 3) return extrudeRing(ring, meta?.height ?? 0.1);
    if (rectRing) return extrudeRing(rectRing, meta?.height ?? 0.1);
    return null;
  }, [tool.kind, ring, rectRing, meta?.height]);
  useEffect(() => () => polyGeo?.dispose(), [polyGeo]);

  if (!hover || !meta) return null;
  const hx = worldX(hover);
  const hz = worldZ(hover);
  const h = meta.height ?? 0.1;

  let body: React.ReactElement | null = null;
  if (tool.kind === 'place-point') {
    body = (
      <mesh position={[hx, 0.45, hz]} material={material}>
        <cylinderGeometry args={[0.07, 0.07, 0.9, 10]} />
      </mesh>
    );
  } else if (tool.kind === 'drop') {
    const w = (meta.footprintWMm ?? 3000) / 1000;
    const d = (meta.footprintDMm ?? 3000) / 1000;
    body = (
      <mesh position={[hx, h / 2, hz]} rotation={[0, yaw, 0]} material={material}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
    );
  } else if (tool.kind === 'draw-polygon' || tool.kind === 'draw-rect') {
    body = polyGeo ? <mesh geometry={polyGeo} material={material} /> : <Dot at={[hx, 0.08, hz]} material={material} />;
  } else if (tool.kind === 'draw-line') {
    if (ring.length < 2) {
      body = <Dot at={[hx, 0.08, hz]} material={material} />;
    } else {
      const w = meta.geometryKind === 'path' ? (meta.widthMm ?? 800) / 1000 : 0.1;
      const lh = meta.geometryKind === 'path' ? h : meta.height;
      body = (
        <group>
          {segments(ring).map((s, i) => (
            <mesh key={i} position={[s.mx, lh / 2, s.mz]} rotation={[0, s.angle, 0]} material={material}>
              <boxGeometry args={[s.len, lh, w]} />
            </mesh>
          ))}
        </group>
      );
    }
  }

  if (!body) return null;
  return (
    <>
      {body}
      {!valid && placement.reason && (
        <Html position={[hx, h + 0.6, hz]} center distanceFactor={20} style={{ pointerEvents: 'none' }}>
          <div style={reasonStyle}>⛔ {placement.reason}</div>
        </Html>
      )}
    </>
  );
}

const reasonStyle: React.CSSProperties = {
  background: 'rgba(40,14,12,0.92)',
  color: '#ffd9d2',
  border: `1px solid ${INVALID_COLOR}`,
  borderRadius: 6,
  padding: '3px 8px',
  fontSize: 12,
  whiteSpace: 'nowrap',
};

function Dot({ at, material }: { at: [number, number, number]; material: THREE.Material }) {
  return (
    <mesh position={at} material={material}>
      <sphereGeometry args={[0.12, 12, 12]} />
    </mesh>
  );
}

function extrudeRing(ring: Point[], depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  ring.forEach((p, i) => {
    const x = worldX(p);
    const y = -worldZ(p);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}
