package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/go-chi/chi/v5"
	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/project"
	"net/http"
)

// Wire protocol (JSON). Client → server:
//
//	{"type":"append","expectedVersion":12,"commands":[...],"doc":{...}}
//	{"type":"sync","sinceSeq":12}
//
// Server → client:
//
//	{"type":"ack","version":15}
//	{"type":"conflict","version":17}      // client must reload/sync then retry
//	{"type":"commands","commands":[...]}  // response to sync
//	{"type":"error","message":"..."}
type wsClientMsg struct {
	Type            string            `json:"type"`
	ExpectedVersion int64             `json:"expectedVersion"`
	Commands        []project.Command `json:"commands"`
	Doc             json.RawMessage   `json:"doc"`
	SinceSeq        int64             `json:"sinceSeq"`
}

type wsServerMsg struct {
	Type     string             `json:"type"`
	Version  int64              `json:"version,omitempty"`
	Commands []loggedCommandDTO `json:"commands,omitempty"`
	Message  string             `json:"message,omitempty"`
}

const (
	wsReadLimit  = 16 << 20 // 16 MiB — large scene docs
	wsPingPeriod = 25 * time.Second
)

// GET /projects/{projectId}/stream
func (h *Handler) stream(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.FromContext(r.Context())
	projectID := chi.URLParam(r, "projectId")

	// Ownership check before upgrading the connection.
	if err := h.svc.Authorize(r.Context(), projectID, p.Subject); err != nil {
		writeServiceErr(w, err)
		return
	}

	// Default (no OriginPatterns) enforces same-origin. In production the browser
	// Origin is the public domain while the proxied request Host is internal, so
	// we pin the allow-list's host patterns explicitly.
	c, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns: originHostPatterns(allowedOrigins()),
	})
	if err != nil {
		return // Accept already wrote the response
	}
	defer c.CloseNow()
	c.SetReadLimit(wsReadLimit)

	// Detach from the request context (which ends when ServeHTTP returns).
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Keep-alive pinger so dead peers are detected.
	go func() {
		t := time.NewTicker(wsPingPeriod)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				pctx, pcancel := context.WithTimeout(ctx, 10*time.Second)
				err := c.Ping(pctx)
				pcancel()
				if err != nil {
					cancel()
					return
				}
			}
		}
	}()

	for {
		var msg wsClientMsg
		if err := wsjson.Read(ctx, c, &msg); err != nil {
			closeForError(c, err)
			return
		}
		switch msg.Type {
		case "append":
			h.wsAppend(ctx, c, projectID, p.Subject, msg)
		case "sync":
			h.wsSync(ctx, c, projectID, msg)
		default:
			_ = wsjson.Write(ctx, c, wsServerMsg{Type: "error", Message: "unknown message type"})
		}
	}
}

func (h *Handler) wsAppend(ctx context.Context, c *websocket.Conn, projectID, actor string, msg wsClientMsg) {
	st, err := h.svc.Autosave(ctx, project.AppendInput{
		ProjectID:       projectID,
		ExpectedVersion: msg.ExpectedVersion,
		ActorID:         actor,
		Commands:        msg.Commands,
		Doc:             project.Document(msg.Doc),
	})
	if errors.Is(err, project.ErrVersionConflict) {
		// Tell the client the authoritative version so it can sync and retry.
		cur, _ := h.svc.Open(ctx, projectID)
		_ = wsjson.Write(ctx, c, wsServerMsg{Type: "conflict", Version: cur.Version})
		return
	}
	if err != nil {
		_ = wsjson.Write(ctx, c, wsServerMsg{Type: "error", Message: "append failed"})
		return
	}
	_ = wsjson.Write(ctx, c, wsServerMsg{Type: "ack", Version: st.Version})
}

func (h *Handler) wsSync(ctx context.Context, c *websocket.Conn, projectID string, msg wsClientMsg) {
	cmds, err := h.svc.Sync(ctx, projectID, msg.SinceSeq)
	if err != nil {
		_ = wsjson.Write(ctx, c, wsServerMsg{Type: "error", Message: "sync failed"})
		return
	}
	_ = wsjson.Write(ctx, c, wsServerMsg{Type: "commands", Commands: toLoggedCommands(cmds)})
}

func closeForError(c *websocket.Conn, err error) {
	if websocket.CloseStatus(err) != -1 || errors.Is(err, context.Canceled) {
		return // normal close
	}
	c.Close(websocket.StatusProtocolError, "read error")
}
