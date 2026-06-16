import { describe, it, expect } from 'vitest';
import { compute, type PricedObject, type Rule } from './engine';

// Attribute multipliers must match the Go engine (internal/pricing/engine.go).
const rule: Rule = {
  id: 'r', kind: 'material', productId: 'pp', basis: 'area',
  rateCents: 1000, validFrom: '2026-01-01', priority: 0, version: 1,
};
const ctx = { region: 'DE-BY', at: '2026-06-16' };

const obj = (attrs: PricedObject['attributes']): PricedObject => ({
  id: 'o', productId: 'pp',
  measure: { areaMilliM2: 1000, perimeterMilliM: 0, lengthMilliM: 0, volumeMilliM3: 0, count: 0 },
  attributes: attrs,
});

describe('attribute multipliers', () => {
  it('standard/medium/low → ×1.4', () => {
    const est = compute([obj({ material: 'standard', quality: 'medium', maintenance: 'low' })], [rule], ctx);
    expect(est.totalCents).toBe(1400); // 1000 × 1.4
  });

  it('premium/high/high → ×1.9×1.3×1.25', () => {
    const est = compute([obj({ material: 'premium', quality: 'high', maintenance: 'high' })], [rule], ctx);
    // 1.9*1.3*1.25 = 3.0875 → 3087 (same float result as the Go engine: lockstep)
    expect(est.totalCents).toBe(3087);
  });

  it('no attributes → ×1 (factor 1000)', () => {
    const est = compute([{ id: 'o', productId: 'pp', measure: obj({ material: '', quality: '', maintenance: '' }).measure }], [rule], ctx);
    expect(est.totalCents).toBe(1000);
  });
});
