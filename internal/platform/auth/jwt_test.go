package auth

import (
	"testing"
	"time"
)

func TestVerifyRoundTrip(t *testing.T) {
	secret := []byte("s3cr3t")
	v := NewVerifier(secret)
	tok := Sign(secret, Principal{Subject: "u1", Role: "admin"}, time.Hour)

	p, err := v.Verify(tok)
	if err != nil {
		t.Fatal(err)
	}
	if p.Subject != "u1" || p.Role != "admin" {
		t.Fatalf("got %+v", p)
	}
}

func TestRejectsExpired(t *testing.T) {
	secret := []byte("s3cr3t")
	v := NewVerifier(secret)
	tok := Sign(secret, Principal{Subject: "u1"}, -time.Minute) // already expired
	if _, err := v.Verify(tok); err != ErrExpired {
		t.Fatalf("err = %v, want ErrExpired", err)
	}
}

func TestRejectsTamperedSignature(t *testing.T) {
	v := NewVerifier([]byte("s3cr3t"))
	// signed with a DIFFERENT secret
	tok := Sign([]byte("attacker"), Principal{Subject: "u1", Role: "admin"}, time.Hour)
	if _, err := v.Verify(tok); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}

func TestRejectsNonHS256(t *testing.T) {
	v := NewVerifier([]byte("s3cr3t"))
	// alg=none style header
	bad := b64.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`)) +
		"." + b64.EncodeToString([]byte(`{"sub":"u1"}`)) + "."
	if _, err := v.Verify(bad); err != ErrInvalidToken {
		t.Fatalf("err = %v, want ErrInvalidToken", err)
	}
}
