import React, { useEffect, useMemo, useState } from 'react';
import type {
  AquaMetricsDataset,
  AuthSessionUser,
  GlobalFilters,
  PondRecord,
  SupabaseConfigStatus,
  SupabaseSchemaReport,
  WaterThresholds,
  WorkspacePage,
} from './types/aquametrics';
import {
  createSyntheticDemoDataset,
  DEFAULT_WATER_THRESHOLDS,
} from './data/syntheticWorkbook';
import {
  confirmSupabaseAuthCallback,
  fetchCurrentSupabaseProfile,
  fetchSupabaseConfigStatus,
  inspectSupabaseSchema,
  logoutFromSupabase,
  restoreSupabaseSession,
  verifyAdminAccess,
} from './services/api';
import { evaluateWaterReadingStatus, filterDataset } from './utils/analytics';
import { PublicLandingPage } from './components/PublicLandingPage';
import { AuthScreen } from './components/AuthScreen';
import { WorkspaceLayout, type WorkspaceAlert } from './components/WorkspaceLayout';
import { Panel } from './components/ui/Primitives';
import { Lock } from 'lucide-react';
import { OverviewPage } from './components/pages/OverviewPage';
import { FarmManagementPage } from './components/pages/FarmManagementPage';
import { ProductionAnalyticsPage } from './components/pages/ProductionAnalyticsPage';
import { FeedIntelligencePage } from './components/pages/FeedIntelligencePage';
import { GrowthAnalyticsPage } from './components/pages/GrowthAnalyticsPage';
import { WaterQualityPage } from './components/pages/WaterQualityPage';
import { MortalityAnalysisPage } from './components/pages/MortalityAnalysisPage';
import { HarvestSalesPage } from './components/pages/HarvestSalesPage';
import { FinancialAnalyticsPage } from './components/pages/FinancialAnalyticsPage';
import { PredictiveAnalyticsPage } from './components/pages/PredictiveAnalyticsPage';
import { ResearchCentrePage } from './components/pages/ResearchCentrePage';
import { DataManagementPage } from './components/pages/DataManagementPage';
import { SettingsPage } from './components/pages/SettingsPage';

type AppView = 'landing' | 'auth' | 'workspace';

const INITIAL_FILTERS: GlobalFilters = {
  dateFrom: '',
  dateTo: '',
  pondId: 'all',
  batchId: 'all',
  species: 'all',
  searchQuery: '',
};

