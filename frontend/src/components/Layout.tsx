import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Bell,
  Building2,
  BedDouble,
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Search,
  Sparkles,
  UserCog,
  Users,
  Wrench,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadEmails, setUnreadEmails] = useState(0);

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  useEffect(() => {
    apiClient
      .get('/notifications')
      .then((res) => setUnreadEmails(res.data.unreadCount || 0))
      .catch(() => {});
  }, []);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/properties', label: 'Buildings & Rooms', icon: Building2, show: isStaff },
    { to: '/search-beds', label: 'Vacant Bed Search', icon: Search, show: isStaff },
    { to: '/residents', label: 'Residents', icon: Users, show: isStaff },
    { to: '/allocations', label: 'Allocations', icon: CalendarCheck, show: true },
    { to: '/maintenance', label: 'Maintenance', icon: Wrench, show: true },
    { to: '/billing', label: 'Monthly Billing', icon: Receipt, show: true },
    {
      to: '/notifications',
      label: isStaff ? 'Sent Notices' : 'Notifications',
      icon: Bell,
      badge: !isStaff && unreadEmails > 0 ? unreadEmails : 0,
      show: true
    },
    { to: '/ai-insights', label: 'AI Assistant & Forecast', icon: Sparkles, show: isStaff },
    { to: '/profile', label: 'Profile Settings', icon: UserCog, show: true }
  ].filter((item) => item.show);

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 border-r border-slate-800/80">
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-brand-600/30">
            <BedDouble className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight text-white">HavenStaff</div>
            <div className="text-[11px] text-slate-400">Accommodation OS</div>
          </div>
        </div>
        <button
          className="lg:hidden text-slate-400 hover:text-white"
          onClick={() => setMobileOpen(false)}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-md shadow-brand-600/25'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {'badge' in item && item.badge ? (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white">
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 bg-slate-900/40">
        <div className="mb-3 px-2">
          <div className="text-sm font-semibold text-white truncate">{user?.fullName}</div>
          <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          <span className="inline-block mt-1.5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/30">
            {user?.role}
          </span>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium bg-slate-800/80 text-slate-200 hover:bg-rose-600 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50/80">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">
            <SidebarContent />
          </div>
          <div
            className="flex-1 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg text-slate-700 hover:bg-slate-100"
          >
            <Menu className="w-6 h-6" />
          </button>
          <span className="font-bold text-slate-900">HavenStaff</span>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">
            {user?.role}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
