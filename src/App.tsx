import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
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
import { DEFAULT_WATER_THRESHOLDS } from './data/constants';
import {
  confirmSupabaseAuthCallback,
  fetchAuthStatus,
  fetchCurrentSupabaseProfile,
  inspectSupabaseSchema,
  logoutFromSupabase,
  restoreSupabaseSession,
  verifyAdminAccess,
} from './services/api';
import { evaluateWaterReadingStatus, filterDataset } from './utils/analytics';
import { PublicLandingPage } from './components/PublicLandingPage';
import { Panel } from './components/ui/Primitives';
import { Lock } from 'lucide-react';
import type { WorkspaceAlert } from './components/WorkspaceLayout';

// Route- and module-level lazy loading keeps the initial landing bundle lean
const AuthScreen = lazy(() =>
  import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen })),
);
const WorkspaceLayout = lazy(() =>
  import('./components/WorkspaceLayout').then((m) => ({ default: m.WorkspaceLayout })),
);
const OverviewPage = lazy(() =>
  import('./components/pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const FarmManagementPage = lazy(() =>
  import('./components/pages/FarmManagementPage').then((m) => ({ default: m.FarmManagementPage })),
);
const ProductionAnalyticsPage = lazy(() =>
  import('./components/pages/ProductionAnalyticsPage').then((m) => ({
    default: m.ProductionAnalyticsPage,
  })),
);
const FeedIntelligencePage = lazy(() =>
  import('./components/pages/FeedIntelligencePage').then((m) => ({
    default: m.FeedIntelligencePage,
  })),
);
const GrowthAnalyticsPage = lazy(() =>
  import('./components/pages/GrowthAnalyticsPage').then((m) => ({
    default: m.GrowthAnalyticsPage,
  })),
);
const WaterQualityPage = lazy(() =>
  import('./components/pages/WaterQualityPage').then((m) => ({ default: m.WaterQualityPage })),
);
const MortalityAnalysisPage = lazy(() =>
  import('./components/pages/MortalityAnalysisPage').then((m) => ({
    default: m.MortalityAnalysisPage,
  })),
);
const HarvestSalesPage = lazy(() =>
  import('./components/pages/HarvestSalesPage').then((m) => ({ default: m.HarvestSalesPage })),
);
const FinancialAnalyticsPage = lazy(() =>
  import('./components/pages/FinancialAnalyticsPage').then((m) => ({
    default: m.FinancialAnalyticsPage,
  })),
);
const PredictiveAnalyticsPage = lazy(() =>
  import('./components/pages/PredictiveAnalyticsPage').then((m) => ({
    default: m.PredictiveAnalyticsPage,
  })),
);
const ResearchCentrePage = lazy(() =>
  import('./components/pages/ResearchCentrePage').then((m) => ({ default: m.ResearchCentrePage })),
);
const DataManagementPage = lazy(() =>
  import('./components/pages/DataManagementPage').then((m) => ({ default: m.DataManagementPage })),
);
const SettingsPage = lazy(() =>
  import('./components/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

type AppView = 'landing' | 'auth' | 'workspace';

const INITIAL_FILTERS: GlobalFilters = {
  dateFrom: '',
  dateTo: '',
  pondId: 'all',
  batchId: 'all',
  species: 'all',
  searchQuery: '',
};

const EMPTY_DATASET: AquaMetricsDataset = {
  source: 'unconnected',
  sourceLabel: 'Loading dataset...',
  lastUpdated: null,
  farms: [],
  ponds: [],
  batches: [],
  feedLogs: [],
  growthSamples: [],
  waterQuality: [],
  mortalityLogs: [],
  harvestSales: [],
  expenses: [],
};

const DEMO_EXPLORER_USER: AuthSessionUser = {
  id: 'preview-guest',
  email: 'Not signed in',
  fullName: 'Preview Mode',
  role: 'viewer',
  roleSource: 'demo',
  authMode: 'demo_explorer',
};

function ModuleLoadingFallback({ label = 'Loading module...' }: { label?: string }) {
  return (
    <div className="bg-white border border-[#DCE5E5] rounded-lg py-12 px-6 text-center">
      <p className="font-display text-[14px] font-semibold text-[#102A36]">AquaMetrics</p>
      <p className="text-[12.5px] text-[#5B727D] mt-1">{label}</p>
    </div>
  );
}

function FullPageLoadingFallback({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="min-h-screen bg-[#F5F8F8] flex items-center justify-center p-6">
      <div className="text-center space-y-1.5">
        <p className="font-display text-[15px] font-semibold text-[#102A36]">AquaMetrics</p>
        <p className="text-[13px] text-[#5B727D]">{label}</p>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [activePage, setActivePage] = useState<WorkspacePage>('overview');
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [dataset, setDataset] = useState<AquaMetricsDataset>(EMPTY_DATASET);
  const [filters, setFilters] = useState<GlobalFilters>(INITIAL_FILTERS);
  const [thresholds, setThresholds] = useState<WaterThresholds>(DEFAULT_WATER_THRESHOLDS[0]);

  const [configStatus, setConfigStatus] = useState<SupabaseConfigStatus | null>(null);
  const [schemaReport, setSchemaReport] = useState<SupabaseSchemaReport | null>(null);
  const [inspecting, setInspecting] = useState(false);

  // Only block rendering when actively completing an email-confirmation callback URL
  const [processingCallback, setProcessingCallback] = useState(false);
  const [checkingConfig, setCheckingConfig] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authError, setAuthError] = useState('');
  const [adminVerification, setAdminVerification] = useState<'idle' | 'checking' | 'authorized' | 'denied'>('idle');

  const loadDemoDatasetIfNeeded = useCallback(async (force = false) => {
    setDataset((prev) => {
      if (!force && prev.source !== 'unconnected') return prev;
      return prev;
    });
    const mod = await import('./data/syntheticWorkbook');
    setDataset((prev) => {
      if (!force && prev.source !== 'unconnected') return prev;
      return mod.createSyntheticDemoDataset();
    });
  }, []);

  const refreshConfigStatus = useCallback(async (force = false) => {
    setCheckingConfig(true);
    try {
      const status = await fetchAuthStatus({ force });
      setConfigStatus(status);
    } catch (err) {
      setConfigStatus({
        configured: false,
        hasUrl: false,
        hasAnonKey: false,
        urlHostPreview: null,
        checkedAt: new Date().toISOString(),
        checkFailed: true,
        checkError: err instanceof Error ? err.message : 'Unable to reach /api/auth/status.',
      });
    } finally {
      setCheckingConfig(false);
    }
  }, []);

  const handleInspectSchema = useCallback(async () => {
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
  }, []);

  // Non-blocking session restore on mount; landing page renders immediately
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
      setProcessingCallback(true);
      window.history.replaceState({}, document.title, window.location.pathname);

      const confirmPromise = callbackError
        ? Promise.reject(new Error(callbackError))
        : confirmSupabaseAuthCallback({
            tokenHash: tokenHash || undefined,
            type: callbackType,
            accessToken: hashAccessToken || undefined,
            refreshToken: hashRefreshToken,
          });

      Promise.allSettled([fetchAuthStatus(), confirmPromise])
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
                  : 'Unable to reach /api/auth/status.',
            });
          }

          if (sessRes.status === 'fulfilled' && sessRes.value.user) {
            setUser(sessRes.value.user);
            setView('workspace');
            setActivePage('overview');
            void loadDemoDatasetIfNeeded();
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
        })
        .finally(() => {
          if (active) setProcessingCallback(false);
        });

      return () => {
        active = false;
      };
    }

    // Silent background session check — never blocks initial landing page render
    restoreSupabaseSession()
      .then((sess) => {
        if (!active || !sess.user) return;
        setUser(sess.user);
        setView('workspace');
        setActivePage('overview');
        void loadDemoDatasetIfNeeded();
        if (sess.user.role === 'admin') {
          void handleInspectSchema();
        }
      })
      .catch(() => {
        // Stay on landing page silently when no session cookie exists
      });

    return () => {
      active = false;
    };
  }, [handleInspectSchema, loadDemoDatasetIfNeeded]);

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

  const handleExplorePlatform = () => {
    if (user) {
      setView('workspace');
      return;
    }
    setUser(DEMO_EXPLORER_USER);
    setView('workspace');
    setActivePage('overview');
    void loadDemoDatasetIfNeeded(true);
  };

  const handleOpenLogin = () => {
    setView('auth');
    if (!configStatus || configStatus.checkFailed) {
      void refreshConfigStatus();
    }
  };

  const handleAuthenticated = (authenticatedUser: AuthSessionUser) => {
    setUser(authenticatedUser);
    setAuthNotice('');
    setAuthError('');
    setView('workspace');
    setActivePage('overview');
    void loadDemoDatasetIfNeeded();
    if (authenticatedUser.role === 'admin') {
      void handleInspectSchema();
    }
  };

  const handleEnterDemoExplorer = () => {
    setUser(DEMO_EXPLORER_USER);
    setView('workspace');
    setActivePage('overview');
    void loadDemoDatasetIfNeeded(true);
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
      ponds: base.ponds.filter(
        (p) =>
          matchingPondIds.has(p.id) ||
          base.batches.some((b) => matchingBatchIds.has(b.id) && b.pondId === p.id),
      ),
      batches: base.batches.filter((b) => matchingBatchIds.has(b.id)),
      feedLogs: base.feedLogs.filter(
        (f) => matchingBatchIds.has(f.batchId) || matchingPondIds.has(f.pondId),
      ),
      growthSamples: base.growthSamples.filter(
        (g) => matchingBatchIds.has(g.batchId) || matchingPondIds.has(g.pondId),
      ),
      waterQuality: base.waterQuality.filter((w) => matchingPondIds.has(w.pondId)),
      mortalityLogs: base.mortalityLogs.filter(
        (m) => matchingBatchIds.has(m.batchId) || matchingPondIds.has(m.pondId),
      ),
      harvestSales: base.harvestSales.filter(
        (h) => matchingBatchIds.has(h.batchId) || matchingPondIds.has(h.pondId),
      ),
    };
  }, [dataset, filters]);

  // Derived operational alerts
  const alerts: WorkspaceAlert[] = useMemo(() => {
    const list: WorkspaceAlert[] = [];
    if (configStatus && !configStatus.checkFailed && !configStatus.configured) {
      list.push({
        id: 'alert-supabase-env',
        title: 'Supabase credentials pending',
        detail:
          'Add SUPABASE_URL and SUPABASE_ANON_KEY in your server environment variables to connect your live database.',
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

  if (processingCallback) {
    return <FullPageLoadingFallback label="Verifying confirmation link..." />;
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
      <Suspense fallback={<FullPageLoadingFallback label="Loading sign-in..." />}>
        <AuthScreen
          supabaseConfigured={Boolean(configStatus?.configured)}
          configStatus={configStatus}
          checkingConfig={checkingConfig}
          onRetryConfigCheck={() => void refreshConfigStatus(true)}
          initialNotice={authNotice}
          initialError={authError}
          onAuthenticated={handleAuthenticated}
          onEnterDemoExplorer={handleEnterDemoExplorer}
          onBackHome={() => setView('landing')}
        />
      </Suspense>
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
          return <ModuleLoadingFallback label="Verifying administrator permissions..." />;
        }
        return isAdmin && adminVerification === 'authorized' ? (
          <DataManagementPage
            dataset={dataset}
            configStatus={configStatus}
            schemaReport={schemaReport}
            inspecting={inspecting}
            onInspectSchema={handleInspectSchema}
            onSwitchToDemo={() => void loadDemoDatasetIfNeeded(true)}
          />
        ) : (
          renderAdminRestrictedPanel('Data Management')
        );
      case 'settings':
        if (user.authMode === 'supabase' && adminVerification === 'checking') {
          return <ModuleLoadingFallback label="Verifying administrator permissions..." />;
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
    <Suspense fallback={<FullPageLoadingFallback label="Loading dashboard shell..." />}>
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
        <Suspense fallback={<ModuleLoadingFallback />}>{renderPage()}</Suspense>
      </WorkspaceLayout>
    </Suspense>
  );
}
