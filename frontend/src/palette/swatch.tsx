'use client';

// Material thumbnails for the palette. Each catalog type is painted from the
// SAME procedural painters the 3D scene uses (editor/render3d/materials), so a
// palette card shows the real material it places. Types without a paintable
// material (markers, decorations) fall back to a tinted tile with their emoji.

import { useMemo } from 'react';
import { paintMaterial } from '@/editor/render3d/materials';
import type { TypeMeta } from '@/editor/catalog';
import type { GardenObjectType } from '@/editor/scene';

// Flat-colour materials (no painter) — rendered as a soft vertical gradient.
const FLAT: Partial<Record<GardenObjectType, string>> = {
  water: '#2f86b8',
  pool: '#3f9fd0',
  air_pool: '#3f9fd0',
};

/** Resolve a type to a painter name or a flat colour (or neither → emoji). */
function resolve(meta: TypeMeta): { painter?: string; color?: string } {
  if (FLAT[meta.type]) return { color: FLAT[meta.type] };

  const key = meta.materialKey;
  if (key === 'gravel') return { painter: 'paver' }; // registry name differs
  if (key && paintableNames.has(key)) return { painter: key };

  switch (meta.type) {
    case 'path_tile':
    case 'driveway_tile':
      return { painter: 'paver' };
    case 'fence_panel':
    case 'gate_panel':
      return { painter: 'wood' };
    case 'hedge_block':
      return { painter: 'hedge' };
    case 'raised_garden_bed':
      return { painter: 'wood' };
  }
  if (meta.color) return { color: meta.color };
  return {};
}

// Painter names that exist in the registry (probe once, lazily on the client).
const paintableNames = new Set<string>([
  'tile', 'paver', 'grass', 'hedge', 'soil', 'wood', 'concrete', 'flowerbed',
  'shrub', 'meadow', 'plaster', 'roof', 'brick', 'steel', 'slate', 'stone', 'glass',
]);

// Cache one data-URL per painter name (deterministic enough; painted once).
const thumbCache = new Map<string, string>();

function paintThumb(painter: string, size = 128): string | null {
  const cached = thumbCache.get(painter);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx || !paintMaterial(painter, ctx, size)) return null;
  const url = c.toDataURL('image/png');
  thumbCache.set(painter, url);
  return url;
}

/**
 * A material thumbnail tile. Fills its container; pass it inside a sized box.
 * Renders the painted material image, a flat colour, or an emoji fallback.
 */
export function MaterialThumb({ meta, rounded = 0 }: { meta: TypeMeta; rounded?: number }) {
  const { painter, color } = useMemo(() => resolve(meta), [meta]);
  const img = painter ? paintThumb(painter) : null;

  const base: React.CSSProperties = {
    width: '100%',
    height: '100%',
    borderRadius: rounded,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  };

  if (img) {
    return (
      <div
        style={{
          ...base,
          backgroundImage: `url(${img})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
    );
  }
  if (color) {
    return (
      <div
        style={{
          ...base,
          background: `linear-gradient(160deg, ${color}, ${color}cc)`,
          color: '#fff',
          fontSize: '1.4em',
        }}
      >
        {meta.emoji}
      </div>
    );
  }
  // Emoji-only (markers, abstract types): subtle panel tile.
  return (
    <div style={{ ...base, background: 'var(--panel-2)', fontSize: '1.5em' }}>{meta.emoji}</div>
  );
}
