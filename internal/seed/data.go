package seed

import (
	"fmt"
	"time"

	"github.com/lawn-rider/backend/internal/pricing"
)

// oid builds a deterministic UUID-shaped id from a group byte + counter.
func oid(group byte, n int) string {
	return fmt.Sprintf("%02x000000-0000-0000-0000-%012x", group, n)
}

var validFrom = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

const (
	uMueller    = "10000000-0000-0000-0000-000000000001"
	uSchmidt    = "10000000-0000-0000-0000-000000000002"
	uKlein      = "10000000-0000-0000-0000-000000000003"
	uAdmin      = "10000000-0000-0000-0000-000000000004"
	uContractor = "10000000-0000-0000-0000-000000000005"

	supSteinwerk = "20000000-0000-0000-0000-000000000001"
	supGreenLine = "20000000-0000-0000-0000-000000000002"

	cBayern = "50000000-0000-0000-0000-000000000001"
	cBW     = "50000000-0000-0000-0000-000000000002"
	cNRW    = "50000000-0000-0000-0000-000000000003"

	catalogVersion = int64(1)

	prjMueller = "60000000-0000-0000-0000-000000000001"
	prjSchmidt = "60000000-0000-0000-0000-000000000002"
	prjKlein   = "60000000-0000-0000-0000-000000000003"
)

// catalog table: one priced product per type. Basis + base rate (cents).
type catEntry struct {
	typ   string
	basis pricing.Basis
	rate  int64
}

var catalogTable = []catEntry{
	// ground €/m²
	{"grass", pricing.BasisArea, 1200}, {"soil", pricing.BasisArea, 800},
	{"gravel", pricing.BasisArea, 3500}, {"concrete", pricing.BasisArea, 7500},
	{"wood_decking", pricing.BasisArea, 9000}, {"water", pricing.BasisArea, 9000},
	// plant €/m²
	{"grass_low", pricing.BasisArea, 1000}, {"grass_high", pricing.BasisArea, 1400},
	{"flower_bed", pricing.BasisArea, 4500}, {"shrub_area", pricing.BasisArea, 3800},
	{"wild_meadow", pricing.BasisArea, 1500},
	// functional €/m
	{"path_tile", pricing.BasisPerimeter, 6000}, {"driveway_tile", pricing.BasisPerimeter, 9000},
	{"fence_panel", pricing.BasisPerimeter, 6000}, {"gate_panel", pricing.BasisPerimeter, 25000},
	{"hedge_block", pricing.BasisPerimeter, 4500}, {"raised_garden_bed", pricing.BasisPerimeter, 5500},
	// structure fixed €/block
	{"shed", pricing.BasisFixed, 180000}, {"garden_house", pricing.BasisFixed, 650000},
	{"carport_single", pricing.BasisFixed, 350000}, {"carport_double", pricing.BasisFixed, 600000},
	{"outdoor_living", pricing.BasisFixed, 120000}, {"grill_station", pricing.BasisFixed, 90000},
	{"outdoor_kitchen", pricing.BasisFixed, 450000}, {"dining_area", pricing.BasisFixed, 60000},
	{"pergola", pricing.BasisFixed, 250000}, {"storage_utility", pricing.BasisFixed, 200000},
	{"toolbox_area", pricing.BasisFixed, 40000}, {"compost_area", pricing.BasisFixed, 25000},
	// marker €/unit
	{"light_point", pricing.BasisUnit, 12000},
}

func unitFor(b pricing.Basis) string {
	switch b {
	case pricing.BasisArea:
		return "m2"
	case pricing.BasisPerimeter:
		return "m"
	default:
		return "each"
	}
}

// product id per type, populated by Build (gardens reference these).
var productID = map[string]string{}

func Build() Bundle {
	b := Bundle{
		CatalogVersion: catalogVersion,
		Users: []User{
			{uMueller, "anna.mueller@example.de", "customer", "DE-BY"},
			{uSchmidt, "lukas.schmidt@example.de", "customer", "DE-BW"},
			{uKlein, "marie.klein@example.de", "customer", "DE-BY"},
			{uAdmin, "admin@gartenius.de", "admin", ""},
			{uContractor, "kontakt@gartenbau-bayern.de", "contractor", "DE-BY"},
		},
		Suppliers: []Supplier{
			{supSteinwerk, "Steinwerk Bayern GmbH", "DE-BY"},
			{supGreenLine, "GreenLine Gartenbedarf", "DE-BW"},
		},
		Contractors: []Contractor{
			{cBayern, uContractor, "GartenBau Bayern GmbH", 4.80},
			{cBW, "", "GrünWerk Baden-Württemberg", 4.55},
			{cNRW, "", "NordGarten Landschaftsbau", 4.20},
		},
		ServiceAreas: []ServiceArea{
			{cBayern, "DE-BY"}, {cBW, "DE-BW"}, {cNRW, "DE-NW"},
		},
	}

	// Generate one material + product + price + rule per type.
	for i, e := range catalogTable {
		matID := oid(0x30, i+1)
		prodID := oid(0x40, i+1)
		productID[e.typ] = prodID
		unit := unitFor(e.basis)
		b.Materials = append(b.Materials, Material{matID, e.typ, typeCategory[e.typ], unit, supSteinwerk})
		b.Products = append(b.Products, Product{prodID, matID, e.typ, e.typ})
		b.Prices = append(b.Prices, MaterialPrice{oid(0x31, i+1), matID, "", e.rate, unit, validFrom})
		b.Rules = append(b.Rules, Rule{
			ID: oid(0x41, i+1), Kind: "material", ProductID: prodID,
			Basis: e.basis, RateCents: e.rate, ValidFrom: validFrom, Version: 1,
		})
	}

	b.Projects = []Project{gardenMueller(), gardenSchmidt(), gardenKlein()}
	return b
}

