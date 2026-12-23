import type {
  AquaMetricsDataset,
  GlobalFilters,
  KPIValue,
  WaterQualityReading,
  WaterThresholds,
} from '../types/aquametrics';
import { formatCurrencyKES, formatNumber, formatPercent } from './format';

export function filterDataset(dataset: AquaMetricsDataset, filters: GlobalFilters): AquaMetricsDataset {
  const pondMatches = (pondId: string | null | undefined) =>
    !filters.pondId || filters.pondId === 'all' || pondId === filters.pondId;

  const matchingBatchIds = new Set(
    dataset.batches
      .filter((b) => {
        if (filters.pondId && filters.pondId !== 'all' && b.pondId !== filters.pondId) return false;
        if (filters.batchId && filters.batchId !== 'all' && b.id !== filters.batchId) return false;
        if (filters.species && filters.species !== 'all' && b.species !== filters.species) return false;
        return true;
      })
      .map((b) => b.id),
  );

  const matchingPondIds = new Set(
    dataset.ponds
      .filter((p) => {
        if (filters.pondId && filters.pondId !== 'all' && p.id !== filters.pondId) return false;
        if (filters.species && filters.species !== 'all' && p.species !== filters.species) return false;
        return true;
      })
      .map((p) => p.id),
  );

  const dateMatches = (dateStr: string) => {
    const d = dateStr.slice(0, 10);
    if (filters.dateFrom && d < filters.dateFrom) return false;
    if (filters.dateTo && d > filters.dateTo) return false;
    return true;
  };

  const batchFilterActive =
    (filters.batchId && filters.batchId !== 'all') || (filters.species && filters.species !== 'all');

  return {
    ...dataset,
    ponds: dataset.ponds.filter((p) => matchingPondIds.has(p.id)),
    batches: dataset.batches.filter((b) => matchingBatchIds.has(b.id)),
    feedLogs: dataset.feedLogs.filter(
      (f) => dateMatches(f.date) && pondMatches(f.pondId) && (!batchFilterActive || matchingBatchIds.has(f.batchId)),
    ),
    growthSamples: dataset.growthSamples.filter(
      (g) => dateMatches(g.date) && pondMatches(g.pondId) && (!batchFilterActive || matchingBatchIds.has(g.batchId)),
    ),
    waterQuality: dataset.waterQuality.filter(
      (w) => dateMatches(w.date) && matchingPondIds.has(w.pondId),
    ),
    mortalityLogs: dataset.mortalityLogs.filter(
      (m) => dateMatches(m.date) && pondMatches(m.pondId) && (!batchFilterActive || matchingBatchIds.has(m.batchId)),
    ),
    harvestSales: dataset.harvestSales.filter(
      (h) => dateMatches(h.date) && pondMatches(h.pondId) && (!batchFilterActive || matchingBatchIds.has(h.batchId)),
    ),
    expenses: dataset.expenses.filter((e) => {
      if (!dateMatches(e.date)) return false;
      if (filters.pondId && filters.pondId !== 'all' && e.pondId && e.pondId !== filters.pondId) return false;
      return true;
    }),
  };
}

/**
 * Computes estimated weight gain (kg) strictly from compatible batch stocking records,
 * harvest biomass, and latest standing biomass samples.
 */
