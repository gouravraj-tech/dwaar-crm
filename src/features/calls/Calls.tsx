import { PhoneCall } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';

export function Calls() {
  return (
    <PageFade>
      <h1 className="font-display text-4xl">Calls</h1>
      <EmptyState
        icon={<PhoneCall size={20} />}
        title="No calls yet"
        description="Once your telephony provider is connected, every call lands here with live transcription status and AI summaries."
      />
    </PageFade>
  );
}
