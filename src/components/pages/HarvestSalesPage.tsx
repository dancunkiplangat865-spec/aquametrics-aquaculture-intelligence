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
import { formatCurrencyKES, formatMonthShort, formatNumber } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro } from '../ui/Primitives';

export function HarvestSalesPage({ dataset }: { dataset: AquaMetricsDataset }) {
  const monthly = useMemo(
    () =>
      buildMonthlySummary(dataset).map((m) => ({
        ...m,
        monthLabel: formatMonthShort(m.month),
      })),
    [dataset],
  );

  const byPond = useMemo(() => {
    const map = new Map<string, { pondCode: string; biomassKg: number; revenueKes: number }>();
    dataset.harvestSales.forEach((h) => {
      const code = dataset.ponds.find((p) => p.id === h.pondId)?.code ?? h.pondId;
      if (!map.has(code)) map.set(code, { pondCode: code, biomassKg: 0, revenueKes: 0 });
      const row = map.get(code)!;
      row.biomassKg += h.biomassKg;
      row.revenueKes += h.grossRevenueKes;
    });
    return Array.from(map.values()).map((r) => ({
      ...r,
      biomassKg: Math.round(r.biomassKg * 10) / 10,
    }));
  }, [dataset]);

  const byCustomer = useMemo(() => {
    const map = new Map<string, { customer: string; biomassKg: number; revenueKes: number; orders: number }>();
    dataset.harvestSales.forEach((h) => {
      if (!map.has(h.customer)) {
        map.set(h.customer, { customer: h.customer, biomassKg: 0, revenueKes: 0, orders: 0 });
      }
      const row = map.get(h.customer)!;
      row.biomassKg += h.biomassKg;
      row.revenueKes += h.grossRevenueKes;
      row.orders += 1;
    });
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        biomassKg: Math.round(r.biomassKg * 10) / 10,
      }))
      .sort((a, b) => b.revenueKes - a.revenueKes);
  }, [dataset.harvestSales]);

  const totalBiomass = dataset.harvestSales.reduce((s, h) => s + h.biomassKg, 0);
  const totalRevenue = dataset.harvestSales.reduce((s, h) => s + h.grossRevenueKes, 0);
  const totalFish = dataset.harvestSales.reduce((s, h) => s + h.fishCount, 0);
  const avgPricePerKg = totalBiomass > 0 ? totalRevenue / totalBiomass : null;
  const avgHarvestWeightG = totalFish > 0 ? (totalBiomass * 1000) / totalFish : null;

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Harvest & Sales Analytics"
        description="Evaluate harvested biomass, market weight, buyer channels, realized selling prices per kilogram, and gross sales revenue across ponds and production dates."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Biomass Sold</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1">
            {totalBiomass > 0 ? `${formatNumber(totalBiomass, 1)} kg` : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Gross Sales Revenue</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#248A78] mt-1">
            {totalRevenue > 0 ? formatCurrencyKES(totalRevenue) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Weighted Avg Selling Price</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#164E56] mt-1">
            {avgPricePerKg !== null ? `${formatCurrencyKES(avgPricePerKg)}/kg` : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Mean Harvest Weight</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1">
            {avgHarvestWeightG !== null ? `${formatNumber(avgHarvestWeightG, 1)} g` : 'Not available'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel className="lg:col-span-7" title="Monthly Harvest Biomass & Revenue" subtitle="Gross sales (KES) paired with harvested live weight (kg)">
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
                <Bar yAxisId="left" dataKey="harvestKg" name="Biomass (kg)" fill="#164E56" radius={[3, 3, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="revenueKes"
                  name="Revenue (KES)"
                  stroke="#248A78"
                  strokeWidth={2.2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-5" title="Sales Revenue by Pond" subtitle="Gross sales attributed to rearing units">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPond}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis dataKey="pondCode" tick={{ fontSize: 11.5, fill: '#5B727D' }} />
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
                <Bar dataKey="revenueKes" name="Revenue (KES)" fill="#248A78" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Sales by Customer" noPadding>
        <DataTable
          rows={byCustomer.map((r, i) => ({ ...r, id: `cust-${i}` }))}
          columns={[
            { key: 'customer', label: 'Buyer / Channel', render: (r) => r.customer },
            { key: 'orders', label: 'Transactions', align: 'right', render: (r) => formatNumber(r.orders, 0) },
            { key: 'biomassKg', label: 'Biomass (kg)', align: 'right', render: (r) => formatNumber(r.biomassKg, 1) },
            { key: 'revenueKes', label: 'Gross Revenue (KES)', align: 'right', render: (r) => formatCurrencyKES(r.revenueKes) },
          ]}
          exportFilename="aquametrics_sales_by_customer.csv"
        />
      </Panel>

      <Panel title="Harvest Transaction Ledger" noPadding>
        <DataTable
          rows={[...dataset.harvestSales].sort((a, b) => b.date.localeCompare(a.date))}
          columns={[
            { key: 'date', label: 'Harvest Date', render: (r) => <span className="font-mono">{r.date}</span> },
            {
              key: 'pondId',
              label: 'Pond',
              render: (r) => <span className="font-mono">{dataset.ponds.find((p) => p.id === r.pondId)?.code ?? r.pondId}</span>,
            },
            { key: 'species', label: 'Species', render: (r) => r.species.split(' (')[0] },
            { key: 'harvestType', label: 'Type', render: (r) => r.harvestType },
            { key: 'fishCount', label: 'Count', align: 'right', render: (r) => formatNumber(r.fishCount, 0) },
            { key: 'biomassKg', label: 'Biomass (kg)', align: 'right', render: (r) => formatNumber(r.biomassKg, 1) },
            { key: 'pricePerKgKes', label: 'Price/kg', align: 'right', render: (r) => formatCurrencyKES(r.pricePerKgKes) },
            { key: 'grossRevenueKes', label: 'Revenue (KES)', align: 'right', render: (r) => formatCurrencyKES(r.grossRevenueKes) },
          ]}
          exportFilename="aquametrics_harvest_ledger.csv"
        />
      </Panel>
    </div>
  );
}
