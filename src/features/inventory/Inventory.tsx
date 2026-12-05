import { Building2 } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';

export function Inventory() {
  return (
    <PageFade>
      <h1 className="font-display text-4xl">Inventory</h1>
      <EmptyState
        icon={<Building2 size={20} />}
        title="Inventory coming in Phase 6"
        description="Builders, projects, towers, units and price lists arrive with the inventory phase."
      />
    </PageFade>
  );
}
