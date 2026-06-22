// Package pricing computes estimates as a pure function of geometry
// measurements, resolved rules, and catalog prices.
//
// Core principle: price is never stored as an editable value. We store the
// INPUTS (measurements + rules + prices) and recompute deterministically.
// Given the same (project@seq, catalogVersion, region, season, contractor),
// the engine always returns the identical Estimate — this is what makes
// pricing "standardized like IKEA" and auditable.
package pricing

import (
	"sort"
	"time"
)

// Basis selects which measured quantity a rate multiplies.
type Basis string

const (
	BasisUnit      Basis = "unit"      // count of objects
	BasisArea      Basis = "area"      // m²
	BasisPerimeter Basis = "perimeter" // m
	BasisVolume    Basis = "volume"    // m³ (area × depth)
	BasisFixed     Basis = "fixed"     // flat price per object (structure blocks)
	// Derived assembly bases: quantity is computed from another measured
	// quantity plus the rule's ParamMm. They let one object expand into a
	// bill-of-materials (e.g. paving → surface + gravel sub-base + bedding;
	// fence → panels + posts + post foundations).
	BasisLayerVolume Basis = "layer_volume" // m³ = area × (ParamMm layer thickness)
	BasisPostCount   Basis = "post_count"   // pieces = ⌊length / ParamMm spacing⌋ + 1
)

// Measurement is the geometry engine's output for one object, in milli-units
// so the engine stays integer-exact (37.5 m² -> 37500 milli-m²).
type Measurement struct {
	AreaMilliM2     int64 // 1000 * m²
	PerimeterMilliM int64 // 1000 * m
	LengthMilliM    int64 // 1000 * m (paths/fences)
	VolumeMilliM3   int64 // 1000 * m³
	Count           int64 // 1 for point objects, else 0
}

// quantityFor returns the milli-quantity for a rule's basis, and the display
// unit. The derived bases (layer_volume, post_count) read ParamMm from the rule.
func (m Measurement) quantityFor(r Rule) (qtyMilli int64, unit string) {
	switch r.Basis {
	case BasisArea:
		return m.AreaMilliM2, "m2"
	case BasisPerimeter:
		// paths/fences report length; polygons report perimeter
		if m.LengthMilliM > 0 {
			return m.LengthMilliM, "m"
		}
		return m.PerimeterMilliM, "m"
	case BasisVolume:
		return m.VolumeMilliM3, "m3"
	case BasisUnit:
		return m.Count * 1000, "each"
	case BasisFixed:
		return 1000, "block" // always exactly 1
	case BasisLayerVolume:
		// m³ = area(m²) × thickness(m); in milli-units:
		// milliM3 = areaMilliM2 × ParamMm / 1000  (ParamMm = thickness in mm)
		return mulDiv(m.AreaMilliM2, r.ParamMm, 1000), "m3"
	case BasisPostCount:
		// posts = ⌊length / spacing⌋ + 1; lengthMilliM and ParamMm(mm) share the
		// ×1000 factor so the integer ratio is the metre ratio. Guard spacing>0.
		if r.ParamMm <= 0 || m.LengthMilliM <= 0 {
			return 0, "Stk"
		}
		count := m.LengthMilliM/r.ParamMm + 1
		return count * 1000, "Stk"
	}
	return 0, ""
}

// Attributes multiply build cost (material × quality × maintenance).
type Attributes struct {
	Material    string
	Quality     string
	Maintenance string
}

// Multiplier tables — MUST match the client engine (frontend/src/pricing/engine.ts).
var (
	materialMult = map[string]float64{"basic": 1.0, "standard": 1.4, "premium": 1.9}
	qualityMult  = map[string]float64{"cheap": 0.85, "medium": 1.0, "high": 1.3}
	maintMult    = map[string]float64{"low": 1.0, "medium": 1.1, "high": 1.25}
)

func mult(table map[string]float64, key string) float64 {
	if v, ok := table[key]; ok {
		return v
	}
	return 1
}

// attrFactorMilli returns the combined factor in per-mille (1.0 -> 1000).
func attrFactorMilli(a Attributes) int64 {
	f := mult(materialMult, a.Material) * mult(qualityMult, a.Quality) * mult(maintMult, a.Maintenance)
	return int64(f*1000 + 0.5)
}

// Object is the minimal view the engine needs from a GardenObject.
type Object struct {
	ID         string
	ProductID  string
	Measure    Measurement
	Attributes Attributes
}

// Rule is a price or labor rule. Both kinds share resolution logic; Task is
// empty for material price rules.
// JSON tags match the client pricing.Rule (frontend/src/pricing/engine.ts) so
// the catalog bundle serializes into the exact shape the browser engine reads.
type Rule struct {
	ID         string     `json:"id"`
	Kind       string     `json:"kind"`                // "material" | "labor"
	Task       string     `json:"task,omitempty"`      // labor only: installation|excavation|prep
	Component  string     `json:"component,omitempty"` // assembly part (e.g. tragschicht, pfosten); "" = single line
	ProductID  string     `json:"productId"`
	Basis      Basis      `json:"basis"`
	ParamMm    int64      `json:"paramMm,omitempty"` // basis param: layer thickness / post spacing (mm)
	RateCents  int64      `json:"rateCents"`
	Region     string     `json:"region,omitempty"`     // "" = global default
	Season     string     `json:"season,omitempty"`     // "" = any season
	Contractor string     `json:"contractor,omitempty"` // "" = any contractor
	ValidFrom  time.Time  `json:"validFrom"`
	ValidTo    *time.Time `json:"validTo,omitempty"` // nil = open-ended
	Priority   int        `json:"priority"`
	Version    int        `json:"version"`
}

