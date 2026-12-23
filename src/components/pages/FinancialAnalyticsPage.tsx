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
import { Info } from 'lucide-react';
import type { AquaMetricsDataset } from '../../types/aquametrics';
import { buildMonthlySummary } from '../../utils/analytics';
import { formatCurrencyKES, formatMonthShort, formatPercent } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro } from '../ui/Primitives';

export function FinancialAnalyticsPage({ dataset }: { dataset: AquaMetricsDataset }) {
  const monthly = useMemo(
    () =>
      buildMonthlySummary(dataset).map((m) => ({
        ...m,
        monthLabel: formatMonthShort(m.month),
      })),
    [dataset],
  );

  const totalRevenue = dataset.harvestSales.reduce((s, h) => s + h.grossRevenueKes, 0);
  const totalFeedCost = dataset.feedLogs.reduce((s, f) => s + f.totalCostKes, 0);
  const nonFeedExpenses = dataset.expenses.filter((e) => !e.includesFeed);
  const totalOtherExpenses = nonFeedExpenses.reduce((s, e) => s + e.amountKes, 0);
  const totalOperatingCosts = totalFeedCost + totalOtherExpenses;
  const operatingResult = totalRevenue - totalOperatingCosts;
  const totalHarvestKg = dataset.harvestSales.reduce((s, h) => s + h.biomassKg, 0);
  const costPerHarvestKg = totalHarvestKg > 0 ? totalOperatingCosts / totalHarvestKg : null;
  const feedSharePct = totalOperatingCosts > 0 ? (totalFeedCost / totalOperatingCosts) * 100 : null;
  const skippedFeedFlagCount = dataset.expenses.filter((e) => e.includesFeed).length;

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    if (totalFeedCost > 0) map.set('Feed Expenditure', totalFeedCost);
    nonFeedExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amountKes);
    });
    return Array.from(map.entries())
      .map(([category, amountKes], idx) => ({
        id: `cat-${idx}`,
        category,
        amountKes,
        sharePct: totalOperatingCosts > 0 ? (amountKes / totalOperatingCosts) * 100 : 0,
      }))
      .sort((a, b) => b.amountKes - a.amountKes);
  }, [totalFeedCost, nonFeedExpenses, totalOperatingCosts]);

  const byPond = useMemo(() => {
    return dataset.ponds.map((p) => {
      const revenue = dataset.harvestSales
        .filter((h) => h.pondId === p.id)
        .reduce((s, h) => s + h.grossRevenueKes, 0);
      const feedCost = dataset.feedLogs
        .filter((f) => f.pondId === p.id)
        .reduce((s, f) => s + f.totalCostKes, 0);
      const directOther = nonFeedExpenses
        .filter((e) => e.pondId === p.id)
        .reduce((s, e) => s + e.amountKes, 0);
      return {
        id: p.id,
        pondCode: p.code,
        revenue,
        feedCost,
        directOther,
        contribution: revenue - feedCost - directOther,
      };
    });
  }, [dataset, nonFeedExpenses]);

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Financial Analytics"
        description="Consolidated farm revenue, feed expenditure, operating expenses, unit production costs, and net operating results with explicit double-counting protection."
      />

      <div className="bg-white border border-[#DCE5E5] rounded-lg px-5 py-3.5 flex items-start gap-3 text-[12.5px] text-[#435B66]">
        <Info className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
        <div>
          <strong className="text-[#102A36]">Calculation Definition: </strong>
          Total Operating Costs = Feed Log Expenditure + Non-Feed Operating Expenses.{' '}
          {skippedFeedFlagCount > 0
            ? `${skippedFeedFlagCount} expense row(s) flagged as already including feed were excluded to prevent double counting.`
            : 'Rows flagged as including feed are automatically excluded from non-feed operating costs to avoid double counting.'}{' '}
          Operating Result excludes depreciation, taxes, and financing charges unless logged in
          expenses.
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Revenue</p>
          <p className="font-mono tabular-nums text-[19px] font-semibold text-[#102A36] mt-1.5">
            {totalRevenue > 0 ? formatCurrencyKES(totalRevenue) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Feed Expenditure</p>
          <p className="font-mono tabular-nums text-[19px] font-semibold text-[#102A36] mt-1.5">
            {formatCurrencyKES(totalFeedCost)}
          </p>
          <p className="text-[11px] text-[#647B86] mt-0.5">
            {feedSharePct !== null ? `${feedSharePct.toFixed(1)}% of op. costs` : '—'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Other Operating Costs</p>
          <p className="font-mono tabular-nums text-[19px] font-semibold text-[#102A36] mt-1.5">
            {formatCurrencyKES(totalOtherExpenses)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Cost / kg Harvested</p>
          <p className="font-mono tabular-nums text-[19px] font-semibold text-[#164E56] mt-1.5">
            {costPerHarvestKg !== null ? formatCurrencyKES(costPerHarvestKg) : 'Not available'}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Operating Result</p>
          <p
            className={`font-mono tabular-nums text-[19px] font-semibold mt-1.5 ${
              operatingResult >= 0 ? 'text-[#1A7A5E]' : 'text-[#B91C1C]'
            }`}
          >
            {formatCurrencyKES(operatingResult)}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Monthly Financial Performance (KES)"
          subtitle="Revenue, total operating costs, and monthly operating result"
        >
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthly}>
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
                <Bar dataKey="revenueKes" name="Revenue" fill="#248A78" radius={[3, 3, 0, 0]} />
                <Bar dataKey="totalCostKes" name="Operating Costs" fill="#102A36" radius={[3, 3, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="operatingResultKes"
                  name="Operating Result"
                  stroke="#B45309"
                  strokeWidth={2.2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Operating Costs by Category"
          subtitle="Feed expenditure combined with deduplicated operating categories"
        >
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} layout="vertical" margin={{ left: 25, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#5B727D' }}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                />
                <YAxis type="category" dataKey="category" width={135} tick={{ fontSize: 11, fill: '#102A36' }} />
                <Tooltip
                  formatter={(v) => formatCurrencyKES(Number(v))}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DCE5E5',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amountKes" name="Cost (KES)" fill="#164E56" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Pond-Level Direct Contribution"
          subtitle="Excludes unallocated farm-wide shared overheads (labour, energy, maintenance)"
          noPadding
        >
          <DataTable
            rows={byPond}
            columns={[
              { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono font-medium">{r.pondCode}</span> },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => formatCurrencyKES(r.revenue) },
              { key: 'feedCost', label: 'Feed Cost', align: 'right', render: (r) => formatCurrencyKES(r.feedCost) },
              { key: 'directOther', label: 'Direct Other', align: 'right', render: (r) => formatCurrencyKES(r.directOther) },
              {
                key: 'contribution',
                label: 'Contribution',
                align: 'right',
                render: (r) => (
                  <span className={r.contribution >= 0 ? 'text-[#1A7A5E] font-medium' : 'text-[#B91C1C] font-medium'}>
                    {formatCurrencyKES(r.contribution)}
                  </span>
                ),
              },
            ]}
            exportFilename="aquametrics_pond_financials.csv"
          />
        </Panel>

        <Panel className="lg:col-span-5" title="Cost Category Summary" noPadding>
          <DataTable
            rows={byCategory}
            columns={[
              { key: 'category', label: 'Category', render: (r) => r.category },
              { key: 'amountKes', label: 'Amount (KES)', align: 'right', render: (r) => formatCurrencyKES(r.amountKes) },
              { key: 'sharePct', label: 'Share', align: 'right', render: (r) => formatPercent(r.sharePct, 1) },
            ]}
            pageSize={8}
            exportFilename="aquametrics_expense_categories.csv"
          />
        </Panel>
      </div>
    </div>
  );
}
