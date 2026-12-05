export type Role = 'admin' | 'manager' | 'rep' | 'viewer';

export type StageKey =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'site_visit_scheduled'
  | 'site_visit_done'
  | 'negotiation'
  | 'booked'
  | 'lost';

export type Intent = 'hot' | 'warm' | 'cold';

export type ActivityKind = 'call' | 'message' | 'visit' | 'note' | 'document' | 'system' | 'stage';

export const activityMeta: Record<ActivityKind, { label: string }> = {
  call: { label: 'Call' },
  message: { label: 'Message' },
  visit: { label: 'Site visit' },
  note: { label: 'Note' },
  document: { label: 'Document' },
  system: { label: 'System' },
  stage: { label: 'Stage' },
};

export interface Profile {
  id: string;
  full_name: string;
  role: Role;
  email: string;
}

export interface Lead {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  source: string;
  stage: StageKey;
  score: number;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  lost_reason: string | null;
  project_interest: string | null;
  next_follow_up: string | null;
  created_at: string;
  updated_at: string;
}

export interface Requirement {
  lead_id: string;
  budget_min: number | null;
  budget_max: number | null;
  bhk: number | null;
  location: string | null;
  timeline: string | null;
  purpose: 'end_use' | 'investment' | null;
  funding_loan: boolean | null;
  notes: string | null;
  updated_at: string;
}

export interface CallSegment {
  start: number;
  end: number;
  speaker: 'agent' | 'client' | 'unknown';
  text: string;
}

export interface Call {
  id: string;
  lead_id: string;
  provider_call_id: string;
  direction: 'inbound' | 'outbound';
  duration_seconds: number;
  recording_path: string | null;
  status: 'recording_received' | 'transcribing' | 'summarising' | 'done' | 'needs_attention';
  occurred_at: string;
  consent_flag: boolean;
}

export interface CallTranscript {
  call_id: string;
  language: string | null;
  segments: CallSegment[];
}

export interface CallSummary {
  call_id: string;
  lead_id: string;
  summary_short: string;
  summary_detailed: string | null;
  client_requirements: {
    budget: string | null;
    bhk: string | null;
    location: string | null;
    project_interest: string | null;
    timeline: string | null;
    funding: string | null;
    purpose: string | null;
  } | null;
  objections: string[] | null;
  rep_commitments: string[] | null;
  client_commitments: string[] | null;
  sentiment: string | null;
  buying_intent: Intent | null;
  next_action: string | null;
  suggested_follow_up_datetime: string | null;
  key_quotes: string[] | null;
  created_at: string;
}

export interface Task {
  id: string;
  lead_id: string;
  title: string;
  due_at: string;
  status: 'open' | 'done' | 'snoozed';
  channel: 'call' | 'whatsapp' | 'email' | 'visit' | 'other';
  snoozed_until: string | null;
  created_at: string;
  lead_name?: string | null;
}

export interface TimelineEntry {
  id: string;
  kind: ActivityKind;
  title: string;
  body: string | null;
  at: string;
  ref_id?: string;
}
