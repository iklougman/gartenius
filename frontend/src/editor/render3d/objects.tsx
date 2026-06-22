'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { Line, Html } from '@react-three/drei';
import type { GardenObject, Point } from '../scene';
import { metaFor } from '../catalog';
import { useEditor } from '../store';
import { worldX, worldZ, segments, ringCentroidWorld } from './coords';
import { mat } from './materials';

// ── geometry builders ────────────────────────────────────────────────────────

function ringShape(ring: Point[]): THREE.Shape {
  const s = new THREE.Shape();
  ring.forEach((p, i) => {
    const x = worldX(p);
    const y = -worldZ(p); // coords.ts: ExtrudeGeometry+rotateX maps -y → +Z
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  });
  s.closePath();
  return s;
}

function extrudeUp(ring: Point[], depth: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(ringShape(ring), { depth, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

function flatShape(ring: Point[], y: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(ringShape(ring));
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

function bboxWorld(pts: Point[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of pts) {
    const x = worldX(p), z = worldZ(p);
    if (x < minX) minX = x; if (z < minZ) minZ = z;
    if (x > maxX) maxX = x; if (z > maxZ) maxZ = z;
  }
  return { minX, minZ, maxX, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX, d: maxZ - minZ };
}

function footprint(obj: GardenObject, lift: number): [number, number, number][] {
  const g = obj.geometry;
  if (g.kind === 'polygon') {
    const pts = g.ring.map((p) => [worldX(p), lift, worldZ(p)] as [number, number, number]);
    pts.push(pts[0]);
    return pts;
  }
  if (g.kind === 'point') {
    const x = worldX(g.at), z = worldZ(g.at), r = 0.3;
    return [[x - r, lift, z - r], [x + r, lift, z - r], [x + r, lift, z + r], [x - r, lift, z + r], [x - r, lift, z - r]];
  }
  return g.vertices.map((p) => [worldX(p), lift, worldZ(p)] as [number, number, number]);
}

// ── ground / plant zones ─────────────────────────────────────────────────────

function ZoneMesh({ obj }: { obj: GardenObject }) {
  const meta = metaFor(obj.type);
  const ring = (obj.geometry as { ring: Point[] }).ring;
  const h = meta.height;
  const geo = useMemo(() => extrudeUp(ring, h), [ring, h]);
  if (obj.type === 'water') {
    return <mesh geometry={geo} material={mat('water')} position={[0, -h, 0]} receiveShadow />;
  }
  return <mesh geometry={geo} material={mat(meta.materialKey ?? 'grass')} receiveShadow castShadow />;
}

// ── structures ───────────────────────────────────────────────────────────────

function StructureMesh({ obj }: { obj: GardenObject }) {
  const meta = metaFor(obj.type);
  const view2d = useEditor((s) => s.view2d);
  const ring = (obj.geometry as { ring: Point[] }).ring;
  const h = meta.height;
  const box = useMemo(() => bboxWorld(ring), [ring]);
  const walls = useMemo(() => extrudeUp(ring, meta.form === 'building' ? h * 0.82 : h), [ring, h, meta.form]);
  const roofGeo = useMemo(() => flatShape(ring, h), [ring, h]);
  const [cx, cz] = ringCentroidWorld(ring);

  return (
    <group>
      {meta.form === 'building' && (
        <>
          <mesh geometry={walls} material={mat(meta.materialKey ?? 'wall')} castShadow receiveShadow />
          <mesh geometry={roofGeo} material={mat(meta.roofKey ?? 'roof')} position={[0, 0.02, 0]} castShadow />
        </>
      )}
      {meta.form === 'pergola' && (
        <>
          {[[box.minX, box.minZ], [box.maxX, box.minZ], [box.minX, box.maxZ], [box.maxX, box.maxZ]].map(([px, pz], i) => (
            <mesh key={i} position={[px, h / 2, pz]} material={mat(meta.materialKey ?? 'fence')} castShadow>
              <boxGeometry args={[0.12, h, 0.12]} />
            </mesh>
          ))}
          <mesh position={[box.cx, h, box.cz]} material={mat(meta.materialKey ?? 'fence')} castShadow>
            <boxGeometry args={[box.w + 0.2, 0.12, box.d + 0.2]} />
          </mesh>
        </>
      )}
      {meta.form === 'platform' && (
        <mesh geometry={walls} material={mat(meta.materialKey ?? platformMaterial(obj.type))} castShadow receiveShadow />
      )}
      {!view2d && (
        <Html position={[cx, h + 0.35, cz]} center distanceFactor={22} style={{ pointerEvents: 'none' }}>
          <div style={labelStyle}>{meta.emoji} {meta.label}</div>
        </Html>
      )}
    </group>
  );
}

// Pool: tiled box walls with a water surface set just below the rim.
function PoolMesh({ obj }: { obj: GardenObject }) {
  const meta = metaFor(obj.type);
  const ring = (obj.geometry as { ring: Point[] }).ring;
  const h = meta.height;
  const walls = useMemo(() => extrudeUp(ring, h), [ring, h]);
  const water = useMemo(() => flatShape(ring, Math.max(0.02, h - 0.06)), [ring, h]);
  return (
    <group>
      <mesh geometry={walls} material={mat(meta.materialKey ?? 'tile')} castShadow receiveShadow />
      <mesh geometry={water} material={mat('water')} />
    </group>
  );
}

function platformMaterial(type: GardenObject['type']): string {
  switch (type) {
    case 'outdoor_living':
    case 'dining_area': return 'wood';
    case 'grill_station':
    case 'outdoor_kitchen': return 'concrete';
    default: return 'bed_wood'; // toolbox / compost
  }
}

// ── functional ───────────────────────────────────────────────────────────────

function ribbonShape(points: Point[], halfW: number): THREE.Shape {
  const P = points.map((p) => [worldX(p), worldZ(p)] as [number, number]);
  const n = P.length;
  const norm = (a: [number, number], b: [number, number]): [number, number] => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  };
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const nIn = i > 0 ? norm(P[i - 1], P[i]) : norm(P[i], P[i + 1]);
    const nOut = i < n - 1 ? norm(P[i], P[i + 1]) : nIn;
    let mx = nIn[0] + nOut[0], mz = nIn[1] + nOut[1];
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const cos = Math.max(0.35, mx * nOut[0] + mz * nOut[1]);
    const d = halfW / cos;
    left.push([P[i][0] + mx * d, P[i][1] + mz * d]);
    right.push([P[i][0] - mx * d, P[i][1] - mz * d]);
  }
  const sh = new THREE.Shape();
  [...left, ...right.reverse()].forEach(([x, z], i) => (i === 0 ? sh.moveTo(x, -z) : sh.lineTo(x, -z)));
  sh.closePath();
  return sh;
}

function PathMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { vertices: Point[]; width: number };
  const h = metaFor(obj.type).height;
  const geo = useMemo(() => {
    const e = new THREE.ExtrudeGeometry(ribbonShape(g.vertices, g.width / 2000), { depth: h, bevelEnabled: false });
    e.rotateX(-Math.PI / 2);
    return e;
  }, [g.vertices, g.width, h]);
  const key = obj.type === 'driveway_tile' ? 'concrete' : 'gravel';
  return <mesh geometry={geo} material={mat(key)} receiveShadow castShadow />;
}

function FenceMesh({ obj }: { obj: GardenObject }) {
  const verts = (obj.geometry as { vertices: Point[] }).vertices;
  const segs = useMemo(() => segments(verts), [verts]);
  return (
    <group>
      {segs.map((s, i) => (
        <mesh key={`p${i}`} position={[s.mx, 0.55, s.mz]} rotation={[0, s.angle, 0]} material={mat('fence')} castShadow>
          <boxGeometry args={[s.len, 0.9, 0.04]} />
        </mesh>
      ))}
      {verts.map((p, i) => (
        <mesh key={`v${i}`} position={[worldX(p), 0.6, worldZ(p)]} material={mat('fence')} castShadow>
          <boxGeometry args={[0.09, 1.2, 0.09]} />
        </mesh>
      ))}
    </group>
  );
}

// A hedge runs like a fence but has a real width (path geometry) and a green
// volume of the catalog height — drawn as an extruded ribbon. Falls back to the
// catalog width for legacy fence-geometry hedges (seeded demos).
function RibbonMesh({ obj, materialKey }: { obj: GardenObject; materialKey: string }) {
  const meta = metaFor(obj.type);
  const g = obj.geometry as { vertices: Point[]; width?: number };
  const widthMm = g.width ?? meta.widthMm ?? 400;
  const h = meta.height;
  const geo = useMemo(() => {
    const e = new THREE.ExtrudeGeometry(ribbonShape(g.vertices, widthMm / 2000), { depth: h, bevelEnabled: false });
    e.rotateX(-Math.PI / 2);
    return e;
  }, [g.vertices, widthMm, h]);
  return <mesh geometry={geo} material={mat(materialKey)} castShadow receiveShadow />;
}

const HedgeMesh = ({ obj }: { obj: GardenObject }) => <RibbonMesh obj={obj} materialKey="hedge" />;
const StoneWallMesh = ({ obj }: { obj: GardenObject }) => (
  <RibbonMesh obj={obj} materialKey={metaFor(obj.type).materialKey ?? 'stone'} />
);

// A gate: a post at each end + 1 (single) or 2 (double) swinging leaves spanning
// the gap. Only ever a single 2-vertex span (catalog maxVertices: 2).
function GateMesh({ obj }: { obj: GardenObject }) {
  const meta = metaFor(obj.type);
  const verts = (obj.geometry as { vertices: Point[] }).vertices;
  const a = verts[0];
  const b = verts[verts.length - 1];
  const h = meta.height;
  const leafH = h * 0.85;
  const ax = worldX(a), az = worldZ(a), bx = worldX(b), bz = worldZ(b);
  const len = Math.hypot(bx - ax, bz - az);
  const angle = -Math.atan2(bz - az, bx - ax);
  const isDouble = obj.type === 'gate_double';
  const leaves: React.ReactElement[] = [];
  if (isDouble) {
    // half-leaves centred at the 25% and 75% points along the span
    for (const t of [0.25, 0.75]) {
      const cx = ax + (bx - ax) * t;
      const cz = az + (bz - az) * t;
      leaves.push(
        <mesh key={`gl${t}`} position={[cx, leafH / 2, cz]} rotation={[0, angle, 0]} material={mat('fence')} castShadow>
          <boxGeometry args={[Math.max(0.1, len / 2 - 0.06), leafH, 0.06]} />
        </mesh>,
      );
    }
  } else {
    leaves.push(
      <mesh key="gl" position={[(ax + bx) / 2, leafH / 2, (az + bz) / 2]} rotation={[0, angle, 0]} material={mat('fence')} castShadow>
        <boxGeometry args={[Math.max(0.1, len - 0.12), leafH, 0.06]} />
      </mesh>,
    );
  }
  return (
    <group>
      {[a, b].map((p, i) => (
        <mesh key={`gp${i}`} position={[worldX(p), h / 2, worldZ(p)]} material={mat('fence')} castShadow>
          <boxGeometry args={[0.12, h, 0.12]} />
        </mesh>
      ))}
      {leaves}
    </group>
  );
}

function RaisedBedMesh({ obj }: { obj: GardenObject }) {
  const ring = (obj.geometry as { ring: Point[] }).ring;
  const h = metaFor(obj.type).height;
  const frame = useMemo(() => extrudeUp(ring, h), [ring, h]);
  const cap = useMemo(() => flatShape(ring, h + 0.001), [ring, h]);
  return (
    <group>
      <mesh geometry={frame} material={mat('bed_wood')} castShadow receiveShadow />
      <mesh geometry={cap} material={mat('bed_soil')} />
    </group>
  );
}

// ── markers ──────────────────────────────────────────────────────────────────

function LampMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.4, 0]} material={mat('lamp_post')} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 0.8, 8]} />
      </mesh>
      <mesh position={[0, 0.85, 0]} material={mat('lamp_glow')}>
        <sphereGeometry args={[0.09, 16, 16]} />
      </mesh>
      <pointLight position={[0, 0.85, 0]} intensity={3} distance={4} color="#ffe6a8" />
    </group>
  );
}

