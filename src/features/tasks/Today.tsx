import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarCheck, Phone, MessageCircle, Mail, MapPin, MoreHorizontal, Check, Plus, Clock3 } from 'lucide-react';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';
import { StageBadge } from '@/components/ui/StageBadge';
import { supabase } from '@/lib/supabase';
import { TaskComposer } from '@/features/tasks/TaskComposer';
import { createFollowUp, quickDue, syncLeadNextFollowUp } from '@/features/tasks/taskService';
import type { StageKey, Task } from '@/types/domain';

type Row = Task & { updated_at: string; deleted_at: string | null; snoozed_until: string | null; lead: { id: string; full_name: string; phone: string; email: string | null; stage: StageKey } | null };
const localDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate());
const isoLocal = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const effectiveDue = (task: Row) => task.status === 'snoozed' && task.snoozed_until ? task.snoozed_until : task.due_at;

async function loadTasks(): Promise<Row[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('tasks').select('*, lead:leads!inner(id,full_name,phone,email,stage,deleted_at)').is('deleted_at', null).is('lead.deleted_at', null).order('due_at');
  if (error) throw error;
  return (data ?? []) as unknown as Row[];
}

async function writeActivity(leadId: string, kind: 'call' | 'message' | 'system', title: string, body: string, refId?: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('activities').insert({ lead_id: leadId, kind, title, body, ref_id: refId ?? null });
  if (error) throw error;
}

