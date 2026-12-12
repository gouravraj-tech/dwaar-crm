import { Navigate, Route, Routes } from 'react-router-dom';
import { PageFade } from '@/components/ui/motion';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { Pipeline } from '@/features/pipeline/Pipeline';
import { Leads } from '@/features/leads/Leads';
import { Today } from '@/features/tasks/Today';
import { Calls } from '@/features/calls/Calls';
import { Inventory, ProjectDetail } from '@/features/inventory/Inventory';
import { Reports } from '@/features/reports/Reports';
import { Settings } from '@/features/settings/Settings';
import { Client360 } from '@/features/clients/Client360';
import { CallDetail } from '@/features/calls/CallDetail';
import { useTheme } from '@/lib/theme';

export function Shell() {
  useTheme();
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 px-5 md:px-8 py-6 max-w-[1400px] w-full mx-auto">
          <PageFade>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/pipeline" element={<Pipeline />} />
              <Route path="/leads" element={<Leads />} />
              <Route path="/tasks" element={<Today />} />
              <Route path="/calls" element={<Calls />} />
              <Route path="/calls/:id" element={<CallDetail />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/inventory/projects/:id" element={<ProjectDetail />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/clients/:leadId" element={<Client360 />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </PageFade>
        </main>
      </div>
    </div>
  );
}
