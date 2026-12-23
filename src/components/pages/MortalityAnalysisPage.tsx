import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle } from 'lucide-react';
import type { AquaMetricsDataset } from '../../types/aquametrics';
import { buildMonthlySummary, computePearsonCorrelation } from '../../utils/analytics';
import { formatMonthShort, formatNumber, formatPercent } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro } from '../ui/Primitives';

export function MortalityAnalysisPage({ dataset }: { dataset: AquaMetricsDataset }) {
  const monthly = useMemo(
    () =>
      buildMonthlySummary(dataset).map((m) => ({
        ...m,
        monthLabel: formatMonthShort(m.month),
      })),
    [dataset],
  );

  const byPond = useMemo(() => {
    return dataset.ponds.map((p) => {
      const stocked = dataset.batches
        .filter((b) => b.pondId === p.id)
        .reduce((s, b) => s + b.initialCount, 0);
      const losses = dataset.mortalityLogs
        .filter((m) => m.pondId === p.id)
        .reduce((s, m) => s + m.count, 0);
      const mortRate = stocked > 0 ? (losses / stocked) * 100 : null;
      const survRate = mortRate !== null ? Math.max(0, 100 - mortRate) : null;
      return {
        id: p.id,
        pondCode: p.code,
        stocked,
        losses,
        mortRate,
        survRate,
      };
    });
  }, [dataset]);

  // Pair monthly pond mortality with monthly pond mean DO / ammonia for statistical association
  const waterMortalityPairs = useMemo(() => {
    const pairs: {
      pondCode: string;
      month: string;
      mortality: number;
      meanDo: number;
      meanAmmonia: number;
    }[] = [];

    dataset.mortalityLogs.forEach((m) => {
      const month = m.date.slice(0, 7);
      const matchingWq = dataset.waterQuality.filter(
        (w) => w.pondId === m.pondId && w.date.startsWith(month),
      );
      const doVals = matchingWq
        .map((w) => w.dissolvedOxygenMgL)
        .filter((v): v is number => v !== null);
      const ammVals = matchingWq
        .map((w) => w.ammoniaMgL)
        .filter((v): v is number => v !== null);

      if (doVals.length > 0 && ammVals.length > 0) {
        const pond = dataset.ponds.find((p) => p.id === m.pondId);
        pairs.push({
          pondCode: pond?.code ?? m.pondId,
          month,
          mortality: m.count,
          meanDo: Math.round((doVals.reduce((a, b) => a + b, 0) / doVals.length) * 100) / 100,
          meanAmmonia:
            Math.round((ammVals.reduce((a, b) => a + b, 0) / ammVals.length) * 1000) / 1000,
        });
      }
    });
    return pairs;
  }, [dataset]);

  const corrDo = computePearsonCorrelation(
    waterMortalityPairs.map((p) => p.meanDo),
    waterMortalityPairs.map((p) => p.mortality),
  );
  const corrAmmonia = computePearsonCorrelation(
    waterMortalityPairs.map((p) => p.meanAmmonia),
    waterMortalityPairs.map((p) => p.mortality),
  );

  const totalStocked = dataset.batches.reduce((s, b) => s + b.initialCount, 0);
  const totalMort = dataset.mortalityLogs.reduce((s, m) => s + m.count, 0);
  const overallMortRate = totalStocked > 0 ? (totalMort / totalStocked) * 100 : null;
  const overallSurvRate = overallMortRate !== null ? Math.max(0, 100 - overallMortRate) : null;

  const causesSummary = useMemo(() => {
    const map = new Map<string, number>();
    dataset.mortalityLogs.forEach((m) => {
      map.set(m.suspectedCause, (map.get(m.suspectedCause) ?? 0) + m.count);
    });
    return Array.from(map.entries())
      .map(([cause, count], idx) => ({ id: `cause-${idx}`, cause, count }))
      .sort((a, b) => b.count - a.count);
  }, [dataset.mortalityLogs]);

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Mortality & Survival Analysis"
        description="Monitor fish loss counts, survival ratios, suspected operational causes, and exploratory statistical associations with measured water-quality parameters."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Recorded Losses</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1">
            {totalMort > 0 ? formatNumber(totalMort, 0) : '0'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Mortality Rate</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#B45309] mt-1">
            {formatPercent(overallMortRate, 1)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Survival Rate</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#1A7A5E] mt-1">
            {formatPercent(overallSurvRate, 1)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Mortality–DO Correlation (r)</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#164E56] mt-1">
            {corrDo !== null ? corrDo.toFixed(3) : 'Not available'}
          </p>
          <p className="text-[11px] text-[#647B86] mt-0.5">n = {waterMortalityPairs.length} paired pond-months</p>
        </div>
      </div>

      {/* Statistical Association Disclaimer */}
      <div className="bg-white border border-[#DCE5E5] rounded-lg px-5 py-3.5 flex items-start gap-3 text-[12.5px] text-[#435B66]">
        <AlertCircle className="w-4 h-4 text-[#164E56] mt-0.5 shrink-0" />
        <div>
          <strong className="text-[#102A36]">Association vs. Causation: </strong>
          Pearson correlation coefficients (DO: <span className="font-mono">{corrDo ?? 'N/A'}</span>,
          Ammonia: <span className="font-mono">{corrAmmonia ?? 'N/A'}</span>) reflect co-variation
          observed in the selected records only. They do <strong>not</strong> establish causal
          relationships; unmeasured factors (handling, pathogens, stocking density, sampling error)
          may explain mortality patterns.
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-6" title="Monthly Mortality Trend" subtitle="Recorded fish deaths by month">
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthly}>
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
                  fillOpacity={0.4}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-6"
          title="Dissolved Oxygen vs. Monthly Mortality (Exploratory)"
          subtitle="Each point represents one pond-month with both water and mortality records"
        >
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis
                  type="number"
                  dataKey="meanDo"
                  name="Mean DO"
                  unit=" mg/L"
                  tick={{ fontSize: 11.5, fill: '#5B727D' }}
                />
                <YAxis
                  type="number"
                  dataKey="mortality"
                  name="Mortality"
                  unit=" fish"
                  tick={{ fontSize: 11.5, fill: '#5B727D' }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Scatter name="Pond-Month" data={waterMortalityPairs} fill="#164E56" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-6" title="Mortality Rate by Pond (%)" noPadding>
          <DataTable
            rows={byPond}
            columns={[
              { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono font-medium">{r.pondCode}</span> },
              { key: 'stocked', label: 'Stocked', align: 'right', render: (r) => formatNumber(r.stocked, 0) },
              { key: 'losses', label: 'Losses', align: 'right', render: (r) => formatNumber(r.losses, 0) },
              {
                key: 'mortRate',
                label: 'Mortality %',
                align: 'right',
                render: (r) => (r.mortRate !== null ? formatPercent(r.mortRate, 1) : 'Not available'),
              },
              {
                key: 'survRate',
                label: 'Survival %',
                align: 'right',
                render: (r) => (r.survRate !== null ? formatPercent(r.survRate, 1) : 'Not available'),
              },
            ]}
            exportFilename="aquametrics_mortality_by_pond.csv"
          />
        </Panel>

        <Panel className="lg:col-span-6" title="Suspected Causes Distribution">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={causesSummary} layout="vertical" margin={{ left: 20, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis type="number" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis type="category" dataKey="cause" width={155} tick={{ fontSize: 11, fill: '#102A36' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Fish Lost" fill="#102A36" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
