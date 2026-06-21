'use client';

import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';
import type { GardenObject, Layer } from '@/editor/scene';

// Layer organization: toggle visibility / lock, rename, add layers, and move the
// current selection onto a layer. Hidden layers vanish from the scene (and become
// unclickable); locked layers stay visible but can't be edited.
export function LayersPanel() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const addLayer = useEditor((s) => s.addLayer);
  const setVisible = useEditor((s) => s.setLayerVisible);
  const setLocked = useEditor((s) => s.setLayerLocked);
  const rename = useEditor((s) => s.renameLayer);
  const moveSel = useEditor((s) => s.moveSelectionToLayer);

  const layers = Object.values(scene.layers).sort((a, b) => b.zIndex - a.zIndex);
  if (layers.length === 0) return null; // nothing to organize until the doc has layers

  const counts = new Map<string, number>();
  for (const o of Object.values(scene.objects) as GardenObject[])
    counts.set(o.layerId, (counts.get(o.layerId) ?? 0) + 1);

  const hasSelection = scene.selection.length > 0;

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
          {t('layers.title')}
        </span>
        <button onClick={() => addLayer()} title={t('layers.add')} style={{ padding: '2px 8px' }}>＋</button>
      </div>

      <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
        {layers.map((l) => (
          <Row
            key={l.id}
            layer={l}
            count={counts.get(l.id) ?? 0}
            canMove={hasSelection}
            t={t}
            onVisible={(v) => setVisible(l.id, v)}
            onLocked={(v) => setLocked(l.id, v)}
            onRename={(name) => rename(l.id, name)}
            onMoveHere={() => moveSel(l.id)}
          />
        ))}
      </div>
    </div>
  );
}

function Row({
  layer,
  count,
  canMove,
  t,
  onVisible,
  onLocked,
  onRename,
  onMoveHere,
}: {
  layer: Layer;
  count: number;
  canMove: boolean;
  t: (k: string) => string;
  onVisible: (v: boolean) => void;
  onLocked: (v: boolean) => void;
  onRename: (name: string) => void;
  onMoveHere: () => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <IconToggle on={layer.visible} title={layer.visible ? t('layers.hide') : t('layers.show')} onClick={() => onVisible(!layer.visible)}>
        {layer.visible ? '👁' : '🙈'}
      </IconToggle>
      <IconToggle on={!layer.locked} title={layer.locked ? t('layers.unlock') : t('layers.lock')} onClick={() => onLocked(!layer.locked)}>
        {layer.locked ? '🔒' : '🔓'}
      </IconToggle>
      <input
        defaultValue={layer.name}
        key={layer.name}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (v && v !== layer.name) onRename(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        style={{
          flex: 1,
          minWidth: 0,
          background: 'transparent',
          color: 'var(--text)',
          border: '1px solid transparent',
          borderRadius: 6,
          padding: '3px 5px',
          fontSize: 13,
        }}
      />
      <span className="muted" style={{ fontSize: 11 }}>{count}</span>
      {canMove && (
        <button onClick={onMoveHere} title={t('layers.moveHere')} style={{ padding: '2px 6px', fontSize: 12 }}>
          ⤓
        </button>
      )}
    </div>
  );
}

function IconToggle({
  children,
  on,
  title,
  onClick,
}: {
  children: React.ReactNode;
  on: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      style={{
        width: 26,
        height: 26,
        display: 'grid',
        placeItems: 'center',
        padding: 0,
        fontSize: 13,
        borderRadius: 6,
        background: 'var(--panel-2)',
        border: '1px solid var(--line)',
        opacity: on ? 1 : 0.55,
      }}
    >
      {children}
    </button>
  );
}
