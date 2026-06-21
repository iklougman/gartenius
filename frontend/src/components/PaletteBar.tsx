'use client';

import { usePalettes } from '@/palette/store';
import { DEFAULT_PALETTE_ID } from '@/palette/catalog';
import { useT } from '@/i18n';

// Selector + actions at the top of the sidebar. Switching is instant (single
// store write). Create copies the current palette (recommended) so users start
// from something useful. Default can't be edited, renamed, or deleted.
export function PaletteBar() {
  const t = useT();
  const custom = usePalettes((s) => s.custom);
  const activeId = usePalettes((s) => s.activeId);
  const editing = usePalettes((s) => s.editing);
  const setActive = usePalettes((s) => s.setActive);
  const setEditing = usePalettes((s) => s.setEditing);
  const createPalette = usePalettes((s) => s.createPalette);
  const renamePalette = usePalettes((s) => s.renamePalette);
  const deletePalette = usePalettes((s) => s.deletePalette);

  const isDefault = activeId === DEFAULT_PALETTE_ID;
  const activeName = custom.find((p) => p.id === activeId)?.name ?? t('palette.default');

  const onCreate = () => {
    const name = window.prompt(t('palette.namePrompt'), t('palette.nameDefault'));
    if (name === null) return;
    createPalette(name, activeId); // copy from the current palette
  };
  const onRename = () => {
    const name = window.prompt(t('palette.renamePrompt'), activeName);
    if (name !== null) renamePalette(activeId, name);
  };
  const onDelete = () => {
    if (window.confirm(t('palette.deleteConfirm', { name: activeName }))) deletePalette(activeId);
  };

  return (
    <div style={{ padding: '10px 10px 6px', borderBottom: '1px solid var(--line)', flexShrink: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }} className="muted">
        {t('palette.title')}
      </div>
      <select
        value={activeId}
        onChange={(e) => setActive(e.target.value)}
        style={{
          width: '100%', padding: '6px 8px', borderRadius: 7, marginBottom: 6,
          background: 'var(--panel-2)', color: 'var(--text)', border: '1px solid var(--line)', font: 'inherit',
        }}
      >
        <option value={DEFAULT_PALETTE_ID}>{t('palette.default')}</option>
        {custom.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button onClick={onCreate} style={{ flex: 1, fontSize: 12 }} title={t('palette.createTitle')}>
          {t('palette.create')}
        </button>
        {!isDefault && (
          <button className={editing ? 'primary' : ''} onClick={() => setEditing(!editing)} style={{ fontSize: 12 }}>
            {editing ? t('palette.done') : t('palette.edit')}
          </button>
        )}
        {!isDefault && editing && (
          <button onClick={onRename} style={{ fontSize: 12 }} title={t('palette.renameTitle')}>{t('palette.renameShort')}</button>
        )}
        {!isDefault && (
          <button onClick={onDelete} style={{ fontSize: 12 }} title={t('palette.deleteTitle')}>🗑</button>
        )}
      </div>
    </div>
  );
}
