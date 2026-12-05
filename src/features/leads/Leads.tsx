import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Phone, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { EmptyState, Skeleton, ErrorState } from '@/components/ui/EmptyState';
import { StageBadge, STAGE_LABELS } from '@/components/ui/StageBadge';
import { PageFade } from '@/components/ui/motion';
import { supabase } from '@/lib/supabase';
import { formatDate, normalizePhone } from '@/lib/format';
import type { Lead, StageKey } from '@/types/domain';

const SOURCES = ['manual', 'meta_ads', 'google_ads', 'website_form', 'referral', 'walk_in', 'portal_99acres', 'portal_magicbricks', 'portal_housing'];

export function Leads() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    if (!supabase) {
      setLeads([]);
      return;
    }
    const { data, error: err } = await supabase
      .from('leads')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (err) {
      setError('Could not load leads. Please try again.');
      setLeads([]);
      return;
    }
    setLeads(data as Lead[]);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leads ?? [];
    return (leads ?? []).filter(
      (l) =>
        l.full_name.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        (l.project_interest ?? '').toLowerCase().includes(q),
    );
  }, [leads, query]);

  return (
    <PageFade>
      <div className="flex items-baseline justify-between flex-wrap gap-3">
        <div>
          <p className="label-caps">All enquiries</p>
          <h1 className="font-display text-4xl mt-1">Leads</h1>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 rounded-pill bg-accent px-4 py-2 text-sm font-medium text-black hover:opacity-90 transition-opacity"
          style={{ color: '#0B0B0F' }}
        >
          <Plus size={15} /> New lead
        </button>
      </div>

      <div className="relative mt-5 max-w-md">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone or project…"
          className="w-full surface border border-hairline rounded-pill pl-10 pr-4 py-2.5 text-sm outline-none focus:border-accent transition-colors"
        />
      </div>

      {showForm && (
        <NewLeadForm
          onCreated={() => {
            setShowForm(false);
            loadData();
          }}
        />
      )}

      <Card className="mt-5">
        {leads === null ? (
          <div className="p-6 space-y-3">
            {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={query ? 'No matches' : 'No leads yet'}
            description={query ? 'Try a different name, phone or project.' : 'Add your first lead, or connect a lead source.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  {['Name', 'Stage', 'Source', 'Interest', 'Score', 'Follow-up', 'Added'].map((h) => (
                    <th key={h} className="label-caps text-left px-5 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-b border-hairline last:border-0 hover:bg-accent-soft transition-colors">
                    <td className="px-5 py-3">
                      <Link to={`/clients/${l.id}`} className="hover:text-accent transition-colors">
                        {l.full_name}
                        <span className="text-muted block text-xs mt-0.5">{l.phone}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-3"><StageBadge stage={l.stage as StageKey} /></td>
                    <td className="px-5 py-3 text-muted">{STAGE_LABELS[l.stage as StageKey] ? l.source.replace(/_/g, ' ') : l.source}</td>
                    <td className="px-5 py-3 text-muted">{l.project_interest ?? '—'}</td>
                    <td className="px-5 py-3 tabular">{l.score}</td>
                    <td className="px-5 py-3 text-muted">{l.next_follow_up ? formatDate(l.next_follow_up) : '—'}</td>
                    <td className="px-5 py-3 text-muted">{formatDate(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PageFade>
  );
}

function NewLeadForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('manual');
  const [interest, setInterest] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !phone.trim()) {
      setFormError('Name and phone are required.');
      return;
    }
    setSaving(true);
    const { error: err } = await supabase!
      .from('leads')
      .insert({
        full_name: name.trim(),
        phone: normalizePhone(phone.trim()),
        source,
        project_interest: interest.trim() || null,
      });
    setSaving(false);
    if (err) {
      setFormError(
        err.code === '23505'
          ? 'A lead with this phone number already exists.'
          : 'Could not save the lead. Please try again.',
      );
      return;
    }
    setName(''); setPhone(''); setInterest('');
    onCreated();
  };

  return (
    <form onSubmit={submit} className="surface border border-hairline rounded-card p-5 mt-4 grid sm:grid-cols-2 gap-4">
      <label className="block">
        <span className="label-caps">Full name *</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent" />
      </label>
      <label className="block">
        <span className="label-caps">Phone *</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="9820011234" className="mt-1 w-full surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent" />
      </label>
      <label className="block">
        <span className="label-caps">Source</span>
        <select value={source} onChange={(e) => setSource(e.target.value)} className="mt-1 w-full surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent">
          {SOURCES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="label-caps">Project interest</span>
        <input value={interest} onChange={(e) => setInterest(e.target.value)} placeholder="e.g. Prestige Park Grove" className="mt-1 w-full surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent" />
      </label>
      {formError && <p className="sm:col-span-2 text-sm" style={{ color: 'var(--danger)' }}>{formError}</p>}
      <div className="sm:col-span-2 flex gap-3">
        <button type="submit" disabled={saving} className="rounded-pill bg-accent px-5 py-2 text-sm font-medium disabled:opacity-50" style={{ color: '#0B0B0F' }}>
          {saving ? 'Saving…' : 'Save lead'}
        </button>
      </div>
    </form>
  );
}
