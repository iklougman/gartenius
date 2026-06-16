package project

import (
	"context"
	"encoding/json"
	"testing"
)

func doc(v string) Document { return json.RawMessage(`{"v":"` + v + `"}`) }

func cmds(n int) []Command {
	out := make([]Command, n)
	for i := range out {
		out[i] = Command{ID: newID(), Type: "create_object", Label: "create"}
	}
	return out
}

func TestAutosaveAdvancesVersion(t *testing.T) {
	store := NewMemStore()
	store.Seed("p1", doc("empty"))
	svc := NewService(store)
	ctx := context.Background()

	st, err := svc.Autosave(ctx, AppendInput{
		ProjectID: "p1", ExpectedVersion: 0, ActorID: "u1",
		Commands: cmds(3), Doc: doc("after-3"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if st.Version != 3 {
		t.Fatalf("version = %d, want 3", st.Version)
	}
}

func TestOptimisticConcurrencyConflict(t *testing.T) {
	store := NewMemStore()
	store.Seed("p1", doc("empty"))
	svc := NewService(store)
	ctx := context.Background()

	if _, err := svc.Autosave(ctx, AppendInput{ProjectID: "p1", ExpectedVersion: 0, Commands: cmds(2), Doc: doc("a")}); err != nil {
		t.Fatal(err)
	}
	// stale client still thinks version is 0
	_, err := svc.Autosave(ctx, AppendInput{ProjectID: "p1", ExpectedVersion: 0, Commands: cmds(1), Doc: doc("b")})
	if err != ErrVersionConflict {
		t.Fatalf("err = %v, want ErrVersionConflict", err)
	}
}

func TestSyncReturnsMissedCommands(t *testing.T) {
	store := NewMemStore()
	store.Seed("p1", doc("empty"))
	svc := NewService(store)
	ctx := context.Background()

	_, _ = svc.Autosave(ctx, AppendInput{ProjectID: "p1", ExpectedVersion: 0, Commands: cmds(5), Doc: doc("a")})

	missed, err := svc.Sync(ctx, "p1", 2) // client last saw seq 2
	if err != nil {
		t.Fatal(err)
	}
	if len(missed) != 3 {
		t.Fatalf("missed = %d, want 3", len(missed))
	}
	if missed[0].Seq != 3 {
		t.Fatalf("first missed seq = %d, want 3", missed[0].Seq)
	}
}

func TestAutoSnapshotBoundsRollbackTail(t *testing.T) {
	store := NewMemStore()
	store.Seed("p1", doc("empty"))
	svc := NewService(store)
	ctx := context.Background()

	// Append more than snapshotEvery commands across batches.
	for i := 0; i < 5; i++ {
		st, _ := svc.Open(ctx, "p1")
		if _, err := svc.Autosave(ctx, AppendInput{
			ProjectID: "p1", ExpectedVersion: st.Version,
			Commands: cmds(50), Doc: doc("batch"),
		}); err != nil {
			t.Fatal(err)
		}
	}
	// total 250 commands; snapshotEvery=200 -> a snapshot at/after seq 200.
	base, err := svc.RollbackBase(ctx, "p1", 230)
	if err != nil {
		t.Fatal(err)
	}
	if base.BaseSeq < 200 {
		t.Fatalf("base snapshot seq = %d, expected >=200 (bounded tail)", base.BaseSeq)
	}
	wantTail := 230 - base.BaseSeq
	if int64(len(base.Tail)) != wantTail {
		t.Fatalf("tail len = %d, want %d", len(base.Tail), wantTail)
	}
}

func TestRollbackBaseExactAtRevision(t *testing.T) {
	store := NewMemStore()
	store.Seed("p1", doc("empty"))
	svc := NewService(store)
	ctx := context.Background()

	_, _ = svc.Autosave(ctx, AppendInput{ProjectID: "p1", ExpectedVersion: 0, Commands: cmds(10), Doc: doc("v10")})
	rev, err := svc.CreateRevision(ctx, "p1", "before risky edit", "u1")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = svc.Autosave(ctx, AppendInput{ProjectID: "p1", ExpectedVersion: 10, Commands: cmds(5), Doc: doc("v15")})

	base, err := svc.RollbackBase(ctx, "p1", rev.AtSeq)
	if err != nil {
		t.Fatal(err)
	}
	// Revision snapshots exactly at its seq -> zero replay tail needed.
	if base.BaseSeq != rev.AtSeq || len(base.Tail) != 0 {
		t.Fatalf("expected exact snapshot at revision seq %d with empty tail, got base=%d tail=%d",
			rev.AtSeq, base.BaseSeq, len(base.Tail))
	}
}
