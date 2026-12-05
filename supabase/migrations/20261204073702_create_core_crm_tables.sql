/*
# Core CRM schema: leads, tasks, builders, projects, units

1. New Tables
- `leads` — one row per prospective client: name, phone (unique, dedup key), email, source,
  pipeline stage, score (0-100), assigned rep, lost reason, project interest, next follow-up.
  Soft delete via `deleted_at`. Phone stored normalised (E.164) for de-duplication.
- `tasks` — follow-up tasks attached to a lead: title, due date, status (open/done/snoozed),
  channel (call/whatsapp/email/visit/other), snooze timestamp. Soft delete via `deleted_at`.
- `builders` — A-grade builder directory: name, tier, notes.
- `projects` — projects per builder: name, city, locality, status, configuration summary, price range.
- `units` — inventory units per project/tower: number, floor, bhk, area, price, availability.

2. Columns of note
- All tables use UUID primary keys with `created_at` / `updated_at` timestamps.
- `leads.phone` is unique and indexed; indexes also on `stage`, `assigned_to`, `next_follow_up`.
- `tasks.lead_id` references `leads` with ON DELETE CASCADE.
- `units.project_id` references `projects` with ON DELETE CASCADE.

3. Security
- RLS enabled on every table.
- The app currently has no sign-in screen, so policies allow `anon` + `authenticated`
  full CRUD — this data is intentionally shared within the company. Ownership-scoped
  policies will replace these when team auth is added.
- Explicit GRANTs for `anon`, `authenticated` (and `service_role` for the future
  call-pipeline edge function) with only the verbs the app uses.

4. Notes
- Idempotent: CREATE TABLE IF NOT EXISTS, drop-then-create policies.
- Enum-like values stored as text with app-level validation to keep migrations light.
*/

CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL UNIQUE,
  email text,
  source text NOT NULL DEFAULT 'manual',
  stage text NOT NULL DEFAULT 'new',
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  assigned_to text,
  lost_reason text,
  project_interest text,
  next_follow_up timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  title text NOT NULL,
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'snoozed')),
  channel text NOT NULL DEFAULT 'call' CHECK (channel IN ('call', 'whatsapp', 'email', 'visit', 'other')),
  snoozed_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS builders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  tier text NOT NULL DEFAULT 'A',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  builder_id uuid NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
  name text NOT NULL,
  city text NOT NULL,
  locality text,
  status text NOT NULL DEFAULT 'under_construction',
  configurations text,
  price_min numeric(14,2),
  price_max numeric(14,2),
  brochure_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  tower text,
  unit_number text NOT NULL,
  floor integer,
  bhk integer,
  area_sqft numeric(10,2),
  price numeric(14,2),
  availability text NOT NULL DEFAULT 'available' CHECK (availability IN ('available', 'held', 'sold')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads (phone);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads (stage);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_next_follow_up ON leads (next_follow_up);
CREATE INDEX IF NOT EXISTS idx_tasks_lead ON tasks (lead_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_at ON tasks (due_at);
CREATE INDEX IF NOT EXISTS idx_projects_builder ON projects (builder_id);
CREATE INDEX IF NOT EXISTS idx_units_project ON units (project_id);

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE builders ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE units ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON leads TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON tasks TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON builders TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON units TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "leads_shared_read" ON leads;
CREATE POLICY "leads_shared_read" ON leads FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "leads_shared_insert" ON leads;
CREATE POLICY "leads_shared_insert" ON leads FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "leads_shared_update" ON leads;
CREATE POLICY "leads_shared_update" ON leads FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "leads_shared_delete" ON leads;
CREATE POLICY "leads_shared_delete" ON leads FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "tasks_shared_read" ON tasks;
CREATE POLICY "tasks_shared_read" ON tasks FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "tasks_shared_insert" ON tasks;
CREATE POLICY "tasks_shared_insert" ON tasks FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "tasks_shared_update" ON tasks;
CREATE POLICY "tasks_shared_update" ON tasks FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "tasks_shared_delete" ON tasks;
CREATE POLICY "tasks_shared_delete" ON tasks FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "builders_shared_read" ON builders;
CREATE POLICY "builders_shared_read" ON builders FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "builders_shared_insert" ON builders;
CREATE POLICY "builders_shared_insert" ON builders FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "builders_shared_update" ON builders;
CREATE POLICY "builders_shared_update" ON builders FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "builders_shared_delete" ON builders;
CREATE POLICY "builders_shared_delete" ON builders FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "projects_shared_read" ON projects;
CREATE POLICY "projects_shared_read" ON projects FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "projects_shared_insert" ON projects;
CREATE POLICY "projects_shared_insert" ON projects FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "projects_shared_update" ON projects;
CREATE POLICY "projects_shared_update" ON projects FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "projects_shared_delete" ON projects;
CREATE POLICY "projects_shared_delete" ON projects FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "units_shared_read" ON units;
CREATE POLICY "units_shared_read" ON units FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "units_shared_insert" ON units;
CREATE POLICY "units_shared_insert" ON units FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "units_shared_update" ON units;
CREATE POLICY "units_shared_update" ON units FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "units_shared_delete" ON units;
CREATE POLICY "units_shared_delete" ON units FOR DELETE TO anon, authenticated USING (true);