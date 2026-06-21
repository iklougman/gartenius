'use client';

import { useEditor } from '@/editor/store';
import { metaFor } from '@/editor/catalog';
import { useT } from '@/i18n';
import { GroupsMenu } from './GroupsMenu';

export function Toolbar() {
  const t = useT();
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
  const setNewGardenOpen = useEditor((s) => s.setNewGardenOpen);
  const view2d = useEditor((s) => s.view2d);
  const setView2d = useEditor((s) => s.setView2d);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const fit = useEditor((s) => s.fitToSite);
  const draft = useEditor((s) => s.draft);
  const draftFinish = useEditor((s) => s.draftFinish);
  const status = useEditor((s) => s.saveStatus);
  const scene = useEditor((s) => s.scene);
  const groupSelection = useEditor((s) => s.groupSelection);
  const ungroupSelection = useEditor((s) => s.ungroupSelection);

  const canGroup = scene.selection.length >= 2;
  const canUngroup = scene.selection.some((id) => scene.objects[id]?.groupId);

  const drawing = tool.objectType ? metaFor(tool.objectType) : null;
  const hint =
    tool.kind === 'drop' || tool.kind === 'place-point'
      ? t('toolbar.hintPlace')
      : tool.kind === 'draw-line'
        ? (drawing?.maxVertices === 2 ? t('toolbar.hintTwoPoints') : t('toolbar.hintLine'))
        : t('toolbar.hintPolygon');

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 12px',
        borderBottom: '1px solid var(--line)',
        background: 'var(--panel)',
      }}
    >
      <strong style={{ marginRight: 8 }}>🌿 Gartenius<span className="muted" style={{ fontWeight: 400 }}>.de</span></strong>

      <button className="primary" onClick={() => setNewGardenOpen(true)} title={t('toolbar.newTitle')}>
        {t('toolbar.new')}
      </button>

      <div style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />

      <button className={tool.kind === 'select' ? 'active' : ''} onClick={() => setTool({ kind: 'select' })} title={t('toolbar.selectTitle')}>
        {t('toolbar.select')}
      </button>
      <button className={tool.kind === 'pan' ? 'active' : ''} onClick={() => setTool({ kind: 'pan' })} title={t('toolbar.panTitle')}>
        {t('toolbar.pan')}
      </button>
      <button className={view2d ? 'active' : ''} onClick={() => setView2d(!view2d)} title={t('toolbar.viewToggleTitle')}>
        {view2d ? t('toolbar.view2d') : t('toolbar.view3d')}
      </button>

      <div style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />

      <button onClick={undo} title={t('toolbar.undoTitle')}>↶</button>
      <button onClick={redo} title={t('toolbar.redoTitle')}>↷</button>
      <button onClick={fit} title={t('toolbar.fitTitle')}>{t('toolbar.fit')}</button>

      <div style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />

      <button onClick={groupSelection} disabled={!canGroup} title={t('toolbar.groupTitle')}>
        {t('toolbar.group')}
      </button>
      <button onClick={ungroupSelection} disabled={!canUngroup} title={t('toolbar.ungroupTitle')}>
        {t('toolbar.ungroup')}
      </button>
      <GroupsMenu />

      {drawing && (
        <span style={{ marginLeft: 8, fontSize: 12 }} className="muted">
          {drawing.emoji} {drawing.label}: {hint}
          {draft && draft.length > 0 && (
            <button className="primary" style={{ marginLeft: 8 }} onClick={draftFinish}>
              {t('toolbar.finish')}
            </button>
          )}
        </span>
      )}

      {tool.kind === 'draw-boundary' && (
        <span style={{ marginLeft: 8, fontSize: 12 }} className="muted">
          {t('toolbar.boundaryHint')}
          {draft && draft.length >= 3 && (
            <button className="primary" style={{ marginLeft: 8 }} onClick={draftFinish}>
              {t('toolbar.finish')}
            </button>
          )}
        </span>
      )}

      <div style={{ flex: 1 }} />

      <span className="muted" style={{ fontSize: 12 }}>
        v{scene.version} · {t(`toolbar.status.${status}`)}
      </span>
    </div>
  );
}
