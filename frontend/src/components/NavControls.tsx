'use client';

import * as THREE from 'three';
import { useEditor } from '@/editor/store';
import { geometryVertices } from '@/editor/factory';
import { worldX, worldZ } from '@/editor/render3d/coords';
import { useT } from '@/i18n';
import type { Point } from '@/editor/scene';

// On-screen camera controls (DOM overlay over the canvas). Drives the active
// drei OrbitControls instance imperatively via the ref parked in the store, so
// it works for both the perspective (3D) and orthographic (2D) cameras and on
// hardware without a middle mouse button.

type Ortho = THREE.OrthographicCamera;
type Persp = THREE.PerspectiveCamera;

function controls() {
  return useEditor.getState()._controls as
    | { object: Persp | Ortho; target: THREE.Vector3; update: () => void }
    | null;
}

function zoomBy(factor: number) {
  const c = controls();
  if (!c) return;
  const cam = c.object;
  if ((cam as Ortho).isOrthographicCamera) {
    const o = cam as Ortho;
    o.zoom = Math.max(1, o.zoom * factor);
    o.updateProjectionMatrix();
  } else {
    const p = cam as Persp;
    const dir = new THREE.Vector3().subVectors(p.position, c.target).multiplyScalar(1 / factor);
    p.position.copy(c.target).add(dir);
  }
  c.update();
}

// Frame a set of world points (centre + fit) on the active camera.
function frame(pts: { x: number; z: number }[]) {
  const c = controls();
  if (!c || pts.length === 0) return;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x; if (p.z < minZ) minZ = p.z;
    if (p.x > maxX) maxX = p.x; if (p.z > maxZ) maxZ = p.z;
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const radius = Math.max(1, Math.hypot(maxX - minX, maxZ - minZ) / 2);
  const cam = c.object;
  c.target.set(cx, 0, cz);
  if ((cam as Ortho).isOrthographicCamera) {
    const o = cam as Ortho;
    o.position.set(cx, 80, cz);
    const pxW = o.right - o.left; // drei ortho frustum is in pixels → zoom = px/unit
    o.zoom = Math.max(1, (pxW * 0.85) / (2 * radius));
    o.updateProjectionMatrix();
  } else {
    const p = cam as Persp;
    const dir = new THREE.Vector3().subVectors(p.position, c.target).normalize();
    const dist = (radius / Math.tan((p.fov * Math.PI) / 360)) * 1.25;
    p.position.copy(c.target).add(dir.multiplyScalar(dist));
  }
  c.update();
}

function worldPoints(geoms: Point[][]): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (const verts of geoms) for (const p of verts) out.push({ x: worldX(p), z: worldZ(p) });
  return out;
}

export function NavControls() {
  const t = useT();
  const view2d = useEditor((s) => s.view2d);
  const setView2d = useEditor((s) => s.setView2d);

  const fitSite = () => {
    const ring = useEditor.getState().scene.site.boundary.ring;
    frame(worldPoints([ring]));
  };
  const fitSelection = () => {
    const s = useEditor.getState().scene;
    const geoms = s.selection
      .map((id) => s.objects[id])
      .filter(Boolean)
      .map((o) => geometryVertices(o!.geometry));
    if (geoms.length === 0) return fitSite();
    frame(worldPoints(geoms));
  };

  return (
    <div
      style={{
        position: 'absolute',
        right: 12,
        bottom: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        zIndex: 5,
      }}
    >
      <Btn label={t('nav.toggleView')} onClick={() => setView2d(!view2d)} active={view2d}>
        {view2d ? '🗺️' : '🧊'}
      </Btn>
      <Btn label={t('nav.zoomIn')} onClick={() => zoomBy(1.2)}>＋</Btn>
      <Btn label={t('nav.zoomOut')} onClick={() => zoomBy(1 / 1.2)}>－</Btn>
      <Btn label={t('nav.zoomToSelection')} onClick={fitSelection}>⊙</Btn>
      <Btn label={t('nav.fitSite')} onClick={fitSite}>⊡</Btn>
    </div>
  );
}

function Btn({
  children,
  label,
  onClick,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      style={{
        width: 36,
        height: 36,
        display: 'grid',
        placeItems: 'center',
        fontSize: 16,
        borderRadius: 8,
        background: active ? 'var(--accent)' : 'var(--panel)',
        color: active ? '#0f1411' : 'var(--text)',
        border: '1px solid var(--line)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}
