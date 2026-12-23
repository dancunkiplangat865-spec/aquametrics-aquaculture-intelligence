import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  FlaskConical,
  Info,
  RefreshCw,
  ServerCrash,
  CheckCircle2,
  Database,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AquaMetricsDataset,
  AuthSessionUser,
  PredictiveEndpointCheckResult,
  PredictiveModelSpec,
  PredictiveReadinessReport,
  PredictiveStatus,
} from '../../types/aquametrics';
import { checkPredictiveEndpoint, fetchPredictiveReadiness } from '../../services/api';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

const MODEL_SPECS: Omit<PredictiveModelSpec, 'status'>[] = [
  {
    id: 'feed-demand',
    name: 'Feed Demand Forecasting',
    category: 'Feed',
    taskType: 'regression',
    description:
      'Projects weekly and monthly pelleted feed tonnage required per pond based on standing biomass, feeding rate curves, temperature, and recent FCR.',
    primaryTable: 'feeding_records',
    requiredTables: ['feeding_records', 'water_quality', 'ponds'],
    requiredInputs: [
      'feeding_records (date, quantity_kg, feed_type)',
      'water_quality (temperature_c)',
      'growth_samples (missing — avg_weight_g)',
    ],
    targetEndpoint: 'POST /api/predictive/feed-demand',
    minimumRecordsNote:
      'Requires verified multi-cycle feeding records from Supabase before training. Growth sampling data is recommended for biomass scaling.',
    minimumRequiredRecords: 60,
    expectedOutputUnit: 'kg feed / 7–30 days',
    pythonRuntimeNotes:
      'Designed for FastAPI / scikit-learn or XGBoost regressor connected via PREDICTIVE_ML_API_URL.',
    expectedMetricKeys: ['MAE', 'RMSE', 'MAPE', 'R²'],
  },
  {
    id: 'harvest-biomass',
    name: 'Harvest Biomass Forecasting',
    category: 'Harvest',
    taskType: 'regression',
    description:
      'Estimates expected harvestable biomass and market-weight readiness dates for active stocking batches using non-linear growth curves.',
    primaryTable: 'harvest_records',
    requiredTables: ['harvest_records', 'mortality_records', 'growth_samples', 'batches'],
    requiredInputs: [
      'harvest_records (date, biomass_kg)',
      'mortality_records (count)',
      'growth_samples (missing — avg_weight_g)',
      'batches (missing — stocking_date, initial_count)',
    ],
    targetEndpoint: 'POST /api/predictive/harvest-biomass',
    minimumRecordsNote:
      'Needs completed harvest cycles plus growth sampling and stocking batch records for out-of-sample biomass validation.',
    minimumRequiredRecords: 50,
    expectedOutputUnit: 'kg estimated live biomass',
    pythonRuntimeNotes:
      'Suitable for Gompertz / von Bertalanffy growth fitting service in Python.',
    expectedMetricKeys: ['MAE', 'RMSE', 'MAPE', 'R²'],
  },
  {
    id: 'mortality-risk',
    name: 'Mortality Risk Estimation',
    category: 'Mortality',
    taskType: 'classification',
    description:
      'Identifies elevated loss risk windows using lagged dissolved oxygen, ammonia spikes, temperature excursions, and historical loss events.',
    primaryTable: 'mortality_records',
    requiredTables: ['mortality_records', 'water_quality', 'ponds'],
    requiredInputs: [
      'mortality_records (date, count)',
      'water_quality (do, ph, ammonia, temp)',
      'ponds (area / capacity)',
    ],
    targetEndpoint: 'POST /api/predictive/mortality-risk',
    minimumRecordsNote:
      'No classifier trained. Synthetic demonstration records are strictly excluded from training readiness and accuracy claims.',
    minimumRequiredRecords: 90,
    expectedOutputUnit: 'probability band (pending calibration)',
    pythonRuntimeNotes:
      'Calibrated gradient boosting or survival model deployed externally behind authenticated server API.',
    expectedMetricKeys: ['Precision', 'Recall', 'F1-Score', 'ROC-AUC', 'Brier Score'],
  },
  {
    id: 'production-trend',
    name: 'Production Trend Forecasting',
    category: 'Production',
    taskType: 'regression',
    description:
      'Multi-quarter harvest volume planning across ponds and species accounting for seasonal water temperature and sales demand shifts.',
    primaryTable: 'harvest_records',
    requiredTables: ['harvest_records', 'sales_records', 'ponds'],
    requiredInputs: [
      'harvest_records (date, biomass_kg)',
      'sales_records (revenue / volume)',
      'ponds (area_sqm)',
    ],
    targetEndpoint: 'POST /api/predictive/production-trend',
    minimumRecordsNote:
      'Requires verified multi-quarter harvest history (target ≥36 harvest events across seasons) for seasonal decomposition.',
    minimumRequiredRecords: 36,
    expectedOutputUnit: 'kg / quarter',
    pythonRuntimeNotes:
      'Supports Prophet, SARIMAX, or statsmodels forecasting microservice.',
    expectedMetricKeys: ['MAE', 'RMSE', 'MAPE', 'R²'],
  },
  {
    id: 'water-quality-risk',
    name: 'Water-Quality Risk Monitoring',
    category: 'Water Quality',
    taskType: 'classification',
    description:
      'Short-horizon anomaly detection and early warning for dissolved oxygen sag and un-ionized ammonia accumulation.',
    primaryTable: 'water_quality',
    requiredTables: ['water_quality', 'ponds'],
    requiredInputs: ['water_quality (timestamp, do, ph, temp, ammonia)', 'ponds (id)'],
    targetEndpoint: 'POST /api/predictive/water-quality-risk',
    minimumRecordsNote:
      'Best paired with frequent or sub-daily sensor logging rather than sparse manual readings.',
    minimumRequiredRecords: 200,
    expectedOutputUnit: 'anomaly flag & horizon alert',
    pythonRuntimeNotes:
      'Ready for LSTM or Isolation Forest endpoint integration via server-side proxy.',
    expectedMetricKeys: ['Precision', 'Recall', 'F1-Score', 'ROC-AUC', 'Brier Score'],
  },
];

