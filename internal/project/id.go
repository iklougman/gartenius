package project

import (
	"crypto/rand"
	"encoding/hex"
)

// newID returns a random 128-bit hex id. Real persistence uses Postgres
// gen_random_uuid(); this is for ids minted in the service layer (revisions).
func newID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
