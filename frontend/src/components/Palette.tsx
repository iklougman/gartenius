'use client';

import { useEditor } from '@/editor/store';
import { CATEGORIES, typesByCategory } from '@/editor/catalog';

// The build palette: paint Ground, drop Structures, draw Functional, fill
// Plants, place Markers. Products from the catalog bundle attach a price to each
// type; types without a product are still placeable (just unpriced).
export function Palette() {
  const catalog = useEditor((s) => s.catalog);
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);

  const productByType = new Map<string, string>();
  for (const p of catalog?.products ?? []) {
    if (!productByType.has(p.objectType)) productByType.set(p.objectType, p.id);
  }

  return (
    <div style={{ padding: 10, overflowY: 'auto' }}>
      {CATEGORIES.map((cat) => (
        <div key={cat.category} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {cat.label}
          </div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 6 }}>{cat.hint}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {typesByCategory(cat.category).map((meta) => {
              const active = tool.objectType === meta.type;
              return (
                <button
                  key={meta.type}
                  className={active ? 'active' : ''}
                  title={meta.label}
                  onClick={() =>
                    setTool({ kind: meta.tool, objectType: meta.type, productId: productByType.get(meta.type) })
                  }
                  style={{ display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', padding: '6px 8px' }}
                >
                  <span style={{ fontSize: 16 }}>{meta.emoji}</span>
                  <span style={{ fontSize: 11, lineHeight: 1.1 }}>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