function IconMarker({ obj }: { obj: GardenObject }) {
  const meta = metaFor(obj.type);
  const view2d = useEditor((s) => s.view2d);
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('marker')}>
        <circleGeometry args={[0.35, 24]} />
      </mesh>
      {!view2d && (
        <Html position={[0, 0.5, 0]} center distanceFactor={22} style={{ pointerEvents: 'none' }}>
          <div style={labelStyle}>{meta.emoji}</div>
        </Html>
      )}
    </group>
  );
}

// ── utility props (presentational, point-placed) ─────────────────────────────

// Bestway-style round inflatable: a fat blue ring wall + inner water disc.
function AirPoolMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  const r = 1.6, wall = 0.6;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, wall / 2, 0]} material={mat('pool_liner')} castShadow>
        <cylinderGeometry args={[r, r, wall, 32, 1, true]} />
      </mesh>
      <mesh position={[0, wall - 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('water')}>
        <circleGeometry args={[r - 0.05, 32]} />
      </mesh>
    </group>
  );
}

// Children's slide (Kinderrutsche): top platform, sloped chute, ladder posts.
function SlideMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  return (
    <group position={[x, 0, z]}>
      {/* top platform */}
      <mesh position={[-0.6, 1.0, 0]} material={mat('plastic_blue')} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.6]} />
      </mesh>
      {/* sloped chute */}
      <mesh position={[0.35, 0.55, 0]} rotation={[0, 0, -0.7]} material={mat('plastic_yellow')} castShadow>
        <boxGeometry args={[1.5, 0.06, 0.5]} />
      </mesh>
      {/* ladder posts */}
      {[[-0.85, 0.3], [-0.85, -0.3]].map(([px, pz], i) => (
        <mesh key={i} position={[px, 0.5, pz]} material={mat('plastic_red')} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.0, 8]} />
        </mesh>
      ))}
    </group>
  );
}

