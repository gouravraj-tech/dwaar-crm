CREATE TABLE IF NOT EXISTS calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  provider text NOT NULL,
  provider_call_id text NOT NULL,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('inbound','outbound')),
  client_phone text,
  agent_phone text,
  agent_user_id uuid,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  recording_url text,
  recording_path text,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','downloading','transcribing','summarising','done','needs_attention','no_recording')),
  error text,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  consent_announced boolean NOT NULL DEFAULT false,
  auto_created_lead boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (provider, provider_call_id)
);

CREATE TABLE IF NOT EXISTS transcripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL UNIQUE REFERENCES calls(id) ON DELETE CASCADE,
  language text,
  full_text text NOT NULL DEFAULT '',
  segments jsonb NOT NULL DEFAULT '[]'::jsonb,
  stt_provider text,
  stt_model text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS call_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL UNIQUE REFERENCES calls(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  summary_short text,
  summary_detailed text,
  requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
  objections jsonb NOT NULL DEFAULT '[]'::jsonb,
  commitments jsonb NOT NULL DEFAULT '[]'::jsonb,
  sentiment text,
  buying_intent text CHECK (buying_intent IN ('hot','warm','cold')),
  next_action text,
  suggested_follow_up_at timestamptz,
  key_quotes jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  suggestion_status text NOT NULL DEFAULT 'pending' CHECK (suggestion_status IN ('pending','applied','dismissed','none')),
  llm_provider text,
  llm_model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_calls_lead_started ON calls (lead_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_calls_queue ON calls (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS idx_calls_client_phone ON calls (client_phone);
CREATE INDEX IF NOT EXISTS idx_summaries_lead ON call_summaries (lead_id);

DROP TRIGGER IF EXISTS set_calls_updated_at ON calls;
CREATE TRIGGER set_calls_updated_at BEFORE UPDATE ON calls
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_call_summaries_updated_at ON call_summaries;
CREATE TRIGGER set_call_summaries_updated_at BEFORE UPDATE ON call_summaries
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_summaries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON calls, transcripts, call_summaries FROM anon;
GRANT SELECT ON calls, transcripts, call_summaries TO authenticated;
GRANT UPDATE (suggestion_status, updated_at) ON call_summaries TO authenticated;
GRANT ALL ON calls, transcripts, call_summaries TO service_role;

DROP POLICY IF EXISTS "calls_authenticated_read" ON calls;
CREATE POLICY "calls_authenticated_read" ON calls FOR SELECT TO authenticated USING (deleted_at IS NULL);
DROP POLICY IF EXISTS "transcripts_authenticated_read" ON transcripts;
CREATE POLICY "transcripts_authenticated_read" ON transcripts FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "call_summaries_authenticated_read" ON call_summaries;
CREATE POLICY "call_summaries_authenticated_read" ON call_summaries FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "call_summaries_authenticated_update" ON call_summaries;
CREATE POLICY "call_summaries_authenticated_update" ON call_summaries FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE calls;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

INSERT INTO storage.buckets (id, name, public) VALUES ('call-recordings', 'call-recordings', false)
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "call_recordings_read" ON storage.objects;
CREATE POLICY "call_recordings_read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'call-recordings');