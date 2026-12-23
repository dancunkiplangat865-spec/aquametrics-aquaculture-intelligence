import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import type { AquaMetricsDataset, WaterThresholds } from '../../types/aquametrics';
import {
  computeBatchWeightGainKg,
  computeExecutiveKPIs,
  computePearsonCorrelation,
  evaluateWaterReadingStatus,
} from '../../utils/analytics';
import { downloadTextReport, formatCurrencyKES, formatNumber } from '../../utils/format';
import { Panel, SectionIntro } from '../ui/Primitives';

export function ResearchCentrePage({
  dataset,
  thresholds,
}: {
  dataset: AquaMetricsDataset;
  thresholds: WaterThresholds;
}) {
  const kpis = useMemo(() => computeExecutiveKPIs(dataset), [dataset]);

  const observations = useMemo(() => {
    // 1. Feed efficiency across ponds
    const pondFcr = dataset.ponds
      .map((p) => {
        const batches = dataset.batches.filter((b) => b.pondId === p.id);
        let feed = 0;
        let gain = 0;
        batches.forEach((b) => {
          const bf = dataset.feedLogs
            .filter((f) => f.batchId === b.id)
            .reduce((s, f) => s + f.quantityKg, 0);
          const { gainKg } = computeBatchWeightGainKg(dataset, b.id);
          if (bf > 0 && gainKg && gainKg > 0) {
            feed += bf;
            gain += gainKg;
          }
        });
        return { code: p.code, fcr: gain > 0 ? feed / gain : null };
      })
      .filter((x): x is { code: string; fcr: number } => x.fcr !== null)
      .sort((a, b) => a.fcr - b.fcr);

    // 2. Mortality vs DO association
    const pairs: { doVal: number; mort: number }[] = [];
    dataset.mortalityLogs.forEach((m) => {
      const month = m.date.slice(0, 7);
      const wqs = dataset.waterQuality
        .filter((w) => w.pondId === m.pondId && w.date.startsWith(month) && w.dissolvedOxygenMgL !== null)
        .map((w) => w.dissolvedOxygenMgL!);
      if (wqs.length) {
        pairs.push({ doVal: wqs.reduce((a, b) => a + b, 0) / wqs.length, mort: m.count });
      }
    });
    const doMortCorr = computePearsonCorrelation(
      pairs.map((p) => p.doVal),
      pairs.map((p) => p.mort),
    );

    // 3. Water quality threshold exceedances
    const exceedanceCount = dataset.waterQuality.filter(
      (r) => evaluateWaterReadingStatus(r, thresholds).level !== 'nominal',
    ).length;

    // 4. Highest biomass pond
    const pondHarvest = dataset.ponds
      .map((p) => ({
        code: p.code,
        kg: dataset.harvestSales
          .filter((h) => h.pondId === p.id)
          .reduce((s, h) => s + h.biomassKg, 0),
      }))
      .sort((a, b) => b.kg - a.kg);

    // 5. Feed cost share
    const totalFeedCost = dataset.feedLogs.reduce((s, f) => s + f.totalCostKes, 0);
    const nonFeedCost = dataset.expenses
      .filter((e) => !e.includesFeed)
      .reduce((s, e) => s + e.amountKes, 0);
    const totalOpCost = totalFeedCost + nonFeedCost;
    const feedPct = totalOpCost > 0 ? (totalFeedCost / totalOpCost) * 100 : null;

    return [
      {
        q: '1. How does feeding efficiency vary across ponds?',
        answer:
          pondFcr.length >= 2
            ? `Across ${pondFcr.length} pond(s) with compatible feed and biomass data, observed FCR ranges from ${pondFcr[0].fcr.toFixed(2)} (${pondFcr[0].code}) to ${pondFcr[pondFcr.length - 1].fcr.toFixed(2)} (${pondFcr[pondFcr.length - 1].code}).`
            : 'Insufficient compatible feed and biomass records across multiple ponds to compare FCR.',
      },
      {
        q: '2. Which operational factors are associated with higher mortality?',
        answer:
          doMortCorr !== null
            ? `Across ${pairs.length} paired pond-months, mean dissolved oxygen and monthly mortality show a Pearson correlation of r = ${doMortCorr.toFixed(3)}. This indicates statistical association only and does not prove causation.`
            : 'Insufficient paired water-quality and mortality records (minimum n = 4 required) to compute correlation.',
      },
      {
        q: '3. How does water quality vary across production periods?',
        answer:
          dataset.waterQuality.length > 0
            ? `Out of ${dataset.waterQuality.length} water-quality readings analyzed against "${thresholds.label}", ${exceedanceCount} reading(s) crossed warning or critical reference thresholds.`
            : 'No water-quality readings are available in the current dataset.',
      },
      {
        q: '4. Which ponds demonstrate higher recorded harvest output?',
        answer:
          pondHarvest.length > 0 && pondHarvest[0].kg > 0
            ? `Pond ${pondHarvest[0].code} recorded the highest harvested biomass at ${formatNumber(pondHarvest[0].kg, 1)} kg across the filtered timeframe.`
            : 'No completed or partial harvest records are available in the current filter scope.',
      },
      {
        q: '5. What factors influence feed costs and operating performance?',
        answer:
          feedPct !== null
            ? `Feed expenditure (${formatCurrencyKES(totalFeedCost)}) represents ${feedPct.toFixed(1)}% of total deduplicated operating costs (${formatCurrencyKES(totalOpCost)}).`
            : 'No expense or feed cost records are available to compute operating cost structure.',
      },
    ];
  }, [dataset, thresholds]);

  const dataQualityChecks = useMemo(() => {
    const nullDo = dataset.waterQuality.filter((w) => w.dissolvedOxygenMgL === null).length;
    const nullPh = dataset.waterQuality.filter((w) => w.ph === null).length;
    const nullAmmonia = dataset.waterQuality.filter((w) => w.ammoniaMgL === null).length;
    const batchesNoSamples = dataset.batches.filter(
      (b) => !dataset.growthSamples.some((g) => g.batchId === b.id),
    ).length;
    const duplicateExpenseRisk = dataset.expenses.filter((e) => e.includesFeed).length;

    return [
      { label: 'Data provenance status', value: dataset.source === 'synthetic_demo' ? 'Synthetic Demonstration Workbook' : dataset.source === 'supabase' ? 'Connected Supabase PostgreSQL' : 'Unconnected' },
      { label: 'Water readings missing DO', value: `${nullDo} / ${dataset.waterQuality.length}` },
      { label: 'Water readings missing pH', value: `${nullPh} / ${dataset.waterQuality.length}` },
      { label: 'Water readings missing Ammonia', value: `${nullAmmonia} / ${dataset.waterQuality.length}` },
      { label: 'Batches lacking biometric weight samples', value: `${batchesNoSamples} / ${dataset.batches.length}` },
      { label: 'Expenses flagged as including feed (excluded from double count)', value: `${duplicateExpenseRisk}` },
    ];
  }, [dataset]);

  const handleDownloadBrief = () => {
    const lines = [
      'AQUAMETRICS — ANALYTICAL RESEARCH BRIEF',
      `Generated: ${new Date().toISOString()}`,
      `Data Source: ${dataset.sourceLabel}`,
      `Threshold Profile: ${thresholds.label}`,
      '',
      'KEY PERFORMANCE INDICATORS',
      ...Object.values(kpis).map((k) => `- ${k.label}: ${k.available ? `${k.formatted} ${k.unit !== 'KES' && k.unit !== '%' ? k.unit : ''}` : 'Not available'}`),
      '',
      'RESEARCH QUESTIONS & EMPIRICAL OBSERVATIONS',
      ...observations.flatMap((o) => [o.q, `  ${o.answer}`, '']),
      'DATA QUALITY CHECKS',
      ...dataQualityChecks.map((d) => `- ${d.label}: ${d.value}`),
      '',
      'LIMITATIONS',
      '- Synthetic demonstration records are NOT verified farm observations.',
      '- Correlation metrics reflect statistical association, not causal proof.',
      '- Water-quality thresholds are configurable operational guides and vary by species, stocking density, and farming system.',
    ];
    downloadTextReport('aquametrics_research_brief.txt', lines.join('\n'));
  };

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Research Centre & Methodology"
        description="Structured research questions, transparent KPI definitions, data completeness audits, and methodological limitations generated solely from available records."
        actions={
          <button
            type="button"
            onClick={handleDownloadBrief}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download Research Brief
          </button>
        }
      />

      {/* Research Questions */}
      <Panel title="Research Questions & Available Evidence" subtitle="Answers computed strictly from the current filtered dataset">
        <div className="divide-y divide-[#E6EEEE]">
          {observations.map((item) => (
            <div key={item.q} className="py-4 first:pt-0 last:pb-0">
              <h3 className="font-display text-[14.5px] font-semibold text-[#102A36]">{item.q}</h3>
              <p className="text-[13.5px] text-[#435B66] mt-1.5 leading-relaxed">{item.answer}</p>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* KPI Definitions */}
        <Panel className="lg:col-span-7" title="KPI Definitions & Calculation Methods">
          <div className="divide-y divide-[#E6EEEE]">
            {Object.values(kpis).map((k) => (
              <div key={k.label} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[#102A36]">{k.label}</span>
                  <span className="font-mono tabular-nums text-[12.5px] text-[#164E56]">
                    {k.formatted}
                  </span>
                </div>
                <p className="text-[12.5px] text-[#5B727D] mt-0.5 leading-relaxed">{k.definition}</p>
              </div>
            ))}
          </div>
        </Panel>

        {/* Data quality & limitations */}
        <div className="lg:col-span-5 space-y-5">
          <Panel title="Data Quality & Completeness Checks">
            <dl className="divide-y divide-[#E6EEEE] text-[12.5px]">
              {dataQualityChecks.map((d) => (
                <div key={d.label} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <dt className="text-[#516873]">{d.label}</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#102A36] text-right shrink-0">
                    {d.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Research Limitations">
            <ul className="space-y-2 text-[12.5px] text-[#435B66] leading-relaxed list-disc pl-4">
              <li>
                Active synthetic demonstration records illustrate analytical workflows and must not
                be cited as empirical Kenyan aquaculture findings.
              </li>
              <li>
                Correlations between mortality and water parameters indicate statistical association,
                not confirmed causation.
              </li>
              <li>
                Bi-weekly manual water sampling may miss transient overnight dissolved oxygen drops
                that drive fish stress.
              </li>
              <li>
                Active unharvested batches rely on biometric weight sampling estimates rather than
                complete harvest weigh-outs.
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