// Flower cluster: a few stems topped with coloured blooms over a soil base.
function FlowerMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  const blooms: [number, number, string][] = [
    [0, 0, '#d46a8a'], [0.18, 0.12, '#e0b34f'], [-0.16, 0.14, '#b76fc0'],
    [0.1, -0.16, '#e88a3c'], [-0.12, -0.12, '#e85a6a'],
  ];
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('soil')}>
        <circleGeometry args={[0.32, 20]} />
      </mesh>
      {blooms.map(([bx, bz, color], i) => {
        const hgt = 0.3 + (i % 2) * 0.08;
        return (
          <group key={i} position={[bx, 0, bz]}>
            <mesh position={[0, hgt / 2, 0]} material={mat('foliage')}>
              <cylinderGeometry args={[0.012, 0.012, hgt, 6]} />
            </mesh>
            <mesh position={[0, hgt, 0]} castShadow>
              <sphereGeometry args={[0.07, 10, 10]} />
              <meshStandardMaterial color={color} roughness={0.7} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// Low-poly tree: a tapered trunk under two stacked foliage spheres. Reads as a
// tree from any angle and casts a real shadow for sun studies.
function TreeMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.9, 0]} material={mat('bark')} castShadow>
        <cylinderGeometry args={[0.12, 0.18, 1.8, 8]} />
      </mesh>
      <mesh position={[0, 2.3, 0]} material={mat('foliage')} castShadow>
        <sphereGeometry args={[1.1, 16, 14]} />
      </mesh>
      <mesh position={[0.4, 3.1, 0.1]} material={mat('foliage')} castShadow>
        <sphereGeometry args={[0.7, 14, 12]} />
      </mesh>
    </group>
  );
}