const DEMO_EXPLORER_USER: AuthSessionUser = {
  id: 'preview-guest',
  email: 'Not signed in',
  fullName: 'Preview Mode',
  role: 'viewer',
  roleSource: 'demo',
  authMode: 'demo_explorer',
};

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [activePage, setActivePage] = useState<WorkspacePage>('overview');
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [dataset, setDataset] = useState<AquaMetricsDataset>(() => createSyntheticDemoDataset());
  const [filters, setFilters] = useState<GlobalFilters>(INITIAL_FILTERS);
  const [thresholds, setThresholds] = useState<WaterThresholds>(DEFAULT_WATER_THRESHOLDS[0]);

  const [configStatus, setConfigStatus] = useState<SupabaseConfigStatus | null>(null);
  const [schemaReport, setSchemaReport] = useState<SupabaseSchemaReport | null>(null);
  const [inspecting, setInspecting] = useState(false);

  const [restoringSession, setRestoringSession] = useState(true);
  const [checkingConfig, setCheckingConfig] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authError, setAuthError] = useState('');
  const [adminVerification, setAdminVerification] = useState<'idle' | 'checking' | 'authorized' | 'denied'>('idle');

  const refreshConfigStatus = async () => {
    setCheckingConfig(true);
    try {
      const cfg = await fetchSupabaseConfigStatus();
      setConfigStatus(cfg);
    } catch (err) {
      setConfigStatus({
        configured: false,
        hasUrl: false,
        hasAnonKey: false,
        urlHostPreview: null,
        checkedAt: new Date().toISOString(),
        checkFailed: true,
        checkError: err instanceof Error ? err.message : 'Unable to reach /api/config/status.',
      });
    } finally {
      setCheckingConfig(false);
    }
  };

  // Check server config, process any email confirmation redirect callback, and restore session on page refresh
  useEffect(() => {
    let active = true;

    const searchParams = new URLSearchParams(window.location.search);
    const hashStr = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashStr);

    const callbackError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    const tokenHash = searchParams.get('token_hash');
    const callbackType = searchParams.get('type') || hashParams.get('type') || undefined;
    const hashAccessToken = hashParams.get('access_token');
    const hashRefreshToken = hashParams.get('refresh_token') || undefined;
    const hasCallback = Boolean(callbackError || tokenHash || hashAccessToken);

    if (hasCallback) {
      // Remove sensitive tokens / error params from browser address bar immediately
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const sessionPromise = hasCallback
      ? callbackError
        ? Promise.reject(new Error(callbackError))
        : confirmSupabaseAuthCallback({
            tokenHash: tokenHash || undefined,
            type: callbackType,
            accessToken: hashAccessToken || undefined,
            refreshToken: hashRefreshToken,
          })
      : restoreSupabaseSession();

    Promise.allSettled([fetchSupabaseConfigStatus(), sessionPromise])
      .then(([cfgRes, sessRes]) => {
        if (!active) return;
        if (cfgRes.status === 'fulfilled') {
          setConfigStatus(cfgRes.value);
        } else {
          setConfigStatus({
            configured: false,
            hasUrl: false,
            hasAnonKey: false,
            urlHostPreview: null,
            checkedAt: new Date().toISOString(),
            checkFailed: true,
            checkError:
              cfgRes.reason instanceof Error
                ? cfgRes.reason.message
                : 'Unable to reach /api/config/status.',
          });
        }

        if (hasCallback) {
          if (sessRes.status === 'fulfilled' && sessRes.value.user) {
            setUser(sessRes.value.user);
            setView('workspace');
            setActivePage('overview');
            if (sessRes.value.user.role === 'admin') {
              void handleInspectSchema();
            }
          } else if (sessRes.status === 'fulfilled') {
            setAuthNotice(
              sessRes.value.message ?? 'Your email address has been confirmed. Please sign in.',
            );
            setView('auth');
          } else {
            setAuthError(
              sessRes.reason instanceof Error
                ? sessRes.reason.message
                : 'Email confirmation link could not be verified.',
            );
            setView('auth');
          }
          return;
        }

        if (sessRes.status === 'fulfilled' && sessRes.value.user) {
          setUser(sessRes.value.user);
          setView('workspace');
          setActivePage('overview');
          if (sessRes.value.user.role === 'admin') {
            void handleInspectSchema();
          }
        }
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Keep Supabase user profile synchronized on tab focus so multi-user/role changes reflect accurately
  useEffect(() => {
    if (!user || user.authMode !== 'supabase') return;
    const handleFocus = () => {
      fetchCurrentSupabaseProfile()
        .then((fresh) => {
          if (fresh) {
            setUser(fresh);
            if (fresh.role !== 'admin') setAdminVerification('denied');
          }
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [user?.id, user?.authMode]);

  // Verify admin role server-side via GET /api/admin/status whenever accessing admin-only pages
  useEffect(() => {
    const isAdminPage = activePage === 'data_management' || activePage === 'settings';
    if (!user || user.authMode !== 'supabase' || !isAdminPage) {
      if (!user || user.authMode !== 'supabase') {
        setAdminVerification('denied');
      }
      return;
    }

    let cancelled = false;
    setAdminVerification('checking');
    verifyAdminAccess()
      .then((res) => {
        if (cancelled) return;
        if (res.user) {
          setUser(res.user);
        }
        setAdminVerification(res.authorized ? 'authorized' : 'denied');
      })
      .catch(() => {
        if (!cancelled) setAdminVerification('denied');
      });

    return () => {
      cancelled = true;
    };
  }, [activePage, user?.id, user?.authMode]);

  const handleInspectSchema = async () => {
    setInspecting(true);
    try {
      const report = await inspectSupabaseSchema();
      setSchemaReport(report);
    } catch (err) {
      setSchemaReport({
        connected: false,
        message: err instanceof Error ? err.message : 'Unable to inspect Supabase schema.',
        tables: [],
        inspectedAt: new Date().toISOString(),
        errorCode: 'CLIENT_ERROR',
      });
    } finally {
      setInspecting(false);
    }
  };

  const handleExplorePlatform = () => {
    if (user) {
      setView('workspace');
      return;
    }
    // Enter directly with clearly marked preview workbook (never labeled as an authenticated identity)
    setUser(DEMO_EXPLORER_USER);
    setDataset(createSyntheticDemoDataset());
    setView('workspace');
    setActivePage('overview');
  };

  const handleOpenLogin = () => {
    if (!configStatus || configStatus.checkFailed) {
      void refreshConfigStatus();
    }
    setView('auth');
  };

  const handleAuthenticated = (authenticatedUser: AuthSessionUser) => {
    setUser(authenticatedUser);
    setView('workspace');
    setActivePage('overview');
    if (authenticatedUser.role === 'admin') {
      void handleInspectSchema();
    }
  };

  const handleEnterDemoExplorer = () => {
    setUser(DEMO_EXPLORER_USER);
    setDataset(createSyntheticDemoDataset());
    setView('workspace');
    setActivePage('overview');
  };

  const handleSignOut = async () => {
    if (user?.authMode === 'supabase') {
      await logoutFromSupabase();
    }
    setUser(null);
    setAdminVerification('idle');
    setSchemaReport(null);
    setFilters(INITIAL_FILTERS);
    setView('landing');
  };

  const handleAddPond = (newPond: PondRecord) => {
    setDataset((prev) => ({
      ...prev,
      ponds: [...prev.ponds, newPond],
      lastUpdated: new Date().toISOString(),
    }));
  };

  // Filtered dataset incorporating date, pond, batch, species, and global search
  const filteredDataset = useMemo(() => {
    const base = filterDataset(dataset, filters);
    const q = filters.searchQuery.trim().toLowerCase();
    if (!q) return base;

    const matchingPondIds = new Set(
      base.ponds
        .filter(
          (p) =>
            p.code.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            p.species.toLowerCase().includes(q),
        )
        .map((p) => p.id),
    );
    const matchingBatchIds = new Set(
      base.batches
        .filter(
          (b) =>
            b.batchCode.toLowerCase().includes(q) ||
            b.species.toLowerCase().includes(q) ||
            matchingPondIds.has(b.pondId),
        )
        .map((b) => b.id),
    );

    if (matchingPondIds.size === 0 && matchingBatchIds.size === 0) {
      return base;
    }

    return {
      ...base,
      ponds: base.ponds.filter((p) => matchingPondIds.has(p.id) || base.batches.some((b) => matchingBatchIds.has(b.id) && b.pondId === p.id)),
      batches: base.batches.filter((b) => matchingBatchIds.has(b.id)),
      feedLogs: base.feedLogs.filter((f) => matchingBatchIds.has(f.batchId) || matchingPondIds.has(f.pondId)),
      growthSamples: base.growthSamples.filter((g) => matchingBatchIds.has(g.batchId) || matchingPondIds.has(g.pondId)),
      waterQuality: base.waterQuality.filter((w) => matchingPondIds.has(w.pondId)),
      mortalityLogs: base.mortalityLogs.filter((m) => matchingBatchIds.has(m.batchId) || matchingPondIds.has(m.pondId)),
      harvestSales: base.harvestSales.filter((h) => matchingBatchIds.has(h.batchId) || matchingPondIds.has(h.pondId)),
    };
  }, [dataset, filters]);

  // Derived operational alerts
  const alerts: WorkspaceAlert[] = useMemo(() => {
    const list: WorkspaceAlert[] = [];
    if (!configStatus?.configured) {
      list.push({
        id: 'alert-supabase-env',
        title: 'Supabase credentials pending',
        detail: 'Add SUPABASE_URL and SUPABASE_ANON_KEY in AI Studio Secrets to connect your live database.',
        level: 'info',
        targetPage: 'data_management',
      });
    }

    const flaggedWater = filteredDataset.waterQuality
      .map((r) => ({ r, ev: evaluateWaterReadingStatus(r, thresholds) }))
      .filter((x) => x.ev.level !== 'nominal')
      .sort((a, b) => b.r.date.localeCompare(a.r.date));

    flaggedWater.slice(0, 5).forEach(({ r, ev }) => {
      const p = dataset.ponds.find((x) => x.id === r.pondId);
      list.push({
        id: `wq-alert-${r.id}`,
        title: `${p?.code ?? r.pondId}: ${ev.level === 'critical' ? 'Critical' : 'Warning'} water reading`,
        detail: `${r.date} — ${ev.flags.join('; ')}`,
        level: ev.level === 'critical' ? 'critical' : 'warning',
        targetPage: 'water_quality',
      });
    });

    return list;
  }, [configStatus, filteredDataset.waterQuality, thresholds, dataset.ponds]);

  if (restoringSession) {
    return (
      <div className="min-h-screen bg-[#F5F8F8] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-[15px] font-semibold text-[#102A36]">AquaMetrics</p>
          <p className="text-[13px] text-[#5B727D]">Checking active session...</p>
        </div>
      </div>
    );
  }

  if (view === 'landing') {
    return (
      <PublicLandingPage
        onExplorePlatform={handleExplorePlatform}
        onOpenLogin={handleOpenLogin}
        supabaseConfigured={Boolean(configStatus?.configured)}
      />
    );
  }

  if (view === 'auth' || !user) {
    return (
      <AuthScreen
        supabaseConfigured={Boolean(configStatus?.configured)}
        configStatus={configStatus}
        checkingConfig={checkingConfig}
        onRetryConfigCheck={() => void refreshConfigStatus()}
        initialNotice={authNotice}
        initialError={authError}
        onAuthenticated={(u) => {
          setAuthNotice('');
          setAuthError('');
          handleAuthenticated(u);
        }}
        onEnterDemoExplorer={handleEnterDemoExplorer}
        onBackHome={() => setView('landing')}
      />
    );
  }

  const isAdmin = user.role === 'admin';

  const renderAdminRestrictedPanel = (pageTitle: string) => (
    <Panel>
      <div className="py-12 px-6 max-w-lg mx-auto text-center">
        <div className="w-11 h-11 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center justify-center mx-auto mb-3.5">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="font-display text-[18px] font-semibold text-[#102A36]">
          Administrator Access Required
        </h2>
        <p className="text-[13.5px] text-[#516873] mt-2 leading-relaxed">
          <strong>{pageTitle}</strong> is restricted to accounts with the{' '}
          <code className="font-mono text-[12px]">admin</code> role. You are currently signed in as{' '}
          <strong>{user.fullName}</strong> ({user.email}) with role{' '}
          <strong className="capitalize">{user.role}</strong>.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setActivePage('overview')}
            className="px-4 py-2 text-[13px] font-medium text-[#102A36] bg-white border border-[#DCE5E5] hover:border-[#164E56] rounded-md"
          >
            Return to Overview
          </button>
          <button
            type="button"
            onClick={handleOpenLogin}
            className="px-4 py-2 text-[13px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md"
          >
            Sign in with another account
          </button>
        </div>
      </div>
    </Panel>
  );

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return (
          <OverviewPage
            dataset={filteredDataset}
            user={user}
            thresholds={thresholds}
            alerts={alerts}
            onNavigate={setActivePage}
          />
        );
      case 'farms':
        return (
          <FarmManagementPage
            dataset={filteredDataset}
            canEdit={isAdmin || user.role === 'manager'}
            onAddPond={handleAddPond}
          />
        );
      case 'production':
        return <ProductionAnalyticsPage dataset={filteredDataset} />;
      case 'feed':
        return <FeedIntelligencePage dataset={filteredDataset} />;
      case 'growth':
        return <GrowthAnalyticsPage dataset={filteredDataset} />;
      case 'water_quality':
        return (
          <WaterQualityPage
            dataset={filteredDataset}
            thresholds={thresholds}
            onNavigateSettings={setActivePage}
          />
        );
      case 'mortality':
        return <MortalityAnalysisPage dataset={filteredDataset} />;
      case 'harvest_sales':
        return <HarvestSalesPage dataset={filteredDataset} />;
      case 'financial':
        return <FinancialAnalyticsPage dataset={filteredDataset} />;
      case 'predictive':
        return (
          <PredictiveAnalyticsPage
            dataset={filteredDataset}
            user={user}
            onOpenLogin={handleOpenLogin}
          />
        );
      case 'research':
        return <ResearchCentrePage dataset={filteredDataset} thresholds={thresholds} />;
      case 'data_management':
        if (user.authMode === 'supabase' && adminVerification === 'checking') {
          return (
            <Panel>
              <div className="py-12 px-6 text-center text-[13.5px] text-[#516873]">
                Verifying administrator permissions with the server...
              </div>
            </Panel>
          );
        }
        return isAdmin && adminVerification === 'authorized' ? (
          <DataManagementPage
            dataset={dataset}
            configStatus={configStatus}
            schemaReport={schemaReport}
            inspecting={inspecting}
            onInspectSchema={handleInspectSchema}
            onSwitchToDemo={() => setDataset(createSyntheticDemoDataset())}
          />
        ) : (
          renderAdminRestrictedPanel('Data Management')
        );
      case 'settings':
        if (user.authMode === 'supabase' && adminVerification === 'checking') {
          return (
            <Panel>
              <div className="py-12 px-6 text-center text-[13.5px] text-[#516873]">
                Verifying administrator permissions with the server...
              </div>
            </Panel>
          );
        }
        return isAdmin && adminVerification === 'authorized' ? (
          <SettingsPage
            user={user}
            thresholds={thresholds}
            onSaveThresholds={setThresholds}
            supabaseConfigured={Boolean(configStatus?.configured)}
          />
        ) : (
          renderAdminRestrictedPanel('Settings')
        );
      default:
        return (
          <OverviewPage
            dataset={filteredDataset}
            user={user}
            thresholds={thresholds}
            alerts={alerts}
            onNavigate={setActivePage}
          />
        );
    }
  };

  return (
    <WorkspaceLayout
      activePage={activePage}
      onSelectPage={setActivePage}
      user={user}
      dataset={dataset}
      filters={filters}
      onChangeFilters={setFilters}
      alerts={alerts}
      onSignOut={handleSignOut}
      onGoHome={() => setView('landing')}
    >
      {renderPage()}
    </WorkspaceLayout>
  );
}