export function computeBatchWeightGainKg(
  dataset: AquaMetricsDataset,
  batchId: string,
): { gainKg: number | null; basis: string } {
  const batch = dataset.batches.find((b) => b.id === batchId);
  if (!batch) return { gainKg: null, basis: 'Batch record missing' };

  const initialBiomassKg = (batch.initialCount * batch.initialAvgWeightG) / 1000;
  const harvestedKg = dataset.harvestSales
    .filter((h) => h.batchId === batchId)
    .reduce((sum, h) => sum + h.biomassKg, 0);

  const samples = dataset.growthSamples
    .filter((g) => g.batchId === batchId && g.estimatedBiomassKg !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  const isFullyHarvested = batch.status === 'Harvested';
  const latestStandingKg = isFullyHarvested
    ? 0
    : samples.length > 0
      ? (samples[samples.length - 1].estimatedBiomassKg ?? 0)
      : 0;

  if (!isFullyHarvested && samples.length === 0 && harvestedKg === 0) {
    return { gainKg: null, basis: 'No harvest or growth biomass observations available' };
  }

  const finalTotalBiomass = harvestedKg + latestStandingKg;
  const gain = finalTotalBiomass - initialBiomassKg;
  if (gain <= 0) {
    return { gainKg: null, basis: 'Net biomass gain is non-positive or incomplete' };
  }

  return {
    gainKg: Math.round(gain * 10) / 10,
    basis: isFullyHarvested
      ? 'Harvested biomass minus initial stocked biomass'
      : 'Harvested + latest sampled standing biomass minus initial stocked biomass',
  };
}

export function computeSpecificGrowthRate(
  initialWeightG: number | null,
  finalWeightG: number | null,
  initialDate: string | null,
  finalDate: string | null,
): number | null {
  if (!initialWeightG || !finalWeightG || !initialDate || !finalDate) return null;
  if (initialWeightG <= 0 || finalWeightG <= 0) return null;
  const days = Math.round((new Date(finalDate).getTime() - new Date(initialDate).getTime()) / (1000 * 60 * 60 * 24));
  if (!Number.isFinite(days) || days <= 0) return null;
  const sgr = ((Math.log(finalWeightG) - Math.log(initialWeightG)) / days) * 100;
  return Math.round(sgr * 100) / 100;
}

export function computeExecutiveKPIs(filtered: AquaMetricsDataset): Record<string, KPIValue> {
  const totalStocked = filtered.batches.reduce((sum, b) => sum + b.initialCount, 0);
  const totalHarvestKg = filtered.harvestSales.reduce((sum, h) => sum + h.biomassKg, 0);
  const totalFeedKg = filtered.feedLogs.reduce((sum, f) => sum + f.quantityKg, 0);
  const totalMortality = filtered.mortalityLogs.reduce((sum, m) => sum + m.count, 0);
  const totalRevenue = filtered.harvestSales.reduce((sum, h) => sum + h.grossRevenueKes, 0);
  const totalFeedCost = filtered.feedLogs.reduce((sum, f) => sum + f.totalCostKes, 0);

  // Avoid double counting feed if an expense entry is marked includesFeed: true
  const nonFeedExpenses = filtered.expenses
    .filter((e) => !e.includesFeed)
    .reduce((sum, e) => sum + e.amountKes, 0);
  const totalOperatingCosts = totalFeedCost + nonFeedExpenses;
  const operatingResult = totalRevenue - totalOperatingCosts;

  // FCR across batches with compatible feed + weight gain data
  let fcrFeedSum = 0;
  let fcrGainSum = 0;
  let compatibleBatchCount = 0;
  filtered.batches.forEach((b) => {
    const batchFeed = filtered.feedLogs
      .filter((f) => f.batchId === b.id)
      .reduce((sum, f) => sum + f.quantityKg, 0);
    const { gainKg } = computeBatchWeightGainKg(filtered, b.id);
    if (batchFeed > 0 && gainKg && gainKg > 0) {
      fcrFeedSum += batchFeed;
      fcrGainSum += gainKg;
      compatibleBatchCount += 1;
    }
  });
  const avgFcr = fcrGainSum > 0 ? Math.round((fcrFeedSum / fcrGainSum) * 100) / 100 : null;

  const mortalityRate = totalStocked > 0 ? (totalMortality / totalStocked) * 100 : null;
  const survivalRate = mortalityRate !== null ? Math.max(0, 100 - mortalityRate) : null;

  return {
    totalStocked: {
      label: 'Total Fish Stocked',
      value: filtered.batches.length > 0 ? totalStocked : null,
      formatted: filtered.batches.length > 0 ? formatNumber(totalStocked, 0) : 'Not available',
      unit: 'fish',
      definition: 'Sum of initial fingerling counts across selected stocking batches.',
      available: filtered.batches.length > 0,
    },
    harvestBiomass: {
      label: 'Harvested Biomass',
      value: filtered.harvestSales.length > 0 ? totalHarvestKg : null,
      formatted: filtered.harvestSales.length > 0 ? formatNumber(totalHarvestKg, 1) : 'Not available',
      unit: 'kg',
      definition: 'Total live-weight fish biomass recorded in harvest transactions.',
      available: filtered.harvestSales.length > 0,
    },
    feedConsumed: {
      label: 'Feed Consumed',
      value: filtered.feedLogs.length > 0 ? totalFeedKg : null,
      formatted: filtered.feedLogs.length > 0 ? formatNumber(totalFeedKg, 1) : 'Not available',
      unit: 'kg',
      definition: 'Total recorded weight of pelleted feed delivered to selected ponds/batches.',
      available: filtered.feedLogs.length > 0,
    },
    avgFcr: {
      label: 'Average FCR',
      value: avgFcr,
      formatted: avgFcr !== null ? formatNumber(avgFcr, 2) : 'Not available',
      unit: 'ratio',
      definition: 'Feed consumed (kg) ÷ net weight gained (kg) across batches with compatible biomass records.',
      available: avgFcr !== null,
      caveat:
        compatibleBatchCount > 0
          ? `Calculated from ${compatibleBatchCount} batch(es) with compatible feed and biomass data.`
          : 'Requires both feed consumption and compatible weight gain observations.',
    },
    survivalRate: {
      label: 'Survival Rate',
      value: survivalRate,
      formatted: survivalRate !== null ? formatPercent(survivalRate, 1) : 'Not available',
      unit: '%',
      definition: '100% minus recorded mortality rate across selected stocking batches.',
      available: survivalRate !== null,
    },
    mortalityRate: {
      label: 'Mortality Rate',
      value: mortalityRate,
      formatted: mortalityRate !== null ? formatPercent(mortalityRate, 1) : 'Not available',
      unit: '%',
      definition: 'Total recorded fish deaths divided by total stocked fish count.',
      available: mortalityRate !== null,
    },
    totalRevenue: {
      label: 'Total Revenue',
      value: filtered.harvestSales.length > 0 ? totalRevenue : null,
      formatted: filtered.harvestSales.length > 0 ? formatCurrencyKES(totalRevenue) : 'Not available',
      unit: 'KES',
      definition: 'Gross sales revenue recorded from fish harvest sales.',
      available: filtered.harvestSales.length > 0,
    },
    operatingResult: {
      label: 'Operating Result',
      value: filtered.harvestSales.length > 0 || totalOperatingCosts > 0 ? operatingResult : null,
      formatted:
        filtered.harvestSales.length > 0 || totalOperatingCosts > 0
          ? formatCurrencyKES(operatingResult)
          : 'Not available',
      unit: 'KES',
      definition: 'Gross revenue minus feed expenditure and non-feed operating costs (no double counting).',
      available: filtered.harvestSales.length > 0 || totalOperatingCosts > 0,
    },
  };
}

export function evaluateWaterReadingStatus(
  reading: WaterQualityReading,
  thresholds: WaterThresholds,
): { level: 'nominal' | 'warning' | 'critical'; flags: string[] } {
  const flags: string[] = [];
  let level: 'nominal' | 'warning' | 'critical' = 'nominal';

  if (reading.dissolvedOxygenMgL !== null) {
    if (reading.dissolvedOxygenMgL < thresholds.doMinCritical) {
      level = 'critical';
      flags.push(`DO critical (${reading.dissolvedOxygenMgL} mg/L < ${thresholds.doMinCritical})`);
    } else if (reading.dissolvedOxygenMgL < thresholds.doMinWarning) {
      level = 'warning';
      flags.push(`DO low (${reading.dissolvedOxygenMgL} mg/L < ${thresholds.doMinWarning})`);
    }
  }

  if (reading.ph !== null) {
    if (reading.ph < thresholds.phMin || reading.ph > thresholds.phMax) {
      if (level !== 'critical') level = 'warning';
      flags.push(`pH outside range (${reading.ph}; target ${thresholds.phMin}–${thresholds.phMax})`);
    }
  }

  if (reading.temperatureC !== null) {
    if (reading.temperatureC < thresholds.tempMin || reading.temperatureC > thresholds.tempMax) {
      if (level !== 'critical') level = 'warning';
      flags.push(`Temp outside range (${reading.temperatureC} °C)`);
    }
  }

  if (reading.ammoniaMgL !== null) {
    if (reading.ammoniaMgL >= thresholds.ammoniaMaxCritical) {
      level = 'critical';
      flags.push(`Ammonia critical (${reading.ammoniaMgL} mg/L)`);
    } else if (reading.ammoniaMgL >= thresholds.ammoniaMaxWarning) {
      if (level !== 'critical') level = 'warning';
      flags.push(`Ammonia elevated (${reading.ammoniaMgL} mg/L)`);
    }
  }

  return { level, flags };
}

/**
 * Pearson correlation coefficient (r) for exploratory statistical association.
 * Returns null if fewer than 4 paired observations exist or variance is zero.
 */
export function computePearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 4) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let numerator = 0;
  let denomX = 0;
  let denomY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    numerator += dx * dy;
    denomX += dx * dx;
    denomY += dy * dy;
  }

  const denom = Math.sqrt(denomX * denomY);
  if (denom === 0) return null;
  return Math.round((numerator / denom) * 1000) / 1000;
}

