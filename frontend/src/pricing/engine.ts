// ============================================================================
// Client-side pricing mirror.
// ----------------------------------------------------------------------------
// This MUST stay semantically identical to internal/pricing/engine.go:
//   - same Basis values and quantity mapping
//   - same specificity scoring (contractor > season > region > global)
//   - same tie-break (priority, then most recent validFrom)
//   - same integer money math (cents, half-up rounding) — NO floats
//
// It exists only for instant UI feedback ("estimate"). The server result is
// authoritative and reconciles on save/quote. The long-term plan (see the
// architecture doc) is to compile ONE evaluator to WASM and run it both
// places; until then, this file and engine.go are kept in lockstep and a
// shared golden-test fixture guards drift.
// ============================================================================

import { Mm2, Mm } from '../editor/scene';

// 'fixed' = a flat price per object (count-independent), for structure blocks
// whose geometry is a footprint polygon (which has no vertex count).
// 'layer_volume' / 'post_count' are DERIVED assembly bases: quantity is computed
// from another measured quantity plus the rule's paramMm, so one object expands
// into a bill-of-materials (paving → surface + sub-base + bedding; fence →
// panels + posts + foundations). MUST match internal/pricing/engine.go.
export type Basis =
  | 'unit'
  | 'area'
  | 'perimeter'
  | 'volume'
  | 'fixed'
  | 'layer_volume'
  | 'post_count';

/** Quantities in milli-units so math stays integer-exact (37.5 -> 37500). */
export interface Measurement {
  areaMilliM2: number;
  perimeterMilliM: number;
  lengthMilliM: number;
  volumeMilliM3: number;
  count: number;
}

export interface PricingAttributes {
  material: string;
  quality: string;
  maintenance: string;
}

export interface PricedObject {
  id: string;
  productId?: string;
  measure: Measurement;
  attributes?: PricingAttributes;
}

// Attribute multipliers (material × quality × maintenance) — MUST match the Go
// engine. Each line's amount is multiplied by the object's combined factor.
const MATERIAL_MULT: Record<string, number> = { basic: 1.0, standard: 1.4, premium: 1.9 };
const QUALITY_MULT: Record<string, number> = { cheap: 0.85, medium: 1.0, high: 1.3 };
const MAINT_MULT: Record<string, number> = { low: 1.0, medium: 1.1, high: 1.25 };

/** Combined attribute factor in per-mille (1.0 → 1000), integer for exact math. */
function attrFactorMilli(a?: PricingAttributes): number {
  if (!a) return 1000;
  const f =
    (MATERIAL_MULT[a.material] ?? 1) *
    (QUALITY_MULT[a.quality] ?? 1) *
    (MAINT_MULT[a.maintenance] ?? 1);
  return Math.round(f * 1000);
}

export interface Rule {
  id: string;
  kind: 'material' | 'labor';
  task?: string; // labor only
  component?: string; // assembly part (e.g. tragschicht, pfosten); undefined = single line
  productId: string;
  basis: Basis;
  paramMm?: number; // basis param: layer thickness / post spacing (mm)
  rateCents: number;
  region?: string; // undefined = global default
  season?: string;
  contractor?: string;
  validFrom: string; // ISO date
  validTo?: string; // ISO date, exclusive
  priority: number;
  version: number;
}

export interface Context {
  region: string;
  season?: string;
  contractor?: string;
  at: string; // ISO valuation date
}

export interface LineItem {
  objectId: string;
  description: string;
  kind: 'material' | 'labor';
  task?: string;
  basis: Basis;
  quantityMilli: number;
  unit: string;
  rateCents: number;
  amountCents: number;
  ruleId: string;
  ruleVersion: number;
}

export interface Estimate {
  lines: LineItem[];
  totalCents: number;
  currency: 'EUR';
}

// ── quantity selection (mirror of Measurement.quantityFor) ──────────────────
function quantityFor(m: Measurement, r: Rule): { qtyMilli: number; unit: string } {
  switch (r.basis) {
    case 'area':
      return { qtyMilli: m.areaMilliM2, unit: 'm2' };
    case 'perimeter':
      return m.lengthMilliM > 0
        ? { qtyMilli: m.lengthMilliM, unit: 'm' }
        : { qtyMilli: m.perimeterMilliM, unit: 'm' };
    case 'volume':
      return { qtyMilli: m.volumeMilliM3, unit: 'm3' };
    case 'unit':
      return { qtyMilli: m.count * 1000, unit: 'each' };
    case 'fixed':
      return { qtyMilli: 1000, unit: 'block' }; // always exactly 1
    case 'layer_volume':
      // milliM3 = areaMilliM2 × paramMm(thickness mm) / 1000
      return { qtyMilli: mulDiv(m.areaMilliM2, r.paramMm ?? 0, 1000), unit: 'm3' };
    case 'post_count': {
      // posts = ⌊length / spacing⌋ + 1 (lengthMilliM and paramMm share ×1000)
      const spacing = r.paramMm ?? 0;
      if (spacing <= 0 || m.lengthMilliM <= 0) return { qtyMilli: 0, unit: 'Stk' };
      const count = Math.trunc(m.lengthMilliM / spacing) + 1;
      return { qtyMilli: count * 1000, unit: 'Stk' };
    }
  }
}

