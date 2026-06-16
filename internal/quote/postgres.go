//go:build pgx

package quote

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PgBackend implements both ProjectReader and Store over Postgres.
type PgBackend struct{ pool *pgxpool.Pool }

func NewPgBackend(pool *pgxpool.Pool) *PgBackend { return &PgBackend{pool: pool} }

var (
	_ ProjectReader = (*PgBackend)(nil)
	_ Store         = (*PgBackend)(nil)
)

// ErrNotFound is returned when a project/quote does not exist.
var ErrNotFound = errors.New("quote: not found")

func (b *PgBackend) ProjectDoc(ctx context.Context, projectID string) ([]byte, string, int64, error) {
	var doc []byte
	var region string
	var version int64
	err := b.pool.QueryRow(ctx,
		`SELECT d.doc, p.region_code, d.version
		   FROM project_documents d
		   JOIN projects p ON p.id = d.project_id
		  WHERE d.project_id = $1`, projectID,
	).Scan(&doc, &region, &version)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", 0, ErrNotFound
	}
	return doc, region, version, err
}

func (b *PgBackend) SaveQuote(ctx context.Context, q Quote) error {
	tx, err := b.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO quotes
		   (id, project_id, at_seq, catalog_version, region_code, season, contractor_id,
		    status, total_cents, currency, created_at)
		 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
		q.ID, q.ProjectID, q.AtSeq, q.CatalogVersion, q.RegionCode,
		nz(q.Season), nz(q.ContractorID), q.Status, q.TotalCents, q.Currency, q.CreatedAt,
	); err != nil {
		return err
	}

	batch := &pgx.Batch{}
	for _, l := range q.Lines {
		batch.Queue(
			`INSERT INTO quote_line_items
			   (quote_id, object_id, description, kind, task, basis, quantity_milli,
			    unit, rate_cents, amount_cents, rule_id, rule_version)
			 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
			q.ID, nz(l.ObjectID), l.Description, l.Kind, nz(l.Task), string(l.Basis),
			l.QuantityMilli, l.Unit, l.RateCents, l.AmountCents, nz(l.RuleID), l.RuleVersion,
		)
	}
	br := tx.SendBatch(ctx, batch)
	for range q.Lines {
		if _, err := br.Exec(); err != nil {
			br.Close()
			return err
		}
	}
	if err := br.Close(); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (b *PgBackend) GetQuote(ctx context.Context, id string) (Quote, error) {
	var q Quote
	err := b.pool.QueryRow(ctx,
		`SELECT id, project_id, at_seq, catalog_version, region_code,
		        COALESCE(season,''), COALESCE(contractor_id::text,''),
		        status, total_cents, currency, created_at
		   FROM quotes WHERE id = $1`, id,
	).Scan(&q.ID, &q.ProjectID, &q.AtSeq, &q.CatalogVersion, &q.RegionCode,
		&q.Season, &q.ContractorID, &q.Status, &q.TotalCents, &q.Currency, &q.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Quote{}, ErrNotFound
	}
	if err != nil {
		return Quote{}, err
	}

	rows, err := b.pool.Query(ctx,
		`SELECT object_id::text, description, kind, COALESCE(task,''), basis,
		        quantity_milli, unit, rate_cents, amount_cents,
		        COALESCE(rule_id::text,''), COALESCE(rule_version,0)
		   FROM quote_line_items WHERE quote_id = $1 ORDER BY kind, task`, id)
	if err != nil {
		return Quote{}, err
	}
	defer rows.Close()
	for rows.Next() {
		var l LineItem
		var objectID string
		if err := rows.Scan(&objectID, &l.Description, &l.Kind, &l.Task, &l.Basis,
			&l.QuantityMilli, &l.Unit, &l.RateCents, &l.AmountCents, &l.RuleID, &l.RuleVersion); err != nil {
			return Quote{}, err
		}
		l.ObjectID = objectID
		q.Lines = append(q.Lines, l)
	}
	return q, rows.Err()
}

func nz(s string) any {
	if s == "" {
		return nil
	}
	return s
}
