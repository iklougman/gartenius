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

// typeDef is one row of the dynamic catalog: pricing + palette/render metadata.
// rate 0 = unpriced (no product). 0 ints = NULL columns.
type typeDef struct {
	typ, label, emoji, tool, geom, form, materialKey, color, image string
	basis                                                          pricing.Basis
	rate                                                           int64
	heightMm, widthMm, footW, footD, maxV                          int
}

var typeDefs = []typeDef{
	// Boden (ground) €/m² surfaces. The hard/soft floorings carry a mandatory
	// sub-base assembly (see `assemblies`), so rate:0 here — their price comes
	// from the component rules, not this single rate. (draw, polygon)
	{typ: "grass", label: "Rasen", emoji: "🌱", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 40, materialKey: "grass", color: "#6f8f55"},
	{typ: "soil", label: "Mutterboden", emoji: "🟫", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 800, heightMm: 40, materialKey: "soil", color: "#5a4634"},
	{typ: "paving", label: "Pflastersteine", emoji: "🧱", tool: "draw-rect", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 60, materialKey: "paving", color: "#a89a86"},
	{typ: "stone_slabs", label: "Terrassenplatten", emoji: "⬛", tool: "draw-rect", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 50, materialKey: "slab", color: "#8d8579"},
	{typ: "gravel", label: "Kies", emoji: "🪨", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 60, materialKey: "gravel", color: "#b9b2a0"},
	{typ: "concrete", label: "Beton", emoji: "⬜", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 80, materialKey: "concrete", color: "#9b958b"},
	{typ: "wood_decking", label: "Holzterrasse", emoji: "🪵", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 0, heightMm: 120, materialKey: "wood", color: "#8c7252"},
	{typ: "water", label: "Wasser", emoji: "💧", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 9000, heightMm: 400, materialKey: "water", color: "#2f86b8"},
	// plant €/m²
	{typ: "grass_low", label: "Grass (low)", emoji: "🌿", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 1000, heightMm: 50, materialKey: "grass", color: "#6f8f55"},
	{typ: "grass_high", label: "Grass (high)", emoji: "🌾", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 1400, heightMm: 120, materialKey: "grass", color: "#5e7544"},
	{typ: "flower_bed", label: "Flower bed", emoji: "🌸", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 4500, heightMm: 250, materialKey: "flowerbed", color: "#b06d8a"},
	{typ: "shrub_area", label: "Shrub area", emoji: "🍃", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 3800, heightMm: 600, materialKey: "shrub", color: "#37502f"},
	{typ: "wild_meadow", label: "Wild meadow", emoji: "🌼", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisArea, rate: 1500, heightMm: 450, materialKey: "meadow", color: "#6b8048"},
	// functional €/m
	{typ: "path_tile", label: "Path", emoji: "🛤️", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 6000, heightMm: 50, widthMm: 800, materialKey: "gravel", color: "#b9b2a0"},
	{typ: "driveway_tile", label: "Driveway", emoji: "🛣️", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 9000, heightMm: 60, widthMm: 3000, materialKey: "concrete", color: "#9b958b"},
	// Zäune sind mehrteilige Polylinien (kein maxV); via assemblies bepreist.
	{typ: "fence_panel", label: "Zaun (offen)", emoji: "🚧", tool: "draw-line", geom: "fence", basis: pricing.BasisPerimeter, rate: 0, heightMm: 1200, color: "#8c7252"},
	{typ: "fence_privacy", label: "Zaun mit Sichtschutz", emoji: "🛡️", tool: "draw-line", geom: "fence", basis: pricing.BasisPerimeter, rate: 0, heightMm: 1400, color: "#7a6347"},
	// Steinmauer: zaunähnliche Mauer mit Breite (path) + Stein-Optik.
	{typ: "stone_wall", label: "Steinmauer", emoji: "🧱", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 0, heightMm: 600, widthMm: 300, materialKey: "stone", color: "#8d8880"},
	// Tor: einzelner Spann (maxV: 2); via assemblies bepreist.
	{typ: "gate_panel", label: "Tor (einflügelig)", emoji: "🚪", tool: "draw-line", geom: "fence", basis: pricing.BasisPerimeter, rate: 0, heightMm: 1400, maxV: 2, color: "#8c7252"},
	{typ: "gate_double", label: "Tor (zweiflügelig)", emoji: "🚪", tool: "draw-line", geom: "fence", basis: pricing.BasisPerimeter, rate: 0, heightMm: 1400, maxV: 2, color: "#8c7252"},
	// Hecken: wie Zaun verlaufende, breite (path) Grünvolumen — je Pflanze ein Typ (€/m).
	{typ: "hedge_block", label: "Hecke (Liguster)", emoji: "🌳", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 4500, heightMm: 1000, widthMm: 500, materialKey: "hedge", color: "#3f5a36"},
	{typ: "hedge_thuja", label: "Hecke (Thuja)", emoji: "🌲", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 6000, heightMm: 1800, widthMm: 600, materialKey: "hedge", color: "#34492c"},
	{typ: "hedge_buchs", label: "Hecke (Buchsbaum)", emoji: "🌳", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 5500, heightMm: 600, widthMm: 400, materialKey: "hedge", color: "#46613a"},
	{typ: "hedge_eibe", label: "Hecke (Eibe)", emoji: "🌲", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 9000, heightMm: 1500, widthMm: 600, materialKey: "hedge", color: "#2f4827"},
	{typ: "hedge_kirschlorbeer", label: "Hecke (Kirschlorbeer)", emoji: "🌳", tool: "draw-line", geom: "path", basis: pricing.BasisPerimeter, rate: 5000, heightMm: 1800, widthMm: 700, materialKey: "hedge", color: "#3c5a33"},
	{typ: "raised_garden_bed", label: "Hochbeet", emoji: "🪴", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisPerimeter, rate: 5500, heightMm: 400, materialKey: "bed_soil", color: "#6a5440"},
	// structure fixed €/block (drop, polygon footprint)
	{typ: "shed", label: "Shed", emoji: "🏚️", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 180000, heightMm: 2200, form: "building", footW: 2000, footD: 1500, materialKey: "wood", color: "#cdc6b6"},
	{typ: "garden_house", label: "Garden house", emoji: "🏡", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 650000, heightMm: 2600, form: "building", footW: 3000, footD: 2500, materialKey: "brick", color: "#cdc6b6"},
	{typ: "carport_single", label: "Carport (single)", emoji: "🚗", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 350000, heightMm: 2400, form: "pergola", footW: 3000, footD: 5000, materialKey: "steel", color: "#9c7c54"},
	{typ: "carport_double", label: "Carport (double)", emoji: "🚙", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 600000, heightMm: 2400, form: "pergola", footW: 5500, footD: 5000, materialKey: "steel", color: "#9c7c54"},
	{typ: "outdoor_living", label: "Outdoor living", emoji: "🛋️", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 120000, heightMm: 120, form: "platform", footW: 3500, footD: 3000, materialKey: "wood", color: "#b0a99a"},
	{typ: "grill_station", label: "Grill station", emoji: "🔥", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 90000, heightMm: 900, form: "platform", footW: 1500, footD: 700, materialKey: "stone", color: "#b0a99a"},
	{typ: "outdoor_kitchen", label: "Outdoor kitchen", emoji: "🍳", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 450000, heightMm: 950, form: "platform", footW: 2500, footD: 700, materialKey: "stone", color: "#b0a99a"},
	{typ: "dining_area", label: "Dining area", emoji: "🍽️", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 60000, heightMm: 100, form: "platform", footW: 3000, footD: 2500, materialKey: "wood", color: "#b0a99a"},
	{typ: "pergola", label: "Pergola", emoji: "⛱️", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 250000, heightMm: 2300, form: "pergola", footW: 3500, footD: 3000, materialKey: "wood", color: "#9c7c54"},
	{typ: "storage_utility", label: "Storage / utility", emoji: "📦", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 200000, heightMm: 2200, form: "building", footW: 2000, footD: 1500, materialKey: "wood", color: "#cdc6b6"},
	{typ: "toolbox_area", label: "Tool box area", emoji: "🧰", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 40000, heightMm: 800, form: "platform", footW: 1000, footD: 600, materialKey: "wood", color: "#b0a99a"},
	{typ: "compost_area", label: "Compost area", emoji: "♻️", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 25000, heightMm: 800, form: "platform", footW: 1200, footD: 800, materialKey: "wood", color: "#b0a99a"},
	{typ: "pool", label: "Pool", emoji: "🏊", tool: "draw-polygon", geom: "polygon", basis: pricing.BasisFixed, rate: 800000, heightMm: 800, footW: 4000, footD: 2500, materialKey: "tile", color: "#3f9fd0"},
	// markers
	{typ: "light_point", label: "Light point", emoji: "💡", tool: "place-point", geom: "point", basis: pricing.BasisUnit, rate: 12000, heightMm: 800, color: "#ffd766"},
	{typ: "grill_position", label: "Grill position", emoji: "🍖", tool: "place-point", geom: "point", basis: "none", rate: 0, heightMm: 100, color: "#caa64a"},
	{typ: "car_position", label: "Car position", emoji: "🅿️", tool: "place-point", geom: "point", basis: "none", rate: 0, heightMm: 50, color: "#8a8f93"},
	// utility props (presentational only — rate 0, no product, never priced)
	{typ: "air_pool", label: "Air pool", emoji: "🛟", tool: "place-point", geom: "point", basis: "none", rate: 0, heightMm: 600, color: "#3f9fd0"},
	{typ: "kids_slide", label: "Kids slide", emoji: "🛝", tool: "place-point", geom: "point", basis: "none", rate: 0, heightMm: 1200, color: "#e0b34f"},
	{typ: "flower", label: "Flowers", emoji: "🌷", tool: "place-point", geom: "point", basis: "none", rate: 0, heightMm: 400, color: "#d46a8a"},
}

