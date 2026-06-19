'use client';

import { useEditor } from '@/editor/store';
import { metaFor } from '@/editor/catalog';
import { GroupsMenu } from './GroupsMenu';

const STATUS_LABEL: Record<string, string> = {
  idle: 'Ready',
  saving: 'Saving…',
  saved: 'All changes saved',
  offline: 'Reconnecting…',
  conflict: 'Reloaded (was edited elsewhere)',
};

export function Toolbar() {
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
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
      ? 'Click to place'
      : tool.kind === 'draw-line'
        ? (drawing?.maxVertices === 2 ? 'Click two points' : 'Click points, double-click to finish')
        : 'Click corners, double-click to finish';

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

      <button className={tool.kind === 'select' ? 'active' : ''} onClick={() => setTool({ kind: 'select' })} title="Select (V)">
        ⤢ Select
      </button>
      <button className={tool.kind === 'pan' ? 'active' : ''} onClick={() => setTool({ kind: 'pan' })} title="Pan">
        ✋ Pan
      </button>

      <div style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />

      <button onClick={undo} title="Undo (Cmd/Ctrl+Z)">↶</button>
      <button onClick={redo} title="Redo (Cmd/Ctrl+Shift+Z)">↷</button>
      <button onClick={fit} title="Fit to site">⊡ Fit</button>

      <div style={{ width: 1, height: 22, background: 'var(--line)', margin: '0 4px' }} />

      <button onClick={groupSelection} disabled={!canGroup} title="Group selection (Cmd/Ctrl+G)">
        ⊞ Group
      </button>
      <button onClick={ungroupSelection} disabled={!canUngroup} title="Ungroup (Cmd/Ctrl+Shift+G)">
        ⊟ Ungroup
      </button>
      <GroupsMenu />

      {drawing && (
        <span style={{ marginLeft: 8, fontSize: 12 }} className="muted">
          {drawing.emoji} {drawing.label}: {hint}
          {draft && draft.length > 0 && (
            <button className="primary" style={{ marginLeft: 8 }} onClick={draftFinish}>
              Finish ⏎
            </button>
          )}
        </span>
      )}

      <div style={{ flex: 1 }} />

      <span className="muted" style={{ fontSize: 12 }}>
        v{scene.version} · {STATUS_LABEL[status] ?? status}
      </span>
    </div>
  );
}
