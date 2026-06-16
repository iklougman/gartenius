//go:build pgx

// Postgres implementation of Repository using pgx v5. Build with `-tags pgx`
// after `go get github.com/jackc/pgx/v5`. Kept behind a tag so the default
// build/test cycle needs no database driver.
package project

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	scenepkg "github.com/lawn-rider/backend/internal/scene"
)

type PgStore struct {
	pool *pgxpool.Pool
}

func NewPgStore(pool *pgxpool.Pool) *PgStore { return &PgStore{pool: pool} }

var _ Repository = (*PgStore)(nil)

func (s *PgStore) CreateProject(ctx context.Context, in CreateInput) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO projects (id, owner_id, name, region_code, version, status)
		 VALUES ($1, $2, $3, $4, 0, 'draft')`,
		in.ID, in.OwnerID, in.Name, in.Region,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO project_documents (project_id, doc, version) VALUES ($1, $2, 0)`,
		in.ID, in.Doc,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO project_snapshots (project_id, at_seq, doc) VALUES ($1, 0, $2)`,
		in.ID, in.Doc,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PgStore) CurrentState(ctx context.Context, projectID string) (State, error) {
	var st State
	st.ProjectID = projectID
	err := s.pool.QueryRow(ctx,
		`SELECT version, doc FROM project_documents WHERE project_id = $1`,
		projectID,
	).Scan(&st.Version, &st.Doc)
	if errors.Is(err, pgx.ErrNoRows) {
		return State{}, ErrNotFound
	}
	return st, err
}

func (s *PgStore) ProjectOwner(ctx context.Context, projectID string) (string, error) {
	var owner string
	err := s.pool.QueryRow(ctx, `SELECT owner_id FROM projects WHERE id = $1`, projectID).Scan(&owner)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return owner, err
}

func (s *PgStore) LastSeq(ctx context.Context, projectID string) (int64, error) {
	var seq int64
	err := s.pool.QueryRow(ctx,
		`SELECT COALESCE(MAX(seq), 0) FROM project_commands WHERE project_id = $1`,
		projectID,
	).Scan(&seq)
	return seq, err
}

// AppendBatch runs the whole autosave batch in one serializable-safe tx.
// Optimistic concurrency is enforced by the conditional UPDATE: if the row's
// version no longer equals expectedVersion, zero rows update and we abort.
func (s *PgStore) AppendBatch(ctx context.Context, in AppendInput) (int64, int64, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return 0, 0, err
	}
	defer tx.Rollback(ctx)

	// Lock the document row and verify version atomically.
	var curVersion int64
	err = tx.QueryRow(ctx,
		`SELECT version FROM project_documents WHERE project_id = $1 FOR UPDATE`,
		in.ProjectID,
	).Scan(&curVersion)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, 0, ErrNotFound
	}
	if err != nil {
		return 0, 0, err
	}
	if curVersion != in.ExpectedVersion {
		return 0, 0, ErrVersionConflict
	}

	var lastSeq int64
	if err := tx.QueryRow(ctx,
		`SELECT COALESCE(MAX(seq), 0) FROM project_commands WHERE project_id = $1`,
		in.ProjectID,
	).Scan(&lastSeq); err != nil {
		return 0, 0, err
	}

	// Batch-insert commands with assigned seqs.
	batch := &pgx.Batch{}
	seq := lastSeq
	now := time.Now()
	for _, c := range in.Commands {
		seq++
		batch.Queue(
			`INSERT INTO project_commands (project_id, seq, command, actor_id, created_at)
			 VALUES ($1, $2, $3, $4, $5)`,
			in.ProjectID, seq, c, in.ActorID, now,
		)
	}
	br := tx.SendBatch(ctx, batch)
	for range in.Commands {
		if _, err := br.Exec(); err != nil {
			br.Close()
			return 0, 0, err
		}
	}
	if err := br.Close(); err != nil {
		return 0, 0, err
	}

	newVersion := seq
	if _, err := tx.Exec(ctx,
		`UPDATE project_documents SET doc = $2, version = $3, updated_at = now()
		 WHERE project_id = $1 AND version = $4`,
		in.ProjectID, in.Doc, newVersion, in.ExpectedVersion,
	); err != nil {
		return 0, 0, err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE projects SET version = $2, updated_at = now() WHERE id = $1`,
		in.ProjectID, newVersion,
	); err != nil {
		return 0, 0, err
	}

	if in.Snapshot {
		if _, err := tx.Exec(ctx,
			`INSERT INTO project_snapshots (project_id, at_seq, doc) VALUES ($1, $2, $3)`,
			in.ProjectID, newVersion, in.Doc,
		); err != nil {
			return 0, 0, err
		}
	}

	// Re-materialize the per-object projection so every object has a DB row with
	// its coordinates/attributes, in sync with the document.
	if err := rematerializeObjects(ctx, tx, in.ProjectID, in.Doc); err != nil {
		return 0, 0, err
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, 0, err
	}
	return newVersion, seq, nil
}