// ── Material library + assemblies (bill-of-materials) ────────────────────────
//
// A flooring or fence is not a single line: it is an assembly of components,
// each drawing its unit rate from the shared material library (the price book).
// The pricing engine expands every component into its own, geometry-derived
// line — substrate volume from area, post count from length — so the dependency
// (e.g. paving requires a gravel sub-base) is always priced AND visible.

// matDef is one shared base material: a single source of truth for a unit rate.
type matDef struct {
	key, name, unit string
	rate            int64 // cents per unit
}

// materialLib — shared price book. Rates are plausible DE values (adjustable).
// Units: m2 surfaces, m3 bulk fills, m linear, each per piece.
var materialLib = []matDef{
	// surfaces
	{"pflasterstein", "Pflasterstein", "m2", 4500},
	{"terrassenplatte", "Terrassenplatte", "m2", 6000},
	{"holzdiele", "Holzdiele", "m2", 7000},
	{"beton_belag", "Beton (Ortbeton)", "m2", 5000},
	{"kies_belag", "Kies (Deckschicht)", "m2", 2500},
	{"rasen", "Rollrasen / Saat", "m2", 1200},
	// sub-base / bedding (priced per m³ via layer_volume)
	{"schotter", "Schotter (Tragschicht)", "m3", 4000},
	{"splitt", "Splitt (Bettung)", "m3", 6000},
	{"unterkonstruktion", "Unterkonstruktion", "m2", 2500},
	{"mutterboden", "Mutterboden", "m3", 3000},
	// fence / gate parts
	{"zaunpaneel", "Zaunfeld", "m", 4500},
	{"sichtschutzpaneel", "Sichtschutz-Element", "m", 8000},
	{"zaunpfosten", "Zaunpfosten", "each", 2500},
	{"fundamentbeton", "Punktfundament (Beton)", "each", 1500},
	{"torfluegel", "Torflügel", "each", 25000},
	{"torfluegel_double", "Torflügel (2-flügelig)", "each", 45000},
	{"stein_mauer", "Mauerstein", "m", 15000},
	{"mauer_fundament", "Streifenfundament", "m", 3000},
}

