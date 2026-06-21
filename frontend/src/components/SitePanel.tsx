'use client';

import { useEditor } from '@/editor/store';
import { rawBounds } from '@/editor/factory';
import { toM2 } from '@/geometry/measure';
import { useT } from '@/i18n';

// Property/site panel: define the plot you're planning. Either draw the boundary
// freehand ("Redraw boundary") or type an exact rectangular width × depth. Both
// commit a single undoable `set_site` command and refit the camera.
const toMm = (metres: number) => Math.round(metres * 100) * 10; // m → cm → mm
const fmt = (mm: number) => (mm / 1000).toFixed(2);

export function SitePanel() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const setPlotSize = useEditor((s) => s.setSitePlotSize);
  const setTool = useEditor((s) => s.setTool);
  const setNewGardenOpen = useEditor((s) => s.setNewGardenOpen);

  const ring = scene.site.boundary.ring;
  const hasPlot = ring.length >= 3;
  const b = hasPlot ? rawBounds({ kind: 'polygon', ring }) : null;
  const w = b ? b.maxX - b.minX : 0;
  const d = b ? b.maxY - b.minY : 0;

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {t('site.title')} <span style={{ textTransform: 'none' }}>· {toM2(scene.site.areaMm2).toFixed(1)} m²</span>
      </div>

      {hasPlot ? (
        <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          <NumberRow label={t('site.width')} mmValue={w} onCommit={(m) => setPlotSize(toMm(m), d)} />
          <NumberRow label={t('site.depth')} mmValue={d} onCommit={(m) => setPlotSize(w, toMm(m))} />
          <button onClick={() => setTool({ kind: 'draw-boundary' })} style={{ marginTop: 2 }}>
            {t('site.redrawBoundary')}
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 10, display: 'grid', gap: 8, justifyItems: 'start' }}>
          <p className="muted" style={{ fontSize: 12, margin: 0 }}>
            {t('site.defineHint')}
          </p>
          <button className="primary" onClick={() => setNewGardenOpen(true)}>
            {t('site.createGarden')}
          </button>
          <button onClick={() => setTool({ kind: 'draw-boundary' })} style={{ fontSize: 12 }}>
            {t('site.drawFreehand')}
          </button>
        </div>
      )}
    </div>
  );
}

function NumberRow({
  label,
  mmValue,
  onCommit,
}: {
  label: string;
  mmValue: number;
  onCommit: (metres: number) => void;
}) {
  const apply = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const v = parseFloat((e.target as HTMLInputElement).value);
    if (!Number.isFinite(v) || v < 0.1) return;
    if (toMm(v) !== mmValue) onCommit(v);
  };
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <span className="muted">{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <input
          key={`${label}-${mmValue}`}
          type="number"
          step={0.01}
          min={0.1}
          defaultValue={fmt(mmValue)}
          onBlur={apply}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
          style={{
            width: 72,
            textAlign: 'right',
            background: 'var(--panel-2)',
            color: 'var(--text)',
            border: '1px solid var(--line)',
            borderRadius: 6,
            padding: '4px 6px',
            fontFamily: 'ui-monospace, monospace',
          }}
        />
        <span className="muted" style={{ fontSize: 12 }}>m</span>
      </span>
    </label>
  );
}
