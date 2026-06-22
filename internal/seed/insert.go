package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"time"
)

// Execer is the minimal DB surface the seeder needs. *pgxpool.Pool and pgx.Tx
// both satisfy a thin adapter to this (see cmd/seed). Keeping the seed package
// driver-free makes it unit-testable with a fake.
type Execer interface {
	Exec(ctx context.Context, sql string, args ...any) error
}

// Insert writes the entire bundle idempotently (ON CONFLICT DO NOTHING) in
// FK-safe order. Safe to run repeatedly.
func Insert(ctx context.Context, db Execer) error {
	b := Build()

	for _, u := range b.Users {
		if err := db.Exec(ctx,
			`INSERT INTO users (id, email, role, region_code)
			 VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
			u.ID, u.Email, u.Role, text(u.Region)); err != nil {
			return wrap("users", err)
		}
	}
	for _, s := range b.Suppliers {
		if err := db.Exec(ctx,
			`INSERT INTO suppliers (id, name, region_code)
			 VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
			s.ID, s.Name, text(s.Region)); err != nil {
			return wrap("suppliers", err)
		}
	}
	for _, m := range b.Materials {
		if err := db.Exec(ctx,
			`INSERT INTO materials (id, name, category, unit, supplier_id)
			 VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
			m.ID, m.Name, m.Category, m.Unit, text(m.SupplierID)); err != nil {
			return wrap("materials", err)
		}
	}
	for _, p := range b.Products {
		if err := db.Exec(ctx,
			`INSERT INTO products (id, material_id, name, object_type)
			 VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
			p.ID, p.MaterialID, p.Name, p.ObjectType); err != nil {
			return wrap("products", err)
		}
	}
	if err := db.Exec(ctx,
		`INSERT INTO catalog_versions (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
		b.CatalogVersion); err != nil {
		return wrap("catalog_versions", err)
	}
	for _, mp := range b.Prices {
		if err := db.Exec(ctx,
			`INSERT INTO material_prices (id, material_id, region_code, amount_cents, per_unit, valid_from, version)
			 VALUES ($1,$2,$3,$4,$5,$6,1) ON CONFLICT (id) DO NOTHING`,
			mp.ID, mp.MaterialID, text(mp.Region), mp.AmountCents, mp.PerUnit, mp.ValidFrom); err != nil {
			return wrap("material_prices", err)
		}
	}
	for _, t := range b.Types {
		if err := db.Exec(ctx,
			`INSERT INTO catalog_types
			   (type, category, label, emoji, tool, geometry_kind, basis, placement,
			    height_mm, width_mm, footprint_w_mm, footprint_d_mm, max_vertices,
			    form, material_key, color, image, sort_order)
			 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
			 ON CONFLICT (type) DO NOTHING`,
			t.Type, t.Category, t.Label, t.Emoji, t.Tool, t.Geom, t.Basis, t.Placement,
			t.HeightMm, nzInt(t.WidthMm), nzInt(t.FootW), nzInt(t.FootD), nzInt(t.MaxV),
			text(t.Form), text(t.MaterialKey), text(t.Color), text(t.Image), t.Sort); err != nil {
			return wrap("catalog_types", err)
		}
	}
	for _, c := range b.Contractors {
		if err := db.Exec(ctx,
			`INSERT INTO contractors (id, user_id, company_name, rating)
			 VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
			c.ID, text(c.UserID), c.CompanyName, c.Rating); err != nil {
			return wrap("contractors", err)
		}
	}
	for _, sa := range b.ServiceAreas {
		if err := db.Exec(ctx,
			`INSERT INTO contractor_service_areas (contractor_id, region_code)
			 VALUES ($1,$2) ON CONFLICT DO NOTHING`,
			sa.ContractorID, sa.Region); err != nil {
			return wrap("service_areas", err)
		}
	}

	// Rules split by kind: material -> price_rules, labor -> labor_rules.
	for _, r := range b.Rules {
		switch r.Kind {
		case "material":
			if err := db.Exec(ctx,
				`INSERT INTO price_rules (id, product_id, basis, component, param_mm, rate_cents, region_code, season, valid_from, valid_to, priority)
				 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO NOTHING`,
				r.ID, r.ProductID, string(r.Basis), r.Component, r.ParamMm, r.RateCents, text(r.Region),
				text(r.Season), r.ValidFrom, tptr(r.ValidTo), r.Priority); err != nil {
				return wrap("price_rules", err)
			}
		case "labor":
			if err := db.Exec(ctx,
				`INSERT INTO labor_rules (id, product_id, task, basis, component, param_mm, rate_cents, region_code, contractor_id, season, valid_from, valid_to, priority)
				 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (id) DO NOTHING`,
				r.ID, r.ProductID, r.Task, string(r.Basis), r.Component, r.ParamMm, r.RateCents, text(r.Region),
				text(r.Contractor), text(r.Season), r.ValidFrom, tptr(r.ValidTo), r.Priority); err != nil {
				return wrap("labor_rules", err)
			}
		}
	}

	// Projects and their scene graphs.
	for _, p := range b.Projects {
		if err := db.Exec(ctx,
			`INSERT INTO projects (id, owner_id, name, region_code, version, status)
			 VALUES ($1,$2,$3,$4,$5,'quoted') ON CONFLICT (id) DO NOTHING`,
			p.ID, p.OwnerID, p.Name, p.Region, p.Version); err != nil {
			return wrap("projects", err)
		}

		docJSON, err := p.MarshalDoc()
		if err != nil {
			return wrap("doc marshal", err)
		}
		if err := db.Exec(ctx,
			`INSERT INTO sites (project_id, boundary, area_mm2)
			 VALUES ($1,$2,$3) ON CONFLICT (project_id) DO NOTHING`,
			p.ID, mustJSON(p.Doc.Site.Boundary), p.Doc.Site.AreaMm2); err != nil {
			return wrap("sites", err)
		}
		for _, l := range p.Layers {
			if err := db.Exec(ctx,
				`INSERT INTO layers (id, project_id, name, z_index, visible, locked)
				 VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
				l.ID, p.ID, l.Name, l.ZIndex, l.Visible, l.Locked); err != nil {
				return wrap("layers", err)
			}
		}
		if err := db.Exec(ctx,
			`INSERT INTO project_documents (project_id, doc, version)
			 VALUES ($1,$2,$3) ON CONFLICT (project_id) DO NOTHING`,
			p.ID, string(docJSON), p.Version); err != nil {
			return wrap("project_documents", err)
		}

		for _, o := range p.Objects {
			px, py := centroidOf(o.Geometry)
			if err := db.Exec(ctx,
				`INSERT INTO garden_objects
				   (id, project_id, layer_id, category, type, geometry_kind, geometry, attributes,
				    product_id, rotation_mdeg, locked, pos_x_mm, pos_y_mm,
				    area_mm2, perimeter_mm, length_mm, z_index)
				 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
				 ON CONFLICT (id) DO NOTHING`,
				o.ID, p.ID, o.LayerID, o.Category, o.Type, o.Geometry.Kind, mustJSON(o.Geometry),
				mustJSON(o.Attributes), text(o.ProductID), o.Rotation, o.Locked, px, py,
				o.Measure.AreaMm2, o.Measure.PerimeterMm, o.Measure.LengthMm, o.ZIndex); err != nil {
				return wrap("garden_objects", err)
			}
		}

		// One create command + snapshot so the seeded project behaves like a
		// real one (open at version N, append at expectedVersion N, rollback).
		for i, o := range p.Objects {
			cmd := map[string]any{
				"id":    fmt.Sprintf("seed-%s-%d", p.ID, i+1),
				"type":  "create_object",
				"label": "create " + o.Type,
			}
			if err := db.Exec(ctx,
				`INSERT INTO project_commands (project_id, seq, command, actor_id)
				 VALUES ($1,$2,$3,$4) ON CONFLICT (project_id, seq) DO NOTHING`,
				p.ID, int64(i+1), mustJSON(cmd), p.OwnerID); err != nil {
				return wrap("project_commands", err)
			}
		}
		// project_snapshots has no natural PK to conflict on; guard with
		// NOT EXISTS so re-seeding doesn't accumulate duplicate snapshots.
		if err := db.Exec(ctx,
			`INSERT INTO project_snapshots (project_id, at_seq, doc)
			 SELECT $1,$2,$3
			 WHERE NOT EXISTS (
			   SELECT 1 FROM project_snapshots WHERE project_id=$1 AND at_seq=$2
			 )`,
			p.ID, p.Version, string(docJSON)); err != nil {
			return wrap("project_snapshots", err)
		}
	}
	return nil
}

// ── arg helpers ──────────────────────────────────────────────────────────────

func text(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// nzInt maps 0 → NULL (for nullable int columns: width/footprint/max_vertices).
func nzInt(n int) any {
	if n == 0 {
		return nil
	}
	return n
}

func tptr(t *time.Time) any {
	if t == nil {
		return nil
	}
	return *t
}

// centroidOf returns the mm centroid of a geometry (for pos_x/y columns).
func centroidOf(g Geometry) (int64, int64) {
	var pts []Point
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
	return sx / n, sy / n
}

func mustJSON(v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err) // seed data is static; a marshal failure is a programming bug
	}
	return string(b)
}

func wrap(what string, err error) error { return fmt.Errorf("seed %s: %w", what, err) }