func libRate(key string) int64 {
	for _, m := range materialLib {
		if m.key == key {
			return m.rate
		}
	}
	panic("unknown material library key: " + key)
}

// comp is one assembly component: a labelled line drawing its rate from a
// material-library key, with a basis + optional param (layer thickness / post
// spacing in mm). The first component of an assembly is the primary surface.
type comp struct {
	label   string // German line label (shown in the estimate)
	basis   pricing.Basis
	mat     string // materialLib key
	paramMm int
}

const postSpacingMm = 2500 // DE practice: 2.0–2.5 m between fence posts

// assemblies — types NOT listed here keep the legacy single-rate behaviour.
var assemblies = map[string][]comp{
	"paving": {
		{"Belag", pricing.BasisArea, "pflasterstein", 0},
		{"Schotter-Tragschicht", pricing.BasisLayerVolume, "schotter", 200},
		{"Splitt-Bettung", pricing.BasisLayerVolume, "splitt", 40},
	},
	"stone_slabs": {
		{"Belag", pricing.BasisArea, "terrassenplatte", 0},
		{"Schotter-Tragschicht", pricing.BasisLayerVolume, "schotter", 150},
		{"Splitt-Bettung", pricing.BasisLayerVolume, "splitt", 40},
	},
	"wood_decking": {
		{"Belag", pricing.BasisArea, "holzdiele", 0},
		{"Unterkonstruktion", pricing.BasisArea, "unterkonstruktion", 0},
		{"Schotter-Tragschicht", pricing.BasisLayerVolume, "schotter", 150},
	},
	"concrete": {
		{"Belag", pricing.BasisArea, "beton_belag", 0},
		{"Schotter-Tragschicht", pricing.BasisLayerVolume, "schotter", 150},
	},
	"gravel": {
		{"Belag", pricing.BasisArea, "kies_belag", 0},
		{"Schotter-Tragschicht", pricing.BasisLayerVolume, "schotter", 100},
	},
	"grass": {
		{"Belag", pricing.BasisArea, "rasen", 0},
		{"Mutterboden", pricing.BasisLayerVolume, "mutterboden", 100},
	},
	"fence_panel": {
		{"Zaunfelder", pricing.BasisPerimeter, "zaunpaneel", 0},
		{"Pfosten", pricing.BasisPostCount, "zaunpfosten", postSpacingMm},
		{"Fundament", pricing.BasisPostCount, "fundamentbeton", postSpacingMm},
	},
	"fence_privacy": {
		{"Sichtschutz-Elemente", pricing.BasisPerimeter, "sichtschutzpaneel", 0},
		{"Pfosten", pricing.BasisPostCount, "zaunpfosten", postSpacingMm},
		{"Fundament", pricing.BasisPostCount, "fundamentbeton", postSpacingMm},
	},
	"gate_panel": {
		{"Torflügel", pricing.BasisFixed, "torfluegel", 0},
		{"Pfosten", pricing.BasisPostCount, "zaunpfosten", postSpacingMm},
		{"Fundament", pricing.BasisPostCount, "fundamentbeton", postSpacingMm},
	},
	"gate_double": {
		{"Torflügel", pricing.BasisFixed, "torfluegel_double", 0},
		{"Pfosten", pricing.BasisPostCount, "zaunpfosten", postSpacingMm},
		{"Fundament", pricing.BasisPostCount, "fundamentbeton", postSpacingMm},
	},
	"stone_wall": {
		{"Mauer", pricing.BasisPerimeter, "stein_mauer", 0},
		{"Streifenfundament", pricing.BasisPerimeter, "mauer_fundament", 0},
	},
}

