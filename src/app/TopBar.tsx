import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { CommandPalette } from './CommandPalette';
import type { CommandItem } from './CommandPalette';

const PAGE_ITEMS: CommandItem[] = [
  { id: 'nav-dashboard', label: 'Dashboard', group: 'Go to', action: () => nav('/') },
  { id: 'nav-pipeline', label: 'Pipeline', group: 'Go to', action: () => nav('/pipeline') },
  { id: 'nav-leads', label: 'Leads', group: 'Go to', action: () => nav('/leads') },
  { id: 'nav-today', label: 'Today', group: 'Go to', action: () => nav('/tasks') },
  { id: 'nav-calls', label: 'Calls', group: 'Go to', action: () => nav('/calls') },
  { id: 'nav-inventory', label: 'Inventory', group: 'Go to', action: () => nav('/inventory') },
  { id: 'nav-reports', label: 'Reports', group: 'Go to', action: () => nav('/reports') },
  { id: 'nav-settings', label: 'Settings', group: 'Go to', action: () => nav('/settings') },
];

// set at module scope so actions close over the navigator once mounted
let nav: (path: string) => void = () => {};

export function TopBar() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    nav = (path) => navigate(path);
  }, [navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="h-16 border-b border-hairline flex items-center gap-4 px-5 md:px-8 sticky top-0 z-40 backdrop-blur-md" style={{ background: 'color-mix(in srgb, var(--bg) 80%, transparent)' }}>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-pill border border-hairline px-4 py-1.5 text-sm text-muted hover:bg-accent-soft hover:text-[var(--text)] transition-colors min-w-0"
      >
        <Search size={14} />
        <span className="hidden sm:inline">Search</span>
        <kbd className="label-caps hidden md:inline border border-hairline rounded px-1.5 py-0.5">⌘K</kbd>
      </button>
      <div className="flex-1" />
      <div className="font-display text-lg text-accent hidden sm:block">Dwaar</div>
      <CommandPalette open={open} onClose={() => setOpen(false)} items={PAGE_ITEMS} />
    </header>
  );
}
