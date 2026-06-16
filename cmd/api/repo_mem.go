//go:build !pgx

package main

import (
	"context"

	"github.com/lawn-rider/backend/internal/project"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
)

// newHandler (default build) wires the in-memory project store. Catalog and
// quotes are database-backed, so they are absent here (their endpoints return
// 503). Build with `-tags pgx` for the full backend.
func newHandler(_ context.Context) (*httpapi.Handler, func(), error) {
	svc := project.NewService(project.NewMemStore())
	return httpapi.NewHandler(svc), func() {}, nil
}