// ── rule resolution (mirror of resolve/moreSpecific/applicableTo) ───────────
const day = (iso: string) => Date.parse(iso);

function applicable(r: Rule, productId: string, c: Context): boolean {
  if (r.productId !== productId) return false;
  const at = day(c.at);
  if (at < day(r.validFrom)) return false;
  if (r.validTo && at >= day(r.validTo)) return false; // exclusive upper bound
  if (r.region && r.region !== c.region) return false;
  if (r.season && r.season !== c.season) return false;
  if (r.contractor && r.contractor !== c.contractor) return false;
  return true;
}

function specificity(r: Rule): number {
  return (r.contractor ? 8 : 0) + (r.season ? 4 : 0) + (r.region ? 2 : 0);
}

function moreSpecific(a: Rule, b: Rule): boolean {
  const sa = specificity(a);
  const sb = specificity(b);
  if (sa !== sb) return sa > sb;
  if (a.priority !== b.priority) return a.priority > b.priority;
  return day(a.validFrom) > day(b.validFrom);
}

function resolve(rules: Rule[], productId: string, c: Context): Rule[] {
  const best = new Map<string, Rule>();
  for (const r of rules) {
    if (!applicable(r, productId, c)) continue;
    const key = `${r.kind}|${r.task ?? ''}|${r.component ?? ''}|${r.basis}`;
    const cur = best.get(key);
    if (!cur || moreSpecific(r, cur)) best.set(key, r);
  }
  return [...best.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
    if ((a.task ?? '') !== (b.task ?? '')) return (a.task ?? '').localeCompare(b.task ?? '');
    return (a.component ?? '').localeCompare(b.component ?? '');
  });
}

// ── integer money: amount = rate * qtyMilli / 1000, half-up (mirror mulDiv) ─
function mulDiv(a: number, b: number, d: number): number {
  // JS numbers are exact integers up to 2^53; our magnitudes stay well below.
  const n = a * b;
  const half = Math.trunc(d / 2);
  return n >= 0 ? Math.trunc((n + half) / d) : -Math.trunc((-n + half) / d);
}

export type ProductNamer = (productId: string) => string;

export function compute(
  objects: PricedObject[],
  rules: Rule[],
  ctx: Context,
  name?: ProductNamer,
): Estimate {
  const byProduct = new Map<string, Rule[]>();
  for (const r of rules) {
    const arr = byProduct.get(r.productId) ?? [];
    arr.push(r);
    byProduct.set(r.productId, arr);
  }

  const lines: LineItem[] = [];
  let total = 0;

  for (const obj of objects) {
    if (!obj.productId) continue;
    const factor = attrFactorMilli(obj.attributes);
    for (const r of resolve(byProduct.get(obj.productId) ?? [], obj.productId, ctx)) {
      const { qtyMilli, unit } = quantityFor(obj.measure, r);
      if (qtyMilli === 0) continue;
      const amount = mulDiv(mulDiv(r.rateCents, qtyMilli, 1000), factor, 1000);
      lines.push({
        objectId: obj.id,
        description: describe(obj.productId, r, name),
        kind: r.kind,
        task: r.task,
        basis: r.basis,
        quantityMilli: qtyMilli,
        unit,
        rateCents: r.rateCents,
        amountCents: amount,
        ruleId: r.id,
        ruleVersion: r.version,
      });
      total += amount;
    }
  }
  return { lines, totalCents: total, currency: 'EUR' };
}

function describe(productId: string, r: Rule, name?: ProductNamer): string {
  const base = name ? name(productId) : productId;
  if (r.component) return `${base} — ${r.component}`;
  return r.kind === 'labor' ? `${base} — ${r.task}` : `${base} — material`;
}

/** Bridge from a scene Measurement (Mm/Mm2) to the milli-unit pricing input. */
export function toPricingMeasure(m: {
  areaMm2: Mm2;
  netAreaMm2?: Mm2;
  perimeterMm: Mm;
  lengthMm: Mm;
  volumeMm3: number;
  count: number;
}): Measurement {
  // mm² -> milli-m²  is  / 1000  (1 m² = 1e6 mm²; milli-m² = 1e3 per m²).
  // Use TRUNCATION to match the server exactly (Go integer division in
  // quote.parseObjects / seed.PricingMeasure), so client estimate == quote.
  // Bill the NET (overlap-subtracted) area so covered regions count once.
  return {
    areaMilliM2: Math.trunc((m.netAreaMm2 ?? m.areaMm2) / 1000),
    perimeterMilliM: Math.trunc(m.perimeterMm),
    lengthMilliM: Math.trunc(m.lengthMm),
    volumeMilliM3: Math.trunc(m.volumeMm3 / 1_000_000),
    count: m.count,
  };
}
