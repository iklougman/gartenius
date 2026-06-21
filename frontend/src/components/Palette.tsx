'use client';

import { useEditor } from '@/editor/store';
import { placementOf, type TypeMeta } from '@/editor/catalog';
import type { ToolKind } from '@/editor/catalog';
import { usePalettes } from '@/palette/store';
import { DEFAULT_PALETTE_ID, buildDefaultPalette, metaForId } from '@/palette/catalog';
import { GROUP_LABEL, PALETTE_GROUPS, itemCount, type Palette as PaletteModel } from '@/palette/types';
import { PaletteBar } from './PaletteBar';
import { PaletteEditor } from './PaletteEditor';
import { MaterialThumb } from '@/palette/swatch';
import { useT } from '@/i18n';

// The sidebar is a fixed bar above a single scrolling content region (not a
// nested scroller), so cards are never clipped and there's no double scrollbar.
const shell: React.CSSProperties = { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 };
const scrollArea: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', padding: 10 };

// Which tool a palette item activates: structures drop with one click; markers
// drop a point; everything else is click-to-draw.
function toolFor(meta: TypeMeta): ToolKind {
  if (placementOf(meta) === 'drop') return meta.geometryKind === 'point' ? 'place-point' : 'drop';
  return meta.tool;
}

// The left sidebar toolbox. Renders ONLY the items of the active palette,
// grouped into Surfaces / Edge tools / Objects. The Default palette is computed
// from the live catalog; custom palettes are user-defined subsets.
export function Palette() {
  const tr = useT();
  const catalog = useEditor((s) => s.catalog); // re-render when catalog loads (Default derives from it)
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);

  const activeId = usePalettes((s) => s.activeId);
  const custom = usePalettes((s) => s.custom);
  const editing = usePalettes((s) => s.editing);
  const setEditing = usePalettes((s) => s.setEditing);

  const active: PaletteModel =
    activeId === DEFAULT_PALETTE_ID
      ? buildDefaultPalette()
      : custom.find((p) => p.id === activeId) ?? buildDefaultPalette();

  const productByType = new Map<string, string>();
  for (const p of catalog?.products ?? []) {
    if (!productByType.has(p.objectType)) productByType.set(p.objectType, p.id);
  }

  // Edit mode (custom palettes only).
  if (editing && !active.isDefault) {
    return (
      <div style={shell}>
        <PaletteBar />
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          <PaletteEditor palette={active} />
        </div>
      </div>
    );
  }

  const empty = itemCount(active.items) === 0;

  return (
    <div style={shell}>
      <PaletteBar />
      {empty ? (
        <div style={{ padding: 16, textAlign: 'center' }}>
          <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
            {tr('palette.empty')}
          </div>
          <button className="primary" onClick={() => setEditing(true)}>{tr('palette.addTools')}</button>
        </div>
      ) : (
        <div style={scrollArea}>
          {PALETTE_GROUPS.map((group) => {
            const metas = active.items[group]
              .map((type) => metaForId(type))
              .filter((m): m is TypeMeta => !!m);
            if (metas.length === 0) return null;
            return (
              <div key={group} style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, color: 'var(--muted)', marginBottom: 8 }}>
                  {GROUP_LABEL[group]}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {metas.map((meta) => (
                    <MaterialCard
                      key={meta.type}
                      meta={meta}
                      selected={tool.objectType === meta.type}
                      onClick={() =>
                        setTool({ kind: toolFor(meta), objectType: meta.type, productId: productByType.get(meta.type) })
                      }
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// A material/tool card: the painted material thumbnail on top, label beneath.
function MaterialCard({
  meta,
  selected,
  onClick,
}: {
  meta: TypeMeta;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      title={meta.label}
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: 0,
        gap: 0,
        overflow: 'hidden',
        borderRadius: 9,
        background: 'var(--panel-2)',
        borderColor: selected ? 'var(--accent)' : 'var(--line)',
        boxShadow: selected ? '0 0 0 1px var(--accent), 0 2px 8px rgba(0,0,0,0.35)' : 'none',
        textAlign: 'left',
      }}
    >
      <div style={{ width: '100%', aspectRatio: '16 / 10', position: 'relative' }}>
        <MaterialThumb meta={meta} />
      </div>
      <span
        style={{
          fontSize: 11,
          lineHeight: 1.2,
          padding: '6px 7px 7px',
          fontWeight: selected ? 600 : 500,
          color: selected ? 'var(--accent)' : 'var(--text)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {meta.label}
      </span>
    </button>
  );
}
