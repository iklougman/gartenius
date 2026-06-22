//go:build pgx

package catalog

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lawn-rider/backend/internal/pricing"
)

type PgReader struct{ pool *pgxpool.Pool }

func NewPgReader(pool *pgxpool.Pool) *PgReader { return &PgReader{pool: pool} }

var _ Reader = (*PgReader)(nil)

// Bundle loads active products + the region-applicable material/labor rules.
// Region "" returns only global rules; a region returns global + regional, so
// the client engine can resolve specificity exactly as the server does.
func (r *PgReader) Bundle(ctx context.Context, region string) (Bundle, error) {
	b := Bundle{Region: region, Products: []Product{}, Rules: []pricing.Rule{}, Types: []CatalogType{}}

	if err := r.pool.QueryRow(ctx,
		`SELECT COALESCE(MAX(version), 0) FROM catalog_versions`,
	).Scan(&b.CatalogVersion); err != nil {
		return Bundle{}, err
	}

	// Dynamic type metadata (palette + render).
	trows, err := r.pool.Query(ctx,
		`SELECT type, category, label, emoji, tool, geometry_kind, basis, placement,
		        height_mm, width_mm, footprint_w_mm, footprint_d_mm, max_vertices,
		        form, material_key, color, image
		   FROM catalog_types WHERE active = TRUE ORDER BY category, sort_order, label`)
	if err != nil {
		return Bundle{}, err
	}
	defer trows.Close()
	for trows.Next() {
		var t CatalogType
		var heightMm int
		if err := trows.Scan(&t.Type, &t.Category, &t.Label, &t.Emoji, &t.Tool, &t.GeometryKind,
			&t.Basis, &t.Placement, &heightMm, &t.WidthMm, &t.FootprintWMm, &t.FootprintDMm,
			&t.MaxVertices, ptrStr(&t.Form), ptrStr(&t.MaterialKey), ptrStr(&t.Color), ptrStr(&t.Image)); err != nil {
			return Bundle{}, err
		}
		t.Height = float64(heightMm) / 1000
		b.Types = append(b.Types, t)
	}
	if err := trows.Err(); err != nil {
		return Bundle{}, err
	}

	prows, err := r.pool.Query(ctx,
		`SELECT id, name, object_type FROM products WHERE active = TRUE ORDER BY object_type, name`)
	if err != nil {
		return Bundle{}, err
	}
	defer prows.Close()
	for prows.Next() {
		var p Product
		if err := prows.Scan(&p.ID, &p.Name, &p.ObjectType); err != nil {
			return Bundle{}, err
		}
		b.Products = append(b.Products, p)
	}
	if err := prows.Err(); err != nil {
		return Bundle{}, err
	}

	// Material rules (price_rules) — implicit kind=material.
	mrows, err := r.pool.Query(ctx,
		`SELECT id, product_id, basis, component, param_mm, rate_cents, region_code, season, valid_from, valid_to, priority
		   FROM price_rules
		  WHERE (region_code IS NULL OR region_code = $1)`, nz(region))
	if err != nil {
		return Bundle{}, err
	}
	defer mrows.Close()
	for mrows.Next() {
		var rule pricing.Rule
		rule.Kind = "material"
		rule.Version = 1
		if err := mrows.Scan(&rule.ID, &rule.ProductID, &rule.Basis, ptrStr(&rule.Component), &rule.ParamMm,
			&rule.RateCents, ptrStr(&rule.Region), ptrStr(&rule.Season), &rule.ValidFrom, &rule.ValidTo, &rule.Priority); err != nil {
			return Bundle{}, err
		}
		b.Rules = append(b.Rules, rule)
	}
	if err := mrows.Err(); err != nil {
		return Bundle{}, err
	}

	// Labor rules — include global + regional. Contractor-specific rules are
	// also sent; the client resolves them only when a contractor is assigned.
	lrows, err := r.pool.Query(ctx,
		`SELECT id, product_id, task, basis, component, param_mm, rate_cents, region_code, contractor_id, season, valid_from, valid_to, priority
		   FROM labor_rules
		  WHERE (region_code IS NULL OR region_code = $1)`, nz(region))
	if err != nil {
		return Bundle{}, err
	}
	defer lrows.Close()
	for lrows.Next() {
		var rule pricing.Rule
		rule.Kind = "labor"
		rule.Version = 1
		if err := lrows.Scan(&rule.ID, &rule.ProductID, &rule.Task, &rule.Basis, ptrStr(&rule.Component), &rule.ParamMm,
			&rule.RateCents, ptrStr(&rule.Region), ptrStr(&rule.Contractor), ptrStr(&rule.Season),
			&rule.ValidFrom, &rule.ValidTo, &rule.Priority); err != nil {
			return Bundle{}, err
		}
		b.Rules = append(b.Rules, rule)
	}
	if err := lrows.Err(); err != nil {
		return Bundle{}, err
	}

	return b, nil
}

// nz turns "" into nil so a NULL region filter matches global rows.
func nz(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// ptrStr scans a nullable text column into a Go string ("" when NULL).
type nullStr struct{ s *string }

func (n nullStr) Scan(v any) error {
	switch t := v.(type) {
	case nil:
		*n.s = ""
	case string:
		*n.s = t
	case []byte:
		*n.s = string(t)
	}
	return nil
}

func ptrStr(s *string) any { return nullStr{s} }
