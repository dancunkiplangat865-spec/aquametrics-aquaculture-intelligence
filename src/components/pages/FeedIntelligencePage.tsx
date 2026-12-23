import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import type { AquaMetricsDataset } from '../../types/aquametrics';
import { buildMonthlySummary, computeBatchWeightGainKg } from '../../utils/analytics';
import { formatCurrencyKES, formatMonthShort, formatNumber } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

export function FeedIntelligencePage({ dataset }: { dataset: AquaMetricsDataset }) {
  const monthly = useMemo(
    () =>
      buildMonthlySummary(dataset).map((m) => ({
        ...m,
        monthLabel: formatMonthShort(m.month),
      })),
    [dataset],
  );

  const totalFeedKg = dataset.feedLogs.reduce((s, f) => s + f.quantityKg, 0);
  const totalFeedCost = dataset.feedLogs.reduce((s, f) => s + f.totalCostKes, 0);
  const totalHarvestKg = dataset.harvestSales.reduce((s, h) => s + h.biomassKg, 0);
  const feedCostPerHarvestKg = totalHarvestKg > 0 ? totalFeedCost / totalHarvestKg : null;

  const batchEfficiency = useMemo(() => {
    return dataset.batches.map((b) => {
      const pond = dataset.ponds.find((p) => p.id === b.pondId);
      const batchLogs = dataset.feedLogs.filter((f) => f.batchId === b.id);
      const feedKg = batchLogs.reduce((s, f) => s + f.quantityKg, 0);
      const feedCostKes = batchLogs.reduce((s, f) => s + f.totalCostKes, 0);
      const { gainKg, basis } = computeBatchWeightGainKg(dataset, b.id);
      const fcr = gainKg && gainKg > 0 && feedKg > 0 ? Math.round((feedKg / gainKg) * 100) / 100 : null;
      const costPerGainKg = gainKg && gainKg > 0 ? Math.round(feedCostKes / gainKg) : null;

      return {
        id: b.id,
        batchCode: b.batchCode,
        pondCode: pond?.code ?? b.pondId,
        species: b.species.split(' (')[0],
        status: b.status,
        feedKg: Math.round(feedKg * 10) / 10,
        feedCostKes,
        gainKg,
        fcr,
        costPerGainKg,
        basis,
      };
    });
  }, [dataset]);

  const byFeedType = useMemo(() => {
    const map = new Map<string, { feedType: string; quantityKg: number; totalCostKes: number }>();
    dataset.feedLogs.forEach((f) => {
      if (!map.has(f.feedType)) {
        map.set(f.feedType, { feedType: f.feedType, quantityKg: 0, totalCostKes: 0 });
      }
      const row = map.get(f.feedType)!;
      row.quantityKg += f.quantityKg;
      row.totalCostKes += f.totalCostKes;
    });
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        quantityKg: Math.round(r.quantityKg * 10) / 10,
        avgCostKes: r.quantityKg > 0 ? Math.round(r.totalCostKes / r.quantityKg) : 0,
      }))
      .sort((a, b) => b.quantityKg - a.quantityKg);
  }, [dataset.feedLogs]);

  const pondFcrChart = useMemo(() => {
    return dataset.ponds.map((p) => {
      const pBatches = batchEfficiency.filter((b) => b.pondCode === p.code && b.fcr !== null);
      const fcrSum = pBatches.reduce((s, b) => s + (b.feedKg ?? 0), 0);
      const gainSum = pBatches.reduce((s, b) => s + (b.gainKg ?? 0), 0);
      const costSum = pBatches.reduce((s, b) => s + b.feedCostKes, 0);
      return {
        pond: p.code,
        fcr: gainSum > 0 ? Math.round((fcrSum / gainSum) * 100) / 100 : null,
        feedCostKes: costSum,
      };
    });
  }, [dataset.ponds, batchEfficiency]);

  const validFcrBatches = batchEfficiency.filter((b) => b.fcr !== null);
  const overallFcr =
    validFcrBatches.reduce((s, b) => s + (b.gainKg ?? 0), 0) > 0
      ? validFcrBatches.reduce((s, b) => s + b.feedKg, 0) /
        validFcrBatches.reduce((s, b) => s + (b.gainKg ?? 0), 0)
      : null;

  const bestBatch = [...validFcrBatches].sort((a, b) => (a.fcr ?? 99) - (b.fcr ?? 99))[0];
  const worstBatch = [...validFcrBatches].sort((a, b) => (b.fcr ?? 0) - (a.fcr ?? 0))[0];

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Feed Intelligence & Conversion Efficiency"
        description="Feed typically represents the largest operating cost in pond aquaculture. Analyse consumption, unit costs, feed formulations, and batch-level FCR computed strictly from compatible biomass records."
      />

      {/* Explicit calculation methodology notice */}
      <div className="bg-white border border-[#DCE5E5] rounded-lg px-5 py-3.5 flex items-start gap-3 text-[12.5px] text-[#435B66]">
        <Info className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
        <div>
          <strong className="text-[#102A36] font-semibold">FCR Calculation Methodology: </strong>
          <span className="font-mono text-[12px]">
            FCR = Total Feed Consumed (kg) ÷ Net Weight Gained (kg)
          </span>
          . For harvested batches, net weight gained equals harvested biomass minus initial stocked
          biomass. For active batches, it uses harvested biomass plus the latest sampled standing
          biomass minus initial stocked biomass. Batches lacking compatible weight records show{' '}
          <em>Not available</em>.
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Feed Consumed</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1.5">
            {totalFeedKg > 0 ? `${formatNumber(totalFeedKg, 1)} kg` : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Feed Expenditure</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1.5">
            {totalFeedCost > 0 ? formatCurrencyKES(totalFeedCost) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Weighted Average FCR</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#248A78] mt-1.5">
            {overallFcr !== null ? formatNumber(overallFcr, 2) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Feed Cost / kg Harvested</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#164E56] mt-1.5">
            {feedCostPerHarvestKg !== null
              ? formatCurrencyKES(feedCostPerHarvestKg)
              : 'Not available'}
          </p>
          <p className="text-[11px] text-[#647B86] mt-1">
            Includes feed across active &amp; harvested cycles in filter
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-6"
          title="Pond-Level FCR Comparison"
          subtitle="Lower FCR indicates more fish biomass produced per kilogram of feed"
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pondFcrChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="pond" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis domain={[0, 'auto']} tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <Tooltip
                  formatter={(v) => [Number(v).toFixed(2), 'FCR']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine y={1.5} stroke="#248A78" strokeDasharray="4 4" label={{ value: 'Ref 1.50', fontSize: 11, fill: '#248A78', position: 'insideTopRight' }} />
                <Bar dataKey="fcr" name="FCR" fill="#164E56" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Monthly Feed Consumption & Cost Trend"
          subtitle="Feed quantity delivered (kg) and expenditure (KES)"
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#5B727D' }}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar yAxisId="left" dataKey="feedKg" name="Feed (kg)" fill="#248A78" radius={[3, 3, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="feedCostKes"
                  name="Feed Cost (KES)"
                  stroke="#102A36"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Operational observations + Feed formulations */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-5" title="Operational Observations" subtitle="Derived solely from active batch records">
          <ul className="space-y-3 text-[13px] text-[#435B66] leading-relaxed">
            {bestBatch && (
              <li className="pb-3 border-b border-[#E6EEEE]">
                <span className="font-semibold text-[#1A7A5E]">Lowest observed FCR: </span>
                Batch <span className="font-mono">{bestBatch.batchCode}</span> ({bestBatch.pondCode}) recorded an FCR of{' '}
                <span className="font-mono font-medium">{bestBatch.fcr?.toFixed(2)}</span> using{' '}
                {formatNumber(bestBatch.feedKg, 1)} kg feed.
              </li>
            )}
            {worstBatch && bestBatch && worstBatch.id !== bestBatch.id && (
              <li className="pb-3 border-b border-[#E6EEEE]">
                <span className="font-semibold text-[#B45309]">Highest observed FCR: </span>
                Batch <span className="font-mono">{worstBatch.batchCode}</span> ({worstBatch.pondCode}) recorded an FCR of{' '}
                <span className="font-mono font-medium">{worstBatch.fcr?.toFixed(2)}</span> — inspect feeding frequency, pellet wastage, and water quality during the cycle.
              </li>
            )}
            <li>
              <span className="font-semibold text-[#102A36]">Feed cost share caveat: </span>
              When active unharvested batches are included in the date filter, cost per kg of
              harvested biomass will appear elevated until final harvest is completed.
            </li>
          </ul>
        </Panel>

        <Panel className="lg:col-span-7" title="Feed Usage by Formulation" noPadding>
          <DataTable
            rows={byFeedType.map((r, i) => ({ ...r, id: `ft-${i}` }))}
            columns={[
              { key: 'feedType', label: 'Feed Formulation', render: (r) => r.feedType },
              { key: 'quantityKg', label: 'Consumed (kg)', align: 'right', render: (r) => formatNumber(r.quantityKg, 1) },
              { key: 'avgCostKes', label: 'Avg KES/kg', align: 'right', render: (r) => formatNumber(r.avgCostKes, 0) },
              { key: 'totalCostKes', label: 'Total Cost (KES)', align: 'right', render: (r) => formatCurrencyKES(r.totalCostKes) },
            ]}
            pageSize={6}
            exportFilename="aquametrics_feed_formulations.csv"
          />
        </Panel>
      </div>

      {/* Batch FCR table */}
      <Panel
        title="Batch-Level Feed Conversion & Assumptions"
        subtitle="Audit basis for every batch included in FCR calculation"
        noPadding
      >
        <DataTable
          rows={batchEfficiency}
          columns={[
            { key: 'batchCode', label: 'Batch', render: (r) => <span className="font-mono font-medium">{r.batchCode}</span> },
            { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono">{r.pondCode}</span> },
            { key: 'species', label: 'Species', render: (r) => r.species },
            { key: 'feedKg', label: 'Feed (kg)', align: 'right', render: (r) => formatNumber(r.feedKg, 1) },
            {
              key: 'gainKg',
              label: 'Est. Gain (kg)',
              align: 'right',
              render: (r) => (r.gainKg !== null ? formatNumber(r.gainKg, 1) : 'Not available'),
            },
            {
              key: 'fcr',
              label: 'FCR',
              align: 'right',
              render: (r) =>
                r.fcr !== null ? (
                  <StatusText
                    level={r.fcr <= 1.55 ? 'nominal' : r.fcr <= 1.75 ? 'warning' : 'critical'}
                    label={r.fcr.toFixed(2)}
                  />
                ) : (
                  <span className="text-[#78909B]">Not available</span>
                ),
            },
            {
              key: 'costPerGainKg',
              label: 'Cost / kg Gain',
              align: 'right',
              render: (r) => (r.costPerGainKg !== null ? formatCurrencyKES(r.costPerGainKg) : 'Not available'),
            },
            { key: 'basis', label: 'Calculation Basis', render: (r) => <span className="text-[11.5px] text-[#5B727D]">{r.basis}</span> },
          ]}
          exportFilename="aquametrics_batch_fcr.csv"
        />
      </Panel>
    </div>
  );
}
