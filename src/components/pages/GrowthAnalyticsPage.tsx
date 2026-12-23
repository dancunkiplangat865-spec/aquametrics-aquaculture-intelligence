import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AquaMetricsDataset } from '../../types/aquametrics';
import { computeSpecificGrowthRate } from '../../utils/analytics';
import { formatMonthShort, formatNumber } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

const LINE_COLORS = ['#102A36', '#248A78', '#164E56', '#B45309', '#2563EB', '#64748B'];

export function GrowthAnalyticsPage({ dataset }: { dataset: AquaMetricsDataset }) {
  const batchSummaries = useMemo(() => {
    return dataset.batches.map((b) => {
      const pond = dataset.ponds.find((p) => p.id === b.pondId);
      const samples = dataset.growthSamples
        .filter((g) => g.batchId === b.id)
        .sort((a, c) => a.date.localeCompare(c.date));
      const first = samples[0];
      const latest = samples[samples.length - 1];
      const initialW = first ? first.avgWeightG : b.initialAvgWeightG;
      const finalW = latest ? latest.avgWeightG : null;
      const weightGain = finalW !== null ? Math.round((finalW - initialW) * 10) / 10 : null;
      const sgr =
        first && latest && samples.length >= 2
          ? computeSpecificGrowthRate(first.avgWeightG, latest.avgWeightG, first.date, latest.date)
          : null;

      const isCatfish = b.species.toLowerCase().includes('catfish');
      const targetWeight = isCatfish ? 550 : 350;
      let readiness: { level: 'nominal' | 'warning' | 'neutral'; label: string } = {
        level: 'neutral',
        label: 'Insufficient data',
      };
      if (b.status === 'Harvested') {
        readiness = { level: 'nominal', label: 'Harvested' };
      } else if (finalW !== null) {
        if (finalW >= targetWeight) readiness = { level: 'nominal', label: `Ready (≥${targetWeight} g)` };
        else if (finalW >= targetWeight * 0.75) readiness = { level: 'warning', label: 'Approaching target' };
        else readiness = { level: 'neutral', label: 'Grow-out phase' };
      }

      return {
        id: b.id,
        batchCode: b.batchCode,
        pondCode: pond?.code ?? b.pondId,
        species: b.species.split(' (')[0],
        samplesCount: samples.length,
        initialWeightG: initialW,
        latestWeightG: finalW,
        weightGainG: weightGain,
        sgrPctDay: sgr,
        latestSampleDate: latest?.date ?? null,
        readiness,
      };
    });
  }, [dataset]);

  const growthCurves = useMemo(() => {
    const months = Array.from(
      new Set(dataset.growthSamples.map((g) => g.date.slice(0, 7))),
    ).sort();

    return months.map((m) => {
      const point: Record<string, string | number | null> = { monthLabel: formatMonthShort(m) };
      dataset.batches.forEach((b) => {
        const match = dataset.growthSamples.find(
          (g) => g.batchId === b.id && g.date.startsWith(m),
        );
        if (match) point[b.batchCode] = match.avgWeightG;
      });
      return point;
    });
  }, [dataset]);

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Growth Analytics & Harvest Readiness"
        description="Track mean fish body weight trajectories, weight gain, Specific Growth Rate (SGR), and indicative harvest readiness based strictly on dated biometric sampling records."
      />

      <div className="bg-white border border-[#DCE5E5] rounded-lg px-5 py-3.5 text-[12.5px] text-[#435B66]">
        <strong className="text-[#102A36]">SGR Formula: </strong>
        <span className="font-mono text-[12px]">
          SGR (%/day) = [(ln(W₂) − ln(W₁)) ÷ Δdays] × 100
        </span>
        . Calculated only when at least two positive dated sampling weights exist for a batch.
        Indicative harvest readiness targets default to 350 g (Nile Tilapia) and 550 g (African
        Catfish) and vary by market buyer specifications.
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Average Fish Weight Growth Curves (g)"
          subtitle="Monthly biometric sampling progression by batch"
        >
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={growthCurves}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis tick={{ fontSize: 11.5, fill: '#5B727D' }} unit=" g" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                {dataset.batches.map((b, i) => (
                  <Line
                    key={b.id}
                    type="monotone"
                    dataKey={b.batchCode}
                    stroke={LINE_COLORS[i % LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Batch Specific Growth Rate Comparison"
          subtitle="SGR (%/day) across batches with ≥2 dated observations"
        >
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={batchSummaries.filter((b) => b.sgrPctDay !== null)}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="batchCode" tick={{ fontSize: 11, fill: '#5B727D' }} />
                <YAxis tick={{ fontSize: 11.5, fill: '#5B727D' }} unit="%" />
                <Tooltip
                  formatter={(v) => [`${Number(v).toFixed(2)} %/day`, 'SGR']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="sgrPctDay" name="SGR (%/day)" fill="#248A78" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Batch Growth & Readiness Summary" noPadding>
        <DataTable
          rows={batchSummaries}
          columns={[
            { key: 'batchCode', label: 'Batch', render: (r) => <span className="font-mono font-medium">{r.batchCode}</span> },
            { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono">{r.pondCode}</span> },
            { key: 'species', label: 'Species', render: (r) => r.species },
            { key: 'samplesCount', label: 'Samples', align: 'right', render: (r) => formatNumber(r.samplesCount, 0) },
            { key: 'initialWeightG', label: 'Initial (g)', align: 'right', render: (r) => formatNumber(r.initialWeightG, 1) },
            {
              key: 'latestWeightG',
              label: 'Latest (g)',
              align: 'right',
              render: (r) => (r.latestWeightG !== null ? formatNumber(r.latestWeightG, 1) : 'Not available'),
            },
            {
              key: 'weightGainG',
              label: 'Gain (g)',
              align: 'right',
              render: (r) => (r.weightGainG !== null ? formatNumber(r.weightGainG, 1) : 'Not available'),
            },
            {
              key: 'sgrPctDay',
              label: 'SGR (%/day)',
              align: 'right',
              render: (r) => (r.sgrPctDay !== null ? formatNumber(r.sgrPctDay, 2) : 'Not available'),
            },
            {
              key: 'readiness',
              label: 'Harvest Readiness',
              sortValue: (r) => r.readiness.label,
              render: (r) => <StatusText level={r.readiness.level} label={r.readiness.label} />,
            },
          ]}
          exportFilename="aquametrics_growth_summary.csv"
        />
      </Panel>
    </div>
  );
}
