// Package seed builds deterministic demo data: populated users, a full catalog
// with pricing/labor rules, contractors, and several ready-made garden schemes
// (projects with real scene graphs). All geometry is in integer millimetres and
// every measurement is COMPUTED here (never hand-typed), so the seeded gardens
// price correctly through the same engine as live projects.
//
// IDs are fixed UUID-shaped strings so the seed is idempotent: re-running
// inserts with ON CONFLICT DO NOTHING is a no-op.
package seed

import (
	"encoding/json"
	"math"
	"time"

	"github.com/lawn-rider/backend/internal/pricing"
)

// ── Identity / catalog / marketplace rows ───────────────────────────────────

type User struct {
	ID, Email, Role, Region string
}

type Supplier struct {
	ID, Name, Region string
}

type Material struct {
	ID, Name, Category, Unit, SupplierID string
}

type Product struct {
	ID, MaterialID, Name, ObjectType string
}

type MaterialPrice struct {
	ID, MaterialID, Region string
	AmountCents            int64
	PerUnit                string
	ValidFrom              time.Time
}

type Contractor struct {
	ID, UserID, CompanyName string
	Rating                  float64
}

type ServiceArea struct {
	ContractorID, Region string
}

// Rule reuses the pricing engine's shape so seeded rules drive both the DB and
// the cross-check tests. Kind "material" -> price_rules; "labor" -> labor_rules.
type Rule = pricing.Rule

// ── Scene graph (mirror of frontend SceneState, mm coordinates) ──────────────

type Point struct {
	X int64 `json:"x"`
	Y int64 `json:"y"`
}

type Geometry struct {
	Kind     string  `json:"kind"` // polygon|path|fence|point
	Ring     []Point `json:"ring,omitempty"`
	Vertices []Point `json:"vertices,omitempty"`
	Width    int64   `json:"width,omitempty"`
	At       *Point  `json:"at,omitempty"`
}

type Measure struct {
	AreaMm2     int64 `json:"areaMm2"`
	PerimeterMm int64 `json:"perimeterMm"`
	LengthMm    int64 `json:"lengthMm"`
	Count       int   `json:"count"`
	VolumeMm3   int64 `json:"volumeMm3"`
}

// PricingMeasure converts mm measurements into the engine's milli-unit input
// (same conversion as the TS toPricingMeasure bridge).
func (m Measure) PricingMeasure() pricing.Measurement {
	return pricing.Measurement{
		AreaMilliM2:     m.AreaMm2 / 1000,
		PerimeterMilliM: m.PerimeterMm,
		LengthMilliM:    m.LengthMm,
		VolumeMilliM3:   m.VolumeMm3 / 1_000_000,
		Count:           int64(m.Count),
	}
}

type Attributes struct {
	Material    string `json:"material"`
	Quality     string `json:"quality"`
	Maintenance string `json:"maintenance"`
}

func defaultAttrs() Attributes {
	return Attributes{Material: "standard", Quality: "medium", Maintenance: "low"}
}

// typeCategory mirrors the frontend catalog (category per type).
var typeCategory = map[string]string{
	"grass": "ground", "soil": "ground", "gravel": "ground", "concrete": "ground",
	"wood_decking": "ground", "water": "ground", "paving": "ground", "stone_slabs": "ground",
	"shed": "structure", "garden_house": "structure", "carport_single": "structure",
	"carport_double": "structure", "outdoor_living": "structure", "grill_station": "structure",
	"outdoor_kitchen": "structure", "dining_area": "structure", "pergola": "structure",
	"storage_utility": "structure", "toolbox_area": "structure", "compost_area": "structure",
	"pool":      "structure",
	"path_tile": "functional", "driveway_tile": "functional", "fence_panel": "functional",
	"fence_privacy": "functional", "stone_wall": "functional", "gate_panel": "functional",
	"gate_double": "functional", "hedge_block": "functional", "hedge_thuja": "functional",
	"hedge_buchs": "functional", "hedge_eibe": "functional", "hedge_kirschlorbeer": "functional",
	"raised_garden_bed": "functional",
	"grass_low":         "plant", "grass_high": "plant", "flower_bed": "plant", "shrub_area": "plant",
	"wild_meadow": "plant",
	"light_point": "marker", "grill_position": "marker", "car_position": "marker",
	"air_pool": "decoration", "kids_slide": "decoration", "flower": "plant",
}

type Object struct {
	ID         string         `json:"id"`
	Category   string         `json:"category"`
	Type       string         `json:"type"`
	Attributes Attributes     `json:"attributes"`
	LayerID    string         `json:"layerId"`
	ProductID  string         `json:"productId,omitempty"`
	Geometry   Geometry       `json:"geometry"`
	Rotation   int            `json:"rotation"`
	Locked     bool           `json:"locked"`
	ZIndex     int            `json:"zIndex"`
	Profile    map[string]any `json:"profile"`
	Measure    Measure        `json:"measure"`
}

