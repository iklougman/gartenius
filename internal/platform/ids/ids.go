// Package ids generates random identifiers for rows minted in the service
// layer. The 32-hex form is accepted by Postgres UUID columns (which normalize
// hyphenless input), matching the convention used elsewhere in the backend.
package ids

import (
	"crypto/rand"
	"encoding/hex"
)

// Hex32 returns a random 128-bit hex id.
func Hex32() string {
	var b [16]byte
	_, _ = rand.Read(b[:])
	return hex.EncodeToString(b[:])
}
