// Package project owns the scene graph, the append-only command log, snapshots,
// named revisions, autosave, and rollback. It is the consistency boundary for
// everything geometric in a project.
package project

import (
	"encoding/json"
	"errors"
	"time"
)

var (
	// ErrVersionConflict means the client's expected version no longer matches
	// the server's — optimistic concurrency control rejected the batch.
	ErrVersionConflict = errors.New("project: version conflict")
	ErrNotFound        = errors.New("project: not found")
	ErrSeqNotReachable = errors.New("project: target seq has no snapshot at or before it")
	// ErrForbidden means the caller does not own the project.
	ErrForbidden = errors.New("project: forbidden")
)

// Document is the materialized scene graph. The server treats it as an opaque
// JSON blob produced by the client's reducer; it never edits it field-by-field.
// (Mirror of the TS SceneState.)
type Document = json.RawMessage

// Command is one serialized editor command (mirror of the TS Command union).
// The server validates the envelope, not the semantics — semantics live in the
// shared reducer that produced both the doc and the command.
// Command is one serialized editor command. The server is intentionally
// agnostic about a command's shape — its semantics live in the shared client
// reducer. We therefore preserve the FULL command JSON verbatim (Raw) and only
// pluck id/type/label for indexing/labels. This keeps the command log faithful
// for sync/audit and avoids coupling the API to every command variant.
type Command struct {
	ID    string
	Type  string
	Label string
	Raw   json.RawMessage // the entire command object, as received
}

func (c *Command) UnmarshalJSON(b []byte) error {
	c.Raw = append(c.Raw[:0], b...)
	var meta struct {
		ID    string `json:"id"`
		Type  string `json:"type"`
		Label string `json:"label"`
	}
	if err := json.Unmarshal(b, &meta); err != nil {
		return err
	}
	c.ID, c.Type, c.Label = meta.ID, meta.Type, meta.Label
	return nil
}

func (c Command) MarshalJSON() ([]byte, error) {
	if len(c.Raw) > 0 {
		return c.Raw, nil
	}
	// Marshal a struct so id/type/label are properly escaped (no hand-built JSON).
	return json.Marshal(struct {
		ID    string `json:"id"`
		Type  string `json:"type"`
		Label string `json:"label"`
	}{c.ID, c.Type, c.Label})
}

// LoggedCommand is a command as persisted, with its assigned per-project seq.
type LoggedCommand struct {
	Seq       int64     `json:"seq"`
	Command   Command   `json:"command"`
	ActorID   string    `json:"actorId"`
	CreatedAt time.Time `json:"createdAt"`
}

// Snapshot is a materialized doc at a given seq (load fast, bound replay).
type Snapshot struct {
	ProjectID string
	AtSeq     int64
	Doc       Document
	CreatedAt time.Time
}

// Revision is a user-visible named checkpoint pointing at a seq.
type Revision struct {
	ID        string
	ProjectID string
	Label     string
	AtSeq     int64
	CreatedBy string
	CreatedAt time.Time
}

// State bundles what a client needs to (re)open a project: the latest doc and
// the version it reflects.
type State struct {
	ProjectID string
	Version   int64
	Doc       Document
}

// CreateInput is the payload to create a new project aggregate.
type CreateInput struct {
	ID      string // minted by the service
	OwnerID string
	Name    string
	Region  string
	// Doc is the initial (usually empty) scene graph at version 0.
	Doc Document
}

// emptyDoc is the seed scene graph for a brand-new project.
func emptyDoc() Document {
	return Document(`{"objects":{},"layers":{},"groups":{},"order":[],"selection":[]}`)
}

// snapshotEvery controls how often the service materializes a snapshot while
// appending commands. Bounds worst-case rollback replay and backs crash
// recovery. Tunable; 200 keeps replay cheap without snapshot bloat.
const snapshotEvery = 200
