// Command seed populates the database with demo users, a full catalog, and
// ready-made garden schemes. Idempotent: safe to run repeatedly.
//
//	DATABASE_URL=postgres://user:pass@localhost:5432/lawnrider go run ./cmd/seed
//
// Run migrations first (golang-migrate up). The seed runs in a single
// transaction, so a failure leaves the database untouched.
package main

import (
	"context"
	"log"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/lawn-rider/backend/internal/seed"
)

func main() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		log.Fatal("DATABASE_URL is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		log.Fatalf("connect: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("ping: %v", err)
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		log.Fatalf("begin: %v", err)
	}
	defer tx.Rollback(ctx)

	if err := seed.Insert(ctx, txExecer{tx}); err != nil {
		log.Fatalf("seed: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		log.Fatalf("commit: %v", err)
	}

	b := seed.Build()
	log.Printf("seeded: %d users, %d materials, %d products, %d contractors, %d garden schemes",
		len(b.Users), len(b.Materials), len(b.Products), len(b.Contractors), len(b.Projects))
	for _, p := range b.Projects {
		log.Printf("  • %-28s (%s) %d objects, version %d", p.Name, p.Region, len(p.Objects), p.Version)
	}
}

// txExecer adapts pgx.Tx to seed.Execer (drops the CommandTag).
type txExecer struct{ tx pgx.Tx }

func (e txExecer) Exec(ctx context.Context, sql string, args ...any) error {
	_, err := e.tx.Exec(ctx, sql, args...)
	return err
}
