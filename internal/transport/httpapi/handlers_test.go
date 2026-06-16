package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/lawn-rider/backend/internal/platform/auth"
	"github.com/lawn-rider/backend/internal/project"
	"github.com/lawn-rider/backend/internal/transport/httpapi"
)

var secret = []byte("test-secret")

func newServer(t *testing.T) *httptest.Server {
	t.Helper()
	svc := project.NewService(project.NewMemStore())
	router := httpapi.NewRouter(httpapi.NewHandler(svc), auth.NewVerifier(secret))
	srv := httptest.NewServer(router)
	t.Cleanup(srv.Close)
	return srv
}

func token() string {
	return auth.Sign(secret, auth.Principal{Subject: "user-1", Role: "customer"}, time.Hour)
}

func do(t *testing.T, srv *httptest.Server, method, path, body string) *http.Response {
	t.Helper()
	var r *http.Request
	var err error
	if body == "" {
		r, err = http.NewRequest(method, srv.URL+path, nil)
	} else {
		r, err = http.NewRequest(method, srv.URL+path, strings.NewReader(body))
	}
	if err != nil {
		t.Fatal(err)
	}
	r.Header.Set("Authorization", "Bearer "+token())
	resp, err := srv.Client().Do(r)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func decodeState(t *testing.T, resp *http.Response) (projectID string, version int64) {
	t.Helper()
	var st struct {
		ProjectID string `json:"projectId"`
		Version   int64  `json:"version"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&st); err != nil {
		t.Fatal(err)
	}
	return st.ProjectID, st.Version
}

func TestUnauthenticatedIs401(t *testing.T) {
	srv := newServer(t)
	resp, err := srv.Client().Post(srv.URL+"/v1/projects", "application/json",
		strings.NewReader(`{"name":"x","regionCode":"DE-BY"}`))
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", resp.StatusCode)
	}
}

func TestCreateOpenAppendFlow(t *testing.T) {
	srv := newServer(t)

	// create
	resp := do(t, srv, http.MethodPost, "/v1/projects", `{"name":"Garden","regionCode":"DE-BY"}`)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create status = %d, want 201", resp.StatusCode)
	}
	id, version := decodeState(t, resp)
	if id == "" || version != 0 {
		t.Fatalf("unexpected initial state id=%q version=%d", id, version)
	}

	// append 3 commands at version 0
	body := `{"expectedVersion":0,"commands":[
		{"id":"c1","type":"create_object","label":"a"},
		{"id":"c2","type":"create_object","label":"b"},
		{"id":"c3","type":"set_selection","label":"c"}
	],"doc":{"objects":{}}}`
	resp = do(t, srv, http.MethodPost, "/v1/projects/"+id+"/commands", body)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("append status = %d, want 200", resp.StatusCode)
	}
	_, version = decodeState(t, resp)
	if version != 3 {
		t.Fatalf("version after append = %d, want 3", version)
	}

	// stale append at version 0 -> 409
	resp = do(t, srv, http.MethodPost, "/v1/projects/"+id+"/commands", body)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("stale append status = %d, want 409", resp.StatusCode)
	}

	// open returns latest version
	resp = do(t, srv, http.MethodGet, "/v1/projects/"+id, "")
	_, version = decodeState(t, resp)
	if version != 3 {
		t.Fatalf("open version = %d, want 3", version)
	}

	// sync since seq 1 -> 2 commands
	resp = do(t, srv, http.MethodGet, "/v1/projects/"+id+"/sync?sinceSeq=1", "")
	var cmds []map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&cmds)
	if len(cmds) != 2 {
		t.Fatalf("sync returned %d commands, want 2", len(cmds))
	}
}

func TestOpenUnknownProjectIs404(t *testing.T) {
	srv := newServer(t)
	resp := do(t, srv, http.MethodGet, "/v1/projects/does-not-exist", "")
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", resp.StatusCode)
	}
}

func TestWebSocketAppendAndConflict(t *testing.T) {
	srv := newServer(t)

	// create a project over REST first
	resp := do(t, srv, http.MethodPost, "/v1/projects", `{"name":"WS","regionCode":"DE-BY"}`)
	id, _ := decodeState(t, resp)

	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") +
		"/v1/projects/" + id + "/stream?access_token=" + token()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	c, _, err := websocket.Dial(ctx, wsURL, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer c.CloseNow()

	type out struct {
		Type    string `json:"type"`
		Version int64  `json:"version"`
	}

	// append at version 0 -> ack version 1
	if err := wsjson.Write(ctx, c, map[string]any{
		"type":            "append",
		"expectedVersion": 0,
		"commands":        []map[string]any{{"id": "w1", "type": "create_object", "label": "a"}},
		"doc":             map[string]any{"objects": map[string]any{}},
	}); err != nil {
		t.Fatal(err)
	}
	var ack out
	if err := wsjson.Read(ctx, c, &ack); err != nil {
		t.Fatal(err)
	}
	if ack.Type != "ack" || ack.Version != 1 {
		t.Fatalf("got %+v, want ack version 1", ack)
	}

	// stale append at version 0 again -> conflict with authoritative version 1
	if err := wsjson.Write(ctx, c, map[string]any{
		"type":            "append",
		"expectedVersion": 0,
		"commands":        []map[string]any{{"id": "w2", "type": "create_object", "label": "b"}},
		"doc":             map[string]any{"objects": map[string]any{}},
	}); err != nil {
		t.Fatal(err)
	}
	var conflict out
	if err := wsjson.Read(ctx, c, &conflict); err != nil {
		t.Fatal(err)
	}
	if conflict.Type != "conflict" || conflict.Version != 1 {
		t.Fatalf("got %+v, want conflict version 1", conflict)
	}

	c.Close(websocket.StatusNormalClosure, "done")
}
