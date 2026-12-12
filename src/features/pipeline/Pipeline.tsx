import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, KeyboardSensor, useSensor, useSensors,
  useDraggable, useDroppable,
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { EmptyState, Skeleton } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';
import { STAGE_ORDER, STAGE_LABELS } from '@/components/ui/StageBadge';
import { supabase } from '@/lib/supabase';
import type { Lead, StageKey } from '@/types/domain';

export function Pipeline() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lostPrompt, setLostPrompt] = useState<{ lead: Lead; over: StageKey } | null>(null);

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
      .order('score', { ascending: false });
    if (err) {
      setError('Could not load the pipeline. Please try again.');
      setLeads([]);
      return;
    }
    setLeads(data as Lead[]);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const byStage = useMemo(() => {
    const map = new Map<StageKey, Lead[]>();
    for (const s of STAGE_ORDER) map.set(s, []);
    for (const l of leads ?? []) {
      map.get(l.stage as StageKey)?.push(l);
    }
    return map;
  }, [leads]);

  const moveLead = useCallback(
    async (lead: Lead, stage: StageKey, lostReason: string | null = null) => {
      if (lead.stage === stage) return;
      const previous = lead;
      setLeads((prev) =>
        (prev ?? []).map((l) => (l.id === lead.id ? { ...l, stage, lost_reason: stage === 'lost' ? lostReason : null } : l)),
      );
      const { error: err } = await supabase!
        .from('leads')
        .update({ stage, lost_reason: stage === 'lost' ? lostReason : null, updated_at: new Date().toISOString() })
        .eq('id', lead.id);
      if (err) {
        if (import.meta.env.DEV) console.error('Pipeline stage update failed:', err.message);
        setLeads((prev) =>
          (prev ?? []).map((l) => (l.id === lead.id ? previous : l)),
        );
        setError('Stage change failed to save. The board has been restored.');
        return;
      }
      if (stage === 'lost') {
        const { error: activityError } = await supabase!
          .from('activities')
          .insert({ lead_id: lead.id, kind: 'stage', title: 'Moved to Lost', body: lostReason });
        if (activityError) {
          if (import.meta.env.DEV) console.error('Pipeline activity insert failed:', activityError.message);
          setError('The lead was marked lost, but its activity could not be recorded.');
        }
      }
    },
    [],
  );

  useEffect(() => {
    const onKeyMove = (e: Event) => {
      const { id, stage } = (e as CustomEvent<{ id: string; stage: StageKey }>).detail;
      const lead = (leads ?? []).find((l) => l.id === id);
      if (!lead) return;
      if (stage === 'lost') {
        setLostPrompt({ lead, over: stage });
        return;
      }
      moveLead(lead, stage);
    };
    window.addEventListener('dwaar:move-stage', onKeyMove);
    return () => window.removeEventListener('dwaar:move-stage', onKeyMove);
  }, [leads, moveLead]);

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const overId = e.over?.id as StageKey | undefined;
    const lead = (leads ?? []).find((l) => l.id === (e.active.id as string));
    if (!overId || !lead || STAGE_ORDER.indexOf(overId) === -1) return;
    if (overId === 'lost' && lead.stage !== 'lost') {
      setLostPrompt({ lead, over: overId });
      return;
    }
    moveLead(lead, overId);
  };

  const activeLead = (leads ?? []).find((l) => l.id === activeId) ?? null;

  return (
    <PageFade>
      <div className="flex items-baseline justify-between flex-wrap gap-3">
        <div>
          <p className="label-caps">Sales board</p>
          <h1 className="font-display text-4xl mt-1">Pipeline</h1>
        </div>
        <p className="text-muted text-sm">
          {(leads ?? []).length} leads · drag a card to move it (or focus it and use Alt + ←/→)
        </p>
      </div>

      {error && (
        <p className="mt-4 text-sm rounded-tile border border-hairline px-4 py-2" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      {leads === null ? (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mt-6">
          {STAGE_ORDER.map((s) => <Skeleton key={s} className="h-72" />)}
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          title="No leads in the pipeline"
          description="New enquiries appear here as columns, from first contact to booking."
        />
      ) : (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mt-6 overflow-x-auto pb-4">
            {STAGE_ORDER.map((stage) => (
              <Column key={stage} stage={stage} leads={byStage.get(stage) ?? []} />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}>
            {activeLead ? <LeadCard lead={activeLead} dragging /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <AnimatePresence>
        {lostPrompt && (
          <LostReasonModal
            lead={lostPrompt.lead}
            onCancel={() => setLostPrompt(null)}
            onConfirm={async (reason) => {
              const { lead } = lostPrompt;
              setLostPrompt(null);
              await moveLead(lead, 'lost', reason);
            }}
          />
        )}
      </AnimatePresence>
    </PageFade>
  );
}

function Column({ stage, leads }: { stage: StageKey; leads: Lead[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div
      ref={setNodeRef}
      className={`rounded-tile border p-2 min-h-64 transition-colors ${
        isOver ? 'border-hairline bg-accent-soft' : 'border-hairline'
      }`}
      style={{ background: isOver ? 'var(--accent-soft)' : 'transparent' }}
    >
      <div className="flex items-center justify-between px-1.5 pt-1 pb-2">
        <span className="label-caps">{STAGE_LABELS[stage]}</span>
        <span className="text-muted text-xs tabular">{leads.length}</span>
      </div>
      <div className="space-y-2">
        {leads.map((l) => (
          <DraggableLeadCard key={l.id} lead={l} />
        ))}
        {leads.length === 0 && (
          <p className="text-muted text-xs text-center py-6">Drop here</p>
        )}
      </div>
    </div>
  );
}

function DraggableLeadCard({ lead }: { lead: Lead }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      tabIndex={0}
      onKeyDown={(e) => {
        if (!e.altKey) return;
        const idx = STAGE_ORDER.indexOf(lead.stage as StageKey);
        if (e.key === 'ArrowRight' && idx < STAGE_ORDER.length - 1) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent('dwaar:move-stage', { detail: { id: lead.id, stage: STAGE_ORDER[idx + 1] } }),
          );
        }
        if (e.key === 'ArrowLeft' && idx > 0) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent('dwaar:move-stage', { detail: { id: lead.id, stage: STAGE_ORDER[idx - 1] } }),
          );
        }
      }}
      className={`surface-raised border border-hairline rounded-tile p-3 cursor-grab active:cursor-grabbing touch-none select-none transition-opacity ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <LeadCardBody lead={lead} />
    </div>
  );
}

function LeadCard({ lead, dragging = false }: { lead: Lead; dragging?: boolean }) {
  return (
    <div
      className={`surface-raised border border-hairline rounded-tile p-3 ${dragging ? 'shadow-xl' : ''}`}
      style={dragging ? { background: 'var(--surface-raised)' } : undefined}
    >
      <LeadCardBody lead={lead} />
    </div>
  );
}

function LeadCardBody({ lead }: { lead: Lead }) {
  return (
    <>
      <p className="text-sm font-medium truncate">{lead.full_name}</p>
      <p className="text-muted text-xs mt-0.5 truncate">{lead.project_interest ?? lead.source}</p>
      {lead.lost_reason && (
        <p className="text-xs mt-1.5" style={{ color: 'var(--danger)' }}>{lead.lost_reason}</p>
      )}
      <div className="flex items-center justify-between mt-2">
        <span className="label-caps">Score {lead.score}</span>
        <span className="text-muted text-xs">{lead.assigned_to}</span>
      </div>
    </>
  );
}

function LostReasonModal({
  lead,
  onConfirm,
  onCancel,
}: {
  lead: Lead;
  onConfirm: (reason: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const reasons = ['Budget mismatch', 'Chose a competitor', 'Not reachable', 'Timeline deferred', 'Other'];
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState('');
  const reason = selectedReason === 'Other' ? otherReason.trim() : selectedReason;
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} aria-hidden />
      <motion.div
        role="dialog"
        aria-label="Reason for marking lost"
        className="relative w-full max-w-md surface border border-hairline rounded-card p-6"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <button onClick={onCancel} aria-label="Close" className="absolute right-4 top-4 text-muted hover:text-[var(--text)]">
          <X size={16} />
        </button>
        <p className="label-caps">Mandatory</p>
        <h3 className="font-display text-2xl mt-1">Why is {lead.full_name} lost?</h3>
        <div className="mt-4 space-y-2">
          {reasons.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setSelectedReason(r)}
              aria-pressed={selectedReason === r}
              className={`w-full text-left rounded-tile border border-hairline px-4 py-2.5 text-sm transition-colors hover:bg-accent-soft ${selectedReason === r ? 'bg-accent-soft' : ''}`}
            >
              {r}
            </button>
          ))}
          {selectedReason === 'Other' && (
            <input
              autoFocus
              value={otherReason}
              onChange={(event) => setOtherReason(event.target.value)}
              aria-label="Other lost reason"
              placeholder="Enter the reason"
              className="w-full rounded-tile border border-hairline bg-transparent px-4 py-2.5 text-sm"
            />
          )}
          <button
            type="button"
            disabled={!reason}
            onClick={() => reason && onConfirm(reason)}
            className="w-full rounded-tile bg-accent px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            Save reason
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
