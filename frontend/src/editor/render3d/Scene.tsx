'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { OrbitControls, Grid, Sky, Line, Html, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useEditor } from '../store';
import { GardenMesh } from './objects';
import { Ghost } from './Ghost';
import { VertexHandles } from './VertexHandles';
import { Interaction } from './Interaction';
import { worldX, worldZ, ringCentroidWorld } from './coords';
import { mat } from './materials';
import { centroidOf, geometryVertices, isRectPolygon } from '../factory';
import { metaFor } from '../catalog';
import { fmtArea, fmtLength, edgeLengthsMm } from '@/geometry/measure';
import type { GardenObject, Mm, Point } from '../scene';

export function Scene() {
  const scene = useEditor((s) => s.scene);
  const draft = useEditor((s) => s.draft);
  const hover = useEditor((s) => s.hoverSnap);
  const tool = useEditor((s) => s.tool);
  const extend = useEditor((s) => s.extend);
  const marquee = useEditor((s) => s.marquee);
  const view2d = useEditor((s) => s.view2d);
  const sunHour = useEditor((s) => s.sunHour);
  const setControls = useEditor((s) => s.setControls);
  const { size } = useThree();

  // Sun arc: east (morning) → overhead (noon) → west (evening). Drives both the
  // Sky and the shadow-casting directional light, so the slider is a sun study.
  const sun = useMemo<[number, number, number]>(() => {
    const t = Math.max(0, Math.min(1, (sunHour - 6) / 12)); // daylight 6h→18h
    const az = Math.PI * t;
    const elev = Math.sin(Math.PI * t) * (Math.PI / 2.3);
    const r = 60;
    const ce = Math.cos(elev);
    return [-Math.cos(az) * ce * r, Math.max(2, Math.sin(elev) * r), Math.sin(az) * ce * r * 0.4 + 20];
  }, [sunHour]);
  const sunElev = Math.sin(Math.PI * Math.max(0, Math.min(1, (sunHour - 6) / 12)));
  const sunIntensity = 0.25 + sunElev * 1.0;

  const selected = new Set(scene.selection);
  const ring = scene.site.boundary.ring;
  const center = useMemo(() => ringCentroidWorld(ring.length ? ring : [{ x: 0, y: 0 } as Point]), [ring]);

  // Orthographic zoom that fits the site (px-per-metre) for the 2D plan view.
  const orthoZoom = useMemo(() => {
    if (ring.length < 2) return 24;
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const p of ring) {
      const x = worldX(p), z = worldZ(p);
      if (x < minX) minX = x; if (z < minZ) minZ = z;
      if (x > maxX) maxX = x; if (z > maxZ) maxZ = z;
    }
    const w = Math.max(1, maxX - minX), d = Math.max(1, maxZ - minZ);
    return Math.max(4, Math.min((size.width * 0.85) / w, (size.height * 0.85) / d));
  }, [ring, size.width, size.height]);

  // Live rubber-band from the endpoint being extended to the cursor (Task 8).
  const extendObj = extend ? scene.objects[extend.id] : null;
  let extendPts: [number, number, number][] | null = null;
  if (
    extend && extendObj && hover &&
    (extendObj.geometry.kind === 'path' || extendObj.geometry.kind === 'fence')
  ) {
    const vs = extendObj.geometry.vertices;
    const ep = extend.end === 'end' ? vs[vs.length - 1] : vs[0];
    extendPts = [
      [worldX(ep), 0.06, worldZ(ep)],
      [worldX(hover), 0.06, worldZ(hover)],
    ];
  }

  const drawing = tool.kind === 'draw-polygon' || tool.kind === 'draw-line' || tool.kind === 'draw-boundary';
  const placing = drawing || tool.kind === 'place-point' || tool.kind === 'drop';
  const draftPts: [number, number, number][] = draft
    ? draft.map((p) => [worldX(p), 0.06, worldZ(p)] as [number, number, number])
    : [];
  if (drawing && hover && draftPts.length) draftPts.push([worldX(hover), 0.06, worldZ(hover)]);

  return (
    <>
      <Sky sunPosition={sun} turbidity={8} rayleigh={1.5} />
      <ambientLight intensity={0.3 + sunElev * 0.15} />
      <hemisphereLight args={['#bcd2e8', '#3a4a2c', 0.35]} />
      <directionalLight
        position={sun}
        intensity={sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
      />

      {/* ground + grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow material={mat('ground')}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[200, 200]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#41502f"
        sectionSize={5}
        sectionThickness={1.1}
        sectionColor="#33402a"
        fadeDistance={70}
        fadeStrength={1.5}
        infiniteGrid
      />

      {/* site boundary */}
      {scene.site.boundary.ring.length > 1 && (
        <Line
          points={[...scene.site.boundary.ring, scene.site.boundary.ring[0]].map(
            (p) => [worldX(p), 0.02, worldZ(p)] as [number, number, number],
          )}
          color="#7c8b6a"
          lineWidth={1.5}
          dashed
          dashSize={0.4}
          gapSize={0.25}
        />
      )}

      {/* objects (hidden layers are not rendered → also not raycast/clickable) */}
      {scene.order.map((id) => {
        const obj = scene.objects[id];
        if (!obj) return null;
        const layer = scene.layers[obj.layerId];
        if (layer && !layer.visible) return null;
        return <GardenMesh key={id} obj={obj} selected={selected.has(id)} />;
      })}

      {/* dimension labels for selection */}
      {scene.selection.map((id) => scene.objects[id]).filter(Boolean).map((o) => (
        <DimLabel key={o!.id} obj={o!} />
      ))}

      {/* per-side length labels for selected rectangle-like objects */}
      {scene.selection.map((id) => scene.objects[id]).filter(Boolean).map((o) =>
        isRectPolygon(o!.geometry) ? <SideLabels key={`s${o!.id}`} obj={o!} /> : null,
      )}

      {/* rotate gizmo: drag the ring to rotate the selection (15° snap, Shift = free) */}
      {tool.kind === 'select' && scene.selection.length > 0 && (
        <RotateGizmo
          objs={scene.selection.map((id) => scene.objects[id]).filter(Boolean) as GardenObject[]}
        />
      )}

      {/* per-vertex editing handles for a single selected polyline/polygon object */}
      {tool.kind === 'select' && scene.selection.length === 1 && scene.objects[scene.selection[0]]
        && !scene.objects[scene.selection[0]].locked
        && !scene.layers[scene.objects[scene.selection[0]].layerId]?.locked
        && scene.objects[scene.selection[0]].geometry.kind !== 'point' && (
          <VertexHandles obj={scene.objects[scene.selection[0]]} />
        )}

      {/* box-select marquee */}
      {marquee && (
        <Line
          points={[
            [marquee.x0 / 1000, 0.05, marquee.y0 / 1000],
            [marquee.x1 / 1000, 0.05, marquee.y0 / 1000],
            [marquee.x1 / 1000, 0.05, marquee.y1 / 1000],
            [marquee.x0 / 1000, 0.05, marquee.y1 / 1000],
            [marquee.x0 / 1000, 0.05, marquee.y0 / 1000],
          ]}
          color="#6cf09a"
          lineWidth={1.5}
          dashed
          dashSize={0.3}
          gapSize={0.2}
        />
      )}

      {/* draft preview */}
      {drawing && draftPts.length > 0 && (
        <>
          <Line points={draftPts.length > 1 ? draftPts : [...draftPts, draftPts[0]]} color="#6cf09a" lineWidth={3} />
          {draftPts.map((p, i) => (
            <mesh key={i} position={p}>
              <sphereGeometry args={[0.08, 12, 12]} />
              <meshBasicMaterial color="#6cf09a" />
            </mesh>
          ))}
        </>
      )}

      {/* live segment lengths (+ angle on the active segment) while drawing */}
      {drawing && draft && draft.length > 0 && hover && <DraftDims pts={[...draft, hover]} />}

      {/* extend rubber-band + snap cursor */}
      {extendPts && (
        <>
          <Line points={extendPts} color="#6cf09a" lineWidth={3} dashed dashSize={0.3} gapSize={0.18} />
          {hover && <SnapCursor x={worldX(hover)} z={worldZ(hover)} />}
        </>
      )}

      {/* opaque ghost + square snap cursor while placing */}
      {placing && (
        <>
          <Ghost />
          {hover && <SnapCursor x={worldX(hover)} z={worldZ(hover)} />}
        </>
      )}

      {/* Perspective 3D vs. orthographic top-down ("2D plan"). OrbitControls
          binds to whichever is the default camera. */}
      <PerspectiveCamera makeDefault={!view2d} position={[14, 13, 18]} fov={45} near={0.1} far={2000} />
      <OrthographicCamera makeDefault={view2d} position={[center[0], 80, center[1]]} zoom={orthoZoom} near={0.1} far={2000} />

      <OrbitControls
        makeDefault
        ref={(c) => setControls(c as unknown as { object: unknown; target: unknown; update: () => void })}
        target={[center[0], 0, center[1]]}
        enableDamping
        dampingFactor={0.12}
        enableRotate={!view2d}
        minPolarAngle={view2d ? 0 : 0}
        maxPolarAngle={view2d ? 0 : Math.PI / 2.05}
        mouseButtons={{
          // Pan tool drives left-drag panning; otherwise left is the editor's.
          LEFT: tool.kind === 'pan' ? THREE.MOUSE.PAN : (undefined as unknown as THREE.MOUSE),
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE,
        }}
        touches={{
          ONE: view2d ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
      />
      <Interaction />
    </>
  );
}

// A square ("quadratic") cursor on the ground at the snapped point.
function SnapCursor({ x, z }: { x: number; z: number }) {
  const r = 0.18;
  return (
    <Line
      points={[
        [x - r, 0.07, z - r],
        [x + r, 0.07, z - r],
        [x + r, 0.07, z + r],
        [x - r, 0.07, z + r],
        [x - r, 0.07, z - r],
      ]}
      color="#6cf09a"
      lineWidth={2}
    />
  );
}

function RotateGizmo({ objs }: { objs: GardenObject[] }) {
  const c = centroidOf(objs.map((o) => o.geometry));
  let maxD = 0;
  for (const o of objs)
    for (const p of geometryVertices(o.geometry))
      maxD = Math.max(maxD, Math.hypot(p.x - c.x, p.y - c.y));
  const r = maxD / 1000 + 0.6; // metres
  return (
    <mesh
      position={[worldX(c), 0.06, worldZ(c)]}
      rotation={[-Math.PI / 2, 0, 0]}
      userData={{ rotateHandle: true }}
    >
      <torusGeometry args={[r, 0.09, 10, 80]} />
      <meshBasicMaterial color="#6cf09a" transparent opacity={0.8} />
    </mesh>
  );
}

// Length tags on each in-progress segment; the active (cursor) segment also
// shows its bearing in degrees, so freehand drawing can be precise.
function DraftDims({ pts }: { pts: Point[] }) {
  const tags: React.ReactElement[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const mid = { x: ((a.x + b.x) / 2) as Mm, y: ((a.y + b.y) / 2) as Mm };
    const active = i === pts.length - 1;
    let text = fmtLength(len as Mm);
    if (active) {
      const deg = ((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 360) % 360;
      text += ` · ${deg.toFixed(0)}°`;
    }
    tags.push(
      <Html key={i} position={[worldX(mid), 0.25, worldZ(mid)]} center distanceFactor={16} style={{ pointerEvents: 'none' }}>
        <div style={{ ...dimTagStyle, borderColor: active ? '#6cf09a' : '#2c3a30' }}>{text}</div>
      </Html>,
    );
  }
  return <>{tags}</>;
}

const dimTagStyle: React.CSSProperties = {
  background: 'rgba(15,20,17,0.9)',
  color: '#e6efe8',
  border: '1px solid #2c3a30',
  borderRadius: 6,
  padding: '1px 6px',
  fontSize: 11,
  fontFamily: 'ui-monospace, monospace',
  whiteSpace: 'nowrap',
};

// Small live length label on each side of a rectangle-like polygon (analogous to
// the central area label), placed at each edge midpoint.
function SideLabels({ obj }: { obj: GardenObject }) {
  const ring = (obj.geometry as { ring: Point[] }).ring;
  const lengths = edgeLengthsMm(ring);
  return (
    <>
      {ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const mx = (worldX(a) + worldX(b)) / 2;
        const mz = (worldZ(a) + worldZ(b)) / 2;
        return (
          <Html key={i} position={[mx, 0.22, mz]} center distanceFactor={16} occlude={false} style={{ pointerEvents: 'none' }}>
            <div
              style={{
                background: 'rgba(20,30,40,0.82)',
                color: '#dceaf5',
                border: '1px solid #345064',
                borderRadius: 5,
                padding: '1px 5px',
                fontSize: 11,
                fontFamily: 'ui-monospace, monospace',
                whiteSpace: 'nowrap',
              }}
            >
              {fmtLength(lengths[i] as Mm)}
            </div>
          </Html>
        );
      })}
    </>
  );
}

function DimLabel({ obj }: { obj: GardenObject }) {
  const g = obj.geometry;
  let pos: [number, number, number];
  let text: string;
  if (g.kind === 'polygon') {
    const [x, z] = ringCentroidWorld(g.ring);
    pos = [x, 0.4, z];
    text = fmtArea(obj.measure.areaMm2);
  } else if (g.kind === 'point') {
    pos = [worldX(g.at), 1.1, worldZ(g.at)];
    text = metaFor(obj.type).label;
  } else {
    const mid = g.vertices[Math.floor(g.vertices.length / 2)] ?? g.vertices[0];
    pos = [worldX(mid), 0.8, worldZ(mid)];
    text = fmtLength(obj.measure.lengthMm);
  }
  return (
    <Html position={pos} center distanceFactor={18} occlude={false} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          background: 'rgba(15,20,17,0.88)',
          color: '#e6efe8',
          border: '1px solid #2c3a30',
          borderRadius: 6,
          padding: '2px 7px',
          fontSize: 12,
          fontFamily: 'ui-monospace, monospace',
          whiteSpace: 'nowrap',
        }}
      >
        {text}
      </div>
    </Html>
  );
}
