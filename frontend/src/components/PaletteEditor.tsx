'use client';

import { type TypeMeta } from '@/editor/catalog';
import { usePalettes } from '@/palette/store';
import { masterCatalog, metaForId } from '@/palette/catalog';
import { MaterialThumb } from '@/palette/swatch';
import { GROUP_LABEL, PALETTE_GROUPS, type Palette, type PaletteGroup } from '@/palette/types';
import { useT } from '@/i18n';

// Edit mode for a custom palette: per group, the current items (remove +
// reorder) and the remaining master-catalog items (click to add).
export function PaletteEditor({ palette }: { palette: Palette }) {
  const t = useT();
  const addItem = usePalettes((s) => s.addItem);
  const removeItem = usePalettes((s) => s.removeItem);
  const moveItem = usePalettes((s) => s.moveItem);
  const master = masterCatalog();

  return (
    <div style={{ padding: 10, overflowY: 'auto' }}>
      {PALETTE_GROUPS.map((group) => {
        const ids = palette.items[group];
        const inSet = new Set(ids);
        const available = master[group].filter((m) => !inSet.has(m.type));
        return (
          <div key={group} style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {GROUP_LABEL[group]}
            </div>

            {ids.length === 0 ? (
              <div className="muted" style={{ fontSize: 11, margin: '4px 0 6px' }}>{t('palette.editor.nothingYet')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '6px 0' }}>
                {ids.map((type, i) => {
                  const meta = metaForId(type);
                  if (!meta) return null;
                  return (
                    <div key={type} style={rowStyle}>
                      <Swatch meta={meta} />
                      <span style={{ flex: 1, fontSize: 12 }}>{meta.label}</span>
                      <button style={iconBtn} disabled={i === 0} onClick={() => moveItem(group, type, -1)} title={t('palette.editor.moveUp')}>▲</button>
                      <button style={iconBtn} disabled={i === ids.length - 1} onClick={() => moveItem(group, type, 1)} title={t('palette.editor.moveDown')}>▼</button>
                      <button style={{ ...iconBtn, color: 'var(--danger)' }} onClick={() => removeItem(group, type)} title={t('palette.editor.remove')}>✕</button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="muted" style={{ fontSize: 11, margin: '6px 0 4px' }}>{t('palette.editor.add')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {available.length === 0 ? (
                <span className="muted" style={{ fontSize: 11 }}>{t('palette.editor.allAdded')}</span>
              ) : (
                available.map((meta) => (
                  <button
                    key={meta.type}
                    onClick={() => addItem(group, meta.type)}
                    style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '4px 7px' }}
                    title={t('palette.editor.addX', { label: meta.label })}
                  >
                    ＋ <Swatch meta={meta} /> {meta.label}
                  </button>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Swatch({ meta }: { meta: TypeMeta }) {
  return (
    <span style={{ width: 18, height: 18, borderRadius: 4, overflow: 'hidden', flexShrink: 0, display: 'inline-block', fontSize: 11 }}>
      <MaterialThumb meta={meta} rounded={4} />
    </span>
  );
}

const rowStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6,
  padding: '4px 6px', borderRadius: 6, background: 'var(--panel-2)', border: '1px solid var(--line)',
};
const iconBtn: React.CSSProperties = { padding: '2px 6px', fontSize: 11, lineHeight: 1 };
