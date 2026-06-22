'use client';

import { useState } from 'react';
import type { GardenObject, Point } from '../scene';
import { geometryVertices, isRectPolygon } from '../factory';
import { worldX, worldZ } from './coords';

// Interactive editing handles for the selected object's vertices (Task 6/11).
// One grabbable sphere per editable vertex; hover brightens + grows it. The
// actual drag is driven by Interaction.tsx via manual raycasting (userData
// carries objectId + vertexIndex), so input stays in one place. Only rendered
// while the object is selected, and only for vertex-based geometry (polygon /
// path / fence) — point markers are moved by their body.
export function VertexHandles({ obj }: { obj: GardenObject }) {
  const verts: Point[] = obj.geometry.kind === 'point' ? [] : geometryVertices(obj.geometry);
  const [hover, setHover] = useState<number | null>(null);
  const [edgeHover, setEdgeHover] = useState<number | null>(null);

  // Edge (side) resize handles — only for rectangle-like 4-vertex polygons.
  const ring = isRectPolygon(obj.geometry) ? (obj.geometry as { ring: Point[] }).ring : null;

  return (
    <group>
      {verts.map((p, i) => {
        const active = hover === i;
        return (
          <mesh
            key={i}
            position={[worldX(p), 0.16, worldZ(p)]}
            userData={{ vertexHandle: true, objectId: obj.id, vertexIndex: i }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHover(i);
            }}
            onPointerOut={() => setHover((h) => (h === i ? null : h))}
            scale={active ? 1.4 : 1}
          >
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshBasicMaterial color={active ? '#ffffff' : '#6cf09a'} />
          </mesh>
        );
      })}
      {ring?.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const mx = (worldX(a) + worldX(b)) / 2;
        const mz = (worldZ(a) + worldZ(b)) / 2;
        const active = edgeHover === i;
        return (
          <mesh
            key={`e${i}`}
            position={[mx, 0.16, mz]}
            userData={{ edgeHandle: true, objectId: obj.id, edgeIndex: i }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setEdgeHover(i);
            }}
            onPointerOut={() => setEdgeHover((h) => (h === i ? null : h))}
            scale={active ? 1.4 : 1}
          >
            <boxGeometry args={[0.18, 0.14, 0.18]} />
            <meshBasicMaterial color={active ? '#ffffff' : '#4cc7f0'} />
          </mesh>
        );
      })}
    </group>
  );
}
