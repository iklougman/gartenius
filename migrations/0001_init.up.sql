-- ============================================================================
-- lawn-rider :: initial schema
-- PostgreSQL 15+. Apply with golang-migrate.
--
-- Conventions:
--   * money         -> BIGINT cents (never float)
--   * quantities    -> BIGINT milli-units (37.5 m² stored as 37500)
--   * geometry      -> JSONB in integer millimetres
--   * timestamps    -> TIMESTAMPTZ, default now()
--   * effective dating drives price history + future prices
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";  -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "citext";

-- ─────────────────────────────────────────────────────────────────────────────
-- Identity
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email        CITEXT UNIQUE NOT NULL,
  -- Firebase UID (sub of the verified ID token). Null for seeded users until a
  -- Firebase login links them by email; set on first login otherwise.
  firebase_uid TEXT UNIQUE,
  role         TEXT NOT NULL DEFAULT 'customer'
                 CHECK (role IN ('customer','admin','contractor')),
  region_code  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Project / Site / Scene
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE projects (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    UUID NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  region_code TEXT NOT NULL,
  version     BIGINT NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft','quoted','submitted','in_execution','archived')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX projects_owner_idx ON projects (owner_id);

CREATE TABLE sites (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  boundary    JSONB NOT NULL,                  -- polygon in mm
  origin_lat  DOUBLE PRECISION,
  origin_lng  DOUBLE PRECISION,
  area_mm2    BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE layers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  z_index     INT  NOT NULL DEFAULT 0,
  visible     BOOLEAN NOT NULL DEFAULT TRUE,
  locked      BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX layers_project_idx ON layers (project_id);

-- Authoritative live scene graph (fast load/save as one document).
CREATE TABLE project_documents (
  project_id  UUID PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  doc         JSONB NOT NULL,
  version     BIGINT NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-object projection: one row per major object with its position/coordinates.
-- Re-materialized from the scene document on every autosave (see project store).
CREATE TABLE garden_objects (
  id            UUID PRIMARY KEY,
  project_id    UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  layer_id      TEXT,                           -- scene layer id (not FK'd)
  category      TEXT NOT NULL CHECK (category IN
                  ('ground','structure','functional','plant','decoration','marker','utility')),
  type          TEXT NOT NULL,                 -- specific kind within category
  geometry_kind TEXT NOT NULL CHECK (geometry_kind IN
                  ('polygon','path','fence','point')),
  geometry      JSONB NOT NULL,                -- full coordinates (mm)
  attributes    JSONB NOT NULL DEFAULT '{}',   -- material/quality/maintenance
  product_id    UUID,
  rotation_mdeg INT NOT NULL DEFAULT 0,
  locked        BOOLEAN NOT NULL DEFAULT FALSE,
  pos_x_mm      BIGINT,                         -- centroid (cheap location query)
  pos_y_mm      BIGINT,
  area_mm2      BIGINT,
  perimeter_mm  BIGINT,
  length_mm     BIGINT,
  z_index       INT NOT NULL DEFAULT 0
);
CREATE INDEX garden_objects_project_idx ON garden_objects (project_id);
CREATE INDEX garden_objects_product_idx ON garden_objects (product_id);
CREATE INDEX garden_objects_category_idx ON garden_objects (category);

-- ─────────────────────────────────────────────────────────────────────────────
-- Command log + snapshots + named revisions (undo / autosave / rollback)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE project_commands (
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  seq         BIGINT NOT NULL,
  command     JSONB NOT NULL,
  actor_id    UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, seq)
);

CREATE TABLE project_snapshots (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  at_seq      BIGINT NOT NULL,
  doc         JSONB,                            -- inline for small scenes
  s3_key      TEXT,                             -- large scenes offloaded
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (doc IS NOT NULL OR s3_key IS NOT NULL)
);
CREATE INDEX project_snapshots_lookup ON project_snapshots (project_id, at_seq DESC);

CREATE TABLE revisions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label       TEXT,
  at_seq      BIGINT NOT NULL,
  created_by  UUID NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX revisions_project_idx ON revisions (project_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Catalog
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE suppliers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  region_code TEXT
);

CREATE TABLE materials (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  unit        TEXT NOT NULL CHECK (unit IN ('m2','m','m3','each')),
  supplier_id UUID REFERENCES suppliers(id),
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX materials_category_idx ON materials (category);

CREATE TABLE products (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES materials(id),
  name        TEXT NOT NULL,
  object_type TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX products_material_idx ON products (material_id);

-- Type metadata that drives the editor palette + 3D render (dynamic catalog).
CREATE TABLE catalog_types (
  type           TEXT PRIMARY KEY,
  category       TEXT NOT NULL,
  label          TEXT NOT NULL,
  emoji          TEXT NOT NULL DEFAULT '',
  tool           TEXT NOT NULL,                 -- draw-polygon|draw-line|place-point|drop
  geometry_kind  TEXT NOT NULL,                 -- polygon|path|fence|point
  basis          TEXT NOT NULL,                 -- unit|area|perimeter|volume|fixed|none
  placement      TEXT NOT NULL DEFAULT 'draw',  -- draw|drop
  height_mm      INT NOT NULL DEFAULT 100,
  width_mm       INT,                            -- path strip width
  footprint_w_mm INT,                            -- default footprint for 'drop'
  footprint_d_mm INT,
  max_vertices   INT,                            -- auto-finish (fence = 2)
  form           TEXT,                           -- building|pergola|platform
  material_key   TEXT,
  color          TEXT,
  image          TEXT,                            -- optional palette thumbnail path
  sort_order     INT NOT NULL DEFAULT 0,
  active         BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX catalog_types_category_idx ON catalog_types (category);

-- Deferred FK now that products exists.
ALTER TABLE garden_objects
  ADD CONSTRAINT garden_objects_product_fk
  FOREIGN KEY (product_id) REFERENCES products(id);

-- Effective-dated material prices: history + future prices fall out for free.
CREATE TABLE material_prices (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id  UUID NOT NULL REFERENCES materials(id),
  region_code  TEXT,                            -- NULL = global default
  amount_cents BIGINT NOT NULL CHECK (amount_cents >= 0),
  currency     TEXT NOT NULL DEFAULT 'EUR',
  per_unit     TEXT NOT NULL CHECK (per_unit IN ('m2','m','m3','each')),
  valid_from   DATE NOT NULL,
  valid_to     DATE,                            -- NULL = open-ended
  version      INT NOT NULL DEFAULT 1,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE INDEX material_prices_lookup
  ON material_prices (material_id, region_code, valid_from DESC);

-- Monotonic published catalog version; quotes pin one for reproducibility.
CREATE TABLE catalog_versions (
  version     BIGINT PRIMARY KEY,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by UUID REFERENCES users(id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Pricing & labor rules (basis + specificity + effective dating)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE price_rules (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id  UUID NOT NULL REFERENCES products(id),
  basis       TEXT NOT NULL CHECK (basis IN ('unit','area','perimeter','volume','fixed','layer_volume','post_count')),
  rate_cents  BIGINT NOT NULL CHECK (rate_cents >= 0),
  component   TEXT NOT NULL DEFAULT '',           -- assembly part (e.g. tragschicht, pfosten); '' = single-line
  param_mm    BIGINT NOT NULL DEFAULT 0,          -- basis param: layer thickness (layer_volume) / post spacing (post_count)
  region_code TEXT,
  season      TEXT,
  valid_from  DATE NOT NULL,
  valid_to    DATE,
  priority    INT NOT NULL DEFAULT 0,
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE INDEX price_rules_product_idx ON price_rules (product_id, valid_from DESC);

CREATE TABLE contractors (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES users(id),
  company_name TEXT NOT NULL,
  rating       NUMERIC(3,2),
  active       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE contractor_service_areas (
  contractor_id UUID NOT NULL REFERENCES contractors(id) ON DELETE CASCADE,
  region_code   TEXT NOT NULL,
  PRIMARY KEY (contractor_id, region_code)
);

CREATE TABLE labor_rules (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    UUID NOT NULL REFERENCES products(id),
  task          TEXT NOT NULL,                  -- installation|excavation|prep
  basis         TEXT NOT NULL CHECK (basis IN ('unit','area','perimeter','volume','fixed','layer_volume','post_count')),
  rate_cents    BIGINT NOT NULL CHECK (rate_cents >= 0),
  component     TEXT NOT NULL DEFAULT '',        -- assembly part discriminator (mirrors price_rules)
  param_mm      BIGINT NOT NULL DEFAULT 0,       -- basis param (layer thickness / post spacing)
  region_code   TEXT,
  contractor_id UUID REFERENCES contractors(id),
  season        TEXT,
  valid_from    DATE NOT NULL,
  valid_to      DATE,
  priority      INT NOT NULL DEFAULT 0,
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE INDEX labor_rules_product_idx ON labor_rules (product_id, task, valid_from DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- Quotes / Estimates (immutable priced snapshot of a project)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE quotes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      UUID NOT NULL REFERENCES projects(id),
  at_seq          BIGINT NOT NULL,              -- project version frozen
  catalog_version BIGINT NOT NULL REFERENCES catalog_versions(version),
  region_code     TEXT NOT NULL,
  season          TEXT,
  contractor_id   UUID REFERENCES contractors(id),
  status          TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','sent','accepted','expired')),
  total_cents     BIGINT NOT NULL DEFAULT 0,
  currency        TEXT NOT NULL DEFAULT 'EUR',
  pdf_s3_key      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX quotes_project_idx ON quotes (project_id);

CREATE TABLE quote_line_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id       UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  object_id      UUID,                          -- traceability to GardenObject
  description    TEXT NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('material','labor')),
  task           TEXT,                          -- for labor lines
  basis          TEXT NOT NULL CHECK (basis IN ('unit','area','perimeter','volume','fixed')),
  quantity_milli BIGINT NOT NULL,               -- 37.5 -> 37500
  unit           TEXT NOT NULL,
  rate_cents     BIGINT NOT NULL,
  amount_cents   BIGINT NOT NULL,
  rule_id        UUID,                          -- which rule produced this line
  rule_version   INT
);
CREATE INDEX quote_line_items_quote_idx ON quote_line_items (quote_id);
