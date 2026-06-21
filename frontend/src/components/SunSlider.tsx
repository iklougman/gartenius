'use client';

import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';

// Time-of-day sun control (a "sun study"): drags the sun across the sky so you
// can see where shadows fall at any hour. Hidden in 2D (no shadows to read).
function label(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function SunSlider() {
  const t = useT();
  const sunHour = useEditor((s) => s.sunHour);
  const setSunHour = useEditor((s) => s.setSunHour);
  const view2d = useEditor((s) => s.view2d);
  if (view2d) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 12,
        right: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 10px',
        background: 'var(--panel)',
        border: '1px solid var(--line)',
        borderRadius: 9,
        boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
        zIndex: 5,
      }}
    >
      <span aria-hidden style={{ fontSize: 14 }}>☀️</span>
      <input
        type="range"
        min={5}
        max={21}
        step={0.5}
        value={sunHour}
        onChange={(e) => setSunHour(parseFloat(e.target.value))}
        aria-label={t('sun.timeOfDay')}
        style={{ width: 120 }}
      />
      <span className="mono" style={{ fontSize: 12, width: 38, textAlign: 'right' }}>{label(sunHour)}</span>
    </div>
  );
}
