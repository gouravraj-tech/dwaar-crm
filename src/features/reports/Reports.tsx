import { FileBarChart } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';

export function Reports() {
  return (
    <PageFade>
      <h1 className="font-display text-4xl">Reports</h1>
      <EmptyState
        icon={<FileBarChart size={20} />}
        title="Reports coming in Phase 9"
        description="Funnel conversion, source ROI, rep performance and exports arrive with the reports phase."
      />
    </PageFade>
  );
}
