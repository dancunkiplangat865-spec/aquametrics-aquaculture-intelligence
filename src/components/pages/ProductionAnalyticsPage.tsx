import React, { useMemo } from 'react';
import {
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
import type { AquaMetricsDataset } from '../../types/aquametrics';
import { buildMonthlySummary } from '../../utils/analytics';
import { formatMonthShort, formatNumber } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro } from '../ui/Primitives';

export function ProductionAnalyticsPage({ dataset }: { dataset: AquaMetricsDataset }) {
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
      const stockedCount = dataset.batches
        .filter((b) => b.pondId === p.id)
        .reduce((s, b) => s + b.initialCount, 0);
      const harvestedCount = dataset.harvestSales
        .filter((h) => h.pondId === p.id)
        .reduce((s, h) => s + h.fishCount, 0);
      const harvestKg = dataset.harvestSales
        .filter((h) => h.pondId === p.id)
        .reduce((s, h) => s + h.biomassKg, 0);
      const yieldPerSqm = p.areaSqm > 0 && harvestKg > 0 ? harvestKg / p.areaSqm : null;

      return {
        id: p.id,
        pond: p.code,
        name: p.name,
        species: p.species.split(' (')[0],
        stockedCount,
        harvestedCount,
        harvestKg: Math.round(harvestKg * 10) / 10,
        yieldPerSqm: yieldPerSqm !== null ? Math.round(yieldPerSqm * 100) / 100 : null,
      };
    });
  }, [dataset]);

  const bySpecies = useMemo(() => {
    const map = new Map<string, { species: string; stockedCount: number; harvestedKg: number; batches: number }>();
    dataset.batches.forEach((b) => {
      const key = b.species.split(' (')[0];
      if (!map.has(key)) map.set(key, { species: key, stockedCount: 0, harvestedKg: 0, batches: 0 });
      const row = map.get(key)!;
      row.stockedCount += b.initialCount;
      row.batches += 1;
    });
    dataset.harvestSales.forEach((h) => {
      const key = h.species.split(' (')[0];
      if (!map.has(key)) map.set(key, { species: key, stockedCount: 0, harvestedKg: 0, batches: 0 });
      map.get(key)!.harvestedKg += h.biomassKg;
    });
    return Array.from(map.values()).map((r) => ({
      ...r,
      harvestedKg: Math.round(r.harvestedKg * 10) / 10,
    }));
  }, [dataset]);

  const totalStocked = dataset.batches.reduce((s, b) => s + b.initialCount, 0);
  const totalHarvestKg = dataset.harvestSales.reduce((s, h) => s + h.biomassKg, 0);
  const totalHarvestedCount = dataset.harvestSales.reduce((s, h) => s + h.fishCount, 0);
  const totalArea = dataset.ponds.reduce((s, p) => s + p.areaSqm, 0);

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Production Analytics"
        description="Compare stocking volumes, harvested biomass, yield per square metre, pond output, and species performance across dated production periods."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Fish Stocked</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1.5">
            {totalStocked > 0 ? formatNumber(totalStocked, 0) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Fish Harvested</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1.5">
            {totalHarvestedCount > 0 ? formatNumber(totalHarvestedCount, 0) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Harvested Biomass (kg)</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#164E56] mt-1.5">
            {totalHarvestKg > 0 ? formatNumber(totalHarvestKg, 1) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Average Yield (kg/m²)</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#248A78] mt-1.5">
            {totalArea > 0 && totalHarvestKg > 0
              ? formatNumber(totalHarvestKg / totalArea, 2)
              : 'Not available'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Monthly Production & Stocking Trend"
          subtitle="Harvested biomass (kg) versus fish stocked per month"
        >
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar yAxisId="left" dataKey="harvestKg" name="Harvest Biomass (kg)" fill="#164E56" radius={[3, 3, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="stockedCount"
                  name="Stocked Count (fish)"
                  stroke="#248A78"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Production by Species"
          subtitle="Recorded harvest biomass split across stocked species"
        >
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySpecies} layout="vertical" margin={{ left: 16, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis type="number" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
                <YAxis type="category" dataKey="species" width={110} tick={{ fontSize: 11.5, fill: '#102A36' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="harvestedKg" name="Harvested Biomass (kg)" fill="#248A78" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel
        title="Harvested Biomass by Pond"
        subtitle="Stocked vs harvested fish counts and harvested weight per rearing unit"
      >
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byPond}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
              <XAxis dataKey="pond" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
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
              <Bar dataKey="stockedCount" name="Stocked Fish" fill="#9BB0B3" radius={[3, 3, 0, 0]} />
              <Bar dataKey="harvestedCount" name="Harvested Fish" fill="#164E56" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Pond-Level Production Breakdown" noPadding>
        <DataTable
          rows={byPond}
          columns={[
            { key: 'pond', label: 'Code', render: (r) => <span className="font-mono font-medium">{r.pond}</span> },
            { key: 'name', label: 'Pond Name', render: (r) => r.name },
            { key: 'species', label: 'Species', render: (r) => r.species },
            { key: 'stockedCount', label: 'Stocked (fish)', align: 'right', render: (r) => formatNumber(r.stockedCount, 0) },
            { key: 'harvestedCount', label: 'Harvested (fish)', align: 'right', render: (r) => formatNumber(r.harvestedCount, 0) },
            { key: 'harvestKg', label: 'Biomass (kg)', align: 'right', render: (r) => formatNumber(r.harvestKg, 1) },
            {
              key: 'yieldPerSqm',
              label: 'Yield (kg/m²)',
              align: 'right',
              render: (r) => (r.yieldPerSqm !== null ? formatNumber(r.yieldPerSqm, 2) : 'Not available'),
            },
          ]}
          exportFilename="aquametrics_production_by_pond.csv"
        />
      </Panel>
    </div>
  );
}
