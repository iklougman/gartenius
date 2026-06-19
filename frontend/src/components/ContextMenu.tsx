'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEditor } from '@/editor/store';

// Right-click menu rendered as a DOM overlay (outside the WebGL canvas). The
// anchor lives in the store as client (CSS px) coords; we clamp it so the menu
// never spills off-screen, then act on the current selection.
export function ContextMenu() {
  const menu = useEditor((s) => s.contextMenu);
  const setMenu = useEditor((s) => s.setContextMenu);
  const selectionCount = useEditor((s) => s.scene.selection.length);
  const deleteSelection = useEditor((s) => s.deleteSelection);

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

  const deleteLabel = selectionCount > 1 ? `Delete ${selectionCount} elements` : 'Delete element';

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
        minWidth: 168,
        padding: 4,
        background: 'var(--panel)',
        border: '1px solid var(--line)',
        borderRadius: 9,
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        userSelect: 'none',
      }}
    >
      <MenuItem
        danger
        onClick={() => {
          deleteSelection();
          setMenu(null);
        }}
      >
        <span aria-hidden style={{ width: 16, display: 'inline-block' }}>🗑</span>
        {deleteLabel}
      </MenuItem>
    </div>
  );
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
