package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/lawn-rider/backend/internal/catalog"
	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/project"
	"github.com/lawn-rider/backend/internal/quote"
	"github.com/lawn-rider/backend/internal/scene"
)

// Handler holds dependencies for the API. catalog/quote are optional (nil in
// the in-memory build, which has no database-backed catalog) — their handlers
// return 503 when unset.
type Handler struct {
	svc     *project.Service
	catalog *catalog.Service
	quote   *quote.Service
}

func NewHandler(svc *project.Service) *Handler { return &Handler{svc: svc} }

// WithCatalog attaches the catalog service (chainable).
func (h *Handler) WithCatalog(c *catalog.Service) *Handler { h.catalog = c; return h }

// WithQuote attaches the quote service (chainable).
func (h *Handler) WithQuote(q *quote.Service) *Handler { h.quote = q; return h }

// POST /projects
func (h *Handler) createProject(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.FromContext(r.Context())
	var req createProjectRequest
	if !decode(w, r, &req) {
		return
	}
	if req.Name == "" || req.RegionCode == "" {
		writeErr(w, http.StatusBadRequest, "invalid_request", "name and regionCode are required")
		return
	}
	if len(req.Name) > 200 || len(req.RegionCode) > 32 {
		writeErr(w, http.StatusBadRequest, "invalid_request", "name or regionCode too long")
		return
	}
	st, err := h.svc.Create(r.Context(), p.Subject, req.Name, req.RegionCode)
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, toProjectState(st))
}

// GET /projects/{projectId}
func (h *Handler) openProject(w http.ResponseWriter, r *http.Request) {
	if !h.authorize(w, r) {
		return
	}
	st, err := h.svc.Open(r.Context(), chi.URLParam(r, "projectId"))
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectState(st))
}

// POST /projects/{projectId}/commands
func (h *Handler) appendCommands(w http.ResponseWriter, r *http.Request) {
	if !h.authorize(w, r) {
		return
	}
	p, _ := auth.FromContext(r.Context())
	projectID := chi.URLParam(r, "projectId")
	var req appendCommandsRequest
	if !decode(w, r, &req) {
		return
	}
	st, err := h.svc.Autosave(r.Context(), project.AppendInput{
		ProjectID:       projectID,
		ExpectedVersion: req.ExpectedVersion,
		ActorID:         p.Subject,
		Commands:        req.Commands,
		Doc:             project.Document(req.Doc),
	})
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, toProjectState(st))
}

// GET /projects/{projectId}/sync?sinceSeq=
func (h *Handler) syncCommands(w http.ResponseWriter, r *http.Request) {
	if !h.authorize(w, r) {
		return
	}
	sinceSeq, err := int64Query(r, "sinceSeq")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid_request", "sinceSeq must be an integer")
		return
	}
	cmds, err := h.svc.Sync(r.Context(), chi.URLParam(r, "projectId"), sinceSeq)
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, toLoggedCommands(cmds))
}

// POST /projects/{projectId}/revisions
func (h *Handler) createRevision(w http.ResponseWriter, r *http.Request) {
	if !h.authorize(w, r) {
		return
	}
	p, _ := auth.FromContext(r.Context())
	var req createRevisionRequest
	if !decode(w, r, &req) {
		return
	}
	if req.Label == "" {
		writeErr(w, http.StatusBadRequest, "invalid_request", "label is required")
		return
	}
	rev, err := h.svc.CreateRevision(r.Context(), chi.URLParam(r, "projectId"), req.Label, p.Subject)
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, toRevision(rev))
}

// GET /projects/{projectId}/rollback-base?toSeq=
func (h *Handler) rollbackBase(w http.ResponseWriter, r *http.Request) {
	if !h.authorize(w, r) {
		return
	}
	toSeq, err := int64Query(r, "toSeq")
	if err != nil {
		writeErr(w, http.StatusBadRequest, "invalid_request", "toSeq must be an integer")
		return
	}
	base, err := h.svc.RollbackBase(r.Context(), chi.URLParam(r, "projectId"), toSeq)
	if err != nil {
		writeServiceErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, toRollbackBase(base))
}

