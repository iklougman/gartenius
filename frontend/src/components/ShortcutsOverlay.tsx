'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n';

// Keyboard-shortcut cheat sheet, toggled with "?" (and closed with Esc). Replaces
// the old cramped one-line hint with a discoverable reference.
const SHORTCUTS: [string, string][] = [
  ['V', 'shortcuts.selectTool'],
  ['Esc', 'shortcuts.cancel'],
  ['Del / Backspace', 'shortcuts.delete'],
  ['⌘/Ctrl + Z', 'shortcuts.undo'],
  ['⌘/Ctrl + ⇧ + Z', 'shortcuts.redo'],
  ['⌘/Ctrl + A', 'shortcuts.selectAll'],
  ['⌘/Ctrl + D', 'shortcuts.duplicate'],
  ['⌘/Ctrl + C / V', 'shortcuts.copyPaste'],
  ['⌘/Ctrl + G', 'shortcuts.group'],
  ['Alt + drag', 'shortcuts.dragCopy'],
  ['Shift', 'shortcuts.lockAngle'],
  ['[ / ]', 'shortcuts.rotateGhost'],
  ['Drag', 'shortcuts.boxSelect'],
  ['Right-drag', 'shortcuts.orbit'],
];

export function ShortcutsOverlay() {
  const t = useT();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return; // don't hijack typing
      if (e.key === '?') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0,0,0,0.45)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(460px, 92vw)',
          padding: 18,
          background: 'var(--panel)',
          border: '1px solid var(--line)',
          borderRadius: 12,
          boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <strong>{t('shortcuts.title')}</strong>
          <button onClick={() => setOpen(false)}>✕</button>
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
              <span className="muted">{t(v)}</span>
              <kbd
                style={{
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: 12,
                  background: 'var(--panel-2)',
                  border: '1px solid var(--line)',
                  borderRadius: 6,
                  padding: '1px 7px',
                  whiteSpace: 'nowrap',
                }}
              >
                {k}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