const READINESS_TABLE_ORDER = [
  'ponds',
  'water_quality',
  'feeding_records',
  'mortality_records',
  'harvest_records',
  'sales_records',
  'expense_records',
  'growth_samples',
  'batches',
];

function statusTone(status: PredictiveStatus): 'nominal' | 'warning' | 'critical' | 'neutral' {
  switch (status) {
    case 'Model Connected and Validated':
      return 'nominal';
    case 'Ready for Training':
      return 'warning';
    case 'Insufficient Historical Data':
      return 'neutral';
    case 'Model Not Connected':
    default:
      return 'neutral';
  }
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not checked yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function PredictiveAnalyticsPage({
  dataset,
  user,
  onOpenLogin,
}: {
  dataset: AquaMetricsDataset;
  user?: AuthSessionUser | null;
  onOpenLogin?: () => void;
}) {
  const [readiness, setReadiness] = useState<PredictiveReadinessReport | null>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(true);
  const [readinessError, setReadinessError] = useState<string | null>(null);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, PredictiveEndpointCheckResult>>({});

  const [demoMode, setDemoMode] = useState(false);
  const [demoExperiment, setDemoExperiment] = useState<PredictiveModelSpec['id']>('feed-demand');

  const loadReadiness = useCallback(async () => {
    setLoadingReadiness(true);
    setReadinessError(null);
    try {
      const report = await fetchPredictiveReadiness();
      setReadiness(report);
    } catch (err) {
      setReadinessError(
        err instanceof Error ? err.message : 'Unable to query Supabase training readiness.',
      );
      setReadiness(null);
    } finally {
      setLoadingReadiness(false);
    }
  }, []);

  useEffect(() => {
    void loadReadiness();
  }, [loadReadiness, user?.id, user?.authMode]);

  const syntheticCountsByTable = useMemo<Record<string, number>>(() => {
    if (dataset.source === 'supabase') return {} as Record<string, number>;
    return {
      ponds: dataset.ponds.length,
      water_quality: dataset.waterQuality.length,
      feeding_records: dataset.feedLogs.length,
      mortality_records: dataset.mortalityLogs.length,
      harvest_records: dataset.harvestSales.length,
      sales_records: dataset.harvestSales.length,
      expense_records: dataset.expenses.length,
      growth_samples: dataset.growthSamples.length,
      batches: dataset.batches.length,
    };
  }, [dataset]);

  const models = useMemo(() => {
    return MODEL_SPECS.map((spec) => {
      const endpointRes = testResults[spec.id];
      const primary = readiness?.tables[spec.primaryTable];
      const missingRequired = spec.requiredTables.filter(
        (t) => readiness?.tables[t]?.exists === false,
      );
      const deniedRequired = spec.requiredTables.filter(
        (t) =>
          readiness?.tables[t]?.errorCode === '42501' ||
          readiness?.tables[t]?.errorCode === 'PGRST301',
      );

      let status: PredictiveStatus = 'Model Not Connected';
      if (endpointRes?.validated) {
        status = 'Model Connected and Validated';
      } else if (primary?.accessible && primary.recordCount !== null) {
        if (primary.recordCount >= spec.minimumRequiredRecords && missingRequired.length === 0) {
          status = 'Ready for Training';
        } else {
          status = 'Insufficient Historical Data';
        }
      } else {
        status = 'Model Not Connected';
      }

      const syntheticCount = syntheticCountsByTable[spec.primaryTable] ?? 0;

      return {
        ...spec,
        status,
        primaryTableStatus: primary ?? null,
        missingRequired,
        deniedRequired,
        verifiedRecordCount: primary?.accessible ? primary.recordCount : null,
        syntheticExcludedCount: syntheticCount,
      };
    });
  }, [readiness, testResults, syntheticCountsByTable]);

  const handleTestEndpoint = async (id: PredictiveModelSpec['id']) => {
    setTestingId(id);
    try {
      const res = await checkPredictiveEndpoint(id);
      setTestResults((prev) => ({ ...prev, [id]: res }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: {
          modelId: id,
          status: 'Model Not Connected',
          configured: false,
          validated: false,
          httpStatus: 0,
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
          message: err instanceof Error ? err.message : 'Unable to reach predictive server route.',
          prediction: null,
          evaluation: null,
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  // Synthetic-only Research Demonstration charts (computed ONLY when user enables demoMode)
  const demoChartData = useMemo(() => {
    if (!demoMode) return { series: [], summary: '', yLabel: '', kind: 'line' as const };

    if (demoExperiment === 'feed-demand') {
      const byDate = new Map<string, number>();
      dataset.feedLogs.forEach((f) => {
        byDate.set(f.date, (byDate.get(f.date) ?? 0) + f.quantityKg);
      });
      const historical = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, kg]) => ({ label: date.slice(5), value: Math.round(kg * 10) / 10 }));
      const mean = historical.length
        ? historical.reduce((s, x) => s + x.value, 0) / historical.length
        : 0;
      const projection = [1, 2, 3, 4].map((step) => ({
        label: `+${step}d (est)`,
        value: Math.round(mean * (1 + step * 0.015) * 10) / 10,
      }));
      return {
        series: [...historical.slice(-6), ...projection],
        summary: `Simple baseline using the last ${historical.length} synthetic feeding days (mean ${mean.toFixed(1)} kg/day) with an illustrative +1.5%/day growth drift.`,
        yLabel: 'kg feed',
        kind: 'line' as const,
      };
    }

    if (demoExperiment === 'harvest-biomass') {
      const byDate = new Map<string, number[]>();
      dataset.growthSamples.forEach((g) => {
        const list = byDate.get(g.date) ?? [];
        list.push(g.avgWeightG);
        byDate.set(g.date, list);
      });
      const series = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-10)
        .map(([date, vals]) => ({
          label: date.slice(5),
          value: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
        }));
      return {
        series,
        summary: 'Mean sampled fish weight progression from synthetic workbook records (not a fitted Gompertz/von Bertalanffy model).',
        yLabel: 'avg weight (g)',
        kind: 'line' as const,
      };
    }

    if (demoExperiment === 'mortality-risk') {
      const byCause = new Map<string, number>();
      dataset.mortalityLogs.forEach((m) => {
        byCause.set(m.suspectedCause, (byCause.get(m.suspectedCause) ?? 0) + m.count);
      });
      const series = Array.from(byCause.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([cause, count]) => ({ label: cause.slice(0, 14), value: count }));
      return {
        series,
        summary: 'Raw mortality counts grouped by suspected cause inside the synthetic workbook. No risk probability is estimated.',
        yLabel: 'fish count',
        kind: 'bar' as const,
      };
    }

    if (demoExperiment === 'production-trend') {
      const byMonth = new Map<string, number>();
      dataset.harvestSales.forEach((h) => {
        const month = h.date.slice(0, 7);
        byMonth.set(month, (byMonth.get(month) ?? 0) + h.biomassKg);
      });
      const series = Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, kg]) => ({ label: month, value: Math.round(kg) }));
      return {
        series,
        summary: 'Monthly harvested biomass totals from synthetic records only (no seasonal decomposition or SARIMAX fit).',
        yLabel: 'biomass (kg)',
        kind: 'bar' as const,
      };
    }

    // water-quality-risk
    const series = dataset.waterQuality
      .filter((w) => w.dissolvedOxygenMgL !== null)
      .slice(-14)
      .map((w) => ({
        label: w.date.slice(5),
        value: Number(w.dissolvedOxygenMgL?.toFixed(2)),
      }));
    return {
      series,
      summary: 'Recent dissolved oxygen observations from the synthetic demonstration workbook only (no anomaly model connected).',
      yLabel: 'DO (mg/L)',
      kind: 'line' as const,
    };
  }, [demoMode, demoExperiment, dataset]);

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Predictive Analytics & ML Integration"
        description="Live Supabase training-readiness tracker and server-verified ML endpoint hub. Synthetic demonstration records are never counted toward model readiness or evaluation metrics."
        actions={
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[#5B727D] font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              Last updated: {formatTimestamp(readiness?.checkedAt)}
            </span>
            <button
              type="button"
              disabled={loadingReadiness}
              onClick={() => void loadReadiness()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-[#164E56] bg-white border border-[#DCE5E5] hover:border-[#248A78] rounded-md disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReadiness ? 'animate-spin' : ''}`} />
              Refresh Readiness
            </button>
          </div>
        }
      />

      {/* Four-state status legend & data separation notice */}
      <div className="bg-white border border-[#DCE5E5] rounded-lg p-5 space-y-4">
        <div className="flex items-start gap-3 text-[13px] text-[#435B66]">
          <Info className="w-4 h-4 text-[#164E56] mt-0.5 shrink-0" />
          <div className="leading-relaxed">
            <strong className="text-[#102A36]">Verified Data Integrity Rule: </strong>
            Training readiness counts come exclusively from live read-only Supabase queries (
            <span className="font-mono text-[12px]">COUNT(*)</span>). Synthetic workbook records are
            displayed separately and <strong>excluded from readiness</strong>. No API keys or ML
            service secrets are exposed in the browser.
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-3 border-t border-[#E6EEEE] text-[12px]">
          <div className="space-y-0.5">
            <StatusText level="neutral" label="Model Not Connected" />
            <p className="text-[#647B86]">No verified live ML endpoint or database access unavailable.</p>
          </div>
          <div className="space-y-0.5">
            <StatusText level="neutral" label="Insufficient Historical Data" />
            <p className="text-[#647B86]">Supabase count verified, below minimum or missing required tables.</p>
          </div>
          <div className="space-y-0.5">
            <StatusText level="warning" label="Ready for Training" />
            <p className="text-[#647B86]">Verified real records meet threshold; external ML service pending.</p>
          </div>
          <div className="space-y-0.5">
            <StatusText level="nominal" label="Model Connected and Validated" />
            <p className="text-[#647B86]">Server endpoint responded with verified validation metrics.</p>
          </div>
        </div>
      </div>

      {/* Live Supabase Table Readiness Panel */}
      <Panel
        title="Supabase Training Data Readiness (Real Records Only)"
        subtitle="Live read-only schema and row-count check against your connected Supabase project"
        action={
          readiness && !readiness.authenticated && onOpenLogin ? (
            <button
              type="button"
              onClick={onOpenLogin}
              className="text-[12px] font-medium text-[#164E56] hover:underline"
            >
              Sign in via Supabase Auth for RLS access
            </button>
          ) : null
        }
        noPadding
      >
        {readinessError && (
          <div className="px-5 py-3.5 bg-[#FEF2F2] border-b border-[#FECACA] text-[12.5px] text-[#991B1B] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{readinessError}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[#FAFDFD] border-b border-[#E6EEEE] text-[#5B727D] font-medium">
                <th className="py-2.5 px-5">Supabase Table</th>
                <th className="py-2.5 px-4">Live Status</th>
                <th className="py-2.5 px-4 text-right">Verified Farm Rows</th>
                <th className="py-2.5 px-4 text-right">Synthetic Demo Rows (Excluded)</th>
                <th className="py-2.5 px-5">Details / Columns / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF1F1]">
              {READINESS_TABLE_ORDER.map((table) => {
                const row = readiness?.tables[table];
                const synth = syntheticCountsByTable[table] ?? 0;
                return (
                  <tr key={table} className="hover:bg-[#F8FAFA]">
                    <td className="py-2.5 px-5 font-mono text-[12px] text-[#102A36] whitespace-nowrap">
                      public.{table}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {loadingReadiness && !row ? (
                        <StatusText level="neutral" label="Checking..." />
                      ) : row?.accessible ? (
                        <StatusText level="nominal" label="Accessible" />
                      ) : row?.exists === false ? (
                        <StatusText level="warning" label="Missing Table" />
                      ) : row?.errorCode === '42501' || row?.errorCode === 'PGRST301' ? (
                        <StatusText level="critical" label="Permission Denied" />
                      ) : (
                        <StatusText level="neutral" label="Unavailable" />
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#102A36]">
                      {row?.accessible && row.recordCount !== null ? row.recordCount : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#78909B]">
                      {synth > 0 ? synth : '0'}
                    </td>
                    <td className="py-2.5 px-5 text-[12px] text-[#5B727D] max-w-md">
                      {row?.accessible ? (
                        row.columns && row.columns.length > 0 ? (
                          <span className="font-mono text-[11.5px] text-[#435B66]">
                            {row.columns.length} cols: {row.columns.slice(0, 6).join(', ')}
                            {row.columns.length > 6 ? '…' : ''}
                          </span>
                        ) : (
                          <span>
                            {row.recordCount === 0
                              ? 'Query succeeded (0 rows visible; column inspection unavailable on empty table).'
                              : 'Query succeeded. Sign in with Supabase Auth to inspect column names.'}
                          </span>
                        )
                      ) : row?.errorMessage ? (
                        <span className="font-mono text-[11.5px] text-[#991B1B]">
                          {row.errorCode ? `${row.errorCode}: ` : ''}
                          {row.errorMessage}
                        </span>
                      ) : (
                        <span>Waiting for live query…</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-[#E6EEEE] bg-[#FAFDFD] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#5B727D]">
          <span className="inline-flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            Auth context:{' '}
            <strong className="text-[#102A36]">
              {readiness?.authenticated ? 'Signed-in Supabase user (RLS enforced)' : 'Anonymous / unauthenticated probe'}
            </strong>
          </span>
          <span className="font-mono">
            ML service env: {readiness?.mlServiceConfigured ? 'PREDICTIVE_ML_API_URL set' : 'Not configured'}
          </span>
        </div>
      </Panel>

      {/* Five Predictive Analytics Modules (exact API contracts preserved) */}
      <div className="grid lg:grid-cols-2 gap-5">
        {models.map((model) => {
          const result = testResults[model.id];
          const primaryRow = model.primaryTableStatus;

          return (
            <Panel
              key={model.id}
              title={model.name}
              subtitle={`${model.category} forecasting · Expected output: ${model.expectedOutputUnit}`}
              action={<StatusText level={statusTone(model.status)} label={model.status} />}
            >
              <div className="space-y-4">
                <p className="text-[13px] text-[#435B66] leading-relaxed">{model.description}</p>

                <div className="grid sm:grid-cols-3 gap-3 py-3 border-y border-[#E6EEEE] text-[12px]">
                  <div>
                    <p className="text-[#647B86]">Target API Contract</p>
                    <p className="font-mono text-[#102A36] mt-0.5 break-all">{model.targetEndpoint}</p>
                  </div>
                  <div>
                    <p className="text-[#647B86]">Verified Supabase Rows</p>
                    <p className="font-mono tabular-nums text-[#102A36] mt-0.5">
                      {model.verifiedRecordCount !== null
                        ? `${model.verifiedRecordCount} / ${model.minimumRequiredRecords} min`
                        : 'Unavailable'}
                    </p>
                    <p className="text-[11px] text-[#78909B] mt-0.5 font-mono">
                      Table: public.{model.primaryTable}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#647B86]">Synthetic Demo (Excluded)</p>
                    <p className="font-mono tabular-nums text-[#78909B] mt-0.5">
                      {model.syntheticExcludedCount} record(s)
                    </p>
                    <p className="text-[11px] text-[#78909B] mt-0.5">Never counted for training</p>
                  </div>
                </div>

                {primaryRow && !primaryRow.accessible && primaryRow.errorMessage && (
                  <div className="px-3 py-2.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[11.5px] text-[#991B1B] font-mono">
                    {primaryRow.errorCode ? `${primaryRow.errorCode}: ` : ''}
                    {primaryRow.errorMessage}
                  </div>
                )}

                {model.missingRequired.length > 0 && (
                  <div className="px-3 py-2 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
                    Missing supporting table(s) in Supabase:{' '}
                    <span className="font-mono">{model.missingRequired.join(', ')}</span>
                  </div>
                )}

                <div className="text-[12px]">
                  <p className="font-medium text-[#102A36] mb-1">Required input fields</p>
                  <p className="font-mono text-[11.5px] text-[#5B727D] leading-relaxed">
                    {model.requiredInputs.join(' · ')}
                  </p>
                </div>

                <p className="text-[12px] text-[#647B86] leading-relaxed">
                  {model.minimumRecordsNote} {model.pythonRuntimeNotes}
                </p>

                {result && (
                  <div className="p-3 rounded-md bg-[#F5F8F8] border border-[#DCE5E5] text-[12px] text-[#435B66] flex items-start gap-2">
                    {result.validated ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1A7A5E] mt-0.5 shrink-0" />
                    ) : (
                      <ServerCrash className="w-4 h-4 text-[#647B86] mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold text-[#102A36]">{result.status}</span>
                        <span className="font-mono text-[11px] text-[#5B727D]">
                          HTTP {result.httpStatus || 'ERR'} · {result.latencyMs} ms
                        </span>
                        <span className="font-mono text-[11px] text-[#78909B]">
                          {formatTimestamp(result.checkedAt)}
                        </span>
                      </div>
                      <p className="mt-1">{result.message}</p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={testingId === model.id}
                    onClick={() => void handleTestEndpoint(model.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium text-[#164E56] bg-white border border-[#DCE5E5] hover:border-[#248A78] rounded-md disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingId === model.id ? 'animate-spin' : ''}`} />
                    Check Endpoint Status
                  </button>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Model Evaluation & Validation Metrics Section */}
      <Panel
        title="Model Evaluation & Validation Metrics"
        subtitle="Metrics appear strictly after an external connected ML endpoint completes real out-of-sample evaluation. No scores are fabricated."
        action={<BarChart3 className="w-4 h-4 text-[#5B727D]" />}
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[#FAFDFD] border-b border-[#E6EEEE] text-[#5B727D] font-medium">
                <th className="py-2.5 px-5">Model</th>
                <th className="py-2.5 px-4">Task</th>
                <th className="py-2.5 px-4">Evaluation Status</th>
                <th className="py-2.5 px-4">Validation Split / n</th>
                <th className="py-2.5 px-5">Metrics</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF1F1]">
              {models.map((m) => {
                const ev = testResults[m.id]?.evaluation;
                const evaluated = Boolean(ev?.evaluated);
                return (
                  <tr key={m.id} className="hover:bg-[#F8FAFA]">
                    <td className="py-3 px-5 font-medium text-[#102A36] whitespace-nowrap">{m.name}</td>
                    <td className="py-3 px-4 capitalize text-[#5B727D]">{m.taskType}</td>
                    <td className="py-3 px-4">
                      <StatusText
                        level={evaluated ? 'nominal' : 'neutral'}
                        label={evaluated ? 'Evaluated' : 'Pending evaluation'}
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11.5px] text-[#5B727D]">
                      {evaluated
                        ? `${ev?.validationSplit ?? '—'} (n=${ev?.sampleSize ?? '—'})`
                        : 'Not evaluated yet'}
                    </td>
                    <td className="py-3 px-5 font-mono text-[11.5px] text-[#435B66]">
                      {evaluated && ev ? (
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {m.expectedMetricKeys.map((k) => (
                            <span key={k}>
                              {k}: <strong className="text-[#102A36]">{ev.metrics[k] ?? '—'}</strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[#78909B]">
                          {m.expectedMetricKeys.map((k) => `${k}: —`).join(' · ')}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Research Demonstration Mode (Explicit Opt-In, Strictly Isolated from Readiness) */}
      <Panel
        title="Research Demonstration Mode (Synthetic Data Sandbox)"
        subtitle="Optional local experiments using the synthetic demonstration workbook only. Never used for real farm decisions or training readiness."
        action={
          <button
            type="button"
            onClick={() => setDemoMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium rounded-md border transition-colors ${
              demoMode
                ? 'bg-[#102A36] text-white border-[#102A36]'
                : 'bg-white text-[#164E56] border-[#DCE5E5] hover:border-[#248A78]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            {demoMode ? 'Exit Research Demonstration Mode' : 'Enable Research Demonstration Mode'}
          </button>
        }
      >
        {!demoMode ? (
          <p className="text-[13px] text-[#5B727D] leading-relaxed">
            Research Demonstration Mode is <strong>off by default</strong>. Enable it to explore
            non-production visualizations on synthetic records without affecting verified Supabase
            readiness counts or claiming trained model accuracy.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[12.5px] text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                <strong>SYNTHETIC RESEARCH DEMONSTRATION ONLY:</strong> Charts below are computed
                locally from synthetic workbook records. They are <strong>not</strong> real farm
                predictions, do <strong>not</strong> reflect trained ML models, and are excluded from
                Supabase training readiness.
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {MODEL_SPECS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDemoExperiment(m.id)}
                  className={`px-3 py-1.5 text-[12px] font-medium rounded-md border transition-colors ${
                    demoExperiment === m.id
                      ? 'bg-[#EDF7F5] border-[#248A78] text-[#164E56]'
                      : 'bg-white border-[#DCE5E5] text-[#435B66] hover:text-[#102A36]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>

            <p className="text-[12.5px] text-[#435B66]">{demoChartData.summary}</p>

            <div className="h-64 w-full">
              {demoChartData.series.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[13px] text-[#78909B]">
                  No synthetic records available for this experiment.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  {demoChartData.kind === 'bar' ? (
                    <BarChart data={demoChartData.series} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B727D' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#5B727D' }}
                        label={{ value: demoChartData.yLabel, angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#647B86' } }}
                      />
                      <Tooltip />
                      <Bar dataKey="value" name={`Synthetic ${demoChartData.yLabel}`} fill="#248A78" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={demoChartData.series} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5B727D' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#5B727D' }}
                        label={{ value: demoChartData.yLabel, angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#647B86' } }}
                      />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="value"
                        name={`Synthetic ${demoChartData.yLabel}`}
                        stroke="#164E56"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              )}
            </div>
            <p className="text-[11px] font-mono text-[#78909B]">
              Source: In-memory synthetic workbook · Not a Supabase query · Not a validated ML forecast.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}
