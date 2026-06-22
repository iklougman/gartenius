package httpapi

import (
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// Authenticator guards the API: its Middleware authenticates each request and
// attaches the caller's auth.Principal to the context. Both the HS256
// *auth.Verifier (dev/tests) and the Firebase authenticator (production)
// satisfy it, so the router is agnostic to the identity provider.
type Authenticator interface {
	Middleware(next http.Handler) http.Handler
}

// NewRouter wires the OpenAPI operations to the handler, under /v1.
// `authn` authenticates every route except health.
func NewRouter(h *Handler, authn Authenticator) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(newRateLimiter(2, 120).middleware) // ~120 req/s burst, refilling 2/s per IP
	r.Use(cors(allowedOrigins()))

	// Public
	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	r.Route("/v1", func(r chi.Router) {
		r.Use(authn.Middleware)

		// Request/response REST endpoints get a request timeout.
		r.Group(func(r chi.Router) {
			r.Use(middleware.Timeout(30 * time.Second))

			r.Post("/projects", h.createProject)
			r.Get("/projects/{projectId}", h.openProject)
			r.Post("/projects/{projectId}/commands", h.appendCommands)
			r.Get("/projects/{projectId}/sync", h.syncCommands)
			r.Post("/projects/{projectId}/revisions", h.createRevision)
			r.Get("/projects/{projectId}/rollback-base", h.rollbackBase)

			// Catalog + quotes (database build only; 503 otherwise).
			r.Get("/catalog/bundle", h.catalogBundle)
			r.Post("/projects/{projectId}/quotes", h.createQuote)
			r.Get("/quotes/{quoteId}", h.getQuote)
		})

		// Long-lived WebSocket autosave channel — NO request timeout; the
		// handler manages its own read/write deadlines and ping loop.
		r.Get("/projects/{projectId}/stream", h.stream)
	})

	return r
}

// allowedOrigins reads the production CORS/WS allow-list from ALLOWED_ORIGINS
// (comma-separated, e.g. "https://gartenius.de,https://www.gartenius.de"). When
// empty (local dev), CORS reflects any origin — auth is bearer-token, not
// cookies, so that's acceptable for dev only.
func allowedOrigins() []string {
	raw := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS"))
	if raw == "" {
		return nil
	}
	var out []string
	for _, o := range strings.Split(raw, ",") {
		if o = strings.TrimSpace(o); o != "" {
			out = append(out, o)
		}
	}
	return out
}

// originHostPatterns converts allow-list origins ("https://gartenius.de") into
// host patterns ("gartenius.de") for coder/websocket's OriginPatterns. Empty →
// nil, so Accept falls back to its default same-origin check.
func originHostPatterns(origins []string) []string {
	if len(origins) == 0 {
		return nil
	}
	out := make([]string, 0, len(origins))
	for _, o := range origins {
		h := o
		if i := strings.Index(h, "://"); i >= 0 {
			h = h[i+3:]
		}
		if h = strings.TrimSuffix(h, "/"); h != "" {
			out = append(out, h)
		}
	}
	return out
}

// cors echoes CORS headers. With a non-empty allow-list, only listed origins are
// permitted (production); with an empty list it reflects any origin (dev).
func cors(allow []string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(allow))
	for _, o := range allow {
		allowed[o] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin != "" && (len(allowed) == 0 || allowed[origin]) {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
				w.Header().Set("Access-Control-Max-Age", "600")
			}
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
