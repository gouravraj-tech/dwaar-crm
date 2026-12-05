/*
# Client 360 tables: requirements, activities, documents

1. New Tables
- `requirements` — one row per lead (primary key is the lead itself): budget range,
  BHK, preferred location, timeline, purpose (end use / investment), funding via loan,
  free-text notes. Written manually by reps today; call intelligence will suggest
  values for confirmation in a later phase.
- `activities` — polymorphic timeline: every call, message, site visit, note, document
  or stage change attached to a lead. `kind` drives the icon; `ref_id` optionally points
  at the source record (e.g. a call id); `occurred_at` orders the timeline.
- `documents` — files attached to a lead: name, storage path (private bucket), size,
  mime type. Uploaded by reps; call recordings will land here via path reference later.

2. Columns of note
- `requirements.lead_id` is both primary key and foreign key to leads (ON DELETE CASCADE).
- `activities.lead_id` and `documents.lead_id` reference leads with ON DELETE CASCADE.
- Indexes: activities(lead_id, occurred_at), documents(lead_id).
- `updated_at` maintained on requirements with a simple BEFORE UPDATE trigger.

3. Security
- RLS enabled on all three tables.
- Same shared-company model as phase 2 (no sign-in screen yet): policies allow
  `anon` + `authenticated` CRUD. Will be replaced with role-scoped policies when
  team auth is added.
- Explicit grants to `anon`, `authenticated`, and `service_role` (future call pipeline
  writes timeline entries from an edge function).

4. Notes
- Idempotent: CREATE TABLE IF NOT EXISTS, drop-then-create policies, DO-block trigger.
- This is a retry of migration create_client360_tables; the first attempt failed on an
  unavailable helper function and was rolled back. updated_at trigger now self-contained.
*/

CREATE TABLE IF NOT EXISTS requirements (
  lead_id uuid PRIMARY KEY REFERENCES leads(id) ON DELETE CASCADE,
  budget_min numeric(14,2),
  budget_max numeric(14,2),
  bhk integer,
  location text,
  timeline text,
  purpose text CHECK (purpose IN ('end_use', 'investment')),
  funding_loan boolean,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('call', 'message', 'visit', 'note', 'document', 'system', 'stage')),
  title text NOT NULL,
  body text,
  ref_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  name text NOT NULL,
  storage_path text NOT NULL,
  size_bytes bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_activities_lead_time ON activities (lead_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_lead ON documents (lead_id);

DO $$ BEGIN
  CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $fn$
  BEGIN
    NEW.updated_at := now();
    RETURN NEW;
  END $fn$ LANGUAGE plpgsql;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DROP TRIGGER IF EXISTS set_requirements_updated_at ON requirements;
CREATE TRIGGER set_requirements_updated_at BEFORE UPDATE ON requirements
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS set_documents_updated_at ON documents;
CREATE TRIGGER set_documents_updated_at BEFORE UPDATE ON documents
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON requirements TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON activities TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "requirements_shared_read" ON requirements;
CREATE POLICY "requirements_shared_read" ON requirements FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "requirements_shared_insert" ON requirements;
CREATE POLICY "requirements_shared_insert" ON requirements FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "requirements_shared_update" ON requirements;
CREATE POLICY "requirements_shared_update" ON requirements FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "requirements_shared_delete" ON requirements;
CREATE POLICY "requirements_shared_delete" ON requirements FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "activities_shared_read" ON activities;
CREATE POLICY "activities_shared_read" ON activities FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "activities_shared_insert" ON activities;
CREATE POLICY "activities_shared_insert" ON activities FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "activities_shared_update" ON activities;
CREATE POLICY "activities_shared_update" ON activities FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "activities_shared_delete" ON activities;
CREATE POLICY "activities_shared_delete" ON activities FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "documents_shared_read" ON documents;
CREATE POLICY "documents_shared_read" ON documents FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "documents_shared_insert" ON documents;
CREATE POLICY "documents_shared_insert" ON documents FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "documents_shared_update" ON documents;
CREATE POLICY "documents_shared_update" ON documents FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "documents_shared_delete" ON documents;
CREATE POLICY "documents_shared_delete" ON documents FOR DELETE TO anon, authenticated USING (true);