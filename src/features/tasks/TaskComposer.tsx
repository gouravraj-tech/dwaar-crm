import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFollowUp, quickDue } from '@/features/tasks/taskService';

const schema = z.object({
  lead_id: z.string().min(1, 'Choose a lead.'),
  title: z.string().trim().min(1, 'Enter a task title.'),
  channel: z.enum(['call', 'whatsapp', 'email', 'visit', 'other']),
  due_at: z.string().min(1, 'Choose a due date and time.'),
});
type FormValues = z.infer<typeof schema>;

export function TaskComposer({ leadId, onClose }: { leadId?: string; onClose?: () => void }) {
  const queryClient = useQueryClient();
  const [saveError, setSaveError] = useState<string | null>(null);
  const leadsQuery = useQuery({
    queryKey: ['task-lead-picker'],
    refetchOnMount: 'always',
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error } = await supabase
        .from('leads')
        .select('id,full_name,phone')
        .is('deleted_at', null)
        .order('full_name', { ascending: true })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
  const leads = leadsQuery.data ?? [];
  const [search, setSearch] = useState('');
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { lead_id: leadId ?? '', title: '', channel: 'call', due_at: quickDue('Today evening') },
  });
  const due = watch('due_at');
  const selectedLead = watch('lead_id');
  const normalizedSearch = search.trim().toLowerCase();
  const visibleLeads = leads.filter((lead) =>
    lead.full_name.toLowerCase().includes(normalizedSearch) ||
    lead.phone.toLowerCase().includes(normalizedSearch),
  );
  const submit = handleSubmit(async (values) => {
    setSaveError(null);
    try {
      await createFollowUp(values);
      await queryClient.invalidateQueries({ queryKey: ['today-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['today-count'] });
      onClose?.();
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save this follow-up.');
      await queryClient.invalidateQueries({ queryKey: ['today-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['today-count'] });
    }
  });
  const input = 'w-full min-h-11 surface-raised border border-hairline rounded-tile px-3 py-2 text-sm outline-none focus:border-accent';
  return (
    <form onSubmit={submit} className="space-y-3">
      {!leadId && <label className="block text-sm">Lead
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search leads" className={`${input} mt-1`} />
        <select {...register('lead_id')} className={`${input} mt-2`} aria-label="Choose a lead">
          <option value="">{leadsQuery.isLoading ? 'Loading leads…' : leadsQuery.isError ? 'Could not load leads' : leads.length === 0 ? 'No leads yet — add a lead first' : visibleLeads.length === 0 ? 'No leads match your search' : 'Choose a lead'}</option>
          {visibleLeads.map((lead) => <option key={lead.id} value={lead.id}>{lead.full_name} · {lead.phone}</option>)}
        </select>
        {errors.lead_id && <span className="text-xs text-red-400">{errors.lead_id.message}</span>}
        {leadsQuery.isError && <span role="alert" className="mt-1 block text-xs text-red-400">{leadsQuery.error instanceof Error ? leadsQuery.error.message : 'Could not load leads.'} <button type="button" onClick={() => void leadsQuery.refetch()} className="underline">Retry</button></span>}
      </label>}
      {leadId && <input type="hidden" {...register('lead_id')} value={selectedLead} />}
      <label className="block text-sm">Task title<input {...register('title')} placeholder="e.g. Discuss site visit" className={`${input} mt-1`} />{errors.title && <span className="text-xs text-red-400">{errors.title.message}</span>}</label>
      <label className="block text-sm">Channel<select {...register('channel')} className={`${input} mt-1`}><option value="call">Call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="visit">Visit</option><option value="other">Other</option></select></label>
      <label className="block text-sm">Due date and time<input type="datetime-local" value={due} onChange={(event) => setValue('due_at', event.target.value, { shouldValidate: true })} className={`${input} mt-1`} />{errors.due_at && <span className="text-xs text-red-400">{errors.due_at.message}</span>}</label>
      <div className="flex flex-wrap gap-2">{['In 1 hour', 'Today evening', 'Tomorrow 10am', 'In 3 days'].map((label) => <button key={label} type="button" onClick={() => setValue('due_at', quickDue(label), { shouldValidate: true })} className="min-h-11 rounded-pill border border-hairline px-3 text-xs hover:bg-accent-soft">{label}</button>)}</div>
      {saveError && <p role="alert" className="text-sm text-red-400">{saveError}</p>}
      <button type="submit" disabled={isSubmitting} className="w-full min-h-11 rounded-tile bg-accent text-sm font-medium text-[#0B0B0F] disabled:opacity-50">{isSubmitting ? 'Saving…' : 'Save follow-up'}</button>
    </form>
  );
}
