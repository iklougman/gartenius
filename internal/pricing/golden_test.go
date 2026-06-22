package pricing

import (
	"encoding/json"
	"os"
	"testing"
	"time"
)

// Golden fixture shared with the TS mirror (frontend/src/pricing). If the two
// engines drift, one side fails this fixture. Keep ../../testdata/pricing/golden.json
// as the single source of truth for both.
type goldenFile struct {
	Context struct {
		Region     string `json:"region"`
		Season     string `json:"season"`
		Contractor string `json:"contractor"`
		At         string `json:"at"`
	} `json:"context"`
	Rules []struct {
		ID         string `json:"id"`
		Kind       string `json:"kind"`
		Task       string `json:"task"`
		Component  string `json:"component"`
		ProductID  string `json:"productId"`
		Basis      Basis  `json:"basis"`
		ParamMm    int64  `json:"paramMm"`
		RateCents  int64  `json:"rateCents"`
		Region     string `json:"region"`
		Season     string `json:"season"`
		Contractor string `json:"contractor"`
		ValidFrom  string `json:"validFrom"`
		ValidTo    string `json:"validTo"`
		Priority   int    `json:"priority"`
		Version    int    `json:"version"`
	} `json:"rules"`
	Objects []struct {
		ID        string      `json:"id"`
		ProductID string      `json:"productId"`
		Measure   Measurement `json:"measure"`
	} `json:"objects"`
	Expected struct {
		TotalCents int64 `json:"totalCents"`
		Lines      []struct {
			RuleID      string `json:"ruleId"`
			AmountCents int64  `json:"amountCents"`
		} `json:"lines"`
	} `json:"expected"`
}

func TestGoldenFixture(t *testing.T) {
	raw, err := os.ReadFile("../../testdata/pricing/golden.json")
	if err != nil {
		t.Fatal(err)
	}
	var g goldenFile
	if err := json.Unmarshal(raw, &g); err != nil {
		t.Fatal(err)
	}

	parse := func(s string) time.Time {
		if s == "" {
			return time.Time{}
		}
		ts, err := time.Parse("2006-01-02", s)
		if err != nil {
			t.Fatal(err)
		}
		return ts
	}

	rules := make([]Rule, len(g.Rules))
	for i, r := range g.Rules {
		var validTo *time.Time
		if r.ValidTo != "" {
			vt := parse(r.ValidTo)
			validTo = &vt
		}
		rules[i] = Rule{
			ID: r.ID, Kind: r.Kind, Task: r.Task, Component: r.Component, ProductID: r.ProductID,
			Basis: r.Basis, ParamMm: r.ParamMm, RateCents: r.RateCents, Region: r.Region,
			Season: r.Season, Contractor: r.Contractor,
			ValidFrom: parse(r.ValidFrom), ValidTo: validTo,
			Priority: r.Priority, Version: r.Version,
		}
	}
	objects := make([]Object, len(g.Objects))
	for i, o := range g.Objects {
		objects[i] = Object{ID: o.ID, ProductID: o.ProductID, Measure: o.Measure}
	}
	ctx := Context{
		Region: g.Context.Region, Season: g.Context.Season,
		Contractor: g.Context.Contractor, At: parse(g.Context.At),
	}

	est := Compute(objects, rules, ctx, nil)

	if est.TotalCents != g.Expected.TotalCents {
		t.Fatalf("total = %d, want %d", est.TotalCents, g.Expected.TotalCents)
	}
	// Index produced lines by rule for order-independent comparison.
	got := map[string]int64{}
	for _, l := range est.Lines {
		got[l.RuleID] = l.AmountCents
	}
	for _, want := range g.Expected.Lines {
		if got[want.RuleID] != want.AmountCents {
			t.Errorf("line %s = %d, want %d", want.RuleID, got[want.RuleID], want.AmountCents)
		}
	}
	if len(est.Lines) != len(g.Expected.Lines) {
		t.Fatalf("line count = %d, want %d", len(est.Lines), len(g.Expected.Lines))
	}
}
