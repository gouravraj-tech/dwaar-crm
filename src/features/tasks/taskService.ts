import { supabase } from '@/lib/supabase';

export interface TaskFormValues {
  lead_id: string;
  title: string;
  channel: 'call' | 'whatsapp' | 'email' | 'visit' | 'other';
  due_at: string;
}

export function quickDue(label: string): string {
  const now = new Date();
  if (label === 'In 1 hour') now.setHours(now.getHours() + 1);
  else if (label === 'Today evening') now.setHours(18, 0, 0, 0);
  else if (label === 'Tomorrow 10am') { now.setDate(now.getDate() + 1); now.setHours(10, 0, 0, 0); }
  else if (label === 'In 3 days') now.setDate(now.getDate() + 3);
  return toLocalInput(now);
}

function toLocalInput(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export async function syncLeadNextFollowUp(leadId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('tasks').select('due_at,status,snoozed_until')
    .eq('lead_id', leadId).is('deleted_at', null).in('status', ['open', 'snoozed']);
  if (error) throw error;
  const next = (data ?? []).map((task) => ({
    due: task.status === 'snoozed' && task.snoozed_until ? task.snoozed_until : task.due_at,
  })).sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())[0]?.due ?? null;
  const { error: updateError } = await supabase.from('leads')
    .update({ next_follow_up: next, updated_at: new Date().toISOString() }).eq('id', leadId).is('deleted_at', null);
  if (updateError) throw updateError;
}

export async function createFollowUp(values: TaskFormValues) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('tasks').insert({
    lead_id: values.lead_id, title: values.title, channel: values.channel,
    due_at: new Date(values.due_at).toISOString(), status: 'open', snoozed_until: null,
  }).select('id').single();
  if (error) throw error;
  try { await syncLeadNextFollowUp(values.lead_id); }
  catch (cause) {
    const { error: rollbackError } = await supabase.from('tasks').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', data.id).is('deleted_at', null);
    if (rollbackError) throw rollbackError;
    throw cause;
  }
}
