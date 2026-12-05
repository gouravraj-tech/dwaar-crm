import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageFade } from '@/components/ui/motion';
import { EmptyState } from '@/components/ui/EmptyState';

export function CallDetail() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageFade>
      <Link to="/calls" className="inline-flex items-center gap-2 text-muted text-sm hover:text-accent transition-colors">
        <ArrowLeft size={14} /> All calls
      </Link>
      <h1 className="font-display text-4xl mt-2">Call {id}</h1>
      <EmptyState
        title="Call detail coming in Phase 7"
        description="Audio player synced with transcript, summary panel and extracted facts arrive with the call intelligence phase."
      />
    </PageFade>
  );
}
