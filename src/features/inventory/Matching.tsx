import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatINR } from '@/lib/format';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/EmptyState';
import { rankProjectMatches } from '@/features/inventory/projectMatching';
import type { MatchProject, MatchRequirement } from '@/features/inventory/projectMatching';

async function loadMatchData() {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [projectRes, unitRes, builderRes] = await Promise.all([
    supabase.from('projects').select('id,builder_id,name,city,locality,price_min,price_max,deleted_at').is('deleted_at', null),
    supabase.from('units').select('id,project_id,bhk,price,availability').is('deleted_at', null),
    supabase.from('builders').select('id,deleted_at').is('deleted_at', null),
  ]);
  const failure = projectRes.error ?? unitRes.error ?? builderRes.error;
  if (failure) throw failure;
  const builders = new Set((builderRes.data ?? []).map((builder) => builder.id));
  const projects: MatchProject[] = (projectRes.data ?? []).filter((project) => builders.has(project.builder_id)).map((project) => ({
    ...project,
    units: (unitRes.data ?? []).filter((unit) => unit.project_id === project.id).map((unit) => ({ price: Number(unit.price), bhk: Number(unit.bhk), availability: unit.availability })),
  }));
  return projects;
}

export function MatchingProjects({ leadId, requirement, onSaved }: { leadId: string; requirement: MatchRequirement | null; onSaved?: () => void | Promise<void> }) {
  const client = useQueryClient();
  const projects = useQuery({ queryKey: ['inventory-match-data'], queryFn: loadMatchData });
  const mutation = useMutation({
    mutationFn: async (project: MatchProject) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data: lead, error: leadReadError } = await supabase.from('leads').select('project_interest').eq('id', leadId).is('deleted_at', null).single();
      if (leadReadError) throw leadReadError;
      const { error: updateError } = await supabase.from('leads').update({ project_interest: project.name, updated_at: new Date().toISOString() }).eq('id', leadId).is('deleted_at', null);
      if (updateError) throw updateError;
      const { error: activityError } = await supabase.from('activities').insert({ lead_id: leadId, kind: 'system', title: `Interested in ${project.name}`, body: project.name });
      if (activityError) {
        const { error: rollbackError } = await supabase.from('leads').update({ project_interest: lead.project_interest, updated_at: new Date().toISOString() }).eq('id', leadId).is('deleted_at', null);
        if (rollbackError) throw rollbackError;
        throw activityError;
      }
    },
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['client360', leadId] }); await onSaved?.(); },
  });
  if (!requirement || (requirement.budget_min == null && requirement.budget_max == null && requirement.bhk == null && !requirement.location?.trim())) {
    return <section className="rounded-card border border-hairline surface p-5"><h2 className="font-display text-2xl">Matching projects</h2><p className="text-muted text-sm mt-3">Add budget, BHK and location to see matches</p></section>;
  }
  if (projects.isLoading) return <Skeleton className="h-48" />;
  if (projects.isError) return <ErrorState message="Could not load matching projects." onRetry={() => void projects.refetch()} />;
  const matches = rankProjectMatches(requirement, projects.data ?? []);
  return <section className="rounded-card border border-hairline surface p-5"><h2 className="font-display text-2xl">Matching projects</h2><p className="text-xs text-muted mt-1">Score weights: budget overlap 60, BHK availability 25, location 15.</p>
    {mutation.isError && <p role="alert" className="text-sm text-red-400 mt-2">{mutation.error.message}</p>}
    {matches.length === 0 ? <EmptyState title="No matches yet" description="Try adding or adjusting this lead’s budget, BHK, or location." /> : <div className="mt-4 space-y-3">{matches.map((match) => <article key={match.project.id} className="rounded-tile border border-hairline p-4"><div className="flex justify-between gap-3"><Link className="font-medium hover:text-accent" to={`/inventory/projects/${match.project.id}`}>{match.project.name}</Link><span className="text-accent text-sm font-semibold">{match.score}/100</span></div><p className="text-xs text-muted mt-1">{match.reason} · {match.matchingAvailableUnits} matching available units</p><p className="text-xs text-muted mt-1">{match.project.price_min != null && match.project.price_max != null ? `${formatINR(match.project.price_min)} – ${formatINR(match.project.price_max)}` : 'Price on request'}</p><button disabled={mutation.isPending} onClick={() => mutation.mutate(match.project)} className="mt-3 min-h-11 rounded-pill border border-hairline px-4 text-xs hover:bg-accent-soft disabled:opacity-50">Mark as interested</button></article>)}</div>}
  </section>;
}

export function MatchingLeads({ project }: { project: MatchProject }) {
  const query = useQuery({
    queryKey: ['inventory-matching-leads', project.id],
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const [leadRes, reqRes, unitRes] = await Promise.all([
        supabase.from('leads').select('id,full_name,phone').is('deleted_at', null),
        supabase.from('requirements').select('lead_id,budget_min,budget_max,bhk,location'),
        supabase.from('units').select('bhk,price,availability').eq('project_id', project.id).is('deleted_at', null),
      ]);
      const failure = leadRes.error ?? reqRes.error ?? unitRes.error;
      if (failure) throw failure;
      const allUnits = unitRes.data ?? [];
      return (leadRes.data ?? []).flatMap((lead) => {
        const req = (reqRes.data ?? []).find((row) => row.lead_id === lead.id);
        if (!req || (req.budget_min == null && req.budget_max == null && req.bhk == null && !req.location?.trim())) return [];
        const result = rankProjectMatches(req, [{ ...project, units: allUnits.map((unit) => ({ price: Number(unit.price), bhk: Number(unit.bhk), availability: unit.availability })) }])[0];
        return result ? [{ lead, result }] : [];
      }).sort((a, b) => b.result.score - a.result.score || a.lead.full_name.localeCompare(b.lead.full_name));
    },
  });
  return <section className="rounded-card border border-hairline surface p-5"><h2 className="font-display text-2xl">Matching leads</h2><p className="text-xs text-muted mt-1">Score weights: budget overlap 60, BHK availability 25, location 15.</p>{query.isLoading ? <Skeleton className="h-32 mt-4" /> : query.isError ? <ErrorState message="Could not load matching leads." onRetry={() => void query.refetch()} /> : query.data?.length ? <div className="mt-3 space-y-3">{query.data.map(({ lead, result }) => <article key={lead.id} className="rounded-tile border border-hairline p-3"><div className="flex justify-between gap-3"><Link to={`/clients/${lead.id}`} className="font-medium hover:text-accent">{lead.full_name}</Link><span className="text-accent text-xs">{result.score}/100</span></div><p className="text-xs text-muted mt-1">{lead.phone}</p><p className="text-xs text-muted mt-1">{result.reason} · {result.matchingAvailableUnits} matching available units</p></article>)}</div> : <p className="text-sm text-muted mt-3">No leads match this project yet.</p>}</section>;
}