export function Today() {
  const client = useQueryClient();
  const [composerOpen, setComposerOpen] = useState(false);
  const [nextTask, setNextTask] = useState<Row | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editTask, setEditTask] = useState<Row | null>(null);
  const query = useQuery({ queryKey: ['today-tasks'], queryFn: loadTasks });
  const tasks = query.data ?? [];
  const now = new Date();
  const today = localDay(now);
  const endToday = new Date(today); endToday.setDate(today.getDate() + 1);
  const endWeek = new Date(today); endWeek.setDate(today.getDate() + 8);
  const activeTasks = tasks.filter((task) => task.status !== 'done');
  const overdue = activeTasks.filter((task) => new Date(effectiveDue(task)) < today);
  const dueToday = activeTasks.filter((task) => new Date(effectiveDue(task)) >= today && new Date(effectiveDue(task)) < endToday);
  const upcoming = activeTasks.filter((task) => new Date(effectiveDue(task)) >= endToday && new Date(effectiveDue(task)) < endWeek);
  const doneToday = tasks.filter((task) => task.status === 'done' && new Date(task.updated_at ?? task.due_at) >= today && new Date(task.updated_at ?? task.due_at) < endToday).length;

  const action = useMutation({
    mutationFn: async ({ task, type, value }: { task: Row; type: 'complete' | 'snooze' | 'delete' | 'edit'; value?: string }) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      if (type === 'complete') {
        const { error } = await supabase.from('tasks').update({ status: 'done', snoozed_until: null, updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
        if (error) throw error;
        try {
          await syncLeadNextFollowUp(task.lead_id);
          await writeActivity(task.lead_id, 'system', 'Follow-up completed', task.title, task.id);
        } catch (cause) {
          const { error: rollbackError } = await supabase.from('tasks').update({ status: task.status, snoozed_until: task.snoozed_until, updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
          if (rollbackError) throw rollbackError;
          await syncLeadNextFollowUp(task.lead_id);
          throw cause;
        }
        return 'complete';
      }
      if (type === 'snooze') {
        const { error } = await supabase.from('tasks').update({ status: 'snoozed', snoozed_until: value, updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
        if (error) throw error;
        try { await syncLeadNextFollowUp(task.lead_id); }
        catch (cause) {
          const { error: rollbackError } = await supabase.from('tasks').update({ status: task.status, snoozed_until: task.snoozed_until, updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
          if (rollbackError) throw rollbackError;
          await syncLeadNextFollowUp(task.lead_id);
          throw cause;
        }
        return 'snooze';
      }
      if (type === 'delete') {
        const { error } = await supabase.from('tasks').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
        if (error) throw error;
        try { await syncLeadNextFollowUp(task.lead_id); }
        catch (cause) {
          const { error: rollbackError } = await supabase.from('tasks').update({ deleted_at: null, updated_at: new Date().toISOString() }).eq('id', task.id).not('deleted_at', 'is', null);
          if (rollbackError) throw rollbackError;
          await syncLeadNextFollowUp(task.lead_id);
          throw cause;
        }
        return 'delete';
      }
      const { error } = await supabase.from('tasks').update({ title: value, updated_at: new Date().toISOString() }).eq('id', task.id).is('deleted_at', null);
      if (error) throw error;
      return 'edit';
    },
    onSuccess: async (kind, vars) => {
      setErrorMessage(null);
      await client.invalidateQueries({ queryKey: ['today-tasks'] });
      await client.invalidateQueries({ queryKey: ['today-count'] });
      if (kind === 'complete') setNextTask(vars.task);
      if (kind === 'edit') setEditTask(null);
    },
    onError: async (cause) => {
      setErrorMessage(cause instanceof Error ? cause.message : 'Could not save this change.');
      await client.invalidateQueries({ queryKey: ['today-tasks'] });
    },
  });

  const counts = useMemo(() => ({ overdue: overdue.length, today: dueToday.length }), [overdue.length, dueToday.length]);
  const finishNext = async (label: string) => {
    if (!nextTask) return;
    try {
      await createFollowUp({ lead_id: nextTask.lead_id, title: nextTask.title, channel: nextTask.channel, due_at: quickDue(label) });
      await client.invalidateQueries({ queryKey: ['today-tasks'] });
      setNextTask(null);
    } catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Could not schedule the next follow-up.'); }
  };
  const logLinkAction = async (task: Row, kind: 'call' | 'message', title: string) => {
    try { await writeActivity(task.lead_id, kind, title, task.title, task.id); }
    catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Could not record this activity.'); }
  };

  return <PageFade>
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="label-caps">Follow-ups</p><h1 className="font-display text-4xl mt-1">Today</h1></div>
      <button onClick={() => setComposerOpen(true)} className="min-h-11 rounded-tile bg-accent px-4 text-sm font-medium text-[#0B0B0F] inline-flex items-center gap-2"><Plus size={16} /> New task</button>
    </header>
    <div className="sticky top-0 z-20 -mx-5 md:-mx-8 px-5 md:px-8 py-3 surface border-y border-hairline">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Summary label="Overdue" count={counts.overdue} danger />
        <Summary label="Due today" count={counts.today} />
        <Summary label="Done today" count={doneToday} />
      </div>
    </div>
    {errorMessage && <div role="alert" className="mt-4 rounded-tile border border-red-900/50 bg-red-950/20 p-3 text-sm text-red-300 flex justify-between gap-3">{errorMessage}<button onClick={() => setErrorMessage(null)} className="underline">Dismiss</button></div>}
    {query.isLoading ? <div className="grid md:grid-cols-2 gap-4 mt-6">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-44" />)}</div>
      : query.isError ? <ErrorState message="Could not load follow-ups." onRetry={() => void query.refetch()} />
      : <div className="mt-6 grid md:grid-cols-2 gap-6 items-start">
        <div className="space-y-6"><TaskSection title="Overdue" tasks={overdue} tone="overdue" onAction={(task, type, value) => action.mutate({ task, type, value })} onEdit={setEditTask} onLinkAction={logLinkAction} />
        <TaskSection title="Today" tasks={dueToday} onAction={(task, type, value) => action.mutate({ task, type, value })} onEdit={setEditTask} onLinkAction={logLinkAction} /></div>
        <div className="space-y-6"><TaskSection title="Upcoming · next 7 days" tasks={upcoming} onAction={(task, type, value) => action.mutate({ task, type, value })} onEdit={setEditTask} onLinkAction={logLinkAction} />
          {activeTasks.length === 0 && <EmptyState icon={<CalendarCheck size={20} />} title="You're all caught up" description="Create a follow-up to keep the conversation moving." action={<button onClick={() => setComposerOpen(true)} className="min-h-11 rounded-tile bg-accent px-4 text-sm text-[#0B0B0F]">Create follow-up</button>} />}</div>
      </div>}
    {composerOpen && <Dialog title="New follow-up" onClose={() => setComposerOpen(false)}><TaskComposer onClose={() => setComposerOpen(false)} /></Dialog>}
    {editTask && <Dialog title="Edit task" onClose={() => setEditTask(null)}><EditForm task={editTask} saving={action.isPending} onSave={(title) => action.mutate({ task: editTask, type: 'edit', value: title })} /></Dialog>}
    {nextTask && <Dialog title="Schedule next follow-up?" onClose={() => setNextTask(null)}><p className="text-sm text-muted mb-3">Choose a time for {nextTask.lead?.full_name}.</p><div className="grid grid-cols-2 gap-2">{['In 1 hour', 'Today evening', 'Tomorrow 10am', 'In 3 days'].map((label) => <button key={label} onClick={() => void finishNext(label)} className="min-h-11 rounded-tile border border-hairline px-3 text-sm hover:bg-accent-soft">{label}</button>)}</div></Dialog>}
    <div className="sr-only" aria-live="polite">{action.isPending ? 'Saving task' : ''}</div>
  </PageFade>;
}

function Summary({ label, count, danger = false }: { label: string; count: number; danger?: boolean }) {
  return <div className="rounded-tile px-2 py-2" style={danger ? { background: 'rgba(176,112,95,.12)', color: '#B0705F' } : { background: 'var(--accent-soft)' }}><p className="text-lg font-semibold tabular-nums">{count}</p><p className="text-[10px] sm:text-xs text-muted">{label}</p></div>;
}

function TaskSection({ title, tasks, tone, onAction, onEdit, onLinkAction }: { title: string; tasks: Row[]; tone?: 'overdue'; onAction: (task: Row, type: 'complete' | 'snooze' | 'delete', value?: string) => void; onEdit: (task: Row) => void; onLinkAction: (task: Row, kind: 'call' | 'message', title: string) => void }) {
  return <section><h2 className="font-display text-xl mb-3 flex items-center gap-2">{title}<span className="text-xs text-muted">{tasks.length}</span></h2>{tasks.length === 0 ? <p className="text-sm text-muted px-1">Nothing here.</p> : <div className="space-y-3">{tasks.map((task) => <TaskCard key={task.id} task={task} overdue={tone === 'overdue'} onAction={onAction} onEdit={onEdit} onLinkAction={onLinkAction} />)}</div>}</section>;
}

function TaskCard({ task, overdue, onAction, onEdit, onLinkAction }: { task: Row; overdue: boolean; onAction: (task: Row, type: 'complete' | 'snooze' | 'delete', value?: string) => void; onEdit: (task: Row) => void; onLinkAction: (task: Row, kind: 'call' | 'message', title: string) => void }) {
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const due = new Date(effectiveDue(task));
  const digits = task.lead?.phone.replace(/\D/g, '') ?? '';
  const whatsAppNumber = digits.length === 10 ? `91${digits}` : digits;
  const Icon = task.channel === 'call' ? Phone : task.channel === 'whatsapp' ? MessageCircle : task.channel === 'email' ? Mail : task.channel === 'visit' ? MapPin : Clock3;
  return <article className={`rounded-card border p-4 ${overdue ? 'border-[#70443E] bg-[rgba(176,112,95,.07)]' : 'border-hairline surface'}`}>
    <div className="flex justify-between gap-3"><div className="min-w-0"><Link to={`/clients/${task.lead_id}`} className="font-medium underline-offset-2 hover:underline text-accent">{task.lead?.full_name ?? 'Lead'}</Link><p className="text-xs text-muted mt-0.5">{task.lead?.phone ?? ''}</p></div><StageBadge stage={task.lead?.stage ?? 'new'} />
    </div>
    <div className="mt-3 flex items-start gap-2"><Icon size={16} className="mt-0.5 shrink-0 text-accent" /><div className="min-w-0 flex-1"><p className="text-sm">{task.title}</p><p className={`mt-1 text-xs ${overdue ? 'text-[#B0705F]' : 'text-muted'}`}>{due.toLocaleDateString([], { month: 'short', day: 'numeric' })} · {due.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{task.status === 'snoozed' && <span> · Snoozed</span>}</p></div></div>
    <div className="mt-4 flex flex-wrap gap-2">
      <button onClick={() => onAction(task, 'complete')} className="min-h-11 rounded-tile bg-accent px-3 text-sm text-[#0B0B0F] inline-flex items-center gap-2"><Check size={15} /> Done</button>
      {task.lead?.phone && <a onClick={() => void onLinkAction(task, 'call', 'Call started from CRM')} href={`tel:${task.lead.phone}`} aria-label="Call lead" className="min-h-11 min-w-11 rounded-tile border border-hairline px-3 inline-flex items-center justify-center gap-2 text-sm"><Phone size={15} /><span className="hidden sm:inline">Call</span></a>}
      {task.lead?.phone && <a onClick={() => void onLinkAction(task, 'message', 'WhatsApp opened from CRM')} href={`https://wa.me/${whatsAppNumber}`} target="_blank" rel="noreferrer" aria-label="WhatsApp lead" className="min-h-11 min-w-11 rounded-tile border border-hairline px-3 inline-flex items-center justify-center gap-2 text-sm"><MessageCircle size={15} /><span className="hidden sm:inline">WhatsApp</span></a>}
      {task.lead?.email && <a onClick={() => void onLinkAction(task, 'message', 'Email opened from CRM')} href={`mailto:${task.lead.email}`} aria-label="Email lead" className="min-h-11 min-w-11 rounded-tile border border-hairline px-3 inline-flex items-center justify-center gap-2 text-sm"><Mail size={15} /><span className="hidden sm:inline">Email</span></a>}
      <button onClick={() => setSnoozeOpen((value) => !value)} className="min-h-11 rounded-tile border border-hairline px-3 text-sm">Snooze</button>
      <button onClick={() => setMoreOpen((value) => !value)} aria-label="More task actions" className="min-h-11 min-w-11 rounded-tile border border-hairline inline-flex items-center justify-center"><MoreHorizontal size={17} /></button>
    </div>
    {snoozeOpen && <div className="mt-3 flex flex-wrap gap-2">{['1 hour', 'Tomorrow 10am', 'Next Monday 10am'].map((label) => <button key={label} onClick={() => { const at = label === '1 hour' ? quickDue('In 1 hour') : label === 'Tomorrow 10am' ? quickDue(label) : nextMonday(); onAction(task, 'snooze', new Date(at).toISOString()); setSnoozeOpen(false); }} className="min-h-11 rounded-pill border border-hairline px-3 text-xs">{label}</button>)}<input aria-label="Custom snooze time" type="datetime-local" value={custom} onChange={(event) => setCustom(event.target.value)} className="min-h-11 rounded-tile border border-hairline bg-transparent px-2 text-xs" />{custom && <button onClick={() => { onAction(task, 'snooze', new Date(custom).toISOString()); setSnoozeOpen(false); }} className="min-h-11 rounded-pill border border-hairline px-3 text-xs">Set</button>}</div>}
    {moreOpen && <div className="mt-3 flex gap-2"><button onClick={() => onEdit(task)} className="min-h-11 rounded-pill border border-hairline px-3 text-xs">Edit</button><button onClick={() => onAction(task, 'delete')} className="min-h-11 rounded-pill border border-red-900/50 px-3 text-xs text-red-300">Delete</button></div>}
  </article>;
}

function nextMonday() { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(10, 0, 0, 0); return isoLocal(d); }
function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) { return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={title} className="surface w-full max-w-md rounded-card border border-hairline p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl">{title}</h2><button onClick={onClose} aria-label="Close" className="min-h-11 min-w-11">×</button></div>{children}</section></div>; }
function EditForm({ task, saving, onSave }: { task: Row; saving: boolean; onSave: (title: string) => void }) { const [title, setTitle] = useState(task.title); return <form onSubmit={(event) => { event.preventDefault(); if (title.trim()) onSave(title.trim()); }} className="space-y-3"><label className="block text-sm">Task title<input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full min-h-11 rounded-tile border border-hairline bg-transparent px-3" /></label><button disabled={saving || !title.trim()} className="w-full min-h-11 rounded-tile bg-accent text-sm text-[#0B0B0F] disabled:opacity-50">Save changes</button></form>; }
