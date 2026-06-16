// Mirror of internal/pricing/golden_test.go — both engines must agree on the
// SAME fixture. Run with: `npm test` (vitest). If this fails, the TS and Go
// pricing engines have drifted; reconcile before shipping.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compute, type Rule, type PricedObject, type Context } from './engine';

interface Golden {
  context: Context;
  rules: Rule[];
  objects: PricedObject[];
  expected: { totalCents: number; lines: { ruleId: string; amountCents: number }[] };
}

const fixturePath = fileURLToPath(
  new URL('../../../testdata/pricing/golden.json', import.meta.url),
);

describe('pricing golden fixture', () => {
  const g: Golden = JSON.parse(readFileSync(fixturePath, 'utf8'));

  it('matches the shared expected totals', () => {
    const est = compute(g.objects, g.rules, g.context);

    expect(est.totalCents).toBe(g.expected.totalCents);
    expect(est.lines).toHaveLength(g.expected.lines.length);

    const got = new Map(est.lines.map((l) => [l.ruleId, l.amountCents]));
    for (const want of g.expected.lines) {
      expect(got.get(want.ruleId)).toBe(want.amountCents);
    }
  });
});
