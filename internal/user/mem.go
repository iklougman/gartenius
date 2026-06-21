package user

import (
	"context"
	"sync"

	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/platform/ids"
)

// MemProvisioner is an in-memory auth.UserResolver for tests and the non-pgx
// dev build. It mirrors the Pg semantics: resolve by Firebase UID, else link an
// existing email, else create a new user.
type MemProvisioner struct {
	mu       sync.Mutex
	byUID    map[string]auth.Principal
	byEmail  map[string]string // email -> internal id
	roleByID map[string]string
}

func NewMemProvisioner() *MemProvisioner {
	return &MemProvisioner{
		byUID:    map[string]auth.Principal{},
		byEmail:  map[string]string{},
		roleByID: map[string]string{},
	}
}

// Seed pre-registers an existing user (e.g. a seeded account) so a later
// Firebase login with the same email links to it instead of creating a new row.
func (m *MemProvisioner) Seed(id, email, role string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.byEmail[email] = id
	m.roleByID[id] = role
}

func (m *MemProvisioner) Resolve(_ context.Context, firebaseUID, email string) (auth.Principal, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if p, ok := m.byUID[firebaseUID]; ok {
		return p, nil
	}
	// Link an existing email, else create.
	id, ok := m.byEmail[email]
	if !ok {
		id = ids.Hex32()
		m.byEmail[email] = id
		m.roleByID[id] = "customer"
	}
	p := auth.Principal{Subject: id, Role: m.roleByID[id]}
	m.byUID[firebaseUID] = p
	return p, nil
}
