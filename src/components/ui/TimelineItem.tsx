import { activityMeta } from '@/types/domain';
import type { TimelineEntry } from '@/types/domain';
import { Phone, MessageSquare, MapPin, StickyNote, FileText, Sparkles, CheckCircle2 } from 'lucide-react';
import { formatDateTime } from '@/lib/format';

const ICONS = {
  call: Phone,
  message: MessageSquare,
  visit: MapPin,
  note: StickyNote,
  document: FileText,
  system: Sparkles,
  stage: CheckCircle2,
};

export function TimelineItem({ entry }: { entry: TimelineEntry }) {
  const meta = activityMeta[entry.kind];
  const Icon = ICONS[entry.kind];
  return (
    <div className="relative pl-8 pb-6 last:pb-0">
      <span className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-accent">
        <Icon size={12} />
      </span>
      <span className="absolute left-[11px] top-7 bottom-0 w-px bg-[var(--hairline)] last:hidden" />
      <div className="flex items-baseline gap-2">
        <p className="text-sm font-medium">{entry.title}</p>
        <span className="label-caps">{meta.label}</span>
      </div>
      {entry.body && <p className="text-muted text-sm mt-1">{entry.body}</p>}
      <p className="text-muted text-xs mt-1.5">{formatDateTime(entry.at)}</p>
    </div>
  );
}
