import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  Database,
  Droplets,
  Fish,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Scale,
  Search,
  Settings,
  Skull,
  TrendingUp,
  Wallet,
  Wheat,
  X,
  Home,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import type {
  AquaMetricsDataset,
  AuthSessionUser,
  GlobalFilters,
  WorkspacePage,
} from '../types/aquametrics';
import { SYNTHETIC_DISCLAIMER } from '../data/syntheticWorkbook';
import { AquaMetricsLogo } from './ui/Primitives';

interface NavItem {
  id: WorkspacePage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  breadcrumbGroup: string;
  adminOnly?: boolean;
}

export const WORKSPACE_NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, breadcrumbGroup: 'Executive' },
  { id: 'farms', label: 'Farm Management', icon: Fish, breadcrumbGroup: 'Operations' },
  { id: 'production', label: 'Production Analytics', icon: BarChart3, breadcrumbGroup: 'Operations' },
  { id: 'feed', label: 'Feed Intelligence', icon: Wheat, breadcrumbGroup: 'Analytics' },
  { id: 'growth', label: 'Growth Analytics', icon: Activity, breadcrumbGroup: 'Analytics' },
  { id: 'water_quality', label: 'Water Quality', icon: Droplets, breadcrumbGroup: 'Monitoring' },
  { id: 'mortality', label: 'Mortality Analysis', icon: Skull, breadcrumbGroup: 'Monitoring' },
  { id: 'harvest_sales', label: 'Harvest & Sales', icon: Scale, breadcrumbGroup: 'Commercial' },
  { id: 'financial', label: 'Financial Analytics', icon: Wallet, breadcrumbGroup: 'Commercial' },
  { id: 'predictive', label: 'Predictive Analytics', icon: TrendingUp, breadcrumbGroup: 'Intelligence' },
  { id: 'research', label: 'Research Centre', icon: BookOpen, breadcrumbGroup: 'Intelligence' },
  { id: 'data_management', label: 'Data Management', icon: Database, breadcrumbGroup: 'Administration', adminOnly: true },
  { id: 'settings', label: 'Settings', icon: Settings, breadcrumbGroup: 'Administration', adminOnly: true },
];

export function getUserInitials(fullName: string, email: string): string {
  const cleanName = fullName.trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  return email ? email.slice(0, 2).toUpperCase() : 'U';
}

