package quote

import (
	"context"
	"testing"
	"time"

	"github.com/lawn-rider/backend/internal/catalog"
	"github.com/lawn-rider/backend/internal/pricing"
)

type fakeProjects struct {
	doc     []byte
	region  string
	version int64
}

func (f fakeProjects) ProjectDoc(context.Context, string) ([]byte, string, int64, error) {
	return f.doc, f.region, f.version, nil
}

type fakeCatalog struct{ bundle catalog.Bundle }

func (f fakeCatalog) Bundle(context.Context, string) (catalog.Bundle, error) {
	return f.bundle, nil
}

type fakeStore struct{ saved Quote }

func (f *fakeStore) SaveQuote(_ context.Context, q Quote) error { f.saved = q; return nil }
func (f *fakeStore) GetQuote(context.Context, string) (Quote, error) {
	return f.saved, nil
}

// A terrace of 40 m² priced like the canonical spec example must freeze to
// 5,200 € across 3 line items, pinned to the catalog version, at the project's
// current version.
func TestFreezeTerraceQuote(t *testing.T) {
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	doc := []byte(`{"objects":{"o1":{"id":"o1","productId":"porcelain-tile",
		"measure":{"areaMm2":40000000,"perimeterMm":0,"lengthMm":0,"count":0,"volumeMm3":0}}}}`)

	rules := []pricing.Rule{
		{ID: "p1", Kind: "material", ProductID: "porcelain-tile", Basis: pricing.BasisArea, RateCents: 7500, ValidFrom: from, Version: 1},
		{ID: "l1", Kind: "labor", Task: "installation", ProductID: "porcelain-tile", Basis: pricing.BasisArea, RateCents: 4000, ValidFrom: from, Version: 1},
		{ID: "l2", Kind: "labor", Task: "excavation", ProductID: "porcelain-tile", Basis: pricing.BasisArea, RateCents: 1500, ValidFrom: from, Version: 1},
	}

	store := &fakeStore{}
	svc := NewService(
		fakeProjects{doc: doc, region: "DE-BY", version: 7},
		fakeCatalog{bundle: catalog.Bundle{Region: "DE-BY", CatalogVersion: 3, Rules: rules}},
		store,
		func() string { return "quote-1" },
	)

	q, err := svc.Create(context.Background(), "proj-1", "", "summer")
	if err != nil {
		t.Fatal(err)
	}
	if q.TotalCents != 520000 {
		t.Fatalf("total = %d, want 520000 (5200 €)", q.TotalCents)
	}
	if len(q.Lines) != 3 {
		t.Fatalf("lines = %d, want 3", len(q.Lines))
	}
	if q.AtSeq != 7 {
		t.Fatalf("atSeq = %d, want 7 (project version)", q.AtSeq)
	}
	if q.CatalogVersion != 3 {
		t.Fatalf("catalogVersion = %d, want 3 (pinned)", q.CatalogVersion)
	}
	if store.saved.ID != "quote-1" {
		t.Fatalf("quote not persisted")
	}
}

// Overlap netting: a 40 m² surface half-covered from above (netAreaMm2 = 20 m²)
// must be billed on the NET area, not the raw footprint. A doc WITHOUT the field
// (older client) falls back to the raw area.
func TestQuoteBillsNetArea(t *testing.T) {
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	rules := []pricing.Rule{
		{ID: "m1", Kind: "material", ProductID: "tile", Basis: pricing.BasisArea, RateCents: 7500, ValidFrom: from, Version: 1},
	}
	bundle := catalog.Bundle{Region: "DE-BY", CatalogVersion: 1, Rules: rules}

	cases := []struct {
		name      string
		doc       string
		wantCents int64
	}{
		{
			name:      "nets to half when covered",
			doc:       `{"objects":{"o1":{"id":"o1","productId":"tile","measure":{"areaMm2":40000000,"netAreaMm2":20000000}}}}`,
			wantCents: 150000, // 20 m² × 7500
		},
		{
			name:      "fully covered bills zero (present and zero, not fallback)",
			doc:       `{"objects":{"o1":{"id":"o1","productId":"tile","measure":{"areaMm2":40000000,"netAreaMm2":0}}}}`,
			wantCents: 0,
		},
		{
			name:      "absent netAreaMm2 falls back to raw area",
			doc:       `{"objects":{"o1":{"id":"o1","productId":"tile","measure":{"areaMm2":40000000}}}}`,
			wantCents: 300000, // 40 m² × 7500
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			svc := NewService(
				fakeProjects{doc: []byte(tc.doc), region: "DE-BY", version: 1},
				fakeCatalog{bundle: bundle},
				&fakeStore{},
				func() string { return "q" },
			)
			q, err := svc.Create(context.Background(), "p", "", "")
			if err != nil {
				t.Fatal(err)
			}
			if q.TotalCents != tc.wantCents {
				t.Fatalf("total = %d, want %d", q.TotalCents, tc.wantCents)
			}
		})
	}
}

// Objects without a product (unpriced placeholders) are skipped.
func TestUnpricedObjectsSkipped(t *testing.T) {
	doc := []byte(`{"objects":{"o1":{"id":"o1","measure":{"areaMm2":10000000}}}}`)
	svc := NewService(
		fakeProjects{doc: doc, region: "DE-BY", version: 1},
		fakeCatalog{bundle: catalog.Bundle{}},
		&fakeStore{},
		func() string { return "q" },
	)
	q, err := svc.Create(context.Background(), "p", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if q.TotalCents != 0 || len(q.Lines) != 0 {
		t.Fatalf("expected empty quote, got total=%d lines=%d", q.TotalCents, len(q.Lines))
	}
}
