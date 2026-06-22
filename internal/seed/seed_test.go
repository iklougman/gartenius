package seed

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/lawn-rider/backend/internal/pricing"
)

var valuation = time.Date(2026, 6, 15, 0, 0, 0, 0, time.UTC)

func TestBundleShape(t *testing.T) {
	b := Build()
	if len(b.Users) != 5 {
		t.Fatalf("users = %d, want 5", len(b.Users))
	}
	if len(b.Projects) != 3 {
		t.Fatalf("projects = %d, want 3", len(b.Projects))
	}
	products := map[string]bool{}
	for _, p := range b.Products {
		products[p.ID] = true
	}
	for _, prj := range b.Projects {
		// every garden is owned by the demo user (ownership still enforced)
		if prj.OwnerID != uMueller {
			t.Errorf("%s owner = %s, want demo user", prj.Name, prj.OwnerID)
		}
		for _, o := range prj.Objects {
			if o.Category == "" || typeCategory[o.Type] != o.Category {
				t.Errorf("%s: object %s has bad category %q for type %q", prj.Name, o.ID, o.Category, o.Type)
			}
			if o.ProductID != "" && !products[o.ProductID] {
				t.Errorf("%s: object references unknown product %s", prj.Name, o.ProductID)
			}
			if o.Attributes.Material == "" {
				t.Errorf("%s: object %s missing attributes", prj.Name, o.ID)
			}
		}
	}
	for _, r := range b.Rules {
		if !products[r.ProductID] {
			t.Errorf("rule %s references unknown product %s", r.ID, r.ProductID)
		}
	}
}

func TestMeasurementsAreExact(t *testing.T) {
	m := gardenMueller()
	concrete := find(t, m, "concrete")
	if concrete.Measure.AreaMm2 != 4000*4000 {
		t.Fatalf("concrete area = %d mm², want 16,000,000", concrete.Measure.AreaMm2)
	}
	fence := find(t, m, "fence_panel")
	if fence.Measure.LengthMm != 12000 {
		t.Fatalf("fence length = %d, want 12000", fence.Measure.LengthMm)
	}
}

// Seeded gardens must price through the same engine, including attribute
// multipliers. Default attributes are standard/medium/low → factor 1.4.
func TestSeededGardensPrice(t *testing.T) {
	rules := Build().Rules
	mueller := gardenMueller()

	objs := make([]pricing.Object, 0, len(mueller.Objects))
	for _, o := range mueller.Objects {
		objs = append(objs, pricing.Object{
			ID: o.ID, ProductID: o.ProductID, Measure: o.Measure.PricingMeasure(),
			Attributes: pricing.Attributes{Material: o.Attributes.Material, Quality: o.Attributes.Quality, Maintenance: o.Attributes.Maintenance},
		})
	}
	est := pricing.Compute(objs, rules, pricing.Context{Region: "DE-BY", At: valuation}, nil)

	// concrete (Beton) is now an assembly: Belag + Schotter-Tragschicht. With the
	// default 1.4 attribute factor and a 16 m² area:
	//   Belag:    16 m² × 5000 c        × 1.4 = 112,000 c
	//   Schotter: 16 m² × 0.15 m × 4000 c × 1.4 =  13,440 c  (2.4 m³)
	//   total = 125,440 c
	if got := objectTotal(est, find(t, mueller, "concrete").ID); got != 125440 {
		t.Fatalf("concrete total = %d, want 125440", got)
	}
	// shed structure: fixed 180,000 c × 1.4 = 252,000 c (single line)
	if got := objectTotal(est, find(t, mueller, "shed").ID); got != 252000 {
		t.Fatalf("shed = %d, want 252000", got)
	}
	if est.TotalCents <= 0 {
		t.Fatal("total should be positive")
	}
}

func TestDocRoundTrips(t *testing.T) {
	for _, p := range Build().Projects {
		raw, err := p.MarshalDoc()
		if err != nil {
			t.Fatal(err)
		}
		var back map[string]any
		if err := json.Unmarshal(raw, &back); err != nil {
			t.Fatalf("%s doc invalid JSON: %v", p.Name, err)
		}
		if back["defaultAttributes"] == nil {
			t.Errorf("%s doc missing defaultAttributes", p.Name)
		}
	}
}

// ── fake Execer verifies the inserter without a database ─────────────────────

type fakeDB struct {
	tables map[string]int
}

func (f *fakeDB) Exec(_ context.Context, sql string, _ ...any) error {
	for _, tbl := range []string{
		"users", "suppliers", "materials", "products", "catalog_versions",
		"material_prices", "catalog_types", "contractors", "contractor_service_areas",
		"price_rules", "projects", "sites", "layers",
		"project_documents", "garden_objects", "project_commands", "project_snapshots",
	} {
		if insertsInto(sql, tbl) {
			f.tables[tbl]++
		}
	}
	return nil
}

func TestInsertCoversAllTablesIdempotently(t *testing.T) {
	f := &fakeDB{tables: map[string]int{}}
	if err := Insert(context.Background(), f); err != nil {
		t.Fatal(err)
	}
	// Counts derive from the new structure: a shared material library plus,
	// per type, either one assembly (N component rules, no own material) or one
	// legacy single-rate material+price+rule.
	legacyPriced, assemblyRules := 0, 0
	for _, td := range typeDefs {
		if comps, ok := assemblies[td.typ]; ok {
			assemblyRules += len(comps)
		} else if td.rate > 0 {
			legacyPriced++
		}
	}
	products := 0
	for _, td := range typeDefs {
		if _, ok := assemblies[td.typ]; ok || td.rate > 0 {
			products++
		}
	}
	materials := len(materialLib) + legacyPriced // library + legacy per-type
	priceRules := assemblyRules + legacyPriced
	want := map[string]int{
		"users": 5, "suppliers": 2, "materials": materials, "products": products,
		"catalog_versions": 1, "material_prices": materials, "contractors": 3,
		"contractor_service_areas": 3, "price_rules": priceRules, "catalog_types": len(typeDefs),
		"projects": 3, "sites": 3, "layers": 9, "project_documents": 3,
		"garden_objects": 51, "project_commands": 51, "project_snapshots": 3,
	}
	for tbl, c := range want {
		if f.tables[tbl] != c {
			t.Errorf("table %s inserted %d times, want %d", tbl, f.tables[tbl], c)
		}
	}
}

// ── helpers ──────────────────────────────────────────────────────────────────

func insertsInto(sql, tbl string) bool {
	needle := "INTO " + tbl
	i := strings.Index(sql, needle)
	if i < 0 {
		return false
	}
	next := sql[i+len(needle)]
	return next == ' ' || next == '\n' || next == '\t' || next == '('
}

func find(t *testing.T, p Project, typ string) Object {
	t.Helper()
	for _, o := range p.Objects {
		if o.Type == typ {
			return o
		}
	}
	t.Fatalf("no %s object in %s", typ, p.Name)
	return Object{}
}

// objectTotal sums every line item belonging to one object — assembly objects
// (floorings, fences) now emit several lines (surface + sub-base, panels + posts
// + foundation, …).
func objectTotal(est pricing.Estimate, objectID string) int64 {
	var sum int64
	found := false
	for _, l := range est.Lines {
		if l.ObjectID == objectID {
			sum += l.AmountCents
			found = true
		}
	}
	if !found {
		return -1
	}
	return sum
}