// Context fixes the resolution coordinates for an estimate run.
type Context struct {
	Region     string
	Season     string
	Contractor string
	At         time.Time // valuation date (a quote pins this)
}

// LineItem is one priced row, fully traceable to object + rule.
type LineItem struct {
	ObjectID      string
	Description   string
	Kind          string
	Task          string
	Basis         Basis
	QuantityMilli int64
	Unit          string
	RateCents     int64
	AmountCents   int64
	RuleID        string
	RuleVersion   int
}

// Estimate is the result. TotalCents == sum of line AmountCents.
type Estimate struct {
	Lines      []LineItem
	TotalCents int64
	Currency   string
}

// ---------------------------------------------------------------------------
// Rule resolution: specificity + priority + recency, within validity window.
//
// Specificity (most specific wins):
//   contractor-specific > seasonal > regional > global default
// implemented as a score; ties broken by Priority, then most recent ValidFrom.
// ---------------------------------------------------------------------------

func (r Rule) applicableTo(productID string, c Context) bool {
	if r.ProductID != productID {
		return false
	}
	if c.At.Before(r.ValidFrom) {
		return false
	}
	if r.ValidTo != nil && !c.At.Before(*r.ValidTo) { // At >= ValidTo -> expired
		return false
	}
	if r.Region != "" && r.Region != c.Region {
		return false
	}
	if r.Season != "" && r.Season != c.Season {
		return false
	}
	if r.Contractor != "" && r.Contractor != c.Contractor {
		return false
	}
	return true
}

func (r Rule) specificity() int {
	s := 0
	if r.Contractor != "" {
		s += 8
	}
	if r.Season != "" {
		s += 4
	}
	if r.Region != "" {
		s += 2
	}
	return s
}

// resolve picks the single winning rule per (product, basis, task) group.
func resolve(rules []Rule, productID string, c Context) []Rule {
	// keep only applicable
	var app []Rule
	for _, r := range rules {
		if r.applicableTo(productID, c) {
			app = append(app, r)
		}
	}
	// group key: kind|task|component|basis  (a product may have a material area
	// rule + labor installation + labor excavation, AND several material
	// assembly components such as surface + sub-base + bedding simultaneously)
	type key struct {
		kind, task, component string
		basis                 Basis
	}
	best := map[key]Rule{}
	for _, r := range app {
		k := key{r.Kind, r.Task, r.Component, r.Basis}
		cur, ok := best[k]
		if !ok || moreSpecific(r, cur) {
			best[k] = r
		}
	}
	out := make([]Rule, 0, len(best))
	for _, r := range best {
		out = append(out, r)
	}
	// deterministic ordering of output lines
	sort.Slice(out, func(i, j int) bool {
		if out[i].Kind != out[j].Kind {
			return out[i].Kind < out[j].Kind
		}
		if out[i].Task != out[j].Task {
			return out[i].Task < out[j].Task
		}
		return out[i].Component < out[j].Component
	})
	return out
}

func moreSpecific(a, b Rule) bool {
	if sa, sb := a.specificity(), b.specificity(); sa != sb {
		return sa > sb
	}
	if a.Priority != b.Priority {
		return a.Priority > b.Priority
	}
	return a.ValidFrom.After(b.ValidFrom)
}

// ---------------------------------------------------------------------------
// Estimate
// ---------------------------------------------------------------------------

// productNamer lets the caller inject human descriptions without the engine
// depending on the catalog package.
type ProductNamer func(productID string) string

// Estimate computes the full estimate. `rules` is the union of price + labor
// rules across all referenced products (typically loaded once per run).
func Compute(objects []Object, rules []Rule, c Context, name ProductNamer) Estimate {
	est := Estimate{Currency: "EUR"}

	// index rules by product for O(1) lookup
	byProduct := map[string][]Rule{}
	for _, r := range rules {
		byProduct[r.ProductID] = append(byProduct[r.ProductID], r)
	}

	for _, obj := range objects {
		if obj.ProductID == "" {
			continue // unpriced placeholder object
		}
		factor := attrFactorMilli(obj.Attributes)
		winners := resolve(byProduct[obj.ProductID], obj.ProductID, c)
		for _, r := range winners {
			qty, unit := obj.Measure.quantityFor(r)
			if qty == 0 {
				continue
			}
			// amount = rate * qty / 1000, then × attribute factor / 1000
			amount := mulDiv(mulDiv(r.RateCents, qty, 1000), factor, 1000)
			est.Lines = append(est.Lines, LineItem{
				ObjectID:      obj.ID,
				Description:   describe(name, obj.ProductID, r),
				Kind:          r.Kind,
				Task:          r.Task,
				Basis:         r.Basis,
				QuantityMilli: qty,
				Unit:          unit,
				RateCents:     r.RateCents,
				AmountCents:   amount,
				RuleID:        r.ID,
				RuleVersion:   r.Version,
			})
			est.TotalCents += amount
		}
	}
	return est
}

func describe(name ProductNamer, productID string, r Rule) string {
	base := productID
	if name != nil {
		base = name(productID)
	}
	if r.Component != "" {
		return base + " — " + r.Component
	}
	if r.Kind == "labor" {
		return base + " — " + r.Task
	}
	return base + " — material"
}

// mulDiv computes a*b/d with int64, rounding to nearest cent (half-up),
// avoiding intermediate float. Safe for our magnitudes (≤ ~1e13).
func mulDiv(a, b, d int64) int64 {
	n := a * b
	half := d / 2
	if n >= 0 {
		return (n + half) / d
	}
	return -((-n + half) / d)
}
