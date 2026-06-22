// Command api is the BFF/gateway entrypoint. It wires project.Service to the
// HTTP/WebSocket transport. The repository is selected at build time:
//   - default build: in-memory store (local dev / demos)
//   - `-tags pgx`:    Postgres store (see newRepository in repo_*.go)
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/lawn-rider/backend/internal/transport/httpapi"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	addr := envOr("ADDR", ":8080")

	h, authn, cleanup, err := newHandler(context.Background())
	if err != nil {
		logger.Error("backend init failed", "err", err)
		os.Exit(1)
	}
	defer cleanup()

	router := httpapi.NewRouter(h, authn)

	srv := &http.Server{
		Addr:              addr,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second, // reap idle keep-alive conns (Slowloris)
		MaxHeaderBytes:    1 << 20,           // 1 MiB header cap
		// No WriteTimeout: it would break long-lived WebSocket streams.
	}

	go func() {
		logger.Info("listening", "addr", addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	// Graceful shutdown.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	logger.Info("shutting down")

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("graceful shutdown failed", "err", err)
	}
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