func placementOf(category string) string {
	if category == "structure" || category == "marker" || category == "decoration" || category == "utility" {
		return "drop"
	}
	return "draw"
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

	// Shared material library (price book): one material + material_price each.
	// IDs are offset by 1000 so they never collide with per-type materials.
	libMatID := map[string]string{}
	for li, md := range materialLib {
		id := oid(0x30, 1000+li)
		libMatID[md.key] = id
		b.Materials = append(b.Materials, Material{id, md.name, "material", md.unit, supSteinwerk})
		b.Prices = append(b.Prices, MaterialPrice{oid(0x31, 1000+li), id, "", md.rate, md.unit, validFrom})
	}

	ruleSeq := 0
	nextRuleID := func() string { ruleSeq++; return oid(0x41, ruleSeq) }

	// Generate catalog_types (all) + products + rules. Assembly types expand into
	// one rule per component (the bill of materials); other priced types keep a
	// single material rule.
	for i, e := range typeDefs {
		cat := typeCategory[e.typ]
		b.Types = append(b.Types, CatalogTypeRow{
			Type: e.typ, Category: cat, Label: e.label, Emoji: e.emoji, Tool: e.tool,
			Geom: e.geom, Basis: string(e.basis), Placement: placementOf(cat),
			HeightMm: e.heightMm, WidthMm: e.widthMm, FootW: e.footW, FootD: e.footD,
			MaxV: e.maxV, Form: e.form, MaterialKey: e.materialKey, Color: e.color,
			Image: e.image, Sort: i,
		})

		comps, isAssembly := assemblies[e.typ]
		if e.rate <= 0 && !isAssembly {
			continue // unpriced (e.g. grill/car position markers)
		}
		prodID := oid(0x40, i+1)
		productID[e.typ] = prodID

		if isAssembly {
			// product references the primary (surface) component's material.
			b.Products = append(b.Products, Product{prodID, libMatID[comps[0].mat], e.typ, e.typ})
			for _, c := range comps {
				b.Rules = append(b.Rules, Rule{
					ID: nextRuleID(), Kind: "material", ProductID: prodID,
					Component: c.label, Basis: c.basis, ParamMm: int64(c.paramMm),
					RateCents: libRate(c.mat), ValidFrom: validFrom, Version: 1,
				})
			}
			continue
		}

		// legacy single-component type.
		matID := oid(0x30, i+1)
		unit := unitFor(e.basis)
		b.Materials = append(b.Materials, Material{matID, e.typ, cat, unit, supSteinwerk})
		b.Products = append(b.Products, Product{prodID, matID, e.typ, e.typ})
		b.Prices = append(b.Prices, MaterialPrice{oid(0x31, i+1), matID, "", e.rate, unit, validFrom})
		b.Rules = append(b.Rules, Rule{
			ID: nextRuleID(), Kind: "material", ProductID: prodID,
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

// Reihenhausgarten Müller (DE-BY), 12 × 8 m. A tidy row-house garden: two
// terraces (timber lounge + paved dining) flanking a lawn, a gravel seating
// nook, a back-corner shed reached by a stepping path, planting along the rear
// fence and a hedged side boundary.
//
// NOTE: the concrete terrace (4×4 m), the rear fence (12 m) and the shed are
// asserted by seed_test — keep their dimensions if you re-edit this scheme.
func gardenMueller() Project {
	l := baseLayers()
	ground, build, detail := l[0].ID, l[1].ID, l[2].ID
	id := func(n int) string { return oid(0x61, n) }
	objs := []Object{
		// ground
		rect(id(1), "grass", ground, p("grass"), 0, 400, 400, 11200, 7200),
		rect(id(2), "wood_decking", ground, p("wood_decking"), 1, 600, 600, 4200, 3000),
		rect(id(3), "concrete", ground, p("concrete"), 1, 6800, 600, 4000, 4000),
		rect(id(4), "gravel", ground, p("gravel"), 1, 5000, 3800, 2000, 2600),
		// build
		rect(id(5), "shed", build, p("shed"), 3, 8600, 5200, 2500, 2200),
		rect(id(6), "grill_station", build, p("grill_station"), 4, 7000, 1000, 1500, 700),
		// functional
		line(id(7), "fence_panel", build, p("fence_panel"), 2, Point{0, 8000}, Point{12000, 8000}),
		line(id(8), "hedge_block", build, p("hedge_block"), 2, Point{400, 400}, Point{400, 7600}),
		path(id(9), "path_tile", detail, p("path_tile"), 2, 900, Point{2700, 3600}, Point{6000, 5000}, Point{8700, 5400}),
		rect(id(10), "raised_garden_bed", detail, p("raised_garden_bed"), 3, 600, 4200, 1800, 1000),
		// plant
		rect(id(11), "flower_bed", detail, p("flower_bed"), 2, 600, 6400, 4000, 1100),
		rect(id(12), "shrub_area", detail, p("shrub_area"), 2, 5200, 6600, 3000, 900),
		// markers / props
		point(id(13), "light_point", detail, p("light_point"), 5, 3000, 3800),
		point(id(14), "light_point", detail, p("light_point"), 5, 8700, 4800),
		point(id(15), "flower", detail, "", 5, 2500, 6900),
	}
	return assemble(prjMueller, uMueller, "Reihenhausgarten Müller", "DE-BY", 12000, 8000, l, objs)
}

// Familiengarten Schmidt (DE-BW), 20 × 18 m — the flagship scheme. A large
// family garden: a covered timber terrace (pergola + outdoor kitchen, grill and
// dining), an open lawn with a play corner, a paved pool deck, a back-garden
// house with a kitchen-garden bed, a wildflower meadow, a pond, and a gated
// driveway on the street frontage.
func gardenSchmidt() Project {
	l := baseLayers()
	ground, build, detail := l[0].ID, l[1].ID, l[2].ID
	id := func(n int) string { return oid(0x62, n) }
	objs := []Object{
		// ground
		rect(id(1), "grass", ground, p("grass"), 0, 1200, 5200, 17600, 10600),
		rect(id(2), "wood_decking", ground, p("wood_decking"), 1, 1200, 1200, 7200, 4000),
		rect(id(3), "gravel", ground, p("gravel"), 1, 11400, 5600, 7200, 5200),
		rect(id(4), "water", ground, p("water"), 1, 2000, 11800, 4500, 3600),
		// build — terrace cluster
		rect(id(5), "pergola", build, p("pergola"), 3, 1600, 1400, 3400, 3200),
		rect(id(6), "outdoor_kitchen", build, p("outdoor_kitchen"), 3, 5400, 1400, 2600, 800),
		rect(id(7), "grill_station", build, p("grill_station"), 3, 5400, 2400, 1500, 700),
		rect(id(8), "dining_area", build, p("dining_area"), 3, 5400, 3400, 2800, 1600),
		// build — pool + house
		rect(id(9), "pool", build, p("pool"), 3, 12600, 6400, 4800, 3000),
		rect(id(10), "garden_house", build, p("garden_house"), 3, 13800, 12600, 4200, 3200),
		// functional
		path(id(11), "driveway_tile", detail, p("driveway_tile"), 2, 3000, Point{15500, 0}, Point{15500, 5200}),
		path(id(12), "path_tile", detail, p("path_tile"), 2, 1000, Point{6000, 5200}, Point{10500, 9000}, Point{14000, 12600}),
		line(id(13), "hedge_block", build, p("hedge_block"), 2, Point{0, 16800}, Point{20000, 16800}),
		line(id(14), "fence_panel", build, p("fence_panel"), 2, Point{0, 0}, Point{0, 9000}),
		line(id(15), "gate_panel", build, p("gate_panel"), 2, Point{14000, 0}, Point{17000, 0}),
		rect(id(16), "raised_garden_bed", detail, p("raised_garden_bed"), 3, 8800, 12600, 3200, 1100),
		// plant
		rect(id(17), "shrub_area", detail, p("shrub_area"), 2, 700, 15600, 5200, 1500),
		rect(id(18), "wild_meadow", detail, p("wild_meadow"), 2, 7000, 13200, 4200, 3200),
		rect(id(19), "flower_bed", detail, p("flower_bed"), 2, 1400, 6000, 3200, 1300),
		// markers / props
		point(id(20), "car_position", detail, "", 5, 15500, 3600),
		point(id(21), "light_point", detail, p("light_point"), 5, 6000, 5400),
		point(id(22), "light_point", detail, p("light_point"), 5, 12000, 9200),
		point(id(23), "kids_slide", detail, "", 5, 8600, 10800),
		point(id(24), "air_pool", detail, "", 5, 10300, 10800),
		point(id(25), "flower", detail, "", 5, 2200, 6600),
	}
	return assemble(prjSchmidt, uMueller, "Familiengarten Schmidt", "DE-BW", 20000, 18000, l, objs)
}

// Starter-Garten Klein (DE-BY), 8 × 6 m. A compact starter garden: a small
// timber terrace with a gravel border, a path to a raised kitchen bed, lawn,
// and planting along the hedged/fenced boundary.
func gardenKlein() Project {
	l := baseLayers()
	ground, build, detail := l[0].ID, l[1].ID, l[2].ID
	id := func(n int) string { return oid(0x63, n) }
	objs := []Object{
		// ground
		rect(id(1), "grass_low", ground, p("grass_low"), 0, 400, 400, 7200, 4400),
		rect(id(2), "wood_decking", ground, p("wood_decking"), 1, 500, 500, 3000, 2000),
		rect(id(3), "gravel", ground, p("gravel"), 1, 4200, 500, 2800, 1600),
		// functional
		path(id(4), "path_tile", detail, p("path_tile"), 2, 800, Point{2000, 2500}, Point{5600, 4000}),
		line(id(5), "fence_panel", build, p("fence_panel"), 2, Point{0, 6000}, Point{8000, 6000}),
		line(id(6), "hedge_block", build, p("hedge_block"), 2, Point{300, 400}, Point{300, 5600}),
		rect(id(7), "raised_garden_bed", detail, p("raised_garden_bed"), 3, 4400, 3200, 2200, 1000),
		// plant
		rect(id(8), "flower_bed", detail, p("flower_bed"), 2, 500, 4900, 3000, 900),
		rect(id(9), "shrub_area", detail, p("shrub_area"), 2, 4400, 4800, 2800, 1000),
		// markers / props
		point(id(10), "light_point", detail, p("light_point"), 5, 2000, 2300),
		point(id(11), "flower", detail, "", 5, 1500, 5300),
	}
	return assemble(prjKlein, uMueller, "Starter-Garten Klein", "DE-BY", 8000, 6000, l, objs)
}
