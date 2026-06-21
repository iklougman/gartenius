'use client';

import { useEditor } from '@/editor/store';
import { rawBounds, resizeBox, resizeLength, setPathWidth, translateGeometry } from '@/editor/factory';
import { useT } from '@/i18n';
import type { GardenObject } from '@/editor/scene';

// Exact resize. Values are in metres with centimetre precision (0.01 m = 1 cm,
// the smallest unit). The scene model stays integer-mm; we snap edits to the
// nearest cm and commit a single undoable command.
const toMm = (metres: number) => Math.round(metres * 100) * 10; // m → cm → mm
const fmt = (mm: number) => (mm / 1000).toFixed(2);

export function DimensionsPanel() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const commit = useEditor((s) => s.commitObjectGeometry);
  const rotateSelection = useEditor((s) => s.rotateSelection);

  if (scene.selection.length !== 1) return null;
  const obj = scene.objects[scene.selection[0]];
  if (!obj) return null;

  const b = rawBounds(obj.geometry);

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {t('dimensions.title')} <span style={{ textTransform: 'none' }}>{t('dimensions.precision')}</span>
      </div>
      <Fields obj={obj} commit={commit} t={t} />

      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <NumberRow
          label="X"
          mmValue={b.minX}
          min={-1e6}
          onCommit={(m) => commit(obj.id, translateGeometry(obj.geometry, toMm(m) - b.minX, 0), 'Move X')}
        />
        <NumberRow
          label="Y"
          mmValue={b.minY}
          min={-1e6}
          onCommit={(m) => commit(obj.id, translateGeometry(obj.geometry, 0, toMm(m) - b.minY), 'Move Y')}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
        <span className="muted">{t('dimensions.rotate')}</span>
        <span style={{ display: 'flex', gap: 4 }}>
          <button onClick={() => rotateSelection(-15)} title="Rotate −15°">−15°</button>
          <button onClick={() => rotateSelection(15)} title="Rotate +15°">+15°</button>
          <button onClick={() => rotateSelection(90)} title="Rotate 90°">90°</button>
        </span>
      </div>
    </div>
  );
}

function Fields({
  obj,
  commit,
  t,
}: {
  obj: GardenObject;
  commit: (id: string, g: GardenObject['geometry'], label: string) => void;
  t: (k: string) => string;
}) {
  const g = obj.geometry;

  if (g.kind === 'polygon') {
    const b = rawBounds(g);
    const w = b.maxX - b.minX;
    const d = b.maxY - b.minY;
    return (
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <NumberRow
          label={t('dimensions.width')}
          mmValue={w}
          onCommit={(m) => commit(obj.id, resizeBox(g, toMm(m), d), 'Resize width')}
        />
        <NumberRow
          label={t('dimensions.depth')}
          mmValue={d}
          onCommit={(m) => commit(obj.id, resizeBox(g, w, toMm(m)), 'Resize depth')}
        />
      </div>
    );
  }

  if (g.kind === 'path') {
    return (
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <NumberRow
          label={t('dimensions.length')}
          mmValue={obj.measure.lengthMm}
          onCommit={(m) => commit(obj.id, resizeLength(g, toMm(m)), 'Resize length')}
        />
        <NumberRow
          label={t('dimensions.width')}
          mmValue={g.width}
          min={0.1}
          onCommit={(m) => commit(obj.id, setPathWidth(g, toMm(m)), 'Set width')}
        />
      </div>
    );
  }

  if (g.kind === 'fence') {
    return (
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <NumberRow
          label={t('dimensions.length')}
          mmValue={obj.measure.lengthMm}
          onCommit={(m) => commit(obj.id, resizeLength(g, toMm(m)), 'Resize length')}
        />
      </div>
    );
  }

  return <p className="muted" style={{ fontSize: 12, margin: '8px 0 0' }}>{t('dimensions.noSize')}</p>;
}

function NumberRow({
  label,
  mmValue,
  min = 0.01,
  onCommit,
}: {
  label: string;
  mmValue: number;
  min?: number;
  onCommit: (metres: number) => void;
}) {
  const apply = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const v = parseFloat((e.target as HTMLInputElement).value);
    if (!Number.isFinite(v) || v < min) return;
    if (toMm(v) !== mmValue) onCommit(v);
  };
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <span className="muted">{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <input
          // key forces the input to reset to the latest value after external edits
          key={`${label}-${mmValue}`}
          type="number"
          step={0.01}
          min={min}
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