// Bush: a cluster of small foliage spheres over a soil base.
function BushMesh({ obj }: { obj: GardenObject }) {
  const g = obj.geometry as { at: Point };
  const x = worldX(g.at), z = worldZ(g.at);
  const lobes: [number, number, number][] = [
    [0, 0.35, 0.45], [0.3, 0.3, 0.32], [-0.28, 0.3, 0.34], [0.05, 0.5, 0.36],
  ];
  return (
    <group position={[x, 0, z]}>
      {lobes.map(([lx, ly, r], i) => (
        <mesh key={i} position={[lx, ly, (i % 2) * 0.18 - 0.09]} material={mat('foliage')} castShadow receiveShadow>
          <sphereGeometry args={[r, 12, 10]} />
        </mesh>
      ))}
    </group>
  );
}

// ── dispatch ─────────────────────────────────────────────────────────────────

// Point-placed presentational props are dispatched by TYPE (not category), so
// reclassifying them (e.g. flower → plant, air_pool → decoration) never routes
// a point geometry into the polygon ZoneMesh.
const PROP_MESHES: Partial<Record<GardenObject['type'], (p: { obj: GardenObject }) => React.ReactElement>> = {
  air_pool: AirPoolMesh,
  kids_slide: SlideMesh,
  flower: FlowerMesh,
  tree: TreeMesh,
  bush: BushMesh,
};