export function buildMonthlySummary(filtered: AquaMetricsDataset) {
  const map = new Map<
    string,
    {
      month: string;
      harvestKg: number;
      feedKg: number;
      feedCostKes: number;
      otherCostKes: number;
      revenueKes: number;
      mortalityCount: number;
      stockedCount: number;
    }
  >();

  const ensure = (dateStr: string) => {
    const m = dateStr.slice(0, 7);
    if (!map.has(m)) {
      map.set(m, {
        month: m,
        harvestKg: 0,
        feedKg: 0,
        feedCostKes: 0,
        otherCostKes: 0,
        revenueKes: 0,
        mortalityCount: 0,
        stockedCount: 0,
      });
    }
    return map.get(m)!;
  };

  filtered.batches.forEach((b) => {
    ensure(b.stockingDate).stockedCount += b.initialCount;
  });
  filtered.harvestSales.forEach((h) => {
    const row = ensure(h.date);
    row.harvestKg += h.biomassKg;
    row.revenueKes += h.grossRevenueKes;
  });
  filtered.feedLogs.forEach((f) => {
    const row = ensure(f.date);
    row.feedKg += f.quantityKg;
    row.feedCostKes += f.totalCostKes;
  });
  filtered.expenses
    .filter((e) => !e.includesFeed)
    .forEach((e) => {
      ensure(e.date).otherCostKes += e.amountKes;
    });
  filtered.mortalityLogs.forEach((m) => {
    ensure(m.date).mortalityCount += m.count;
  });

  return Array.from(map.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((r) => ({
      ...r,
      harvestKg: Math.round(r.harvestKg * 10) / 10,
      feedKg: Math.round(r.feedKg * 10) / 10,
      totalCostKes: r.feedCostKes + r.otherCostKes,
      operatingResultKes: r.revenueKes - (r.feedCostKes + r.otherCostKes),
    }));
}
