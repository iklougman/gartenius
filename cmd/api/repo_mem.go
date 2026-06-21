//go:build !pgx

package main

import (
	"context"

	"github.com/lawn-rider/backend/internal/project"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
	"github.com/lawn-rider/backend/internal/user"
)

// newHandler (default build) wires the in-memory project store. Catalog and
// quotes are database-backed, so they are absent here (their endpoints return
// 503). Build with `-tags pgx` for the full backend. The authenticator honors
// FIREBASE_PROJECT_ID (provisioning into an in-memory user store), else HS256.
func newHandler(_ context.Context) (*httpapi.Handler, httpapi.Authenticator, func(), error) {
	svc := project.NewService(project.NewMemStore())
	authn := authenticator(user.NewMemProvisioner())
	return httpapi.NewHandler(svc), authn, func() {}, nil
}
