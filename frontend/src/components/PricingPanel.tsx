'use client';

import { useMemo } from 'react';
import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';
import { compute, toPricingMeasure, type PricedObject } from '@/pricing/engine';

export const fmtEuro = (cents: number) =>
  (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

// Real-time cost estimate, computed in the browser with the same engine the
// server uses for quotes (shared semantics, golden-tested). Updates instantly
// as elements are drawn or edited.
export function PricingPanel() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const catalog = useEditor((s) => s.catalog);

  const estimate = useMemo(() => {
    if (!catalog) return null;
    const objects: PricedObject[] = Object.values(scene.objects).map((o) => ({
      id: o.id,
      productId: o.productId,
      measure: toPricingMeasure(o.measure),
      attributes: o.attributes,
    }));
    const name = (id: string) => catalog.products.find((p) => p.id === id)?.name ?? id;
    return compute(
      objects,
      catalog.rules,
      { region: scene.region, season: 'summer', at: new Date().toISOString().slice(0, 10) },
      name,
    );
  }, [scene.objects, catalog, scene.region]);

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {t('pricing.title')}
      </div>

      {!estimate ? (
        <p className="muted" style={{ fontSize: 12 }}>{t('pricing.unavailable')}</p>
      ) : (
        <>
          <div style={{ fontSize: 26, fontWeight: 700, margin: '6px 0' }}>
            {fmtEuro(estimate.totalCents)}
          </div>
          <div style={{ maxHeight: 180, overflowY: 'auto', fontSize: 12, display: 'grid', gap: 3 }}>
            {estimate.lines.length === 0 && (
              <span className="muted">{t('pricing.drawToSee')}</span>
            )}
            {estimate.lines.map((l, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {l.description}
                  {l.task ? ` · ${l.task}` : ''}
                </span>
                <span className="mono">{fmtEuro(l.amountCents)}</span>
              </div>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 11, marginTop: 6, marginBottom: 0 }}>
            {t('pricing.estimateNote')}
          </p>
        </>
      )}
    </div>
  );
}
