'use client';

import { useEditor } from '@/editor/store';
import { fmtArea, fmtLength, toM2 } from '@/geometry/measure';
import { metaFor, CATEGORIES } from '@/editor/catalog';
import { useT } from '@/i18n';
import type { GardenObject } from '@/editor/scene';

// Live measurements: the selected element's exact dimensions + ground coverage.
// Numbers come straight from the geometry engine — exact after any transform.
export function MeasurementHUD() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const selected = scene.selection
    .map((id) => scene.objects[id])
    .filter((o): o is GardenObject => !!o);

  const objs = Object.values(scene.objects);
  const siteM2 = toM2(scene.site.areaMm2);

  // ground coverage by type (area / site area)
  const groundByType = new Map<string, number>();
  for (const o of objs) {
    if (o.category !== 'ground') continue;
    groundByType.set(o.type, (groundByType.get(o.type) ?? 0) + toM2(o.measure.netAreaMm2));
  }
  const coverage = [...groundByType.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {t('measurements.title')}
      </div>

      {selected.length === 1 ? (
        <Detail obj={selected[0]} t={t} />
      ) : selected.length > 1 ? (
        <p style={{ margin: '8px 0' }}>{t('measurements.selectedN', { n: selected.length })}</p>
      ) : (
        <p className="muted" style={{ fontSize: 12, margin: '8px 0' }}>
          {t('measurements.selectHint')}
        </p>
      )}

      <div style={{ marginTop: 10, fontSize: 13, display: 'grid', gap: 4 }}>
        <Row label={t('measurements.site')} value={`${siteM2.toFixed(1)} m²`} />
      </div>

      {coverage.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>
            {t('measurements.groundCoverage')}
          </div>
          <div style={{ marginTop: 6, fontSize: 13, display: 'grid', gap: 4 }}>
            {coverage.map(([type, m2]) => (
              <Row
                key={type}
                label={`${metaFor(type as GardenObject['type']).emoji} ${metaFor(type as GardenObject['type']).label}`}
                value={siteM2 > 0 ? `${Math.round((m2 / siteM2) * 100)}% · ${m2.toFixed(1)} m²` : `${m2.toFixed(1)} m²`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ obj, t }: { obj: GardenObject; t: (k: string, p?: Record<string, string | number>) => string }) {
  const meta = metaFor(obj.type);
  const g = obj.geometry;
  const m = obj.measure;
  const hasArea = g.kind === 'polygon' || g.kind === 'path';
  // Net (billable) area differs from the footprint when something overlaps from
  // above; surface both so the discount is visible.
  const covered = hasArea && m.netAreaMm2 < m.areaMm2;
  const category = CATEGORIES.find((c) => c.category === obj.category)?.label ?? obj.category;
  return (
    <div style={{ margin: '8px 0', fontSize: 13, display: 'grid', gap: 4 }}>
      <div style={{ fontWeight: 600 }}>
        {meta.emoji} {meta.label} <span className="muted" style={{ fontWeight: 400, fontSize: 11 }}>· {category}</span>
      </div>
      {hasArea && <Row label={covered ? t('measurements.billableArea') : t('measurements.area')} value={fmtArea(m.netAreaMm2)} />}
      {covered && <Row label={t('measurements.footprint')} value={fmtArea(m.areaMm2)} />}
      {g.kind === 'polygon' && <Row label={t('measurements.perimeter')} value={fmtLength(m.perimeterMm)} />}
      {(g.kind === 'fence' || g.kind === 'path') && <Row label={t('measurements.length')} value={fmtLength(m.lengthMm)} />}
      {g.kind === 'point' && <Row label={t('measurements.type')} value={t('measurements.marker')} />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
      <span className="muted">{label}</span>
      <span className="mono">{value}</span>
    </div>
  );
}
