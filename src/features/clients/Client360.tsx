import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, MessageSquare, Mail, FileText, Upload, Pencil, X, Check } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { StageBadge } from '@/components/ui/StageBadge';
import { TimelineItem } from '@/components/ui/TimelineItem';
import { EmptyState, Skeleton, ErrorState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';
import { TaskComposer } from '@/features/tasks/TaskComposer';
import { MatchingProjects } from '@/features/inventory/Matching';
import { StatTile } from '@/components/ui/StatTile';
import { supabase } from '@/lib/supabase';
import { formatDateTime, formatINR, isOverdue, initialsOf, normalizePhone } from '@/lib/format';
import type { Lead, Requirement, TimelineEntry, ActivityKind, StageKey } from '@/types/domain';

interface DocumentRow {
  id: string;
  name: string;
  size_bytes: number | null;
  mime_type: string | null;
  created_at: string;
}

export function Client360() {
  const { leadId } = useParams<{ leadId: string }>();
  const [lead, setLead] = useState<Lead | null>(null);
  const [requirement, setRequirement] = useState<Requirement | null>(null);
  const [activities, setActivities] = useState<TimelineEntry[] | null>(null);
  const [documents, setDocuments] = useState<DocumentRow[] | null>(null);
  const [taskCount, setTaskCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteOpen, setNoteOpen] = useState(false);
  const [reqEdit, setReqEdit] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !leadId) {
      setError('Not found');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [leadRes, reqRes, actRes, docRes, taskRes] = await Promise.all([
      supabase.from('leads').select('*').eq('id', leadId).is('deleted_at', null).maybeSingle(),
      supabase.from('requirements').select('*').eq('lead_id', leadId).maybeSingle(),
      supabase.from('activities').select('*').eq('lead_id', leadId).order('occurred_at', { ascending: false }),
      supabase.from('documents').select('*').eq('lead_id', leadId).is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('lead_id', leadId).eq('status', 'open'),
    ]);
    if (leadRes.error || reqRes.error || actRes.error || docRes.error || taskRes.error) {
      setError('Could not load this client. Please try again.');
      setLoading(false);
      return;
    }
    if (!leadRes.data) {
      setError('This client does not exist.');
      setLoading(false);
      return;
    }
    setLead(leadRes.data as Lead);
    setRequirement(reqRes.data as Requirement | null);
    setActivities(
      (actRes.data ?? []).map((a: Record<string, unknown>) => ({
        id: String(a.id),
        kind: a.kind as ActivityKind,
        title: String(a.title),
        body: (a.body as string) ?? null,
        at: String(a.occurred_at),
      })),
    );
    setDocuments((docRes.data ?? []) as DocumentRow[]);
    setTaskCount(taskRes.count ?? 0);
    setLoading(false);
  }, [leadId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4 mt-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid lg:grid-cols-3 gap-6">
          <Skeleton className="h-96" />
          <Skeleton className="h-96 lg:col-span-2" />
        </div>
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="mt-8">
        <ErrorState message={error ?? 'Client not found.'} onRetry={load} />
      </div>
    );
  }

  return (
    <PageFade>
      <Link to="/leads" className="inline-flex items-center gap-2 text-muted text-sm hover:text-accent transition-colors">
        <ArrowLeft size={14} /> All leads
      </Link>

      <div className="flex items-center justify-between flex-wrap gap-4 mt-3">
        <div className="flex items-center gap-4">
          <span
            className="flex h-14 w-14 items-center justify-center rounded-full font-display text-xl border border-hairline"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {initialsOf(lead.full_name)}
          </span>
          <div>
            <h1 className="font-display text-4xl">{lead.full_name}</h1>
            <div className="flex items-center gap-3 mt-1 text-sm text-muted">
              <StageBadge stage={lead.stage as StageKey} />
              <span>{lead.phone}</span>
              {lead.email && <span className="hidden sm:inline">· {lead.email}</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`tel:${normalizePhone(lead.phone)}`}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline hover:bg-accent-soft transition-colors"
            aria-label={`Call ${lead.full_name}`}
          >
            <Phone size={16} />
          </a>
          <a
            href={`https://wa.me/${normalizePhone(lead.phone).replace('+', '')}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline hover:bg-accent-soft transition-colors"
            aria-label={`WhatsApp ${lead.full_name}`}
          >
            <MessageSquare size={16} />
          </a>
          {lead.email && (
            <a
              href={`mailto:${lead.email}`}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline hover:bg-accent-soft transition-colors"
              aria-label={`Email ${lead.full_name}`}
            >
              <Mail size={16} />
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        <StatTile label="Lead score" value={lead.score} accent />
        <StatTile label="Open follow-ups" value={taskCount} />
        <StatTile label="Interactions" value={activities?.length ?? 0} />
        <StatTile label="Documents" value={documents?.length ?? 0} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-8">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Requirement"
              subtitle={requirement ? 'Captured from conversations' : 'Not captured yet'}
              action={
                <button onClick={() => setReqEdit((v) => !v)} aria-label="Edit requirement" className="text-muted hover:text-accent transition-colors">
                  {reqEdit ? <X size={15} /> : <Pencil size={15} />}
                </button>
              }
            />
            <div className="px-6 pb-6">
              {reqEdit ? (
                <RequirementEditor
                  leadId={lead.id}
                  requirement={requirement}
                  onDone={() => {
                    setReqEdit(false);
                    load();
                  }}
                />
              ) : requirement ? (
                <dl className="space-y-2.5 text-sm">
                  <ReqRow label="Budget" value={requirement.budget_min && requirement.budget_max ? `${formatINR(Number(requirement.budget_min))} – ${formatINR(Number(requirement.budget_max))}` : null} />
                  <ReqRow label="Configuration" value={requirement.bhk ? `${requirement.bhk} BHK` : null} />
                  <ReqRow label="Location" value={requirement.location} />
                  <ReqRow label="Timeline" value={requirement.timeline} />
                  <ReqRow label="Purpose" value={requirement.purpose === 'investment' ? 'Investment' : requirement.purpose === 'end_use' ? 'End use' : null} />
                  <ReqRow label="Funding" value={requirement.funding_loan === null ? null : requirement.funding_loan ? 'Home loan' : 'Self-funded'} />
                  {requirement.notes && (
                    <div className="pt-2 border-t border-hairline">
                      <p className="text-muted mt-2 leading-relaxed">{requirement.notes}</p>
                    </div>
                  )}
                </dl>
              ) : (
                <button onClick={() => setReqEdit(true)} className="text-sm text-accent hover:underline">
                  Add requirement details
                </button>
              )}
            </div>
          </Card>

          <MatchingProjects leadId={lead.id} requirement={requirement} onSaved={load} />

          {lead.next_follow_up && (
            <Card className="border-accent" style={{ borderColor: 'var(--accent)' }}>
              <div className="px-6 py-5">
                <p className="label-caps">Next follow-up</p>
                <p className="font-display text-2xl mt-1">{formatDateTime(lead.next_follow_up)}</p>
                {isOverdue(lead.next_follow_up) && (
                  <p className="text-sm mt-1" style={{ color: 'var(--danger)' }}>Overdue</p>
                )}
              </div>
            </Card>
          )}

          <Card>
            <div className="px-6 py-5">
              <div className="flex items-center justify-between gap-3">
                <div><p className="label-caps">Follow-up</p><p className="text-sm text-muted mt-1">Schedule a call, message, or visit</p></div>
                <button onClick={() => setTaskOpen((open) => !open)} className="min-h-11 rounded-pill border border-hairline px-4 text-sm hover:bg-accent-soft">{taskOpen ? 'Close' : 'New task'}</button>
              </div>
              {taskOpen && <div className="mt-4"><TaskComposer leadId={lead.id} onClose={() => { setTaskOpen(false); void load(); }} /></div>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Documents" subtitle="Shared files and agreements" />
            <div className="px-6 pb-6">
              {documents !== null && documents.length === 0 && (
                <p className="text-muted text-sm">No documents yet.</p>
              )}
              <ul className="space-y-2">
                {(documents ?? []).map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-tile border border-hairline px-4 py-2.5">
                    <FileText size={15} className="text-accent shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm truncate">{d.name}</p>
                      {d.size_bytes != null && <p className="text-muted text-xs">{Math.round(d.size_bytes / 1024)} KB</p>}
                    </div>
                  </li>
                ))}
              </ul>
              <button
                disabled
                className="mt-3 w-full rounded-tile border border-dashed border-hairline px-4 py-3 text-sm text-muted flex items-center justify-center gap-2 cursor-not-allowed"
                title="File uploads arrive with storage setup"
              >
                <Upload size={14} /> Upload document
              </button>
            </div>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader title="Timeline" subtitle="Every interaction, newest first" />
          <div className="px-6 pb-6">
            <button
              onClick={() => setNoteOpen((v) => !v)}
              className="mb-5 rounded-pill border border-hairline px-4 py-1.5 text-sm hover:bg-accent-soft transition-colors"
            >
              {noteOpen ? 'Cancel' : 'Add note'}
            </button>
            {noteOpen && (
              <NoteComposer
                leadId={lead.id}
                onDone={() => {
                  setNoteOpen(false);
                  load();
                }}
              />
            )}
            {activities === null ? (
              <Skeleton className="h-48" />
            ) : activities.length === 0 ? (
              <EmptyState
                title="No interactions yet"
                description="Calls, messages, visits and notes will build this client's story over time."
              />
            ) : (
              <div className="mt-2">
                {activities.map((a) => <TimelineItem key={a.id} entry={a} />)}
              </div>
            )}
          </div>
        </Card>
      </div>
    </PageFade>
  );
}

function ReqRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{value ?? '—'}</dd>
    </div>
  );
}

function NoteComposer({ leadId, onDone }: { leadId: string; onDone: () => void }) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <div className="mb-6 rounded-tile border border-hairline p-4 surface-raised">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder="What was discussed?"
        className="w-full bg-transparent text-sm outline-none resize-none placeholder:text-[var(--text-muted)]"
      />
      <div className="flex justify-end">
        <button
          disabled={saving || !text.trim()}
          onClick={async () => {
            setSaving(true);
            await supabase!.from('activities').insert({ lead_id: leadId, kind: 'note', title: 'Note', body: text.trim() });
            setSaving(false);
            onDone();
          }}
          className="rounded-pill bg-accent px-4 py-1.5 text-sm font-medium disabled:opacity-50"
          style={{ color: '#0B0B0F' }}
        >
          {saving ? 'Saving…' : 'Save note'}
        </button>
      </div>
    </div>
  );
}

function RequirementEditor({
  leadId,
  requirement,
  onDone,
}: {
  leadId: string;
  requirement: Requirement | null;
  onDone: () => void;
}) {
  const [budgetMin, setBudgetMin] = useState(requirement?.budget_min?.toString() ?? '');
  const [budgetMax, setBudgetMax] = useState(requirement?.budget_max?.toString() ?? '');
  const [bhk, setBhk] = useState(requirement?.bhk?.toString() ?? '');
  const [location, setLocation] = useState(requirement?.location ?? '');
  const [timeline, setTimeline] = useState(requirement?.timeline ?? '');
  const [purpose, setPurpose] = useState(requirement?.purpose ?? '');
  const [fundingLoan, setFundingLoan] = useState<boolean | null>(requirement?.funding_loan ?? null);
  const [notes, setNotes] = useState(requirement?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const row = {
      lead_id: leadId,
      budget_min: budgetMin ? Number(budgetMin) : null,
      budget_max: budgetMax ? Number(budgetMax) : null,
      bhk: bhk ? Number(bhk) : null,
      location: location || null,
      timeline: timeline || null,
      purpose: purpose || null,
      funding_loan: fundingLoan,
      notes: notes || null,
    };
    await supabase!.from('requirements').upsert(row);
    setSaving(false);
    onDone();
  };

  const inputCls = 'w-full surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label-caps">Budget min</span>
          <input value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} inputMode="numeric" className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="label-caps">Budget max</span>
          <input value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} inputMode="numeric" className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="label-caps">BHK</span>
          <input value={bhk} onChange={(e) => setBhk(e.target.value)} inputMode="numeric" className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="label-caps">Location</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="label-caps">Timeline</span>
          <input value={timeline} onChange={(e) => setTimeline(e.target.value)} placeholder="e.g. Within 3 months" className={`mt-1 ${inputCls}`} />
        </label>
        <label className="block">
          <span className="label-caps">Purpose</span>
          <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className={`mt-1 ${inputCls}`}>
            <option value="">—</option>
            <option value="end_use">End use</option>
            <option value="investment">Investment</option>
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        {[
          { v: true, label: 'Home loan' },
          { v: false, label: 'Self-funded' },
        ].map(({ v, label }) => (
          <button
            key={label}
            onClick={() => setFundingLoan(v)}
            className={`rounded-pill border border-hairline px-3.5 py-1.5 text-sm transition-colors ${fundingLoan === v ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-accent-soft'}`}
          >
            {fundingLoan === v && <Check size={12} className="inline mr-1" />}{label}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label-caps">Notes</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={`mt-1 ${inputCls} resize-none`} />
      </label>
      <button
        onClick={save}
        disabled={saving}
        className="rounded-pill bg-accent px-5 py-2 text-sm font-medium disabled:opacity-50"
        style={{ color: '#0B0B0F' }}
      >
        {saving ? 'Saving…' : 'Save requirement'}
      </button>
    </div>
  );
}
