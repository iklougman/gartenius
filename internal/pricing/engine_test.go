package pricing

import (
	"testing"
	"time"
)

// Reproduces the spec example:
//   Terrace 40 m², Porcelain Tile
//   material   75 €/m²  -> 3000 €
//   install    40 €/m²  -> 1600 €
//   excavation 15 €/m²  ->  600 €
//   total                  5200 €
func TestTerraceEstimate(t *testing.T) {
	at := time.Date(2026, 6, 14, 0, 0, 0, 0, time.UTC)
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

	obj := Object{
		ID:        "obj-1",
		ProductID: "porcelain-tile",
		Measure:   Measurement{AreaMilliM2: 40 * 1000}, // 40.000 m²
	}
	rules := []Rule{
		{ID: "p1", Kind: "material", ProductID: "porcelain-tile", Basis: BasisArea, RateCents: 7500, ValidFrom: from, Version: 1},
		{ID: "l1", Kind: "labor", Task: "installation", ProductID: "porcelain-tile", Basis: BasisArea, RateCents: 4000, ValidFrom: from, Version: 1},
		{ID: "l2", Kind: "labor", Task: "excavation", ProductID: "porcelain-tile", Basis: BasisArea, RateCents: 1500, ValidFrom: from, Version: 1},
	}
	ctx := Context{Region: "DE-BY", At: at}

	est := Compute([]Object{obj}, rules, ctx, nil)

	if got := est.TotalCents; got != 520000 {
		t.Fatalf("total = %d cents, want 520000 (5200 €)", got)
	}
	if len(est.Lines) != 3 {
		t.Fatalf("got %d line items, want 3", len(est.Lines))
	}
}

// Regional override must beat the global default via specificity.
func TestRegionalOverrideWins(t *testing.T) {
	at := time.Date(2026, 6, 14, 0, 0, 0, 0, time.UTC)
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

	obj := Object{ID: "o", ProductID: "grass", Measure: Measurement{AreaMilliM2: 100 * 1000}}
	rules := []Rule{
		{ID: "global", Kind: "material", ProductID: "grass", Basis: BasisArea, RateCents: 1000, ValidFrom: from, Version: 1},
		{ID: "bayern", Kind: "material", ProductID: "grass", Basis: BasisArea, RateCents: 1200, Region: "DE-BY", ValidFrom: from, Version: 1},
	}

	est := Compute([]Object{obj}, rules, Context{Region: "DE-BY", At: at}, nil)
	if len(est.Lines) != 1 {
		t.Fatalf("expected single resolved line, got %d", len(est.Lines))
	}
	if est.Lines[0].RuleID != "bayern" {
		t.Fatalf("regional rule should win, got %s", est.Lines[0].RuleID)
	}
	if est.TotalCents != 120000 { // 1200 cents/m² * 100 m²
		t.Fatalf("total = %d, want 120000", est.TotalCents)
	}
}

// A future-dated price must not apply before its valid_from.
func TestFuturePriceNotYetActive(t *testing.T) {
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	future := time.Date(2026, 9, 1, 0, 0, 0, 0, time.UTC)
	obj := Object{ID: "o", ProductID: "grass", Measure: Measurement{AreaMilliM2: 10 * 1000}}
	rules := []Rule{
		{ID: "now", Kind: "material", ProductID: "grass", Basis: BasisArea, RateCents: 1000, ValidFrom: from, ValidTo: &future, Version: 1},
		{ID: "later", Kind: "material", ProductID: "grass", Basis: BasisArea, RateCents: 1500, ValidFrom: future, Version: 2},
	}
	est := Compute([]Object{obj}, rules, Context{Region: "DE-BY", At: time.Date(2026, 6, 14, 0, 0, 0, 0, time.UTC)}, nil)
	if est.Lines[0].RuleID != "now" {
		t.Fatalf("active price should be 'now', got %s", est.Lines[0].RuleID)
	}
}
