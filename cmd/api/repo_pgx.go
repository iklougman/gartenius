//go:build pgx

package main

import (
	"context"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lawn-rider/backend/internal/catalog"
	"github.com/lawn-rider/backend/internal/platform/ids"
	"github.com/lawn-rider/backend/internal/project"
	"github.com/lawn-rider/backend/internal/quote"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
	"github.com/lawn-rider/backend/internal/user"
)

// newHandler (`-tags pgx`) wires the full Postgres-backed handler: projects,
// catalog bundle, and quotes (quotes reuse internal/pricing via the quote
// service). Connects from DATABASE_URL. Also returns the request authenticator:
// Firebase ID-token verification with DB-backed user provisioning when
// FIREBASE_PROJECT_ID is set, else the HS256 dev verifier.
func newHandler(ctx context.Context) (*httpapi.Handler, httpapi.Authenticator, func(), error) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return nil, nil, nil, fmt.Errorf("DATABASE_URL is required when built with -tags pgx")
	}
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, nil, nil, fmt.Errorf("pgx pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, nil, nil, fmt.Errorf("db ping: %w", err)
	}

	projects := project.NewService(project.NewPgStore(pool))
	catalogReader := catalog.NewPgReader(pool)
	catalogSvc := catalog.NewService(catalogReader)
	quoteBackend := quote.NewPgBackend(pool)
	quoteSvc := quote.NewService(quoteBackend, catalogReader, quoteBackend, ids.Hex32)

	authn := authenticator(user.NewPgProvisioner(pool))

	h := httpapi.NewHandler(projects).WithCatalog(catalogSvc).WithQuote(quoteSvc)
	return h, authn, pool.Close, nil
}
