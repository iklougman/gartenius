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

// Bundle is everything the client needs for one region.
type Bundle struct {
	Region         string         `json:"region"`
	CatalogVersion int64          `json:"catalogVersion"`
	Products       []Product      `json:"products"`
	Rules          []pricing.Rule `json:"rules"` // material + labor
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
