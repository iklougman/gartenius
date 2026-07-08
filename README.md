# Gartenius

![version](https://img.shields.io/badge/version-0.0.1--alpha-orange) ![license](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-blue)

> ⚠️ **Very early alpha** — under active development; expect breaking changes.

**An IKEA-style kitchen planner, but for gardens.** Design a garden in 3D
directly in the browser — paint ground zones, drop in structures, draw
functional areas — and watch an itemized, material-accurate price update live
as you build. [gartenius.de](https://gartenius.de)

Every element carries real-world dimensions down to the centimetre, real
material attributes (surface, quality, maintenance), and a real cost. The
result is both a plan you can look at and a bill of materials you can act on.

![Gartenius editor — a garden laid out in 3D with a material palette, live measurements, and an itemized price estimate](docs/hero.png)

---

## What it does

- **3D planning canvas** — an orbit-able three.js scene where the garden takes
  shape as you draw. Realistic materials over a flat, IKEA-planner aesthetic:
  clear and legible, not a video game.
- **Three kinds of element**
  - **Ground zones** — lawn, paving, gravel, beds… painted as polygons.
  - **Structures** — sheds, terraces, raised beds and other blocks you drop and
    position.
  - **Functional zones** — play, seating, utility areas drawn as regions.
- **Exact measurements** — everything is editable to centimetre precision;
  select an element and type its dimensions, or drag the ring to rotate.
- **Live, attribute-based pricing** — pick material / quality / maintenance and
  the cost recomputes instantly. Frontend and backend pricing stay in lockstep
  (verified by tests), so the browser estimate always matches the server quote.
- **Bill of materials & server quote** — a real quote endpoint turns the design
  into an itemized cost breakdown.
- **Per-object persistence** — each object is saved individually to Postgres, so
  designs survive reloads and can be revisited.
- **German-first UI** — full i18n, built for the German market.

## Tech stack

| Layer | Stack |
|---|---|
| **Frontend** | Next.js · React 19 · three.js / React Three Fiber · Zustand · polygon-clipping |
| **Backend** | Go · PostgreSQL (pgx) · chi router · WebSocket |
| **Infra** | Docker Compose, single published port, same-origin reverse proxy |

Backend lives in `internal/…`, `cmd/api`, `cmd/seed`; frontend in `frontend/`.

---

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

## Versioning

The current version lives in [`VERSION`](VERSION) and each release is tagged in
git (`vMAJOR.MINOR.PATCH`). Notable changes are recorded in
[`CHANGELOG.md`](CHANGELOG.md). The project is in **very early alpha**
(`0.0.1-alpha`) and does not yet promise a stable API or data format.

```bash
git tag                 # list released versions
cat VERSION             # current version
```

## License

Licensed under the **[PolyForm Noncommercial License 1.0.0](LICENSE.md)**.

You may use, study, modify, and share Gartenius freely for any **noncommercial**
purpose. **Commercial use is not permitted** under this license — all commercial
rights are reserved by the copyright holder (© 2026 Igor Klugmann). For a
commercial license, contact the author.
