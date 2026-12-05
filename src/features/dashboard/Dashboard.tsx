import { StatTile } from '@/components/ui/StatTile';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';
import { StageBadge } from '@/components/ui/StageBadge';
import { PageFade } from '@/components/ui/motion';
import { supabase } from '@/lib/supabase';
import { formatDateTime, isOverdue } from '@/lib/format';
import type { Lead, Task } from '@/types/domain';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export function Dashboard() {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [hotLeads, setHotLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!supabase) {
        setTasks([]);
        setHotLeads([]);
        return;
      }
      const [tasksRes, leadsRes] = await Promise.all([
        supabase
          .from('tasks')
          .select('*, lead:leads(id, full_name)')
          .eq('status', 'open')
          .order('due_at')
          .limit(8),
        supabase
          .from('leads')
          .select('*')
          .in('stage', ['interested', 'negotiation'])
          .order('score', { ascending: false })
          .limit(5),
      ]);
      if (!live) return;
      if (tasksRes.error || leadsRes.error) {
        setError('Could not load your dashboard data. Please try again.');
        setTasks([]);
        setHotLeads([]);
        return;
      }
      setTasks(
        (tasksRes.data ?? []).map((t: Record<string, unknown>) => {
          const lead = t.lead as { full_name: string } | null;
          return { ...(t as unknown as Task), lead_name: lead?.full_name ?? null };
        }),
      );
      setHotLeads(
        (leadsRes.data ?? []).filter((l: { stage: string }) => l.stage !== 'lost'),
      );
      setHotLeads(leadsRes.data ?? []);
    })();
    return () => {
      live = false;
    };
  }, []);

  const openTasks = tasks ?? [];
  const overdue = openTasks.filter((t) => isOverdue(t.due_at)).length;

  return (
    <PageFade>
      <div className="flex items-baseline justify-between">
        <div>
          <p className="label-caps">Overview</p>
          <h1 className="font-display text-4xl mt-1">Today</h1>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
        <StatTile label="Follow-ups today" value={openTasks.length} accent />
        <StatTile label="Overdue" value={overdue} hint={overdue > 0 ? 'Needs attention' : 'All clear'} />
        <StatTile label="Hot leads" value={hotLeads?.length ?? 0} />
        <StatTile label="Calls this week" value="—" hint="Connect telephony" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-8">
        <Card>
          <CardHeader title="Follow-ups" subtitle="Open tasks, soonest first" />
          <div className="px-6 pb-6">
            {tasks === null && <Skeleton className="h-32" />}
            {tasks !== null && openTasks.length === 0 && (
              <EmptyState
                title="No open follow-ups"
                description="Tasks created by you or suggested by call summaries will appear here."
              />
            )}
            {tasks !== null && error && <p className="text-muted text-sm">{error}</p>}
            <ul className="divide-y divide-[var(--hairline)]">
              {openTasks.map((t) => (
                <li key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm truncate">{t.title}</p>
                    <p className="text-muted text-xs mt-0.5">
                      {t.lead_name ?? 'Unassigned'} · {formatDateTime(t.due_at)}
                    </p>
                  </div>
                  {isOverdue(t.due_at) && (
                    <span className="label-caps shrink-0" style={{ color: 'var(--danger)' }}>
                      Overdue
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card>
          <CardHeader title="Hot leads" subtitle="Highest intent, currently in play" />
          <div className="px-6 pb-6">
            {hotLeads === null && <Skeleton className="h-32" />}
            {hotLeads !== null && hotLeads.length === 0 && (
              <EmptyState title="No hot leads yet" description="Leads marked Interested or Negotiation appear here, scored by call intelligence." />
            )}
            <ul className="divide-y divide-[var(--hairline)]">
              {(hotLeads ?? []).map((l) => (
                <li key={l.id} className="py-3 flex items-center justify-between gap-3">
                  <Link to={`/clients/${l.id}`} className="min-w-0 group">
                    <p className="text-sm truncate group-hover:text-accent transition-colors">{l.full_name}</p>
                    <p className="text-muted text-xs mt-0.5">{l.project_interest ?? l.source}</p>
                  </Link>
                  <StageBadge stage={l.stage} className="shrink-0" />
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </PageFade>
  );
}
