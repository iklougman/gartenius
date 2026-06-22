package scene

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"
)

func TestParseValidDoc(t *testing.T) {
	raw := []byte(`{
		"order":["a"],
		"objects":{"a":{"id":"a","type":"grass","geometry":{"kind":"polygon","ring":[{"x":0,"y":0},{"x":1000,"y":0},{"x":1000,"y":1000}]},"measure":{"areaMm2":500000,"perimeterMm":3414}}}
	}`)
	objs, err := Parse(raw)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(objs) != 1 || objs[0].ID != "a" {
		t.Fatalf("got %+v", objs)
	}
}

func TestParseRejectsTooManyObjects(t *testing.T) {
	var b strings.Builder
	b.WriteString(`{"order":[`)
	for i := 0; i < maxObjects+1; i++ {
		if i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, `"o%d"`, i)
	}
	b.WriteString(`],"objects":{}}`)
	if _, err := Parse([]byte(b.String())); !errors.Is(err, ErrSceneTooLarge) {
		t.Fatalf("want ErrSceneTooLarge, got %v", err)
	}
}

func TestParseRejectsTooManyVertices(t *testing.T) {
	ring := make([]map[string]int, maxVerticesPerGeo+1)
	for i := range ring {
		ring[i] = map[string]int{"x": i, "y": 0}
	}
	geo, _ := json.Marshal(map[string]any{"kind": "polygon", "ring": ring})
	raw := []byte(fmt.Sprintf(`{"order":["a"],"objects":{"a":{"id":"a","geometry":%s,"measure":{}}}}`, geo))
	if _, err := Parse(raw); !errors.Is(err, ErrSceneTooLarge) {
		t.Fatalf("want ErrSceneTooLarge, got %v", err)
	}
}

func TestParseRejectsHugeCoordinate(t *testing.T) {
	raw := []byte(`{"order":["a"],"objects":{"a":{"id":"a","geometry":{"kind":"polygon","ring":[{"x":0,"y":0},{"x":9999999999,"y":0},{"x":0,"y":1000}]},"measure":{}}}}`)
	if _, err := Parse(raw); !errors.Is(err, ErrSceneTooLarge) {
		t.Fatalf("want ErrSceneTooLarge, got %v", err)
	}
}

func TestParseRejectsHugeMeasure(t *testing.T) {
	raw := []byte(`{"order":["a"],"objects":{"a":{"id":"a","geometry":{"kind":"polygon","ring":[{"x":0,"y":0}]},"measure":{"areaMm2":9000000000000000000}}}}`)
	if _, err := Parse(raw); !errors.Is(err, ErrSceneTooLarge) {
		t.Fatalf("want ErrSceneTooLarge, got %v", err)
	}
}
