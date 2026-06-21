'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';

// Top-bar dropdown listing the scene's groups. Clicking a row selects all of
// that group's members on the canvas. Creation/ungroup live on the toolbar
// buttons next to it (⌘/Ctrl+G, ⌘/Ctrl+Shift+G).
export function GroupsMenu() {
  const t = useT();
  const groups = useEditor((s) => s.scene.groups);
  const selection = useEditor((s) => s.scene.selection);
  const selectGroup = useEditor((s) => s.selectGroup);

  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const list = Object.values(groups);
  const selSet = new Set(selection);
  const isActive = (members: string[]) =>
    members.length > 0 && members.length === selection.length && members.every((m) => selSet.has(m));

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        className={open ? 'active' : ''}
        onClick={() => setOpen((o) => !o)}
        title={t('groups.title')}
      >
        ⊞ {t('groups.title')}{list.length ? ` (${list.length})` : ''} ▾
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 1000,
            minWidth: 220,
            padding: 4,
            background: 'var(--panel)',
            border: '1px solid var(--line)',
            borderRadius: 9,
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
          }}
        >
          {list.length === 0 ? (
            <div className="muted" style={{ padding: '10px 12px', fontSize: 12 }}>
              {t('groups.none')}
            </div>
          ) : (
            list.map((g) => (
              <GroupRow
                key={g.id}
                name={g.name ?? t('groups.defaultName')}
                count={g.members.length}
                t={t}
                active={isActive(g.members)}
                onClick={() => {
                  selectGroup(g.id);
                  setOpen(false);
                }}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

function GroupRow({
  name,
  count,
  active,
  t,
  onClick,
}: {
  name: string;
  count: number;
  active: boolean;
  t: (k: string, p?: Record<string, string | number>) => string;
  onClick: () => void;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      role="menuitem"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        width: '100%',
        textAlign: 'left',
        padding: '8px 10px',
        border: 'none',
        borderRadius: 6,
        background: active ? 'var(--accent-d)' : hover ? 'var(--panel-2)' : 'transparent',
        color: active ? '#fff' : 'var(--text)',
        fontSize: 13,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
        <span aria-hidden>⊟</span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name}
        </span>
      </span>
      <span
        className={active ? '' : 'muted'}
        style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
      >
        {count === 1 ? t('groups.item', { n: count }) : t('groups.items', { n: count })}
      </span>
    </button>
  );
}
