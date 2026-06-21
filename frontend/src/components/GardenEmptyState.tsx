'use client';

import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';

// Centered call-to-action shown over the empty canvas when a project has no plot
// yet (and the create dialog isn't already open). Turns a blank scene into an
// obvious next step.
export function GardenEmptyState() {
  const t = useT();
  const loaded = useEditor((s) => s.loaded);
  const hasPlot = useEditor((s) => s.scene.site.boundary.ring.length >= 3);
  const dialogOpen = useEditor((s) => s.newGardenOpen);
  const setOpen = useEditor((s) => s.setNewGardenOpen);

  if (!loaded || hasPlot || dialogOpen) return null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none', // let the canvas stay interactive around the card
      }}
    >
      <div
        style={{
          pointerEvents: 'auto',
          textAlign: 'center',
          padding: '24px 28px',
          background: 'rgba(24,33,28,0.92)',
          border: '1px solid var(--line)',
          borderRadius: 14,
          boxShadow: '0 16px 50px rgba(0,0,0,0.5)',
          maxWidth: 320,
        }}
      >
        <div style={{ fontSize: 34, lineHeight: 1 }}>🌱</div>
        <div style={{ fontWeight: 700, fontSize: 16, marginTop: 10 }}>{t('emptyState.title')}</div>
        <p className="muted" style={{ fontSize: 13, margin: '6px 0 16px' }}>
          {t('emptyState.subtitle')}
        </p>
        <button className="primary" onClick={() => setOpen(true)} style={{ padding: '9px 16px', fontWeight: 600 }}>
          {t('emptyState.cta')}
        </button>
      </div>
    </div>
  );
}
