// Package scene parses the client scene document (the JSONB stored per project)
// into per-object records. Used to materialize the garden_objects projection on
// autosave and to feed the pricing engine when freezing a quote — one parser,
// one definition of "an object's position and coordinates".
package scene

import (
	"encoding/json"
	"errors"
	"math"
)

// Resource bounds — reject pathological documents so autosave/quote can't be
// used to exhaust the DB (huge re-materialize) or overflow pricing int64 math.
const (
	maxObjects        = 20000         // per scene
	maxVerticesPerGeo = 10000         // ring + vertices of one geometry
	maxCoordMm        = 1_000_000_000 // |x|,|y| ≤ 1000 km in mm
	maxMeasureMm      = int64(1e15)   // bounds area/length magnitudes
)

// ErrSceneTooLarge is returned when a scene document exceeds the resource bounds.
var ErrSceneTooLarge = errors.New("scene: document exceeds size limits")

// Attributes mirror the client ObjectAttributes (material/quality/maintenance).
type Attributes struct {
	Material    string `json:"material"`
	Quality     string `json:"quality"`
	Maintenance string `json:"maintenance"`
}

// Object is one parsed garden object with its coordinates + derived position.
type Object struct {
	ID            string
	LayerID       string
	Category      string
	Type          string
	GeometryKind  string
	Geometry      json.RawMessage // full coordinates (mm)
	Attributes    Attributes
	AttributesRaw json.RawMessage
	ProductID     string
	RotationMdeg  int
	Locked        bool
	ZIndex        int
	// derived measurements (mm)
	AreaMm2 int64
	// NetAreaMm2 is the billable area after overlap subtraction (regions covered
	// by anything stacked above are removed). Falls back to AreaMm2 when absent
	// (older docs). Pricing bills this; the projection keeps raw AreaMm2.
	NetAreaMm2  int64
	PerimeterMm int64
	LengthMm    int64
	// centroid (mm) — cheap location for queries
	PosXMm int64
	PosYMm int64
}

// ── document shape (only the fields we need) ────────────────────────────────

type doc struct {
	Order   []string             `json:"order"`
	Objects map[string]rawObject `json:"objects"`
}

type rawObject struct {
	ID         string          `json:"id"`
	LayerID    string          `json:"layerId"`
	Category   string          `json:"category"`
	Type       string          `json:"type"`
	ProductID  string          `json:"productId"`
	Rotation   int             `json:"rotation"`
	Locked     bool            `json:"locked"`
	ZIndex     int             `json:"zIndex"`
	Attributes json.RawMessage `json:"attributes"`
	Geometry   rawGeometry     `json:"geometry"`
	Measure    rawMeasure      `json:"measure"`
}

type point struct {
	X int64 `json:"x"`
	Y int64 `json:"y"`
}

type rawGeometry struct {
	Kind     string  `json:"kind"`
	Ring     []point `json:"ring"`
	Vertices []point `json:"vertices"`
	At       *point  `json:"at"`
	Width    int64   `json:"width"`
}

type rawMeasure struct {
	AreaMm2 int64 `json:"areaMm2"`
	// Pointer so we can tell "absent (old doc)" from "present and zero (fully
	// covered)" — a covered object must bill 0, not fall back to raw area.
	NetAreaMm2  *int64 `json:"netAreaMm2"`
	PerimeterMm int64  `json:"perimeterMm"`
	LengthMm    int64  `json:"lengthMm"`
}

// Parse returns the objects in document order.
func Parse(raw []byte) ([]Object, error) {
	var d doc
	if err := json.Unmarshal(raw, &d); err != nil {
		return nil, err
	}
	if len(d.Objects) > maxObjects || len(d.Order) > maxObjects {
		return nil, ErrSceneTooLarge
	}
	order := d.Order
	if len(order) == 0 {
		for id := range d.Objects {
			order = append(order, id)
		}
	}

	out := make([]Object, 0, len(order))
	for _, id := range order {
		ro, ok := d.Objects[id]
		if !ok {
			continue
		}
		if err := validateRawObject(ro); err != nil {
			return nil, err
		}
		geomJSON, _ := json.Marshal(ro.Geometry)
		var attrs Attributes
		if len(ro.Attributes) > 0 {
			_ = json.Unmarshal(ro.Attributes, &attrs)
		}
		px, py := centroid(ro.Geometry)
		netArea := ro.Measure.AreaMm2
		if ro.Measure.NetAreaMm2 != nil {
			netArea = *ro.Measure.NetAreaMm2
		}
		out = append(out, Object{
			ID:            firstNonEmpty(ro.ID, id),
			LayerID:       ro.LayerID,
			Category:      ro.Category,
			Type:          ro.Type,
			GeometryKind:  ro.Geometry.Kind,
			Geometry:      geomJSON,
			Attributes:    attrs,
			AttributesRaw: nonEmptyJSON(ro.Attributes),
			ProductID:     ro.ProductID,
			RotationMdeg:  ro.Rotation,
			Locked:        ro.Locked,
			ZIndex:        ro.ZIndex,
			AreaMm2:       ro.Measure.AreaMm2,
			NetAreaMm2:    netArea,
			PerimeterMm:   ro.Measure.PerimeterMm,
			LengthMm:      ro.Measure.LengthMm,
			PosXMm:        px,
			PosYMm:        py,
		})
	}
	return out, nil
}

// validateRawObject enforces per-object vertex/coordinate/measure bounds.
func validateRawObject(ro rawObject) error {
	if len(ro.Geometry.Ring)+len(ro.Geometry.Vertices) > maxVerticesPerGeo {
		return ErrSceneTooLarge
	}
	chk := func(p point) error {
		if p.X > maxCoordMm || p.X < -maxCoordMm || p.Y > maxCoordMm || p.Y < -maxCoordMm {
			return ErrSceneTooLarge
		}
		return nil
	}
	for _, p := range ro.Geometry.Ring {
		if err := chk(p); err != nil {
			return err
		}
	}
	for _, p := range ro.Geometry.Vertices {
		if err := chk(p); err != nil {
			return err
		}
	}
	if ro.Geometry.At != nil {
		if err := chk(*ro.Geometry.At); err != nil {
			return err
		}
	}
	m := ro.Measure
	net := int64(0)
	if m.NetAreaMm2 != nil {
		net = *m.NetAreaMm2
	}
	if absI64(m.AreaMm2) > maxMeasureMm || absI64(net) > maxMeasureMm ||
		absI64(m.PerimeterMm) > maxMeasureMm || absI64(m.LengthMm) > maxMeasureMm {
		return ErrSceneTooLarge
	}
	return nil
}

func absI64(v int64) int64 {
	if v < 0 {
		return -v
	}
	return v
}

func centroid(g rawGeometry) (int64, int64) {
	var pts []point
	switch g.Kind {
	case "polygon":
		pts = g.Ring
	case "path", "fence":
		pts = g.Vertices
	case "point":
		if g.At != nil {
			return g.At.X, g.At.Y
		}
	}
	if len(pts) == 0 {
		return 0, 0
	}
	var sx, sy int64
	for _, p := range pts {
		sx += p.X
		sy += p.Y
	}
	n := int64(len(pts))
	return int64(math.Round(float64(sx) / float64(n))), int64(math.Round(float64(sy) / float64(n)))
}

func firstNonEmpty(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

func nonEmptyJSON(r json.RawMessage) json.RawMessage {
	if len(r) == 0 {
		return json.RawMessage(`{}`)
	}
	return r
}
