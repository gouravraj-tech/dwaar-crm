import type { StageKey } from '@/types/domain';

const STYLES: Record<StageKey, { bg: string; dot: string }> = {
  new: { bg: 'rgba(154,150,140,0.12)', dot: '#9A968C' },
  contacted: { bg: 'rgba(201,169,97,0.10)', dot: '#C9A961' },
  interested: { bg: 'rgba(201,169,97,0.18)', dot: '#C9A961' },
  site_visit_scheduled: { bg: 'rgba(127,163,127,0.12)', dot: '#7FA37F' },
  site_visit_done: { bg: 'rgba(127,163,127,0.20)', dot: '#7FA37F' },
  negotiation: { bg: 'rgba(196,169,97,0.20)', dot: '#C4A961' },
  booked: { bg: 'rgba(127,163,127,0.28)', dot: '#7FA37F' },
  lost: { bg: 'rgba(176,112,95,0.14)', dot: '#B0705F' },
};

const LABELS: Record<StageKey, string> = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  site_visit_scheduled: 'Visit Scheduled',
  site_visit_done: 'Visit Done',
  negotiation: 'Negotiation',
  booked: 'Booked',
  lost: 'Lost',
};

export function StageBadge({ stage, className = '' }: { stage: StageKey; className?: string }) {
  const s = STYLES[stage] ?? STYLES.new;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-[11px] font-medium ${className}`}
      style={{ background: s.bg }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.dot }} />
      {LABELS[stage] ?? stage}
    </span>
  );
}

export const STAGE_LABELS = LABELS;
export const STAGE_ORDER: StageKey[] = [
  'new', 'contacted', 'interested', 'site_visit_scheduled',
  'site_visit_done', 'negotiation', 'booked', 'lost',
];

export function stageLabel(stage: string): string {
  return LABELS[stage as StageKey] ?? stage;
}
