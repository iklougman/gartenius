package main

import (
	"os"

	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
)

// authenticator selects the request authenticator from the environment:
//   - FIREBASE_PROJECT_ID set → verify Google-signed Firebase ID tokens (RS256)
//     and resolve the Firebase UID to an internal user via `resolver`.
//   - otherwise → the HS256 dev verifier (JWT_SECRET), matching the dev token
//     minted by the web app and the test helper.
func authenticator(resolver auth.UserResolver) httpapi.Authenticator {
	if pid := os.Getenv("FIREBASE_PROJECT_ID"); pid != "" {
		return auth.NewFirebaseAuthenticator(pid, auth.NewGoogleCerts(), resolver)
	}
	secret := []byte(envOr("JWT_SECRET", "dev-insecure-secret-change-me"))
	return auth.NewVerifier(secret)
}
