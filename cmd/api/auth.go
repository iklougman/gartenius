package main

import (
	"log"
	"os"

	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
)

const insecureDevSecret = "dev-insecure-secret-change-me"

// authenticator selects the request authenticator from the environment:
//   - FIREBASE_PROJECT_ID set → verify Google-signed Firebase ID tokens (RS256)
//     and resolve the Firebase UID to an internal user via `resolver`.
//   - otherwise → the HS256 dev verifier (JWT_SECRET), matching the dev token
//     minted by the web app and the test helper.
func authenticator(resolver auth.UserResolver) httpapi.Authenticator {
	if pid := os.Getenv("FIREBASE_PROJECT_ID"); pid != "" {
		return auth.NewFirebaseAuthenticator(pid, auth.NewGoogleCerts(), resolver)
	}
	// No Firebase configured → HS256 dev verifier. Refuse to boot with a
	// missing/default secret unless an explicit local-dev opt-in is set, so a
	// misconfigured production never runs with a forgeable, public secret.
	secret := os.Getenv("JWT_SECRET")
	if secret == "" || secret == insecureDevSecret {
		if os.Getenv("ALLOW_INSECURE_AUTH") != "1" {
			log.Fatal("refusing to start: set FIREBASE_PROJECT_ID (production) or a strong JWT_SECRET; set ALLOW_INSECURE_AUTH=1 only for local development")
		}
		secret = insecureDevSecret
	}
	return auth.NewVerifier([]byte(secret))
}
