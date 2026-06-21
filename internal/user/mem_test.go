package user

import (
	"context"
	"testing"
)

func TestResolveCreatesThenCaches(t *testing.T) {
	p := NewMemProvisioner()
	ctx := context.Background()

	a, err := p.Resolve(ctx, "uid-1", "a@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if a.Subject == "" || a.Role != "customer" {
		t.Fatalf("got %+v", a)
	}

	// Same UID resolves to the same internal id (stable).
	b, _ := p.Resolve(ctx, "uid-1", "a@example.com")
	if b.Subject != a.Subject {
		t.Fatalf("uid not stable: %s vs %s", a.Subject, b.Subject)
	}
}

func TestResolveLinksExistingEmail(t *testing.T) {
	p := NewMemProvisioner()
	p.Seed("seeded-id", "owner@example.com", "admin")

	got, err := p.Resolve(context.Background(), "uid-x", "owner@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if got.Subject != "seeded-id" || got.Role != "admin" {
		t.Fatalf("expected to link seeded user, got %+v", got)
	}
}

func TestResolveDistinctUsers(t *testing.T) {
	p := NewMemProvisioner()
	ctx := context.Background()
	a, _ := p.Resolve(ctx, "uid-1", "a@example.com")
	b, _ := p.Resolve(ctx, "uid-2", "b@example.com")
	if a.Subject == b.Subject {
		t.Fatalf("distinct users collided on %s", a.Subject)
	}
}
