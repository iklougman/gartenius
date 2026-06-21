// Package user resolves a verified Firebase identity to an internal user,
// provisioning one on first login. It implements auth.UserResolver so the
// Firebase authenticator stays agnostic to storage. internal/user depends on
// auth (for Principal), never the reverse.
package user

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lawn-rider/backend/internal/platform/auth"
)

// PgProvisioner looks up / creates users in Postgres.
type PgProvisioner struct{ pool *pgxpool.Pool }

func NewPgProvisioner(pool *pgxpool.Pool) *PgProvisioner { return &PgProvisioner{pool: pool} }

const (
	qByFirebaseUID = `SELECT id::text, role FROM users WHERE firebase_uid = $1`
	// Insert a fresh user, or — if a seeded/pre-existing row already owns the
	// email — link this Firebase UID to it. Either way returns the internal id.
	qUpsertByEmail = `
		INSERT INTO users (email, firebase_uid, role)
		VALUES ($1, $2, 'customer')
		ON CONFLICT (email) DO UPDATE SET firebase_uid = EXCLUDED.firebase_uid
		RETURNING id::text, role`
)

// Resolve returns the internal Principal for a Firebase identity, creating or
// linking the user as needed.
func (p *PgProvisioner) Resolve(ctx context.Context, firebaseUID, email string) (auth.Principal, error) {
	if firebaseUID == "" {
		return auth.Principal{}, fmt.Errorf("user: empty firebase uid")
	}

	var id, role string
	err := p.pool.QueryRow(ctx, qByFirebaseUID, firebaseUID).Scan(&id, &role)
	if err == nil {
		return auth.Principal{Subject: id, Role: role}, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return auth.Principal{}, fmt.Errorf("user: lookup: %w", err)
	}

	// Firebase always supplies an email for password/Google; guard regardless so
	// the NOT NULL/UNIQUE email column is satisfied.
	if email == "" {
		email = firebaseUID + "@firebase.local"
	}
	if err := p.pool.QueryRow(ctx, qUpsertByEmail, email, firebaseUID).Scan(&id, &role); err != nil {
		return auth.Principal{}, fmt.Errorf("user: provision: %w", err)
	}
	return auth.Principal{Subject: id, Role: role}, nil
}
