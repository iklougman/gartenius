'use client';

import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';
import { fmtEuro } from './PricingPanel';

// Freezes the project into a server-authoritative quote (pinned catalog version,
// persisted line items) — the "submit for execution" step.
export function QuotePanel() {
  const t = useT();
  const quote = useEditor((s) => s.quote);
  const quoting = useEditor((s) => s.quoting);
  const generateQuote = useEditor((s) => s.generateQuote);
  const catalog = useEditor((s) => s.catalog);

  return (
    <div style={{ padding: 12 }}>
      <button
        className="primary"
        style={{ width: '100%' }}
        disabled={quoting || !catalog}
        onClick={() => void generateQuote()}
      >
        {quoting ? t('quote.generating') : t('quote.generate')}
      </button>

      {quote && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong>{t('quote.quote')}</strong>
            <span className="muted" style={{ fontSize: 11 }}>
              v{quote.atSeq} · catalog {quote.catalogVersion}
            </span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '4px 0' }}>
            {fmtEuro(quote.totalCents)}
          </div>
          <div style={{ maxHeight: 160, overflowY: 'auto', fontSize: 12, display: 'grid', gap: 3 }}>
            {quote.lines.map((l, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span className="muted">{l.kind}{l.task ? ` · ${l.task}` : ''}</span>
                <span className="mono">{fmtEuro(l.amountCents)}</span>
              </div>
            ))}
          </div>
          <button style={{ width: '100%', marginTop: 8 }} onClick={() => window.print()}>
            {t('quote.print')}
          </button>
        </div>
      )}
    </div>
  );
}