export function GardenMesh({ obj, selected }: { obj: GardenObject; selected: boolean }) {
  const meta = metaFor(obj.type);
  const lift = obj.geometry.kind === 'polygon' ? meta.height + 0.03 : 0.06;
  const Prop = PROP_MESHES[obj.type];
  const isZone =
    !Prop && (obj.category === 'ground' || obj.category === 'plant') && obj.geometry.kind === 'polygon';
  return (
    <group userData={{ objectId: obj.id }}>
      {isZone ? <ZoneMesh obj={obj} /> : null}
      {obj.category === 'structure' && obj.type === 'pool' ? <PoolMesh obj={obj} /> : null}
      {obj.category === 'structure' && obj.type !== 'pool' ? <StructureMesh obj={obj} /> : null}
      {obj.category === 'functional' && obj.type === 'path_tile' ? <PathMesh obj={obj} /> : null}
      {obj.category === 'functional' && obj.type === 'driveway_tile' ? <PathMesh obj={obj} /> : null}
      {obj.category === 'functional' && (obj.type === 'fence_panel' || obj.type === 'fence_privacy') ? <FenceMesh obj={obj} /> : null}
      {obj.category === 'functional' && (obj.type === 'gate_panel' || obj.type === 'gate_double') ? <GateMesh obj={obj} /> : null}
      {obj.category === 'functional' && obj.type === 'stone_wall' ? <StoneWallMesh obj={obj} /> : null}
      {obj.category === 'functional' && obj.type.startsWith('hedge_') ? <HedgeMesh obj={obj} /> : null}
      {obj.category === 'functional' && obj.type === 'raised_garden_bed' ? <RaisedBedMesh obj={obj} /> : null}
      {obj.category === 'marker' && obj.type === 'light_point' ? <LampMesh obj={obj} /> : null}
      {obj.category === 'marker' && obj.type !== 'light_point' ? <IconMarker obj={obj} /> : null}
      {Prop ? <Prop obj={obj} /> : null}
      {selected && <Line points={footprint(obj, lift)} color="#6cf09a" lineWidth={3} />}
    </group>
  );
}

const labelStyle: React.CSSProperties = {
  background: 'rgba(15,20,17,0.85)',
  color: '#e6efe8',
  border: '1px solid #2c3a30',
  borderRadius: 6,
  padding: '2px 7px',
  fontSize: 12,
  whiteSpace: 'nowrap',
};
