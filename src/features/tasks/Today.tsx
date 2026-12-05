import { CalendarCheck } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';

export function Today() {
  return (
    <PageFade>
      <h1 className="font-display text-4xl">Today</h1>
      <EmptyState
        icon={<CalendarCheck size={20} />}
        title="Today view coming in Phase 5"
        description="Your mobile-first daily plan with one-click call, WhatsApp and snooze."
      />
    </PageFade>
  );
}
