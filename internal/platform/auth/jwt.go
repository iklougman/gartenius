// Package auth provides JWT bearer authentication. It verifies HS256 tokens
// from the platform's OIDC provider (which signs short-lived access tokens),
// extracts the subject + role, and exposes them via request context.
//
// HS256 verification is implemented with the standard library to avoid a
// third-party dependency. Swap to RS256/JWKS (provider public keys) by
// replacing verifySignature when integrating a real IdP — the middleware and
// context contract stay the same.
package auth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"
)

type contextKey int

const principalKey contextKey = iota

// Principal is the authenticated caller.
type Principal struct {
	Subject string // user id (JWT "sub")
	Role    string // customer|admin|contractor
}

var (
	ErrMissingToken = errors.New("auth: missing bearer token")
	ErrInvalidToken = errors.New("auth: invalid token")
	ErrExpired      = errors.New("auth: token expired")
)

// Verifier validates tokens with a shared HS256 secret.
type Verifier struct {
	secret []byte
	now    func() time.Time
}

func NewVerifier(secret []byte) *Verifier {
	return &Verifier{secret: secret, now: time.Now}
}

type claims struct {
	Sub  string `json:"sub"`
	Role string `json:"role"`
	Exp  int64  `json:"exp"`
}

// Verify parses and validates a compact JWT, returning its Principal.
func (v *Verifier) Verify(token string) (Principal, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return Principal{}, ErrInvalidToken
	}
	header, err := b64.DecodeString(parts[0])
	if err != nil {
		return Principal{}, ErrInvalidToken
	}
	var h struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
	}
	if err := json.Unmarshal(header, &h); err != nil || h.Alg != "HS256" {
		return Principal{}, ErrInvalidToken
	}
	if !v.verifySignature(parts[0]+"."+parts[1], parts[2]) {
		return Principal{}, ErrInvalidToken
	}
	payload, err := b64.DecodeString(parts[1])
	if err != nil {
		return Principal{}, ErrInvalidToken
	}
	var c claims
	if err := json.Unmarshal(payload, &c); err != nil || c.Sub == "" {
		return Principal{}, ErrInvalidToken
	}
	if c.Exp != 0 && v.now().Unix() >= c.Exp {
		return Principal{}, ErrExpired
	}
	return Principal{Subject: c.Sub, Role: c.Role}, nil
}

func (v *Verifier) verifySignature(signingInput, sig string) bool {
	mac := hmac.New(sha256.New, v.secret)
	mac.Write([]byte(signingInput))
	want := mac.Sum(nil)
	got, err := b64.DecodeString(sig)
	if err != nil {
		return false
	}
	return hmac.Equal(want, got)
}

var b64 = base64.RawURLEncoding

// Middleware authenticates requests, attaching the Principal to context.
// Unauthenticated requests get 401 and never reach the handler.
func (v *Verifier) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, err := bearerToken(r)
		if err != nil {
			unauthorized(w, err)
			return
		}
		p, err := v.Verify(token)
		if err != nil {
			unauthorized(w, err)
			return
		}
		ctx := context.WithValue(r.Context(), principalKey, p)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func bearerToken(r *http.Request) (string, error) {
	h := r.Header.Get("Authorization")
	if h == "" {
		// WebSocket clients can't set headers from the browser; accept ?access_token=
		if t := r.URL.Query().Get("access_token"); t != "" {
			return t, nil
		}
		return "", ErrMissingToken
	}
	const prefix = "Bearer "
	if !strings.HasPrefix(h, prefix) {
		return "", ErrInvalidToken
	}
	return strings.TrimPrefix(h, prefix), nil
}

// FromContext returns the authenticated Principal, if any.
func FromContext(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalKey).(Principal)
	return p, ok
}

// WithPrincipal injects a Principal (used in tests).
func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalKey, p)
}

func unauthorized(w http.ResponseWriter, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusUnauthorized)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"code":    "unauthorized",
		"message": err.Error(),
	})
}

// Sign is a helper to mint HS256 tokens (tests, local dev tooling).
func Sign(secret []byte, p Principal, ttl time.Duration) string {
	header := b64.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	c := claims{Sub: p.Subject, Role: p.Role, Exp: time.Now().Add(ttl).Unix()}
	pj, _ := json.Marshal(c)
	payload := b64.EncodeToString(pj)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(header + "." + payload))
	sig := b64.EncodeToString(mac.Sum(nil))
	return header + "." + payload + "." + sig
}