type Layer struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	ZIndex  int    `json:"zIndex"`
	Visible bool   `json:"visible"`
	Locked  bool   `json:"locked"`
}

type Site struct {
	Boundary Geometry `json:"boundary"`
	AreaMm2  int64    `json:"areaMm2"`
	Origin   *struct {
		Lat float64 `json:"lat"`
		Lng float64 `json:"lng"`
	} `json:"origin"`
}

type SceneDoc struct {
	ProjectID         string            `json:"projectId"`
	Version           int64             `json:"version"`
	Region            string            `json:"region"`
	DefaultAttributes Attributes        `json:"defaultAttributes"`
	Site              Site              `json:"site"`
	Layers            map[string]Layer  `json:"layers"`
	Groups            map[string]any    `json:"groups"`
	Objects           map[string]Object `json:"objects"`
	Order             []string          `json:"order"`
	Selection         []string          `json:"selection"`
}

// Project bundles a garden scheme: relational fields + the full scene document.
type Project struct {
	ID, OwnerID, Name, Region string
	Doc                       SceneDoc
	Layers                    []Layer
	Objects                   []Object // ordered (== Doc.Order)
	Version                   int64    // == len(Objects); one create cmd each
}

// CatalogTypeRow is one catalog_types row (dynamic palette/render metadata).
type CatalogTypeRow struct {
	Type, Category, Label, Emoji, Tool, Geom, Basis, Placement string
	Form, MaterialKey, Color, Image                            string
	HeightMm, WidthMm, FootW, FootD, MaxV, Sort                int
}

// Bundle is the whole seed dataset.
type Bundle struct {
	Users          []User
	Suppliers      []Supplier
	Materials      []Material
	Products       []Product
	Types          []CatalogTypeRow
	CatalogVersion int64
	Prices         []MaterialPrice
	Rules          []Rule // material + labor
	Contractors    []Contractor
	ServiceAreas   []ServiceArea
	Projects       []Project
}

// MarshalDoc returns the canonical JSON for a project document.
func (p Project) MarshalDoc() ([]byte, error) { return json.Marshal(p.Doc) }

// ── geometry constructors (compute measurements exactly) ─────────────────────

func rect(id, typ, layer, product string, z int, x, y, w, h int64) Object {
	return Object{
		ID: id, Category: typeCategory[typ], Type: typ, Attributes: defaultAttrs(),
		LayerID: layer, ProductID: product, ZIndex: z,
		Geometry: Geometry{Kind: "polygon", Ring: []Point{
			{x, y}, {x + w, y}, {x + w, y + h}, {x, y + h},
		}},
		Profile: map[string]any{},
		Measure: Measure{AreaMm2: w * h, PerimeterMm: 2 * (w + h)},
	}
}

// line is a fence/hedge/wall measured by length (open polyline, no area).
func line(id, typ, layer, product string, z int, pts ...Point) Object {
	return Object{
		ID: id, Category: typeCategory[typ], Type: typ, Attributes: defaultAttrs(),
		LayerID: layer, ProductID: product, ZIndex: z,
		Geometry: Geometry{Kind: "fence", Vertices: pts},
		Profile:  map[string]any{},
		Measure:  Measure{LengthMm: polylineLen(pts)},
	}
}

// path is a strip of constant width: area = length * width.
func path(id, typ, layer, product string, z, width int64, pts ...Point) Object {
	l := polylineLen(pts)
	return Object{
		ID: id, Category: typeCategory[typ], Type: typ, Attributes: defaultAttrs(),
		LayerID: layer, ProductID: product, ZIndex: int(z),
		Geometry: Geometry{Kind: "path", Width: width, Vertices: pts},
		Profile:  map[string]any{},
		Measure:  Measure{LengthMm: l, AreaMm2: l * width},
	}
}

// point is a single placed marker (lighting, etc.), measured by count.
func point(id, typ, layer, product string, z int, x, y int64) Object {
	at := Point{x, y}
	return Object{
		ID: id, Category: typeCategory[typ], Type: typ, Attributes: defaultAttrs(),
		LayerID: layer, ProductID: product, ZIndex: z,
		Geometry: Geometry{Kind: "point", At: &at},
		Profile:  map[string]any{},
		Measure:  Measure{Count: 1},
	}
}

func polylineLen(pts []Point) int64 {
	var total float64
	for i := 1; i < len(pts); i++ {
		dx := float64(pts[i].X - pts[i-1].X)
		dy := float64(pts[i].Y - pts[i-1].Y)
		total += math.Hypot(dx, dy)
	}
	return int64(math.Round(total))
}
