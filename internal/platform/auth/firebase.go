package auth

// Firebase ID-token authentication (RS256), as the production alternative to the
// HS256 Verifier. It validates Google-signed ID tokens against Google's rotating
// public certificates, then resolves the Firebase UID to an internal user via a
// UserResolver (so the rest of the system keeps using internal UUIDs). Like the
// HS256 path it is implemented with the standard library only.

import (
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// UserResolver maps a verified Firebase identity to an internal Principal
// (internal user UUID + role), provisioning the user on first sight. Defined
// here (consumer side) so internal/user depends on auth, not the reverse.
type UserResolver interface {
	Resolve(ctx context.Context, firebaseUID, email string) (Principal, error)
}

// KeySource yields Google's current signing keys, keyed by JWT header "kid".
type KeySource interface {
	Keys(ctx context.Context) (map[string]*rsa.PublicKey, error)
}

// FirebaseAuthenticator verifies Firebase ID tokens and authenticates requests.
type FirebaseAuthenticator struct {
	projectID string
	keys      KeySource
	users     UserResolver
	now       func() time.Time
	leeway    time.Duration

	mu    sync.RWMutex
	cache map[string]Principal // firebaseUID -> Principal (uid->uuid is stable)
}

// NewFirebaseAuthenticator builds the production authenticator. Pass the default
// GoogleCerts() as the key source; users provisions/looks up the internal user.
func NewFirebaseAuthenticator(projectID string, keys KeySource, users UserResolver) *FirebaseAuthenticator {
	return &FirebaseAuthenticator{
		projectID: projectID,
		keys:      keys,
		users:     users,
		now:       time.Now,
		leeway:    60 * time.Second,
		cache:     map[string]Principal{},
	}
}

type fbHeader struct {
	Alg string `json:"alg"`
	Kid string `json:"kid"`
}

type fbClaims struct {
	Iss           string `json:"iss"`
	Aud           string `json:"aud"`
	Sub           string `json:"sub"`
	Exp           int64  `json:"exp"`
	Iat           int64  `json:"iat"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
}

// verify parses + cryptographically validates a Firebase ID token, returning its
// claims. It checks alg=RS256, the Google signature, issuer, audience, and time.
func (a *FirebaseAuthenticator) verify(ctx context.Context, token string) (fbClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return fbClaims{}, ErrInvalidToken
	}
	hb, err := b64.DecodeString(parts[0])
	if err != nil {
		return fbClaims{}, ErrInvalidToken
	}
	var h fbHeader
	if err := json.Unmarshal(hb, &h); err != nil || h.Alg != "RS256" || h.Kid == "" {
		return fbClaims{}, ErrInvalidToken
	}

	keys, err := a.keys.Keys(ctx)
	if err != nil {
		return fbClaims{}, fmt.Errorf("auth: fetch signing keys: %w", err)
	}
	pub, ok := keys[h.Kid]
	if !ok {
		return fbClaims{}, ErrInvalidToken
	}
	sig, err := b64.DecodeString(parts[2])
	if err != nil {
		return fbClaims{}, ErrInvalidToken
	}
	digest := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if err := rsa.VerifyPKCS1v15(pub, crypto.SHA256, digest[:], sig); err != nil {
		return fbClaims{}, ErrInvalidToken
	}

	pb, err := b64.DecodeString(parts[1])
	if err != nil {
		return fbClaims{}, ErrInvalidToken
	}
	var c fbClaims
	if err := json.Unmarshal(pb, &c); err != nil {
		return fbClaims{}, ErrInvalidToken
	}
	now := a.now()
	if c.Exp != 0 && now.After(time.Unix(c.Exp, 0).Add(a.leeway)) {
		return fbClaims{}, ErrExpired
	}
	if c.Iat != 0 && now.Add(a.leeway).Before(time.Unix(c.Iat, 0)) {
		return fbClaims{}, ErrInvalidToken
	}
	if c.Sub == "" || c.Aud != a.projectID || c.Iss != "https://securetoken.google.com/"+a.projectID {
		return fbClaims{}, ErrInvalidToken
	}
	return c, nil
}

// Authenticate verifies the token and resolves it to an internal Principal,
// caching the firebaseUID→Principal mapping.
func (a *FirebaseAuthenticator) Authenticate(ctx context.Context, token string) (Principal, error) {
	c, err := a.verify(ctx, token)
	if err != nil {
		return Principal{}, err
	}
	a.mu.RLock()
	p, ok := a.cache[c.Sub]
	a.mu.RUnlock()
	if ok {
		return p, nil
	}
	p, err = a.users.Resolve(ctx, c.Sub, c.Email)
	if err != nil {
		return Principal{}, err
	}
	a.mu.Lock()
	a.cache[c.Sub] = p
	a.mu.Unlock()
	return p, nil
}

// Middleware authenticates requests (same contract as *Verifier.Middleware):
// attaches the Principal to context, or 401s.
func (a *FirebaseAuthenticator) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, err := bearerToken(r)
		if err != nil {
			unauthorized(w, err)
			return
		}
		p, err := a.Authenticate(r.Context(), token)
		if err != nil {
			unauthorized(w, err)
			return
		}
		ctx := context.WithValue(r.Context(), principalKey, p)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// ── Google public certs (default KeySource) ───────────────────────────────────

const googleCertsURL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"

// GoogleCerts fetches and caches Google's securetoken X.509 certs, honoring the
// response's Cache-Control max-age.
type GoogleCerts struct {
	url    string
	client *http.Client

	mu      sync.Mutex
	keys    map[string]*rsa.PublicKey
	expires time.Time
}

func NewGoogleCerts() *GoogleCerts {
	return &GoogleCerts{url: googleCertsURL, client: &http.Client{Timeout: 10 * time.Second}}
}

func (g *GoogleCerts) Keys(ctx context.Context) (map[string]*rsa.PublicKey, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.keys != nil && time.Now().Before(g.expires) {
		return g.keys, nil
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, g.url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := g.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	var certs map[string]string
	if err := json.Unmarshal(body, &certs); err != nil {
		return nil, err
	}
	keys, err := parseCerts(certs)
	if err != nil {
		return nil, err
	}
	g.keys = keys
	g.expires = time.Now().Add(maxAge(resp.Header.Get("Cache-Control")))
	return keys, nil
}

// parseCerts converts a kid→PEM-cert map into kid→RSA public key.
func parseCerts(certs map[string]string) (map[string]*rsa.PublicKey, error) {
	out := make(map[string]*rsa.PublicKey, len(certs))
	for kid, pemStr := range certs {
		block, _ := pem.Decode([]byte(pemStr))
		if block == nil {
			continue
		}
		cert, err := x509.ParseCertificate(block.Bytes)
		if err != nil {
			continue
		}
		if pub, ok := cert.PublicKey.(*rsa.PublicKey); ok {
			out[kid] = pub
		}
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("auth: no usable signing certs")
	}
	return out, nil
}

// maxAge extracts the max-age from a Cache-Control header (fallback 1h).
func maxAge(header string) time.Duration {
	for _, part := range strings.Split(header, ",") {
		part = strings.TrimSpace(part)
		if v, ok := strings.CutPrefix(part, "max-age="); ok {
			if secs, err := strconv.Atoi(v); err == nil && secs > 0 {
				return time.Duration(secs) * time.Second
			}
		}
	}
	return time.Hour
}
