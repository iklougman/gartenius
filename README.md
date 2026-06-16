# Gartenius (gartenius.de) — garden planner

A 3D garden planner ("IKEA kitchen planner, for gardens"). Paint ground zones,
drop structure blocks, draw functional zones — with exact measurements, live
pricing, attribute-based cost, per-object DB persistence, and a server quote.

- **Backend:** Go + PostgreSQL (`internal/…`, `cmd/api`, `cmd/seed`)
- **Frontend:** Next.js + React + three.js / React Three Fiber (`frontend/`)

## Quick start (Docker — the only requirement)

```bash
make up
```

Builds and runs the whole stack in containers on a private Docker network
(`gartenius-net`): Postgres → schema (auto-applied on first init) → seed → API →
web. **No Go or Node on the host** — just Docker. Then open:

**http://localhost:3000/editor/60000000-0000-0000-0000-000000000001**

**Only the web app uses a host port.** The browser calls the API *same-origin*
and the web container reverse-proxies `/v1` to the API over the Docker network,
so the DB and API never touch host ports → no collisions, no CORS.

| Command | What it does |
|---|---|
| `make up` | Build + start everything (detached) |
| `make logs` / `make logs-api` | Follow logs (all / one service) |
| `make ps` | Status + the single published port |
| `make down` | Stop (keeps DB data) |
| `make reset` | Wipe volumes + reboot (re-applies schema, reseeds) |
| `make clean` | Stop + remove volumes |
| `make db-shell` | psql into the DB container |
| `make seed` | Re-run the seeder (idempotent) |
| `make test` | Backend + frontend tests (on host) |

Change the one host port if 3000 is busy: `make up WEB_PORT=3001` (or set
`WEB_PORT` in `.env`). Dev secrets live in `.env`.

The rest of this file is the optional **without-Docker** setup (needs Go + Node
on the host).

## Prerequisites (without-Docker path only)

- Go ≥ 1.24, Node ≥ 18, GNU Make, and Docker (for a local Postgres).

## 1. Start Postgres (Docker)

```bash
docker run -d --name lawn-pg \
  -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=lawnrider \
  -p 5432:5432 postgres:16-alpine

export DATABASE_URL="postgres://postgres:pw@localhost:5432/lawnrider?sslmode=disable"
```

## 2. Create the schema + seed demo data

The schema is a single file (greenfield — no incremental migrations). To
(re)create the database, drop it and re-apply `migrations/0001_init.up.sql`,
then run the seeder.

```bash
# apply schema
docker cp migrations/0001_init.up.sql lawn-pg:/tmp/up.sql
docker exec -e PGPASSWORD=pw lawn-pg \
  psql -U postgres -d lawnrider -v ON_ERROR_STOP=1 -f /tmp/up.sql

# seed catalog + 3 demo gardens
go run ./cmd/seed
```

> Whenever the schema changes, drop & recreate:
> `docker exec -e PGPASSWORD=pw lawn-pg psql -U postgres -c "DROP DATABASE lawnrider; CREATE DATABASE lawnrider;"`
> then repeat step 2.

## 3. Run the API (terminal 1)

The full feature set (catalog, quotes, per-object persistence) needs the
Postgres build tag:

```bash
ADDR=:8090 go run -tags pgx ./cmd/api
# listening on :8090
```

`JWT_SECRET` defaults to `dev-insecure-secret-change-me` and matches the
frontend default, so auth works with no extra config. (Port 8080 is often taken
by Docker, hence 8090.)

## 4. Run the frontend (terminal 2)

```bash
cd frontend
npm install
NEXT_PUBLIC_API_BASE=http://localhost:8090 npm run dev
# http://localhost:3000
```

The dev build mints a demo JWT in the browser using the same default secret as
the API, so it authenticates automatically.

## 5. Open a garden

http://localhost:3000/editor/60000000-0000-0000-0000-000000000001

Demo projects (all owned by the demo user `anna.mueller`):

| Garden | Project ID |
|---|---|
| Reihenhausgarten Müller | `60000000-0000-0000-0000-000000000001` |
| Familiengarten Schmidt  | `60000000-0000-0000-0000-000000000002` |
| Starter-Garten Klein    | `60000000-0000-0000-0000-000000000003` |

### Controls

- **Left mouse:** draw / place / select / move · **Right-drag:** orbit · **Middle-drag:** pan · **Scroll:** zoom
- **Double-click / Enter:** finish a polygon or line · **Esc:** cancel · **Del:** delete · **Cmd/Ctrl+Z / Shift+Z:** undo / redo
- Select an element → edit exact **Dimensions** (cm precision) and **Attributes** (material/quality/maintenance); drag the green ring to **rotate**.

## Tests

```bash
go test ./...                 # backend (default build, no DB needed)
go test -tags pgx ./...       # backend incl. Postgres-tagged code (compiles)
cd frontend && npm test       # vitest (pricing lockstep, command round-trip)
cd frontend && npm run typecheck
```

## Notes

- **In-memory mode:** `go run ./cmd/api` (without `-tags pgx`) runs with an
  in-memory store — projects work, but catalog/quotes return 503 (they need the DB).
- **Production builds:** `cd frontend && npm run build`; `go build -tags pgx ./cmd/api`.
- Auth is a dev-only HS256 flow. Production swaps in a real OIDC provider; the
  browser never holds the signing secret.
