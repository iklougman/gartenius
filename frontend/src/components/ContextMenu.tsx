'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';

// Right-click menu rendered as a DOM overlay (outside the WebGL canvas). The
// anchor lives in the store as client (CSS px) coords; we clamp it so the menu
// never spills off-screen, then act on the current selection.
export function ContextMenu() {
  const t = useT();
  const menu = useEditor((s) => s.contextMenu);
  const setMenu = useEditor((s) => s.setContextMenu);
  const scene = useEditor((s) => s.scene);
  const deleteSelection = useEditor((s) => s.deleteSelection);
  const duplicateSelection = useEditor((s) => s.duplicateSelection);
  const rotateSelection = useEditor((s) => s.rotateSelection);
  const bringToFront = useEditor((s) => s.bringToFront);
  const sendToBack = useEditor((s) => s.sendToBack);
  const setLocked = useEditor((s) => s.setLocked);
  const groupSelection = useEditor((s) => s.groupSelection);
  const ungroupSelection = useEditor((s) => s.ungroupSelection);

  const selection = scene.selection;
  const selectionCount = selection.length;
  const objs = selection.map((id) => scene.objects[id]).filter(Boolean);
  const allLocked = objs.length > 0 && objs.every((o) => o!.locked);
  const canGroup = selectionCount >= 2;
  const canUngroup = objs.some((o) => o!.groupId);

  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  // Clamp into the viewport once the menu has measured itself.
  useLayoutEffect(() => {
    if (!menu) return;
    const el = ref.current;
    const w = el?.offsetWidth ?? 200;
    const h = el?.offsetHeight ?? 80;
    const left = Math.min(menu.x, window.innerWidth - w - 8);
    const top = Math.min(menu.y, window.innerHeight - h - 8);
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [menu]);

  // Dismiss on outside-click, scroll, resize, or blur.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [menu, setMenu]);

  if (!menu) return null;

  const run = (fn: () => void) => () => {
    fn();
    setMenu(null);
  };
  const deleteLabel = selectionCount > 1 ? t('contextMenu.deleteN', { n: selectionCount }) : t('contextMenu.deleteOne');

  return (
    <div
      ref={ref}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'fixed',
        left: pos.left,
        top: pos.top,
        zIndex: 1000,
        minWidth: 184,
        padding: 4,
        background: 'var(--panel)',
        border: '1px solid var(--line)',
        borderRadius: 9,
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        userSelect: 'none',
      }}
    >
      <MenuItem onClick={run(() => duplicateSelection())}>
        <Icon>⧉</Icon>{t('contextMenu.duplicate')}
      </MenuItem>
      <MenuItem onClick={run(() => rotateSelection(90))}>
        <Icon>↻</Icon>{t('contextMenu.rotate90')}
      </MenuItem>
      <Divider />
      <MenuItem onClick={run(bringToFront)}>
        <Icon>⤒</Icon>{t('contextMenu.bringToFront')}
      </MenuItem>
      <MenuItem onClick={run(sendToBack)}>
        <Icon>⤓</Icon>{t('contextMenu.sendToBack')}
      </MenuItem>
      <MenuItem onClick={run(() => setLocked(selection, !allLocked))}>
        <Icon>{allLocked ? '🔓' : '🔒'}</Icon>{allLocked ? t('contextMenu.unlock') : t('contextMenu.lock')}
      </MenuItem>
      <Divider />
      {canGroup && (
        <MenuItem onClick={run(groupSelection)}>
          <Icon>⊞</Icon>{t('contextMenu.group')}
        </MenuItem>
      )}
      {canUngroup && (
        <MenuItem onClick={run(ungroupSelection)}>
          <Icon>⊟</Icon>{t('contextMenu.ungroup')}
        </MenuItem>
      )}
      {(canGroup || canUngroup) && <Divider />}
      <MenuItem danger onClick={run(deleteSelection)}>
        <Icon>🗑</Icon>{deleteLabel}
      </MenuItem>
    </div>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return <span aria-hidden style={{ width: 16, display: 'inline-block' }}>{children}</span>;
}

function Divider() {
  return <div style={{ height: 1, background: 'var(--line)', margin: '4px 6px' }} />;
}

function MenuItem({
  children,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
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
        gap: 8,
        width: '100%',
        textAlign: 'left',
        padding: '7px 10px',
        border: 'none',
        borderRadius: 6,
        background: hover ? (danger ? 'rgba(224,106,90,0.16)' : 'var(--panel-2)') : 'transparent',
        color: danger ? 'var(--danger)' : 'var(--text)',
        fontSize: 13,
      }}
    >
      {children}
    </button>
  );
}