// ── gardens (all owned by the demo user for convenience; ownership enforced) ──

func assemble(id, owner, name, region string, siteW, siteH int64, layers []Layer, objs []Object) Project {
	layerMap := map[string]Layer{}
	for _, l := range layers {
		layerMap[l.ID] = l
	}
	objMap := map[string]Object{}
	order := make([]string, len(objs))
	for i, o := range objs {
		objMap[o.ID] = o
		order[i] = o.ID
	}
	doc := SceneDoc{
		ProjectID: id, Version: int64(len(objs)), Region: region,
		DefaultAttributes: defaultAttrs(),
		Site: Site{
			Boundary: Geometry{Kind: "polygon", Ring: []Point{{0, 0}, {siteW, 0}, {siteW, siteH}, {0, siteH}}},
			AreaMm2:  siteW * siteH,
		},
		Layers: layerMap, Groups: map[string]any{}, Objects: objMap, Order: order, Selection: []string{},
	}
	return Project{ID: id, OwnerID: owner, Name: name, Region: region, Doc: doc, Layers: layers, Objects: objs, Version: int64(len(objs))}
}

func baseLayers() []Layer {
	return []Layer{
		{prefix(), "Ground", 0, true, false},
		{prefix(), "Build", 1, true, false},
		{prefix(), "Detail", 2, true, false},
	}
}

var layerSeq int

func prefix() string {
	layerSeq++
	return fmt.Sprintf("70000000-0000-0000-0000-%012x", layerSeq)
}

func p(typ string) string { return productID[typ] }

// Reihenhausgarten Müller (DE-BY), 12 × 8 m.
func gardenMueller() Project {
	l := baseLayers()
	ground, build, detail := l[0].ID, l[1].ID, l[2].ID
	id := func(n int) string { return oid(0x61, n) }
	objs := []Object{
		rect(id(1), "grass", ground, p("grass"), 0, 500, 500, 6000, 4000),
		rect(id(2), "concrete", ground, p("concrete"), 0, 7000, 500, 4000, 4000),
		rect(id(3), "gravel", ground, p("gravel"), 0, 500, 5000, 3000, 2500),
		rect(id(4), "shed", build, p("shed"), 1, 8500, 5200, 2500, 2200),
		line(id(5), "fence_panel", build, p("fence_panel"), 1, Point{0, 8000}, Point{12000, 8000}),
		path(id(6), "path_tile", detail, p("path_tile"), 1, 800, Point{3500, 4600}, Point{8800, 6000}),
		rect(id(7), "flower_bed", detail, p("flower_bed"), 1, 4000, 5200, 2000, 1200),
		point(id(8), "light_point", detail, p("light_point"), 2, 3000, 4600),
		point(id(9), "light_point", detail, p("light_point"), 2, 7000, 4600),
	}
	return assemble(prjMueller, uMueller, "Reihenhausgarten Müller", "DE-BY", 12000, 8000, l, objs)
}

// Familiengarten Schmidt (DE-BW), 20 × 18 m — flagship.
func gardenSchmidt() Project {
	l := baseLayers()
	ground, build, detail := l[0].ID, l[1].ID, l[2].ID
	id := func(n int) string { return oid(0x62, n) }
	objs := []Object{
		rect(id(1), "grass", ground, p("grass"), 0, 1000, 7000, 12000, 9000),
		rect(id(2), "wood_decking", ground, p("wood_decking"), 0, 1000, 1000, 8000, 5000),
		rect(id(3), "water", ground, p("water"), 0, 13000, 2000, 6000, 3000),
		rect(id(4), "garden_house", build, p("garden_house"), 1, 14000, 12000, 4000, 3000),
		rect(id(5), "pergola", build, p("pergola"), 1, 2000, 2000, 4000, 4000),
		line(id(6), "hedge_block", build, p("hedge_block"), 1, Point{0, 18000}, Point{20000, 18000}),
		path(id(7), "driveway_tile", detail, p("driveway_tile"), 1, 3000, Point{0, 9000}, Point{6000, 9000}),
		rect(id(8), "raised_garden_bed", detail, p("raised_garden_bed"), 1, 9000, 12000, 3000, 1000),
		rect(id(9), "shrub_area", detail, p("shrub_area"), 0, 1000, 16500, 5000, 1200),
		point(id(10), "light_point", detail, p("light_point"), 2, 2000, 6500),
		point(id(11), "light_point", detail, p("light_point"), 2, 13000, 6000),
		point(id(12), "car_position", detail, "", 2, 3000, 9000),
	}
	return assemble(prjSchmidt, uMueller, "Familiengarten Schmidt", "DE-BW", 20000, 18000, l, objs)
}

// Starter-Garten Klein (DE-BY), 8 × 6 m.
func gardenKlein() Project {
	l := baseLayers()
	ground, build := l[0].ID, l[1].ID
	id := func(n int) string { return oid(0x63, n) }
	objs := []Object{
		rect(id(1), "grass_low", ground, p("grass_low"), 0, 500, 500, 5000, 4000),
		path(id(2), "path_tile", ground, p("path_tile"), 1, 800, Point{1000, 4600}, Point{5000, 4600}),
		line(id(3), "fence_panel", build, p("fence_panel"), 1, Point{0, 6000}, Point{8000, 6000}),
	}
	return assemble(prjKlein, uMueller, "Starter-Garten Klein", "DE-BY", 8000, 6000, l, objs)
}
