'use client';

import { useState } from 'react';
import type { GardenObject, Point } from '../scene';
import { geometryVertices } from '../factory';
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
    </group>
  );
}