// GET /catalog/bundle?region=
func (h *Handler) catalogBundle(w http.ResponseWriter, r *http.Request) {
	if h.catalog == nil {
		writeErr(w, http.StatusServiceUnavailable, "catalog_unavailable", "catalog requires the database build (-tags pgx)")
		return
	}
	region := r.URL.Query().Get("region")
	if len(region) > 32 {
		writeErr(w, http.StatusBadRequest, "invalid_request", "region too long")
		return
	}
	b, err := h.catalog.Bundle(r.Context(), region)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "internal", "failed to load catalog")
		return
	}
	writeJSON(w, http.StatusOK, b)
}

// POST /projects/{projectId}/quotes
func (h *Handler) createQuote(w http.ResponseWriter, r *http.Request) {
	if h.quote == nil {
		writeErr(w, http.StatusServiceUnavailable, "quotes_unavailable", "quotes require the database build (-tags pgx)")
		return
	}
	if !h.authorize(w, r) {
		return
	}
	var req createQuoteRequest
	if r.ContentLength > 0 && !decode(w, r, &req) {
		return
	}
	q, err := h.quote.Create(r.Context(), chi.URLParam(r, "projectId"), req.ContractorID, req.Season)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "internal", "failed to create quote")
		return
	}
	writeJSON(w, http.StatusCreated, q)
}

// GET /quotes/{quoteId}
func (h *Handler) getQuote(w http.ResponseWriter, r *http.Request) {
	if h.quote == nil {
		writeErr(w, http.StatusServiceUnavailable, "quotes_unavailable", "quotes require the database build (-tags pgx)")
		return
	}
	q, err := h.quote.Get(r.Context(), chi.URLParam(r, "quoteId"))
	if err != nil {
		writeErr(w, http.StatusNotFound, "not_found", "quote not found")
		return
	}
	// Authorize against the quote's project: a quote is only visible to the
	// owner of the project it prices (prevents IDOR via quoteId enumeration).
	p, _ := auth.FromContext(r.Context())
	if err := h.svc.Authorize(r.Context(), q.ProjectID, p.Subject); err != nil {
		// Don't reveal existence to non-owners — return 404, not 403.
		writeErr(w, http.StatusNotFound, "not_found", "quote not found")
		return
	}
	writeJSON(w, http.StatusOK, q)
}

// ── helpers ────────────────────────────────────────────────────────────────

// authorize verifies the caller owns the named project. Returns false (and
// writes the error) if not — handlers should return early.
func (h *Handler) authorize(w http.ResponseWriter, r *http.Request) bool {
	p, _ := auth.FromContext(r.Context())
	if err := h.svc.Authorize(r.Context(), chi.URLParam(r, "projectId"), p.Subject); err != nil {
		writeServiceErr(w, err)
		return false
	}
	return true
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<20)) // 8 MiB cap
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid_request", err.Error())
		return false
	}
	return true
}

func int64Query(r *http.Request, key string) (int64, error) {
	return strconv.ParseInt(r.URL.Query().Get(key), 10, 64)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, code, msg string) {
	writeJSON(w, status, errorDTO{Code: code, Message: msg})
}

// writeServiceErr maps domain errors to HTTP status codes.
func writeServiceErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, project.ErrNotFound):
		writeErr(w, http.StatusNotFound, "not_found", err.Error())
	case errors.Is(err, project.ErrForbidden):
		writeErr(w, http.StatusForbidden, "forbidden", "you do not own this project")
	case errors.Is(err, project.ErrVersionConflict):
		writeErr(w, http.StatusConflict, "version_conflict", err.Error())
	case errors.Is(err, project.ErrSeqNotReachable):
		writeErr(w, http.StatusBadRequest, "seq_not_reachable", err.Error())
	case errors.Is(err, scene.ErrSceneTooLarge):
		writeErr(w, http.StatusBadRequest, "scene_too_large", "scene document exceeds size limits")
	default:
		writeErr(w, http.StatusInternalServerError, "internal", "unexpected error")
	}
}