export function UserAvatar({
  user,
  size = 'sm',
}: {
  user: AuthSessionUser;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'md' ? 'w-10 h-10 text-[13px]' : 'w-8 h-8 text-[11.5px]';

  if (user.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dim} rounded-full object-cover border border-[#DCE5E5] shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-full bg-[#164E56] text-white font-display font-semibold inline-flex items-center justify-center shrink-0 select-none`}
    >
      {getUserInitials(user.fullName, user.email)}
    </span>
  );
}

export interface WorkspaceAlert {
  id: string;
  title: string;
  detail: string;
  level: 'warning' | 'critical' | 'info';
  targetPage: WorkspacePage;
}

export function WorkspaceLayout({
  activePage,
  onSelectPage,
  user,
  dataset,
  filters,
  onChangeFilters,
  alerts,
  onSignOut,
  onGoHome,
  children,
}: {
  activePage: WorkspacePage;
  onSelectPage: (page: WorkspacePage) => void;
  user: AuthSessionUser;
  dataset: AquaMetricsDataset;
  filters: GlobalFilters;
  onChangeFilters: (next: GlobalFilters) => void;
  alerts: WorkspaceAlert[];
  onSignOut: () => void;
  onGoHome: () => void;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = user.role === 'admin';

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const currentNav =
    WORKSPACE_NAV_ITEMS.find((item) => item.id === activePage) ?? WORKSPACE_NAV_ITEMS[0];

  const showFilterRibbon = [
    'overview',
    'production',
    'feed',
    'growth',
    'water_quality',
    'mortality',
    'harvest_sales',
    'financial',
  ].includes(activePage);

  const uniqueSpecies = Array.from(new Set(dataset.ponds.map((p) => p.species))).sort();

  const criticalCount = alerts.filter((a) => a.level === 'critical' || a.level === 'warning').length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#102A36] text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button type="button" onClick={onGoHome} className="text-left focus-visible:outline-none">
          <AquaMetricsLogo inverted compact />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-white/70 hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5" aria-label="Workspace navigation">
        {WORKSPACE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          const locked = Boolean(item.adminOnly && !isAdmin);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectPage(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-[13px] font-medium transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-[#248A78] text-white'
                  : locked
                    ? 'text-white/45 hover:text-white/75 hover:bg-white/5'
                    : 'text-white/75 hover:text-white hover:bg-white/8'
              }`}
              title={locked ? 'Requires administrator role' : item.label}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {locked && <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" aria-label="Admin only" />}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1 shrink-0">
        <button
          type="button"
          onClick={onGoHome}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[12.5px] text-white/70 hover:text-white hover:bg-white/8 transition-colors"
        >
          <Home className="w-4 h-4 shrink-0" />
          <span>Public Homepage</span>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[12.5px] text-white/70 hover:text-white hover:bg-white/8 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F8F8] flex">
      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen border-r border-[#0B1E27]">
        {sidebarContent}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0B1E27]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[268px] max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#DCE5E5]">
          <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 -ml-2 text-[#102A36] hover:bg-[#F5F8F8] rounded-md"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-[11.5px] text-[#647B86] flex items-center gap-1.5 whitespace-nowrap">
                  <span>AquaMetrics</span>
                  <span aria-hidden="true">/</span>
                  <span>{currentNav.breadcrumbGroup}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-[#164E56] font-medium truncate">{currentNav.label}</span>
                </div>
                <h1 className="font-display text-[17px] font-semibold text-[#102A36] leading-tight truncate">
                  {currentNav.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Global search */}
              <div className="hidden md:block relative w-52 lg:w-64">
                <Search className="w-3.5 h-3.5 text-[#78909B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) => onChangeFilters({ ...filters, searchQuery: e.target.value })}
                  placeholder="Search ponds, batches..."
                  aria-label="Global workspace search"
                  className="w-full pl-8 pr-3 py-1.5 text-[12.5px] bg-[#F5F8F8] border border-[#DCE5E5] rounded-md text-[#102A36] placeholder:text-[#869CA5] focus:outline-none focus:bg-white focus:border-[#248A78]"
                />
              </div>

              {showFilterRibbon && (
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    showFilters
                      ? 'bg-[#EDF7F5] border-[#248A78] text-[#164E56]'
                      : 'bg-white border-[#DCE5E5] text-[#435B66] hover:text-[#102A36]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Filters</span>
                </button>
              )}

              {/* Notifications */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  aria-label={`Operational notifications (${criticalCount})`}
                  className="p-2 rounded-md border border-[#DCE5E5] bg-white text-[#435B66] hover:text-[#102A36] hover:border-[#248A78] relative"
                >
                  <Bell className="w-4 h-4" />
                  {criticalCount > 0 && (
                    <span className="sr-only">{criticalCount} active alerts</span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white border border-[#DCE5E5] rounded-lg shadow-lg z-40">
                    <div className="px-4 py-3 border-b border-[#E6EEEE] flex items-center justify-between">
                      <span className="font-display text-[13px] font-semibold text-[#102A36]">
                        Operational Alerts ({alerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11.5px] text-[#647B86] hover:text-[#102A36]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#EBF1F1]">
                      {alerts.length === 0 ? (
                        <p className="p-4 text-[12.5px] text-[#647B86]">
                          No active threshold alerts for the current dataset.
                        </p>
                      ) : (
                        alerts.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              onSelectPage(a.targetPage);
                              setNotifOpen(false);
                            }}
                            className="w-full text-left p-3.5 hover:bg-[#F5F9F9] transition-colors"
                          >
                            <p
                              className={`text-[12.5px] font-semibold ${
                                a.level === 'critical'
                                  ? 'text-[#B91C1C]'
                                  : a.level === 'warning'
                                    ? 'text-[#B45309]'
                                    : 'text-[#164E56]'
                              }`}
                            >
                              {a.title}
                            </p>
                            <p className="text-[12px] text-[#5B727D] mt-0.5 leading-snug">
                              {a.detail}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User profile menu */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="inline-flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-md border border-[#DCE5E5] bg-white hover:border-[#248A78] text-[#102A36] transition-colors"
                  aria-label="User profile menu"
                  aria-expanded={profileOpen}
                >
                  <UserAvatar user={user} size="sm" />
                  <span className="hidden sm:flex flex-col items-start text-left min-w-0 leading-tight">
                    <span className="text-[12.5px] font-semibold text-[#102A36] max-w-[150px] truncate">
                      {user.fullName}
                    </span>
                    <span className="text-[11px] text-[#647B86] max-w-[150px] truncate">
                      {user.email}
                    </span>
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#647B86] shrink-0" />
                </button>

                {profileOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-72 max-w-[92vw] bg-white border border-[#DCE5E5] rounded-lg shadow-lg z-40 overflow-hidden"
                  >
                    <div className="px-4 py-3.5 border-b border-[#E6EEEE] bg-[#FAFDFD]">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={user} size="md" />
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-[#102A36] truncate">
                            {user.fullName}
                          </p>
                          <p className="text-[12px] text-[#5B727D] truncate">{user.email}</p>
                        </div>
                      </div>
                      <dl className="mt-3 pt-2.5 border-t border-[#E6EEEE] grid grid-cols-2 gap-2 text-[11.5px]">
                        <div>
                          <dt className="text-[#647B86]">Account Role</dt>
                          <dd className="font-semibold text-[#164E56] capitalize mt-0.5">
                            {user.role}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#647B86]">Session Source</dt>
                          <dd className="font-medium text-[#102A36] mt-0.5">
                            {user.authMode === 'supabase' ? 'Supabase Auth' : 'Demo Preview'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="p-1.5">
                      {isAdmin ? (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onSelectPage('settings');
                              setProfileOpen(false);
                            }}
                            className="w-full flex items-center gap-2 text-left px-3 py-2 text-[12.5px] text-[#435B66] hover:bg-[#F5F8F8] hover:text-[#102A36] rounded"
                          >
                            <Settings className="w-3.5 h-3.5" />
                            <span>Settings &amp; Thresholds</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onSelectPage('data_management');
                              setProfileOpen(false);
                            }}
                            className="w-full flex items-center gap-2 text-left px-3 py-2 text-[12.5px] text-[#435B66] hover:bg-[#F5F8F8] hover:text-[#102A36] rounded"
                          >
                            <Database className="w-3.5 h-3.5" />
                            <span>Database Connection</span>
                          </button>
                        </>
                      ) : (
                        <div className="px-3 py-2 text-[11.5px] text-[#647B86] flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Admin pages require the admin role.</span>
                        </div>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          onSignOut();
                        }}
                        className="w-full flex items-center gap-2 text-left px-3 py-2 text-[12.5px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded mt-1 border-t border-[#E6EEEE]"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Global Filter Ribbon */}
          {showFilterRibbon && showFilters && (
            <div className="px-4 sm:px-6 py-3 bg-[#FAFDFD] border-t border-[#E6EEEE] flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#5B727D] mb-1">From date</label>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => onChangeFilters({ ...filters, dateFrom: e.target.value })}
                  className="px-2.5 py-1.5 text-[12px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B727D] mb-1">To date</label>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => onChangeFilters({ ...filters, dateTo: e.target.value })}
                  className="px-2.5 py-1.5 text-[12px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B727D] mb-1">Pond</label>
                <select
                  value={filters.pondId}
                  onChange={(e) => onChangeFilters({ ...filters, pondId: e.target.value, batchId: 'all' })}
                  className="px-2.5 py-1.5 text-[12px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36]"
                >
                  <option value="all">All ponds</option>
                  {dataset.ponds.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B727D] mb-1">Batch</label>
                <select
                  value={filters.batchId}
                  onChange={(e) => onChangeFilters({ ...filters, batchId: e.target.value })}
                  className="px-2.5 py-1.5 text-[12px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36]"
                >
                  <option value="all">All batches</option>
                  {dataset.batches
                    .filter((b) => filters.pondId === 'all' || b.pondId === filters.pondId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchCode} ({b.status})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5B727D] mb-1">Species</label>
                <select
                  value={filters.species}
                  onChange={(e) => onChangeFilters({ ...filters, species: e.target.value })}
                  className="px-2.5 py-1.5 text-[12px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36]"
                >
                  <option value="all">All species</option>
                  {uniqueSpecies.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({
                    dateFrom: '',
                    dateTo: '',
                    pondId: 'all',
                    batchId: 'all',
                    species: 'all',
                    searchQuery: '',
                  })
                }
                className="px-3 py-1.5 text-[12px] font-medium text-[#164E56] hover:text-[#102A36] border border-[#DCE5E5] bg-white rounded-md"
              >
                Reset
              </button>
            </div>
          )}
        </header>

        {/* Explicit Data Provenance Banner */}
        {dataset.source === 'synthetic_demo' && (
          <div className="bg-[#FFFBEB] border-b border-[#F59E0B]/35 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#92400E]">
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {SYNTHETIC_DISCLAIMER}
            </span>
            <button
              type="button"
              onClick={() => onSelectPage('data_management')}
              className="font-semibold underline underline-offset-2 hover:text-[#78350F] whitespace-nowrap"
            >
              Connect live Supabase
            </button>
          </div>
        )}

        {/* Active Module Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
