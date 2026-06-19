// Package quote freezes a project into an immutable, priced snapshot. It loads
// the project's scene document, prices it with the SAME engine as the client
// (internal/pricing.Compute), and persists line items pinned to the catalog
// version — so a quote is reproducible and auditable.
package quote

import (
	"context"
	"time"

	"github.com/lawn-rider/backend/internal/catalog"
	"github.com/lawn-rider/backend/internal/pricing"
	scenepkg "github.com/lawn-rider/backend/internal/scene"
)

type LineItem struct {
	ObjectID      string        `json:"objectId"`
	Description   string        `json:"description"`
	Kind          string        `json:"kind"`
	Task          string        `json:"task,omitempty"`
	Basis         pricing.Basis `json:"basis"`
	QuantityMilli int64         `json:"quantityMilli"`
	Unit          string        `json:"unit"`
	RateCents     int64         `json:"rateCents"`
	AmountCents   int64         `json:"amountCents"`
	RuleID        string        `json:"ruleId"`
	RuleVersion   int           `json:"ruleVersion"`
}

type Quote struct {
	ID             string     `json:"id"`
	ProjectID      string     `json:"projectId"`
	AtSeq          int64      `json:"atSeq"`
	CatalogVersion int64      `json:"catalogVersion"`
	RegionCode     string     `json:"regionCode"`
	Season         string     `json:"season,omitempty"`
	ContractorID   string     `json:"contractorId,omitempty"`
	Status         string     `json:"status"`
	TotalCents     int64      `json:"totalCents"`
	Currency       string     `json:"currency"`
	Lines          []LineItem `json:"lines"`
	CreatedAt      time.Time  `json:"createdAt"`
}

// ProjectReader yields the inputs needed to price a project.
type ProjectReader interface {
	// ProjectDoc returns the materialized scene document, the project's region,
	// and its current version (frozen as the quote's at_seq).
	ProjectDoc(ctx context.Context, projectID string) (doc []byte, region string, version int64, err error)
}

// Store persists and retrieves quotes.
type Store interface {
	SaveQuote(ctx context.Context, q Quote) error
	GetQuote(ctx context.Context, id string) (Quote, error)
}

// Service composes a project reader, the catalog (rules + version), and a store.
type Service struct {
	projects ProjectReader
	catalog  catalog.Reader
	store    Store
	now      func() time.Time
	newID    func() string
}

func NewService(p ProjectReader, c catalog.Reader, s Store, newID func() string) *Service {
	return &Service{projects: p, catalog: c, store: s, now: time.Now, newID: newID}
}

// Create freezes and prices the project at its current version.
func (s *Service) Create(ctx context.Context, projectID, contractorID, season string) (Quote, error) {
	doc, region, version, err := s.projects.ProjectDoc(ctx, projectID)
	if err != nil {
		return Quote{}, err
	}
	objects, err := parseObjects(doc)
	if err != nil {
		return Quote{}, err
	}
	bundle, err := s.catalog.Bundle(ctx, region)
	if err != nil {
		return Quote{}, err
	}

	est := pricing.Compute(objects, bundle.Rules, pricing.Context{
		Region:     region,
		Season:     season,
		Contractor: contractorID,
		At:         s.now(),
	}, nil)

	q := Quote{
		ID:             s.newID(),
		ProjectID:      projectID,
		AtSeq:          version,
		CatalogVersion: bundle.CatalogVersion,
		RegionCode:     region,
		Season:         season,
		ContractorID:   contractorID,
		Status:         "draft",
		TotalCents:     est.TotalCents,
		Currency:       est.Currency,
		Lines:          toLines(est.Lines),
		CreatedAt:      s.now(),
	}
	if err := s.store.SaveQuote(ctx, q); err != nil {
		return Quote{}, err
	}
	return q, nil
}

func (s *Service) Get(ctx context.Context, id string) (Quote, error) {
	return s.store.GetQuote(ctx, id)
}

func toLines(in []pricing.LineItem) []LineItem {
	out := make([]LineItem, len(in))
	for i, l := range in {
		out[i] = LineItem{
			ObjectID: l.ObjectID, Description: l.Description, Kind: l.Kind, Task: l.Task,
			Basis: l.Basis, QuantityMilli: l.QuantityMilli, Unit: l.Unit,
			RateCents: l.RateCents, AmountCents: l.AmountCents,
			RuleID: l.RuleID, RuleVersion: l.RuleVersion,
		}
	}
	return out
}

// parseObjects converts the scene doc into pricing inputs using the shared
// scene parser, applying attributes so the quote reflects material/quality/
// maintenance multipliers — identical to the client estimate.
func parseObjects(doc []byte) ([]pricing.Object, error) {
	parsed, err := scenepkg.Parse(doc)
	if err != nil {
		return nil, err
	}
	out := make([]pricing.Object, 0, len(parsed))
	for _, o := range parsed {
		if o.ProductID == "" {
			continue
		}
		count := int64(0)
		if o.GeometryKind == "point" {
			count = 1
		}
		out = append(out, pricing.Object{
			ID:        o.ID,
			ProductID: o.ProductID,
			Measure: pricing.Measurement{
				// NetAreaMm2 is the billable area (overlap-subtracted), already
				// resolved to raw area for older docs by scene.Parse.
				AreaMilliM2:     o.NetAreaMm2 / 1000,
				PerimeterMilliM: o.PerimeterMm,
				LengthMilliM:    o.LengthMm,
				Count:           count,
			},
			Attributes: pricing.Attributes{
				Material:    o.Attributes.Material,
				Quality:     o.Attributes.Quality,
				Maintenance: o.Attributes.Maintenance,
			},
		})
	}
	return out, nil
}
