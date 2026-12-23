import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import type {
  AquaMetricsDataset,
  AuthSessionUser,
  WaterThresholds,
  WorkspacePage,
} from '../../types/aquametrics';
import {
  buildMonthlySummary,
  computeBatchWeightGainKg,
  computeExecutiveKPIs,
  evaluateWaterReadingStatus,
} from '../../utils/analytics';
import { formatCurrencyKES, formatMonthShort, formatNumber } from '../../utils/format';
import {
  EmptyDataState,
  KpiCard,
  Panel,
  SectionIntro,
  StatusText,
} from '../ui/Primitives';
import { UserAvatar, type WorkspaceAlert } from '../WorkspaceLayout';

export function OverviewPage({
  dataset,
  user,
  thresholds,
  alerts,
  onNavigate,
}: {
  dataset: AquaMetricsDataset;
  user: AuthSessionUser;
  thresholds: WaterThresholds;
  alerts: WorkspaceAlert[];
  onNavigate: (page: WorkspacePage) => void;
}) {
  const kpis = useMemo(() => computeExecutiveKPIs(dataset), [dataset]);
  const monthly = useMemo(
    () =>
      buildMonthlySummary(dataset).map((m) => ({
        ...m,
        monthLabel: formatMonthShort(m.month),
      })),
    [dataset],
  );

  const pondComparison = useMemo(() => {
    return dataset.ponds.map((pond) => {
      const pondBatches = dataset.batches.filter((b) => b.pondId === pond.id);
      const feedKg = dataset.feedLogs
        .filter((f) => f.pondId === pond.id)
        .reduce((s, f) => s + f.quantityKg, 0);
      const harvestKg = dataset.harvestSales
        .filter((h) => h.pondId === pond.id)
        .reduce((s, h) => s + h.biomassKg, 0);
      const mortality = dataset.mortalityLogs
        .filter((m) => m.pondId === pond.id)
        .reduce((s, m) => s + m.count, 0);
      const stocked = pondBatches.reduce((s, b) => s + b.initialCount, 0);

      let fcrGain = 0;
      let fcrFeed = 0;
      pondBatches.forEach((b) => {
        const { gainKg } = computeBatchWeightGainKg(dataset, b.id);
        const bf = dataset.feedLogs
          .filter((f) => f.batchId === b.id)
          .reduce((s, f) => s + f.quantityKg, 0);
        if (gainKg && gainKg > 0 && bf > 0) {
          fcrGain += gainKg;
          fcrFeed += bf;
        }
      });

      const latestWq = dataset.waterQuality
        .filter((w) => w.pondId === pond.id)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const wqStatus = latestWq ? evaluateWaterReadingStatus(latestWq, thresholds) : null;

      return {
        pond,
        harvestKg: Math.round(harvestKg * 10) / 10,
        feedKg: Math.round(feedKg * 10) / 10,
        fcr: fcrGain > 0 ? Math.round((fcrFeed / fcrGain) * 100) / 100 : null,
        survivalPct: stocked > 0 ? Math.max(0, ((stocked - mortality) / stocked) * 100) : null,
        latestDo: latestWq?.dissolvedOxygenMgL ?? null,
        wqStatus,
      };
    });
  }, [dataset, thresholds]);

  const waterSummary = useMemo(() => {
    let nominal = 0;
    let warning = 0;
    let critical = 0;
    dataset.waterQuality.forEach((r) => {
      const s = evaluateWaterReadingStatus(r, thresholds);
      if (s.level === 'critical') critical++;
      else if (s.level === 'warning') warning++;
      else nominal++;
    });
    const avgDo =
      dataset.waterQuality.filter((w) => w.dissolvedOxygenMgL !== null).length > 0
        ? dataset.waterQuality.reduce((s, w) => s + (w.dissolvedOxygenMgL ?? 0), 0) /
          dataset.waterQuality.filter((w) => w.dissolvedOxygenMgL !== null).length
        : null;
    const avgTemp =
      dataset.waterQuality.filter((w) => w.temperatureC !== null).length > 0
        ? dataset.waterQuality.reduce((s, w) => s + (w.temperatureC ?? 0), 0) /
          dataset.waterQuality.filter((w) => w.temperatureC !== null).length
        : null;
    return { nominal, warning, critical, avgDo, avgTemp, total: dataset.waterQuality.length };
  }, [dataset.waterQuality, thresholds]);

  const recentActivities = useMemo(() => {
    const items: { id: string; date: string; type: string; summary: string; detail: string }[] = [];
    dataset.harvestSales.slice(-4).forEach((h) => {
      const p = dataset.ponds.find((x) => x.id === h.pondId);
      items.push({
        id: h.id,
        date: h.date,
        type: 'Harvest',
        summary: `${p?.code ?? h.pondId}: ${formatNumber(h.biomassKg, 1)} kg (${h.harvestType})`,
        detail: `${h.customer} · ${formatCurrencyKES(h.grossRevenueKes)}`,
      });
    });
    dataset.feedLogs.slice(-3).forEach((f) => {
      const p = dataset.ponds.find((x) => x.id === f.pondId);
      items.push({
        id: f.id,
        date: f.date,
        type: 'Feeding',
        summary: `${p?.code ?? f.pondId}: ${formatNumber(f.quantityKg, 1)} kg logged`,
        detail: `${f.feedType} · ${formatCurrencyKES(f.totalCostKes)}`,
      });
    });
    dataset.waterQuality.slice(-3).forEach((w) => {
      const p = dataset.ponds.find((x) => x.id === w.pondId);
      items.push({
        id: w.id,
        date: w.date,
        type: 'Water Quality',
        summary: `${p?.code ?? w.pondId}: DO ${w.dissolvedOxygenMgL ?? 'N/A'} mg/L, pH ${w.ph ?? 'N/A'}`,
        detail: `Temp ${w.temperatureC ?? 'N/A'} °C · Recorded by ${w.recordedBy}`,
      });
    });
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  }, [dataset]);

  if (dataset.source === 'unconnected' || (dataset.ponds.length === 0 && dataset.batches.length === 0)) {
    return (
      <Panel>
        <EmptyDataState
          title="No farm records loaded for the current filter"
          description="Connect your existing AquaMetrics Supabase project in Data Management, or adjust active date, pond, batch, and species filters."
          actionLabel="Open Data Management"
          onAction={() => onNavigate('data_management')}
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      {/* Authenticated User / Admin Identity Strip */}
      <div className="bg-white border border-[#DCE5E5] rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar user={user} size="md" />
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-[#248A78]">
              {user.role === 'admin' ? 'Administrator Session' : 'Authenticated Workspace Session'}
            </p>
            <p className="font-display text-[15.5px] font-semibold text-[#102A36] truncate">
              {user.fullName}
            </p>
            <p className="text-[12.5px] text-[#5B727D] truncate">{user.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#516873]">
          <span>
            Role: <strong className="text-[#102A36] capitalize">{user.role}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Auth:{' '}
            <strong className="text-[#102A36]">
              {user.authMode === 'supabase' ? 'Supabase Auth' : 'Unauthenticated Preview'}
            </strong>
          </span>
          {user.lastSignInAt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11.5px] text-[#647B86]">
                Last sign-in: {new Date(user.lastSignInAt).toLocaleDateString()}
              </span>
            </>
          )}
        </div>
      </div>

      <SectionIntro
        title={user.role === 'admin' ? 'Admin Dashboard — Executive Summary' : 'Executive Performance Summary'}
        description="Every KPI below is computed directly from the active filtered records. Click the info icon on any card to inspect its exact calculation formula."
      />

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard kpi={kpis.totalStocked} secondaryNote={`${dataset.batches.length} batch(es) in scope`} />
        <KpiCard
          kpi={kpis.harvestBiomass}
          secondaryNote={`${dataset.harvestSales.length} harvest transaction(s)`}
        />
        <KpiCard kpi={kpis.feedConsumed} secondaryNote={`${dataset.feedLogs.length} feeding log(s)`} />
        <KpiCard
          kpi={kpis.avgFcr}
          tone={
            kpis.avgFcr.value === null
              ? 'neutral'
              : kpis.avgFcr.value <= 1.6
                ? 'positive'
                : kpis.avgFcr.value <= 1.9
                  ? 'warning'
                  : 'critical'
          }
        />
        <KpiCard
          kpi={kpis.survivalRate}
          tone={
            kpis.survivalRate.value === null
              ? 'neutral'
              : kpis.survivalRate.value >= 88
                ? 'positive'
                : 'warning'
          }
        />
        <KpiCard
          kpi={kpis.mortalityRate}
          tone={
            kpis.mortalityRate.value === null
              ? 'neutral'
              : kpis.mortalityRate.value <= 12
                ? 'neutral'
                : 'critical'
          }
        />
        <KpiCard kpi={kpis.totalRevenue} secondaryNote="Gross sales before operating costs" />
        <KpiCard
          kpi={kpis.operatingResult}
          tone={
            kpis.operatingResult.value === null
              ? 'neutral'
              : kpis.operatingResult.value >= 0
                ? 'positive'
                : 'critical'
          }
          secondaryNote="Feed & non-feed costs deduplicated"
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Production & Feed Consumption Trend"
          subtitle="Monthly harvested biomass (kg) alongside recorded feed consumption (kg)"
          action={
            <button
              type="button"
              onClick={() => onNavigate('production')}
              className="text-[12px] font-medium text-[#164E56] hover:text-[#102A36] inline-flex items-center gap-1"
            >
              Production module <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="harvestKg" name="Harvested Biomass (kg)" fill="#164E56" radius={[3, 3, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="feedKg"
                  name="Feed Consumed (kg)"
                  stroke="#248A78"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Water-Quality Threshold Summary"
          subtitle={`Evaluated against: ${thresholds.label}`}
          action={
            <button
              type="button"
              onClick={() => onNavigate('water_quality')}
              className="text-[12px] font-medium text-[#164E56] hover:text-[#102A36] inline-flex items-center gap-1"
            >
              Details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#E6EEEE]">
              <div>
                <p className="text-[11.5px] text-[#5B727D]">Within Range</p>
                <p className="font-mono tabular-nums text-[20px] font-semibold text-[#1A7A5E] mt-0.5">
                  {waterSummary.nominal}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#5B727D]">Warning</p>
                <p className="font-mono tabular-nums text-[20px] font-semibold text-[#B45309] mt-0.5">
                  {waterSummary.warning}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#5B727D]">Critical</p>
                <p className="font-mono tabular-nums text-[20px] font-semibold text-[#B91C1C] mt-0.5">
                  {waterSummary.critical}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#516873]">Mean Dissolved Oxygen</span>
                <span className="font-mono tabular-nums font-medium text-[#102A36]">
                  {waterSummary.avgDo !== null ? `${waterSummary.avgDo.toFixed(2)} mg/L` : 'Not available'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#516873]">Mean Temperature</span>
                <span className="font-mono tabular-nums font-medium text-[#102A36]">
                  {waterSummary.avgTemp !== null ? `${waterSummary.avgTemp.toFixed(1)} °C` : 'Not available'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#516873]">Total Readings Analyzed</span>
                <span className="font-mono tabular-nums font-medium text-[#102A36]">
                  {waterSummary.total}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E6EEEE]">
              <h4 className="text-[12.5px] font-semibold text-[#102A36] mb-2">
                Key Operational Alerts ({alerts.length})
              </h4>
              {alerts.length === 0 ? (
                <p className="text-[12.5px] text-[#5B727D]">
                  All readings are currently inside configured thresholds.
                </p>
              ) : (
                <div className="space-y-2 max-h-[120px] overflow-y-auto pr-1">
                  {alerts.slice(0, 4).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onNavigate(a.targetPage)}
                      className="w-full text-left py-1.5 hover:bg-[#F5F9F9] rounded px-2 -mx-2 transition-colors"
                    >
                      <StatusText
                        level={a.level === 'critical' ? 'critical' : a.level === 'warning' ? 'warning' : 'neutral'}
                        label={a.title}
                      />
                      <p className="text-[11.5px] text-[#647B86] mt-0.5 truncate">{a.detail}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* Revenue vs Cost & Mortality Trend */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Revenue & Operating Cost Trend (KES)"
          subtitle="Gross harvest sales compared with total feed and non-feed operating expenses"
        >
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 12, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#5B727D' }}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(v) => formatCurrencyKES(Number(v))}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="revenueKes" name="Gross Revenue" fill="#248A78" radius={[3, 3, 0, 0]} />
                <Bar dataKey="totalCostKes" name="Total Operating Cost" fill="#102A36" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Monthly Mortality Trend"
          subtitle="Recorded fish loss counts across selected batches"
          action={
            <button
              type="button"
              onClick={() => onNavigate('mortality')}
              className="text-[12px] font-medium text-[#164E56] hover:text-[#102A36] inline-flex items-center gap-1"
            >
              Mortality <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="mortalityCount"
                  name="Mortality (fish)"
                  stroke="#B45309"
                  fill="#FDE68A"
                  fillOpacity={0.35}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Pond Performance Comparison + Recent Activities */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-8"
          title="Pond Performance Comparison"
          subtitle="Side-by-side yield, feed conversion, survival, and latest dissolved oxygen status"
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE5E5] bg-[#F5F8F8]">
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66]">Pond</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66]">Species</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Harvest (kg)</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Feed (kg)</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">FCR</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Survival</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66]">Latest DO Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF1F1]">
                {pondComparison.map((row) => (
                  <tr key={row.pond.id} className="hover:bg-[#F5F9F9]">
                    <td className="px-4 py-2.5 text-[12.5px] font-medium text-[#102A36] whitespace-nowrap">
                      {row.pond.code} · {row.pond.name}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[#5B727D] whitespace-nowrap">
                      {row.pond.species.split(' (')[0]}
                    </td>
                    <td className="px-4 py-2.5 text-[12.5px] font-mono tabular-nums text-right">
                      {row.harvestKg > 0 ? formatNumber(row.harvestKg, 1) : 'Not available'}
                    </td>
                    <td className="px-4 py-2.5 text-[12.5px] font-mono tabular-nums text-right">
                      {row.feedKg > 0 ? formatNumber(row.feedKg, 1) : 'Not available'}
                    </td>
                    <td className="px-4 py-2.5 text-[12.5px] font-mono tabular-nums text-right font-medium">
                      {row.fcr !== null ? formatNumber(row.fcr, 2) : 'Not available'}
                    </td>
                    <td className="px-4 py-2.5 text-[12.5px] font-mono tabular-nums text-right">
                      {row.survivalPct !== null ? `${row.survivalPct.toFixed(1)}%` : 'Not available'}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.wqStatus ? (
                        <StatusText
                          level={row.wqStatus.level}
                          label={`${row.latestDo?.toFixed(2) ?? 'N/A'} mg/L (${row.wqStatus.level})`}
                        />
                      ) : (
                        <StatusText level="neutral" label="Not available" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel className="lg:col-span-4" title="Recent Farm Activities" subtitle="Latest logged operational records">
          <div className="divide-y divide-[#EBF1F1]">
            {recentActivities.map((item) => (
              <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#647B86]">
                  <span className="font-medium text-[#164E56]">{item.type}</span>
                  <span className="font-mono tabular-nums">{item.date}</span>
                </div>
                <p className="text-[12.5px] font-medium text-[#102A36] mt-0.5">{item.summary}</p>
                <p className="text-[11.5px] text-[#5B727D] truncate">{item.detail}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
