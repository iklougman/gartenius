# Gartenius — containerized dev stack (Docker only; no Go/Node needed on host).
#   make up     boot everything (db + seed + api + web) on a private network
#   make logs   follow logs   ·   make down   stop   ·   make reset  rebuild DB
# Only the web app is published on a host port (WEB_PORT, default 3000).

.DEFAULT_GOAL := help

GREEN := \033[0;32m
BLUE  := \033[0;34m
NC    := \033[0m

POSTGRES_USER ?= postgres
POSTGRES_DB   ?= gartenius
WEB_PORT      ?= 3000
DEMO          := 60000000-0000-0000-0000-000000000001
COMPOSE       := docker compose

.PHONY: help up down clean reset rebuild logs ps seed db-shell build test

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | \
	  awk 'BEGIN{FS=":.*?## "}{printf "  $(GREEN)%-10s$(NC) %s\n", $$1, $$2}'

up: ## Boot the whole stack (build + start)
	@docker info >/dev/null 2>&1 || { echo "✗ Docker isn't running — start Docker Desktop."; exit 1; }
	@WEB_PORT=$(WEB_PORT) $(COMPOSE) up -d --build
	@echo ""
	@echo "$(GREEN)✓ up$(NC)  →  http://localhost:$(WEB_PORT)/editor/$(DEMO)"
	@echo "   logs: make logs   ·   stop: make down   ·   db: make db-shell"

down: ## Stop all services (keeps data)
	@$(COMPOSE) down

clean: ## Stop and remove volumes (deletes DB data)
	@$(COMPOSE) down -v
	@echo "$(GREEN)✓ removed containers + volumes$(NC)"

reset: ## Wipe DB + volumes and boot fresh (re-applies schema + reseeds)
	@$(COMPOSE) down -v
	@$(MAKE) --no-print-directory up

rebuild: ## Rebuild images without cache
	@$(COMPOSE) build --no-cache

logs: ## Follow all logs
	@$(COMPOSE) logs -f

logs-%: ## Follow one service's logs, e.g. make logs-api
	@$(COMPOSE) logs -f $*

ps: ## Show service status + published ports
	@$(COMPOSE) ps

seed: ## Re-run the seeder (idempotent)
	@$(COMPOSE) run --rm seed

db-shell: ## Open a psql shell in the DB container
	@$(COMPOSE) exec db psql -U $(POSTGRES_USER) -d $(POSTGRES_DB)

build: ## Build images
	@$(COMPOSE) build

test: ## Run backend + frontend tests on the host
	@go test ./...
	@cd frontend && npm test