// rematerializeObjects rebuilds garden_objects for a project from its document.
// Simplest correct approach at this scale: delete + bulk insert in the same tx.
func rematerializeObjects(ctx context.Context, tx pgx.Tx, projectID string, doc []byte) error {
	if _, err := tx.Exec(ctx, `DELETE FROM garden_objects WHERE project_id = $1`, projectID); err != nil {
		return err
	}
	objs, err := scenepkg.Parse(doc)
	if err != nil {
		return err
	}
	if len(objs) == 0 {
		return nil
	}
	batch := &pgx.Batch{}
	for _, o := range objs {
		batch.Queue(
			`INSERT INTO garden_objects
			   (id, project_id, layer_id, category, type, geometry_kind, geometry,
			    attributes, product_id, rotation_mdeg, locked, pos_x_mm, pos_y_mm,
			    area_mm2, perimeter_mm, length_mm, z_index)
			 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
			o.ID, projectID, nz(o.LayerID), o.Category, o.Type, o.GeometryKind, string(o.Geometry),
			string(o.AttributesRaw), nz(o.ProductID), o.RotationMdeg, o.Locked, o.PosXMm, o.PosYMm,
			o.AreaMm2, o.PerimeterMm, o.LengthMm, o.ZIndex,
		)
	}
	br := tx.SendBatch(ctx, batch)
	for range objs {
		if _, err := br.Exec(); err != nil {
			br.Close()
			return err
		}
	}
	return br.Close()
}

func nz(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (s *PgStore) CommandsSince(ctx context.Context, projectID string, sinceSeq int64) ([]LoggedCommand, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT seq, command, actor_id, created_at FROM project_commands
		 WHERE project_id = $1 AND seq > $2 ORDER BY seq`,
		projectID, sinceSeq)
	if err != nil {
		return nil, err
	}
	return scanCommands(rows)
}

func (s *PgStore) CommandsBetween(ctx context.Context, projectID string, lo, hi int64) ([]LoggedCommand, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT seq, command, actor_id, created_at FROM project_commands
		 WHERE project_id = $1 AND seq > $2 AND seq <= $3 ORDER BY seq`,
		projectID, lo, hi)
	if err != nil {
		return nil, err
	}
	return scanCommands(rows)
}

func scanCommands(rows pgx.Rows) ([]LoggedCommand, error) {
	defer rows.Close()
	var out []LoggedCommand
	for rows.Next() {
		var lc LoggedCommand
		if err := rows.Scan(&lc.Seq, &lc.Command, &lc.ActorID, &lc.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, lc)
	}
	return out, rows.Err()
}

func (s *PgStore) LatestSnapshotAtOrBefore(ctx context.Context, projectID string, seq int64) (Snapshot, error) {
	var snap Snapshot
	snap.ProjectID = projectID
	err := s.pool.QueryRow(ctx,
		`SELECT at_seq, doc, created_at FROM project_snapshots
		 WHERE project_id = $1 AND at_seq <= $2 AND doc IS NOT NULL
		 ORDER BY at_seq DESC LIMIT 1`,
		projectID, seq,
	).Scan(&snap.AtSeq, &snap.Doc, &snap.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Snapshot{}, ErrSeqNotReachable
	}
	return snap, err
}

func (s *PgStore) CreateRevision(ctx context.Context, rev Revision, d Document) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO revisions (id, project_id, label, at_seq, created_by, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		rev.ID, rev.ProjectID, rev.Label, rev.AtSeq, rev.CreatedBy, rev.CreatedAt,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO project_snapshots (project_id, at_seq, doc) VALUES ($1, $2, $3)`,
		rev.ProjectID, rev.AtSeq, d,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
