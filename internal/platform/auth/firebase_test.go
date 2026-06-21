package auth

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/json"
	"testing"
	"time"
)

const testProject = "gartenius-test"

// staticKeys is an in-memory KeySource for tests (no network).
type staticKeys struct {
	id  string
	pub *rsa.PublicKey
}

func (s staticKeys) Keys(context.Context) (map[string]*rsa.PublicKey, error) {
	return map[string]*rsa.PublicKey{s.id: s.pub}, nil
}

// stubResolver maps any verified token to a fixed Principal.
type stubResolver struct{ lastUID, lastEmail string }

func (s *stubResolver) Resolve(_ context.Context, uid, email string) (Principal, error) {
	s.lastUID, s.lastEmail = uid, email
	return Principal{Subject: "internal-uuid", Role: "customer"}, nil
}

// signIDToken builds a Firebase-style RS256 ID token with the given claims.
func signIDToken(t *testing.T, key *rsa.PrivateKey, kid string, c fbClaims) string {
	t.Helper()
	header := b64.EncodeToString([]byte(`{"alg":"RS256","typ":"JWT","kid":"` + kid + `"}`))
	pj, _ := json.Marshal(c)
	payload := b64.EncodeToString(pj)
	digest := sha256.Sum256([]byte(header + "." + payload))
	sig, err := rsa.SignPKCS1v15(rand.Reader, key, crypto.SHA256, digest[:])
	if err != nil {
		t.Fatal(err)
	}
	return header + "." + payload + "." + b64.EncodeToString(sig)
}

func newTestAuth(t *testing.T) (*FirebaseAuthenticator, *rsa.PrivateKey, *stubResolver) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	res := &stubResolver{}
	a := NewFirebaseAuthenticator(testProject, staticKeys{id: "k1", pub: &key.PublicKey}, res)
	a.now = func() time.Time { return time.Unix(1_700_000_000, 0) }
	return a, key, res
}

func validClaims(a *FirebaseAuthenticator) fbClaims {
	now := a.now().Unix()
	return fbClaims{
		Iss:           "https://securetoken.google.com/" + testProject,
		Aud:           testProject,
		Sub:           "firebase-uid-123",
		Email:         "user@example.com",
		EmailVerified: true,
		Iat:           now - 10,
		Exp:           now + 3600,
	}
}

func TestFirebaseValidToken(t *testing.T) {
	a, key, res := newTestAuth(t)
	tok := signIDToken(t, key, "k1", validClaims(a))

	p, err := a.Authenticate(context.Background(), tok)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if p.Subject != "internal-uuid" || p.Role != "customer" {
		t.Fatalf("got %+v", p)
	}
	if res.lastUID != "firebase-uid-123" || res.lastEmail != "user@example.com" {
		t.Fatalf("resolver got uid=%q email=%q", res.lastUID, res.lastEmail)
	}
}

func TestFirebaseRejectsExpired(t *testing.T) {
	a, key, _ := newTestAuth(t)
	c := validClaims(a)
	c.Exp = a.now().Unix() - 3600 // expired beyond leeway
	tok := signIDToken(t, key, "k1", c)
	if _, err := a.verify(context.Background(), tok); err != ErrExpired {
		t.Fatalf("err = %v, want ErrExpired", err)
	}
}

func TestFirebaseRejectsWrongAudience(t *testing.T) {
	a, key, _ := newTestAuth(t)
	c := validClaims(a)
	c.Aud = "some-other-project"
	tok := signIDToken(t, key, "k1", c)
	if _, err := a.verify(context.Background(), tok); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}

func TestFirebaseRejectsWrongIssuer(t *testing.T) {
	a, key, _ := newTestAuth(t)
	c := validClaims(a)
	c.Iss = "https://evil.example.com/" + testProject
	tok := signIDToken(t, key, "k1", c)
	if _, err := a.verify(context.Background(), tok); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}

func TestFirebaseRejectsBadSignature(t *testing.T) {
	a, _, _ := newTestAuth(t)
	// Token signed by a DIFFERENT key than the authenticator trusts.
	other, _ := rsa.GenerateKey(rand.Reader, 2048)
	tok := signIDToken(t, other, "k1", validClaims(a))
	if _, err := a.verify(context.Background(), tok); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}

func TestFirebaseRejectsUnknownKid(t *testing.T) {
	a, key, _ := newTestAuth(t)
	tok := signIDToken(t, key, "unknown-kid", validClaims(a))
	if _, err := a.verify(context.Background(), tok); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}
