package httpapi

import (
	"net/http"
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
	r.Use(cors)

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

// cors is a permissive dev CORS middleware so the browser editor (a different
// origin in dev) can call the API. Auth is via bearer token, not cookies, so a
// wildcard origin is safe. In production, replace with an allow-list.
func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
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
