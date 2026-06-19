'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls, Grid, Sky, Line, Html } from '@react-three/drei';
import { useEditor } from '../store';
import { GardenMesh } from './objects';
import { Ghost } from './Ghost';
import { VertexHandles } from './VertexHandles';
import { Interaction } from './Interaction';
import { worldX, worldZ, ringCentroidWorld } from './coords';
import { mat } from './materials';
import { centroidOf, geometryVertices } from '../factory';
import { fmtArea, fmtLength } from '@/geometry/measure';
import type { GardenObject, Point } from '../scene';

export function Scene() {
  const scene = useEditor((s) => s.scene);
  const draft = useEditor((s) => s.draft);
  const hover = useEditor((s) => s.hoverSnap);
  const tool = useEditor((s) => s.tool);
  const extend = useEditor((s) => s.extend);

  const selected = new Set(scene.selection);
  const center = useMemo(() => ringCentroidWorld(scene.site.boundary.ring.length ? scene.site.boundary.ring : [{ x: 0, y: 0 } as Point]), [scene.site.boundary.ring]);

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

  const drawing = tool.kind === 'draw-polygon' || tool.kind === 'draw-line';
  const placing = drawing || tool.kind === 'place-point' || tool.kind === 'drop';
  const draftPts: [number, number, number][] = draft
    ? draft.map((p) => [worldX(p), 0.06, worldZ(p)] as [number, number, number])
    : [];
  if (drawing && hover && draftPts.length) draftPts.push([worldX(hover), 0.06, worldZ(hover)]);

  return (
    <>
      <Sky sunPosition={[40, 28, 20]} turbidity={8} rayleigh={1.5} />
      <ambientLight intensity={0.42} />
      <hemisphereLight args={['#bcd2e8', '#3a4a2c', 0.35]} />
      <directionalLight
        position={[30, 40, 20]}
        intensity={1.05}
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

      {/* objects */}
      {scene.order.map((id) => {
        const obj = scene.objects[id];
        if (!obj) return null;
        return <GardenMesh key={id} obj={obj} selected={selected.has(id)} />;
      })}

      {/* dimension labels for selection */}
      {scene.selection.map((id) => scene.objects[id]).filter(Boolean).map((o) => (
        <DimLabel key={o!.id} obj={o!} />
      ))}

      {/* rotate gizmo: drag the ring to rotate the selection (15° snap, Shift = free) */}
      {tool.kind === 'select' && scene.selection.length > 0 && (
        <RotateGizmo
          objs={scene.selection.map((id) => scene.objects[id]).filter(Boolean) as GardenObject[]}
        />
      )}

      {/* per-vertex editing handles for a single selected polyline/polygon object */}
      {tool.kind === 'select' && scene.selection.length === 1 && scene.objects[scene.selection[0]]
        && scene.objects[scene.selection[0]].geometry.kind !== 'point' && (
          <VertexHandles obj={scene.objects[scene.selection[0]]} />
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

      <OrbitControls
        makeDefault
        target={[center[0], 0, center[1]]}
        enableDamping
        dampingFactor={0.12}
        maxPolarAngle={Math.PI / 2.05}
        mouseButtons={{
          LEFT: undefined as unknown as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE,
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
    text = obj.type;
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
