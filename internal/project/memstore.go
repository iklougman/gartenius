package project

import (
	"context"
	"sort"
	"sync"
	"time"
)

// MemStore is an in-memory Repository for tests and local dev. It enforces the
// same invariants as the Postgres implementation: atomic batch append and
// optimistic concurrency on version.
type MemStore struct {
	mu        sync.Mutex
	docs      map[string]State
	owners    map[string]string
	commands  map[string][]LoggedCommand
	snapshots map[string][]Snapshot
	revisions map[string][]Revision
	now       func() time.Time
}

func NewMemStore() *MemStore {
	return &MemStore{
		docs:      map[string]State{},
		owners:    map[string]string{},
		commands:  map[string][]LoggedCommand{},
		snapshots: map[string][]Snapshot{},
		revisions: map[string][]Revision{},
		now:       time.Now,
	}
}

// Seed initializes a project with an empty doc at version 0 and a base snapshot.
func (m *MemStore) Seed(projectID string, doc Document) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.docs[projectID] = State{ProjectID: projectID, Version: 0, Doc: doc}
	m.snapshots[projectID] = []Snapshot{{ProjectID: projectID, AtSeq: 0, Doc: doc, CreatedAt: m.now()}}
}

func (m *MemStore) CreateProject(_ context.Context, in CreateInput) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.docs[in.ID]; exists {
		return ErrVersionConflict // id collision; caller should retry
	}
	m.owners[in.ID] = in.OwnerID
	m.docs[in.ID] = State{ProjectID: in.ID, Version: 0, Doc: in.Doc}
	m.snapshots[in.ID] = []Snapshot{{ProjectID: in.ID, AtSeq: 0, Doc: in.Doc, CreatedAt: m.now()}}
	return nil
}

func (m *MemStore) CurrentState(_ context.Context, projectID string) (State, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	st, ok := m.docs[projectID]
	if !ok {
		return State{}, ErrNotFound
	}
	return st, nil
}

func (m *MemStore) ProjectOwner(_ context.Context, projectID string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	owner, ok := m.owners[projectID]
	if !ok {
		return "", ErrNotFound
	}
	return owner, nil
}

func (m *MemStore) LastSeq(_ context.Context, projectID string) (int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	cs := m.commands[projectID]
	if len(cs) == 0 {
		return 0, nil
	}
	return cs[len(cs)-1].Seq, nil
}

func (m *MemStore) AppendBatch(_ context.Context, in AppendInput) (int64, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	st, ok := m.docs[in.ProjectID]
	if !ok {
		return 0, 0, ErrNotFound
	}
	if st.Version != in.ExpectedVersion {
		return 0, 0, ErrVersionConflict
	}

	seq := st.Version
	for _, c := range in.Commands {
		seq++
		m.commands[in.ProjectID] = append(m.commands[in.ProjectID], LoggedCommand{
			Seq:       seq,
			Command:   c,
			ActorID:   in.ActorID,
			CreatedAt: m.now(),
		})
	}

	// version tracks the latest seq (1 command == 1 version step).
	st.Version = seq
	st.Doc = in.Doc
	m.docs[in.ProjectID] = st

	if in.Snapshot {
		m.snapshots[in.ProjectID] = append(m.snapshots[in.ProjectID], Snapshot{
			ProjectID: in.ProjectID,
			AtSeq:     seq,
			Doc:       in.Doc,
			CreatedAt: m.now(),
		})
	}
	return st.Version, seq, nil
}

func (m *MemStore) CommandsSince(_ context.Context, projectID string, sinceSeq int64) ([]LoggedCommand, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []LoggedCommand
	for _, c := range m.commands[projectID] {
		if c.Seq > sinceSeq {
			out = append(out, c)
		}
	}
	return out, nil
}

func (m *MemStore) CommandsBetween(_ context.Context, projectID string, lo, hi int64) ([]LoggedCommand, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []LoggedCommand
	for _, c := range m.commands[projectID] {
		if c.Seq > lo && c.Seq <= hi {
			out = append(out, c)
		}
	}
	return out, nil
}

func (m *MemStore) LatestSnapshotAtOrBefore(_ context.Context, projectID string, seq int64) (Snapshot, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	snaps := append([]Snapshot(nil), m.snapshots[projectID]...)
	sort.Slice(snaps, func(i, j int) bool { return snaps[i].AtSeq > snaps[j].AtSeq })
	for _, s := range snaps {
		if s.AtSeq <= seq {
			return s, nil
		}
	}
	return Snapshot{}, ErrSeqNotReachable
}

func (m *MemStore) CreateRevision(_ context.Context, rev Revision, doc Document) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.revisions[rev.ProjectID] = append(m.revisions[rev.ProjectID], rev)
	m.snapshots[rev.ProjectID] = append(m.snapshots[rev.ProjectID], Snapshot{
		ProjectID: rev.ProjectID,
		AtSeq:     rev.AtSeq,
		Doc:       doc,
		CreatedAt: m.now(),
	})
	return nil
}

var _ Repository = (*MemStore)(nil)
