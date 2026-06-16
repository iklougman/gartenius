package project

import (
	"context"
	"time"
)

// Repository is the persistence port. The Postgres implementation lives in
// postgres.go (build tag `pgx`); tests use an in-memory implementation.
//
// AppendBatch MUST be atomic and MUST enforce optimistic concurrency:
// it fails with ErrVersionConflict unless the project's current version
// equals expectedVersion.
type Repository interface {
	// CreateProject persists a new project with an initial document at
	// version 0 plus a base snapshot at seq 0.
	CreateProject(ctx context.Context, in CreateInput) error

	// CurrentState returns the latest materialized doc + version.
	CurrentState(ctx context.Context, projectID string) (State, error)

	// AppendBatch atomically: verifies version == expectedVersion, assigns
	// seqs starting at lastSeq+1, persists commands, replaces the document,
	// bumps version to newVersion, and (when provided) writes a snapshot.
	// Returns the new version and the highest assigned seq.
	AppendBatch(ctx context.Context, in AppendInput) (newVersion, lastSeq int64, err error)

	// CommandsSince returns logged commands with seq > sinceSeq, ordered.
	CommandsSince(ctx context.Context, projectID string, sinceSeq int64) ([]LoggedCommand, error)

	// LatestSnapshotAtOrBefore finds the newest snapshot with at_seq <= seq.
	LatestSnapshotAtOrBefore(ctx context.Context, projectID string, seq int64) (Snapshot, error)

	// CommandsBetween returns commands with lo < seq <= hi, ordered.
	CommandsBetween(ctx context.Context, projectID string, lo, hi int64) ([]LoggedCommand, error)

	// CreateRevision persists a named checkpoint and an accompanying snapshot.
	CreateRevision(ctx context.Context, rev Revision, doc Document) error

	// LastSeq returns the highest seq logged for the project (0 if none).
	LastSeq(ctx context.Context, projectID string) (int64, error)

	// ProjectOwner returns the owner user id for a project.
	ProjectOwner(ctx context.Context, projectID string) (string, error)
}

// AppendInput is the payload for an atomic autosave batch.
type AppendInput struct {
	ProjectID       string
	ExpectedVersion int64
	ActorID         string
	Commands        []Command
	// Doc is the client-reduced scene graph AFTER applying Commands. The server
	// stores it verbatim (the reducer is shared/authoritative on the client).
	Doc Document
	// Snapshot, when true, also writes a snapshot at the resulting last seq.
	Snapshot bool
}

// Service is the use-case layer. Transport (HTTP/WS) calls these.
type Service struct {
	repo Repository
	now  func() time.Time
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo, now: time.Now}
}

// Create makes a new project owned by actorID and returns its initial state.
func (s *Service) Create(ctx context.Context, ownerID, name, region string) (State, error) {
	in := CreateInput{
		ID:      newID(),
		OwnerID: ownerID,
		Name:    name,
		Region:  region,
		Doc:     emptyDoc(),
	}
	if err := s.repo.CreateProject(ctx, in); err != nil {
		return State{}, err
	}
	return State{ProjectID: in.ID, Version: 0, Doc: in.Doc}, nil
}

// Authorize returns ErrForbidden unless userID owns the project. Call before
// any read/write on a project the caller named.
func (s *Service) Authorize(ctx context.Context, projectID, userID string) error {
	owner, err := s.repo.ProjectOwner(ctx, projectID)
	if err != nil {
		return err
	}
	if owner != userID {
		return ErrForbidden
	}
	return nil
}

// Open returns the current document + version for (re)opening a project.
func (s *Service) Open(ctx context.Context, projectID string) (State, error) {
	return s.repo.CurrentState(ctx, projectID)
}

// Autosave appends a command batch with optimistic concurrency. It decides
// whether to also snapshot based on how many commands have accumulated since
// the last snapshot boundary, keeping rollback replay bounded.
func (s *Service) Autosave(ctx context.Context, in AppendInput) (State, error) {
	if len(in.Commands) == 0 {
		st, err := s.repo.CurrentState(ctx, in.ProjectID)
		return st, err
	}

	lastSeq, err := s.repo.LastSeq(ctx, in.ProjectID)
	if err != nil {
		return State{}, err
	}
	resultingSeq := lastSeq + int64(len(in.Commands))
	// Snapshot when this batch crosses a snapshotEvery boundary.
	in.Snapshot = crossesBoundary(lastSeq, resultingSeq, snapshotEvery)

	newVersion, _, err := s.repo.AppendBatch(ctx, in)
	if err != nil {
		return State{}, err // includes ErrVersionConflict
	}
	return State{ProjectID: in.ProjectID, Version: newVersion, Doc: in.Doc}, nil
}

// Sync supports reconnect: the client sends the version (==seq) it last saw and
// gets the commands it missed, so it can fast-forward without a full reload.
func (s *Service) Sync(ctx context.Context, projectID string, sinceSeq int64) ([]LoggedCommand, error) {
	return s.repo.CommandsSince(ctx, projectID, sinceSeq)
}

// CreateRevision snapshots the current state under a user-visible label.
func (s *Service) CreateRevision(ctx context.Context, projectID, label, actorID string) (Revision, error) {
	st, err := s.repo.CurrentState(ctx, projectID)
	if err != nil {
		return Revision{}, err
	}
	rev := Revision{
		ID:        newID(),
		ProjectID: projectID,
		Label:     label,
		AtSeq:     st.Version,
		CreatedBy: actorID,
		CreatedAt: s.now(),
	}
	if err := s.repo.CreateRevision(ctx, rev, st.Doc); err != nil {
		return Revision{}, err
	}
	return rev, nil
}

// RollbackBase resolves the inputs the client needs to materialize the project
// AT an arbitrary target seq: the nearest snapshot at-or-before toSeq plus the
// command tail to replay on top. The client (which owns the reducer) replays
// the tail and then posts the result via Autosave as new history — rollback is
// NON-DESTRUCTIVE; nothing is deleted, the timeline moves forward.
type RollbackBase struct {
	BaseDoc  Document        // snapshot doc at BaseSeq
	BaseSeq  int64           // snapshot.AtSeq (<= toSeq)
	Tail     []LoggedCommand // commands with BaseSeq < seq <= toSeq
	TargetSeq int64
}

func (s *Service) RollbackBase(ctx context.Context, projectID string, toSeq int64) (RollbackBase, error) {
	snap, err := s.repo.LatestSnapshotAtOrBefore(ctx, projectID, toSeq)
	if err != nil {
		return RollbackBase{}, err
	}
	tail, err := s.repo.CommandsBetween(ctx, projectID, snap.AtSeq, toSeq)
	if err != nil {
		return RollbackBase{}, err
	}
	return RollbackBase{
		BaseDoc:   snap.Doc,
		BaseSeq:   snap.AtSeq,
		Tail:      tail,
		TargetSeq: toSeq,
	}, nil
}

// crossesBoundary reports whether the half-open interval (from, to] contains a
// multiple of n (the snapshot cadence).
func crossesBoundary(from, to, n int64) bool {
	if n <= 0 {
		return false
	}
	return from/n != to/n
}
