// Package catalog serves the read-only "catalog bundle" the editor needs:
// the placeable products plus the pricing/labor rules, in the exact shape the
// client pricing engine (frontend/src/pricing/engine.ts) consumes. This lets
// the browser render the palette and compute live estimates, while the server
// stays authoritative for quotes.
package catalog

import (
	"context"

	"github.com/lawn-rider/backend/internal/pricing"
)

// Product is a placeable item shown in the editor palette.
type Product struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	ObjectType string `json:"objectType"`
}

// CatalogType is the DB-driven type metadata that drives the palette + render.
// JSON matches the client TypeMeta (frontend/src/editor/catalog.ts).
type CatalogType struct {
	Type         string  `json:"type"`
	Category     string  `json:"category"`
	Label        string  `json:"label"`
	Emoji        string  `json:"emoji"`
	Tool         string  `json:"tool"`
	GeometryKind string  `json:"geometryKind"`
	Basis        string  `json:"basis"`
	Placement    string  `json:"placement"`
	Height       float64 `json:"height"` // metres
	WidthMm      *int    `json:"widthMm,omitempty"`
	FootprintWMm *int    `json:"footprintWMm,omitempty"`
	FootprintDMm *int    `json:"footprintDMm,omitempty"`
	MaxVertices  *int    `json:"maxVertices,omitempty"`
	Form         string  `json:"form,omitempty"`
	MaterialKey  string  `json:"materialKey,omitempty"`
	Color        string  `json:"color,omitempty"`
	Image        string  `json:"image,omitempty"`
}

// Bundle is everything the client needs for one region.
type Bundle struct {
	Region         string         `json:"region"`
	CatalogVersion int64          `json:"catalogVersion"`
	Products       []Product      `json:"products"`
	Rules          []pricing.Rule `json:"rules"` // material + labor
	Types          []CatalogType  `json:"types"` // dynamic palette/render metadata
}

// Reader is the persistence port (pgx implementation is build-tagged).
type Reader interface {
	Bundle(ctx context.Context, region string) (Bundle, error)
}

// Service is the use-case layer.
type Service struct{ r Reader }

func NewService(r Reader) *Service { return &Service{r: r} }

// Bundle returns the catalog bundle for a region (region "" → global defaults).
func (s *Service) Bundle(ctx context.Context, region string) (Bundle, error) {
	return s.r.Bundle(ctx, region)
}
