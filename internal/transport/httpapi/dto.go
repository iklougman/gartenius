// Package httpapi is the HTTP/WebSocket transport that binds the OpenAPI
// contract (api/openapi.yaml) to project.Service. DTOs here own the wire shape
// (camelCase) so domain types never leak transport concerns.
package httpapi

import (
	"encoding/json"
	"time"

	"github.com/lawn-rider/backend/internal/project"
)

type projectStateDTO struct {
	ProjectID string          `json:"projectId"`
	Version   int64           `json:"version"`
	Doc       json.RawMessage `json:"doc"`
}

func toProjectState(s project.State) projectStateDTO {
	return projectStateDTO{ProjectID: s.ProjectID, Version: s.Version, Doc: json.RawMessage(s.Doc)}
}

type createProjectRequest struct {
	Name       string `json:"name"`
	RegionCode string `json:"regionCode"`
}

type appendCommandsRequest struct {
	ExpectedVersion int64             `json:"expectedVersion"`
	Commands        []project.Command `json:"commands"`
	Doc             json.RawMessage   `json:"doc"`
}

type loggedCommandDTO struct {
	Seq       int64           `json:"seq"`
	Command   project.Command `json:"command"`
	ActorID   string          `json:"actorId"`
	CreatedAt time.Time       `json:"createdAt"`
}

func toLoggedCommands(in []project.LoggedCommand) []loggedCommandDTO {
	out := make([]loggedCommandDTO, len(in))
	for i, c := range in {
		out[i] = loggedCommandDTO{Seq: c.Seq, Command: c.Command, ActorID: c.ActorID, CreatedAt: c.CreatedAt}
	}
	return out
}

type revisionDTO struct {
	ID        string    `json:"id"`
	ProjectID string    `json:"projectId"`
	Label     string    `json:"label"`
	AtSeq     int64     `json:"atSeq"`
	CreatedBy string    `json:"createdBy"`
	CreatedAt time.Time `json:"createdAt"`
}

func toRevision(r project.Revision) revisionDTO {
	return revisionDTO{
		ID: r.ID, ProjectID: r.ProjectID, Label: r.Label,
		AtSeq: r.AtSeq, CreatedBy: r.CreatedBy, CreatedAt: r.CreatedAt,
	}
}

type rollbackBaseDTO struct {
	BaseDoc   json.RawMessage    `json:"baseDoc"`
	BaseSeq   int64              `json:"baseSeq"`
	TargetSeq int64              `json:"targetSeq"`
	Tail      []loggedCommandDTO `json:"tail"`
}

func toRollbackBase(b project.RollbackBase) rollbackBaseDTO {
	return rollbackBaseDTO{
		BaseDoc:   json.RawMessage(b.BaseDoc),
		BaseSeq:   b.BaseSeq,
		TargetSeq: b.TargetSeq,
		Tail:      toLoggedCommands(b.Tail),
	}
}

type createRevisionRequest struct {
	Label string `json:"label"`
}

type createQuoteRequest struct {
	ContractorID string `json:"contractorId"`
	Season       string `json:"season"`
}

type errorDTO struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}
