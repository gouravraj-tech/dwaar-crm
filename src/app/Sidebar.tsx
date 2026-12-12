import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard, KanbanSquare, Users, CalendarCheck,
  Building2, FileBarChart, Settings, PhoneCall, ChevronsLeft, ChevronsRight,
  LogOut,
} from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { Sun, Moon } from 'lucide-react';
import { useAuth } from '@/features/auth/authContext';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/pipeline', label: 'Pipeline', icon: KanbanSquare },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/tasks', label: 'Today', icon: CalendarCheck },
  { to: '/calls', label: 'Calls', icon: PhoneCall },
  { to: '/inventory', label: 'Inventory', icon: Building2 },
  { to: '/reports', label: 'Reports', icon: FileBarChart },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: todayCount = 0 } = useQuery({
    queryKey: ['today-count'],
    queryFn: async () => {
      if (!supabase) return 0;
      const { data, error } = await supabase.from('tasks').select('due_at,status,snoozed_until').is('deleted_at', null).in('status', ['open', 'snoozed']);
      if (error) throw error;
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const tomorrow = new Date(midnight); tomorrow.setDate(tomorrow.getDate() + 1);
      return (data ?? []).filter((task) => {
        const due = task.status === 'snoozed' && task.snoozed_until ? new Date(task.snoozed_until) : new Date(task.due_at);
        return due < tomorrow;
      }).length;
    },
  });

  useEffect(() => {
    const saved = localStorage.getItem('dwaar-sidebar');
    if (saved === 'collapsed') setCollapsed(true);
  }, []);

  const toggleCollapse = () => {
    setCollapsed((c) => {
      localStorage.setItem('dwaar-sidebar', c ? 'open' : 'collapsed');
      return !c;
    });
  };

  return (
    <motion.aside
      animate={{ width: collapsed ? 68 : 232 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="hidden md:flex flex-col shrink-0 border-r border-hairline surface h-screen sticky top-0"
    >
      <div className="flex items-center gap-3 px-5 h-16">
        <span className="font-display text-2xl text-accent tracking-wide">D</span>
        {!collapsed && (
          <span className="font-display text-xl tracking-wide">Dwaar</span>
        )}
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => {
          const isActive = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
          return (
            <NavLink
              key={to}
              to={to}
              title={label}
              className={`relative flex items-center gap-3 rounded-tile px-3 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'bg-accent-soft text-accent font-medium'
                  : 'text-muted hover:text-[var(--text)] hover:bg-accent-soft'
              }`}
            >
              <Icon size={18} strokeWidth={1.75} />
              {!collapsed && <span>{label}</span>}
              {to === '/tasks' && todayCount > 0 && <span className={`${collapsed ? 'absolute -top-1 -right-1' : 'ml-auto'} min-w-5 rounded-pill bg-accent px-1.5 py-0.5 text-center text-[10px] font-semibold text-[#0B0B0F]`}>{todayCount}</span>}
            </NavLink>
          );
        })}
      </nav>
      <div className="px-3 pb-4 space-y-1">
        <button
          onClick={async () => {
            try {
              await signOut();
            } finally {
              navigate('/login', { replace: true });
            }
          }}
          title={user?.email ? `Sign out (${user.email})` : 'Sign out'}
          className="w-full flex items-center gap-3 rounded-tile px-3 py-2.5 text-sm text-muted hover:bg-accent-soft hover:text-[var(--text)] transition-colors"
        >
          <LogOut size={18} strokeWidth={1.75} />
          {!collapsed && (
            <span className="flex min-w-0 flex-col items-start leading-tight">
              <span>Sign out</span>
              <span className="max-w-[165px] truncate text-xs text-[#9A968C]">{user?.email}</span>
            </span>
          )}
        </button>
        <button
          onClick={toggle}
          className="w-full flex items-center gap-3 rounded-tile px-3 py-2.5 text-sm text-muted hover:bg-accent-soft hover:text-[var(--text)] transition-colors"
        >
          {theme === 'dark' ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
          {!collapsed && (theme === 'dark' ? 'Light theme' : 'Dark theme')}
        </button>
        <button
          onClick={toggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="w-full flex items-center gap-3 rounded-tile px-3 py-2.5 text-sm text-muted hover:bg-accent-soft hover:text-[var(--text)] transition-colors"
        >
          {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          {!collapsed && 'Collapse'}
        </button>
      </div>
    </motion.aside>
  );
}
