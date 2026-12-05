import { Settings as SettingsIcon } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageFade } from '@/components/ui/motion';

export function Settings() {
  return (
    <PageFade>
      <h1 className="font-display text-4xl">Settings</h1>
      <EmptyState
        icon={<SettingsIcon size={20} />}
        title="Settings coming in Phase 9"
        description="Stages, sources, templates, integrations and audit log arrive with the settings phase."
      />
    </PageFade>
  );
}
