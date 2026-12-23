import type {
  AquaMetricsDataset,
  BatchRecord,
  ExpenseRecord,
  FarmProfile,
  FeedLog,
  GrowthSample,
  HarvestSaleRecord,
  MortalityLog,
  PondRecord,
  WaterQualityReading,
  WaterThresholds,
} from '../types/aquametrics';

export const SYNTHETIC_DISCLAIMER =
  'SYNTHETIC DEMONSTRATION DATA — NOT VERIFIED FARM OBSERVATIONS.';

export const DEFAULT_WATER_THRESHOLDS: WaterThresholds[] = [
  {
    label: 'Warm-water Earthen Pond (Nile Tilapia)',
    speciesContext: 'Oreochromis niloticus',
    doMinWarning: 5.0,
    doMinCritical: 3.5,
    phMin: 6.5,
    phMax: 8.5,
    tempMin: 24.0,
    tempMax: 30.0,
    ammoniaMaxWarning: 0.05,
    ammoniaMaxCritical: 0.15,
  },
  {
    label: 'Semi-intensive Pond (African Catfish)',
    speciesContext: 'Clarias gariepinus',
    doMinWarning: 3.5,
    doMinCritical: 2.0,
    phMin: 6.0,
    phMax: 8.5,
    tempMin: 24.0,
    tempMax: 31.0,
    ammoniaMaxWarning: 0.1,
    ammoniaMaxCritical: 0.25,
  },
  {
    label: 'Custom Operational Thresholds',
    speciesContext: 'All Species',
    doMinWarning: 4.5,
    doMinCritical: 3.0,
    phMin: 6.5,
    phMax: 8.5,
    tempMin: 23.0,
    tempMax: 30.5,
    ammoniaMaxWarning: 0.05,
    ammoniaMaxCritical: 0.15,
  },
];

// Deterministic pseudo-random helper so synthetic workbook stays reproducible
function seeded(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const farms: FarmProfile[] = [
  {
    id: 'farm-sagana-demo',
    name: 'Sagana Basin Demo Site (Synthetic)',
    location: 'Kirinyaga County',
    region: 'Central Kenya',
    systemType: 'Earthen Ponds',
    totalAreaSqm: 5400,
    managerName: 'Demo Operations Lead',
    operationalStatus: 'Active',
    establishedYear: 2022,
    waterSource: 'Gravity-fed river canal (filtered)',
    notes: SYNTHETIC_DISCLAIMER,
  },
  {
    id: 'farm-kisumu-demo',
    name: 'Nyanza Shoreline Demo Site (Synthetic)',
    location: 'Kisumu County',
    region: 'Western Kenya',
    systemType: 'Lined Ponds',
    totalAreaSqm: 3200,
    managerName: 'Demo Site Supervisor',
    operationalStatus: 'Active',
    establishedYear: 2023,
    waterSource: 'Borehole & rainwater reservoir',
    notes: SYNTHETIC_DISCLAIMER,
  },
];

const ponds: PondRecord[] = [
  {
    id: 'pond-p1',
    farmId: 'farm-sagana-demo',
    code: 'P-01',
    name: 'North Earthen Pond 1',
    areaSqm: 1200,
    depthM: 1.4,
    volumeM3: 1680,
    species: 'Nile Tilapia (Oreochromis niloticus)',
    capacityFish: 6000,
    operationalStatus: 'Active',
    lastSampledDate: '2026-11-18',
  },
  {
    id: 'pond-p2',
    farmId: 'farm-sagana-demo',
    code: 'P-02',
    name: 'North Earthen Pond 2',
    areaSqm: 1200,
    depthM: 1.4,
    volumeM3: 1680,
    species: 'Nile Tilapia (Oreochromis niloticus)',
    capacityFish: 6000,
    operationalStatus: 'Active',
    lastSampledDate: '2026-11-18',
  },
  {
    id: 'pond-p3',
    farmId: 'farm-sagana-demo',
    code: 'P-03',
    name: 'Lower Terrace Pond 3',
    areaSqm: 1500,
    depthM: 1.5,
    volumeM3: 2250,
    species: 'African Catfish (Clarias gariepinus)',
    capacityFish: 5500,
    operationalStatus: 'Harvesting',
    lastSampledDate: '2026-11-15',
  },
  {
    id: 'pond-p4',
    farmId: 'farm-sagana-demo',
    code: 'P-04',
    name: 'Lower Terrace Pond 4',
    areaSqm: 1500,
    depthM: 1.5,
    volumeM3: 2250,
    species: 'Nile Tilapia (Oreochromis niloticus)',
    capacityFish: 7000,
    operationalStatus: 'Active',
    lastSampledDate: '2026-11-17',
  },
  {
    id: 'pond-p5',
    farmId: 'farm-kisumu-demo',
    code: 'K-01',
    name: 'Shoreline Lined Pond A',
    areaSqm: 1600,
    depthM: 1.6,
    volumeM3: 2560,
    species: 'Nile Tilapia (Oreochromis niloticus)',
    capacityFish: 8500,
    operationalStatus: 'Active',
    lastSampledDate: '2026-11-19',
  },
  {
    id: 'pond-p6',
    farmId: 'farm-kisumu-demo',
    code: 'K-02',
    name: 'Shoreline Lined Pond B',
    areaSqm: 1600,
    depthM: 1.6,
    volumeM3: 2560,
    species: 'African Catfish (Clarias gariepinus)',
    capacityFish: 6200,
    operationalStatus: 'Active',
    lastSampledDate: '2026-11-19',
  },
];

const batches: BatchRecord[] = [
  {
    id: 'batch-b1',
    batchCode: 'B26-NT01',
    farmId: 'farm-sagana-demo',
    pondId: 'pond-p1',
    species: 'Nile Tilapia (Oreochromis niloticus)',
    stockingDate: '2026-01-12',
    initialCount: 5200,
    initialAvgWeightG: 18,
    supplier: 'Demo Hatchery A (Synthetic)',
    targetHarvestDate: '2026-08-25',
    status: 'Harvested',
  },
  {
    id: 'batch-b2',
    batchCode: 'B26-NT02',
    farmId: 'farm-sagana-demo',
    pondId: 'pond-p2',
    species: 'Nile Tilapia (Oreochromis niloticus)',
    stockingDate: '2026-01-20',
    initialCount: 5400,
    initialAvgWeightG: 16,
    supplier: 'Demo Hatchery A (Synthetic)',
    targetHarvestDate: '2026-09-10',
    status: 'Partial Harvest',
  },
  {
    id: 'batch-b3',
    batchCode: 'B26-CG01',
    farmId: 'farm-sagana-demo',
    pondId: 'pond-p3',
    species: 'African Catfish (Clarias gariepinus)',
    stockingDate: '2026-02-05',
    initialCount: 4800,
    initialAvgWeightG: 24,
    supplier: 'Demo Hatchery B (Synthetic)',
    targetHarvestDate: '2026-10-15',
    status: 'Partial Harvest',
  },
  {
    id: 'batch-b4',
    batchCode: 'B26-NT03',
    farmId: 'farm-sagana-demo',
    pondId: 'pond-p4',
    species: 'Nile Tilapia (Oreochromis niloticus)',
    stockingDate: '2026-03-01',
    initialCount: 6200,
    initialAvgWeightG: 20,
    supplier: 'Demo Hatchery A (Synthetic)',
    targetHarvestDate: '2026-11-20',
    status: 'Active',
  },
  {
    id: 'batch-b5',
    batchCode: 'B26-NT04',
    farmId: 'farm-kisumu-demo',
    pondId: 'pond-p5',
    species: 'Nile Tilapia (Oreochromis niloticus)',
    stockingDate: '2026-02-14',
    initialCount: 7400,
    initialAvgWeightG: 22,
    supplier: 'Demo Hatchery C (Synthetic)',
    targetHarvestDate: '2026-10-28',
    status: 'Harvested',
  },
  {
    id: 'batch-b6',
    batchCode: 'B26-CG02',
    farmId: 'farm-kisumu-demo',
    pondId: 'pond-p6',
    species: 'African Catfish (Clarias gariepinus)',
    stockingDate: '2026-03-18',
    initialCount: 5100,
    initialAvgWeightG: 26,
    supplier: 'Demo Hatchery B (Synthetic)',
    targetHarvestDate: '2026-12-05',
    status: 'Active',
  },
];

const months = [
  '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
  '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
];

const feedLogs: FeedLog[] = [];
const growthSamples: GrowthSample[] = [];
const waterQuality: WaterQualityReading[] = [];
const mortalityLogs: MortalityLog[] = [];
const harvestSales: HarvestSaleRecord[] = [];
const expenses: ExpenseRecord[] = [];

// Pond performance profiles (synthetic)
const pondProfiles: Record<
  string,
  { fcrTarget: number; mortalityFactor: number; doBase: number; growthRate: number; unitFeedCost: number }
> = {
  'pond-p1': { fcrTarget: 1.48, mortalityFactor: 0.75, doBase: 6.1, growthRate: 1.08, unitFeedCost: 132 },
  'pond-p2': { fcrTarget: 1.72, mortalityFactor: 1.35, doBase: 5.1, growthRate: 0.94, unitFeedCost: 136 },
  'pond-p3': { fcrTarget: 1.56, mortalityFactor: 0.9, doBase: 4.8, growthRate: 1.15, unitFeedCost: 128 },
  'pond-p4': { fcrTarget: 1.44, mortalityFactor: 0.7, doBase: 6.4, growthRate: 1.12, unitFeedCost: 130 },
  'pond-p5': { fcrTarget: 1.39, mortalityFactor: 0.65, doBase: 6.5, growthRate: 1.18, unitFeedCost: 138 },
  'pond-p6': { fcrTarget: 1.68, mortalityFactor: 1.1, doBase: 4.6, growthRate: 1.06, unitFeedCost: 129 },
};

const feedTypesBySpecies: Record<string, { name: string; protein: number }[]> = {
  'Nile Tilapia (Oreochromis niloticus)': [
    { name: 'Floating Starter Pellets 35%', protein: 35 },
    { name: 'Floating Grower Pellets 30%', protein: 30 },
    { name: 'Floating Finisher Pellets 28%', protein: 28 },
  ],
  'African Catfish (Clarias gariepinus)': [
    { name: 'High-Protein Starter 42%', protein: 42 },
    { name: 'Catfish Grower Pellets 35%', protein: 35 },
    { name: 'Catfish Finisher Pellets 32%', protein: 32 },
  ],
};

const customers = [
  'Regional Fish Market Cooperative (Demo)',
  'FreshCatch Distributors Ltd (Demo)',
  'Lakeview Hospitality Group (Demo)',
  'Direct Farm Gate Buyers (Demo)',
  'County Wholesale Traders (Demo)',
];

let seedCounter = 1;

batches.forEach((batch, bIdx) => {
  const pond = ponds.find((p) => p.id === batch.pondId)!;
  const profile = pondProfiles[pond.id];
  const stockMonth = batch.stockingDate.slice(0, 7);
  const startMonthIdx = months.indexOf(stockMonth);

  let currentWeight = batch.initialAvgWeightG;
  let survivingFish = batch.initialCount;
  let cumulativeFeedKg = 0;

  for (let mIdx = startMonthIdx; mIdx < months.length; mIdx++) {
    const month = months[mIdx];
    const ageMonths = mIdx - startMonthIdx;
    const isHarvestedAfter =
      (batch.id === 'batch-b1' && mIdx > 7) || (batch.id === 'batch-b5' && mIdx > 9);
    if (isHarvestedAfter) continue;

    // Growth curve progression
    const isCatfish = batch.species.includes('Catfish');
    const monthlyGainG = isCatfish
      ? (52 + ageMonths * 18) * profile.growthRate * (0.94 + seeded(seedCounter++) * 0.14)
      : (34 + ageMonths * 12) * profile.growthRate * (0.93 + seeded(seedCounter++) * 0.15);

    if (ageMonths > 0) {
      currentWeight = Math.round((currentWeight + monthlyGainG) * 10) / 10;
    }

    const sampleDate = `${month}-16`;
    const estBiomassKg = Math.round(((survivingFish * currentWeight) / 1000) * 10) / 10;

    growthSamples.push({
      id: `gs-${batch.id}-${month}`,
      date: sampleDate,
      farmId: batch.farmId,
      pondId: batch.pondId,
      batchId: batch.id,
      species: batch.species,
      sampleSize: 40 + Math.floor(seeded(seedCounter++) * 25),
      avgWeightG: currentWeight,
      minWeightG: Math.round(currentWeight * 0.82 * 10) / 10,
      maxWeightG: Math.round(currentWeight * 1.19 * 10) / 10,
      estimatedBiomassKg: estBiomassKg,
    });

    // Water quality: 2 readings per month per active pond
    for (const day of ['06', '20']) {
      const stressEvent =
        (month === '2026-06' && pond.id === 'pond-p2') ||
        (month === '2026-07' && pond.id === 'pond-p6') ||
        (month === '2026-09' && pond.id === 'pond-p2');

      const doVal = Math.max(
        2.3,
        Math.round(
          (profile.doBase + (seeded(seedCounter++) - 0.45) * 1.4 - (stressEvent ? 1.8 : 0)) * 100,
        ) / 100,
      );
      const phVal =
        Math.round((7.35 + (seeded(seedCounter++) - 0.5) * 1.0 + (stressEvent ? 0.9 : 0)) * 100) /
        100;
      const tempVal =
        Math.round((26.2 + (seeded(seedCounter++) - 0.45) * 2.8 + (stressEvent ? 2.4 : 0)) * 10) /
        10;
      const ammoniaVal =
        Math.round(
          Math.max(0.01, 0.025 + seeded(seedCounter++) * 0.035 + (stressEvent ? 0.095 : 0)) * 1000,
        ) / 1000;

      waterQuality.push({
        id: `wq-${pond.id}-${month}-${day}`,
        timestamp: `${month}-${day}T07:${15 + Math.floor(seeded(seedCounter++) * 40)}:00Z`,
        date: `${month}-${day}`,
        farmId: pond.farmId,
        pondId: pond.id,
        dissolvedOxygenMgL: doVal,
        ph: phVal,
        temperatureC: tempVal,
        ammoniaMgL: ammoniaVal,
        turbidityCm: Math.round(28 + seeded(seedCounter++) * 18),
        recordedBy: pond.farmId === 'farm-sagana-demo' ? 'Field Officer A' : 'Field Officer B',
      });
    }

    // Mortality (higher during stress events to illustrate association — not causation)
    const stressMonth =
      (month === '2026-06' && pond.id === 'pond-p2') ||
      (month === '2026-07' && pond.id === 'pond-p6') ||
      (month === '2026-09' && pond.id === 'pond-p2');
    const baseMort = Math.round(
      survivingFish * (0.008 + seeded(seedCounter++) * 0.008) * profile.mortalityFactor,
    );
    const totalMort = baseMort + (stressMonth ? Math.round(survivingFish * 0.032) : 0);
    survivingFish = Math.max(500, survivingFish - totalMort);

    mortalityLogs.push({
      id: `mort-${batch.id}-${month}`,
      date: `${month}-12`,
      farmId: batch.farmId,
      pondId: batch.pondId,
      batchId: batch.id,
      count: totalMort,
      suspectedCause: stressMonth
        ? 'Low dissolved oxygen episode observed'
        : seeded(seedCounter++) > 0.55
          ? 'Handling / grading stress'
          : 'Routine natural loss / predation',
      notes: stressMonth ? 'Aeration increased during early morning reading' : undefined,
    });

    // Feed logs: proportional to monthly biomass gain * FCR target
    const stageIdx = ageMonths < 2 ? 0 : ageMonths < 5 ? 1 : 2;
    const feedMeta = feedTypesBySpecies[batch.species][stageIdx];
    const monthlyBiomassGainKg = Math.max(45, (survivingFish * (ageMonths === 0 ? 18 : monthlyGainG)) / 1000);
    const feedKg = Math.round(monthlyBiomassGainKg * profile.fcrTarget * (0.96 + seeded(seedCounter++) * 0.09) * 10) / 10;
    cumulativeFeedKg += feedKg;

    const unitCost = profile.unitFeedCost + (stageIdx === 0 ? 14 : stageIdx === 1 ? 4 : 0);
    feedLogs.push({
      id: `feed-${batch.id}-${month}`,
      date: `${month}-24`,
      farmId: batch.farmId,
      pondId: batch.pondId,
      batchId: batch.id,
      feedType: feedMeta.name,
      proteinPct: feedMeta.protein,
      quantityKg: feedKg,
      unitCostKes: unitCost,
      totalCostKes: Math.round(feedKg * unitCost),
      feedingSessions: 28,
    });

    // Partial or full harvests for mature batches
    const shouldHarvest =
      (batch.id === 'batch-b1' && mIdx === 7) ||
      (batch.id === 'batch-b2' && (mIdx === 8 || mIdx === 10)) ||
      (batch.id === 'batch-b3' && (mIdx === 7 || mIdx === 9)) ||
      (batch.id === 'batch-b5' && mIdx === 9) ||
      (batch.id === 'batch-b4' && mIdx === 10);

    if (shouldHarvest) {
      const isComplete = batch.id === 'batch-b1' || batch.id === 'batch-b5';
      const harvestedCount = isComplete
        ? survivingFish
        : Math.round(survivingFish * (batch.id === 'batch-b4' ? 0.35 : 0.45));
      const biomassKg = Math.round(((harvestedCount * currentWeight) / 1000) * 10) / 10;
      const pricePerKg = isCatfish
        ? 395 + Math.round(seeded(seedCounter++) * 35)
        : 430 + Math.round(seeded(seedCounter++) * 40);
      const customer = customers[(bIdx + mIdx) % customers.length];

      harvestSales.push({
        id: `hs-${batch.id}-${month}`,
        date: `${month}-26`,
        farmId: batch.farmId,
        pondId: batch.pondId,
        batchId: batch.id,
        species: batch.species,
        fishCount: harvestedCount,
        biomassKg,
        avgWeightG: currentWeight,
        customer,
        pricePerKgKes: pricePerKg,
        grossRevenueKes: Math.round(biomassKg * pricePerKg),
        harvestType: isComplete ? 'Complete' : 'Partial',
      });

      if (!isComplete) {
        survivingFish = Math.max(0, survivingFish - harvestedCount);
      } else {
        survivingFish = 0;
      }
    }

    // Operating expenses (explicitly excludes feed to prevent double counting)
    if (mIdx === startMonthIdx) {
      expenses.push({
        id: `exp-fing-${batch.id}`,
        date: batch.stockingDate,
        farmId: batch.farmId,
        pondId: batch.pondId,
        category: 'Fingerlings',
        description: `Stocking fingerlings for ${batch.batchCode} (${batch.initialCount.toLocaleString()} fish)`,
        amountKes: batch.initialCount * (isCatfish ? 14 : 9),
        includesFeed: false,
      });
    }
  }
  void cumulativeFeedKg;
});

// Monthly shared farm operating expenses (non-feed)
months.forEach((month, idx) => {
  expenses.push({
    id: `exp-lab-sag-${month}`,
    date: `${month}-28`,
    farmId: 'farm-sagana-demo',
    pondId: null,
    category: 'Labour',
    description: 'Monthly pond attendants and sampling labour (Sagana Demo)',
    amountKes: 48000,
    includesFeed: false,
  });
  expenses.push({
    id: `exp-lab-kis-${month}`,
    date: `${month}-28`,
    farmId: 'farm-kisumu-demo',
    pondId: null,
    category: 'Labour',
    description: 'Monthly pond attendants and security labour (Kisumu Demo)',
    amountKes: 36000,
    includesFeed: false,
  });
  expenses.push({
    id: `exp-pwr-${month}`,
    date: `${month}-27`,
    farmId: idx % 2 === 0 ? 'farm-sagana-demo' : 'farm-kisumu-demo',
    pondId: null,
    category: 'Energy & Pumping',
    description: 'Aeration and water circulation power cost',
    amountKes: Math.round(13500 + seeded(seedCounter++) * 4500),
    includesFeed: false,
  });
  if (idx % 2 === 1) {
    expenses.push({
      id: `exp-mnt-${month}`,
      date: `${month}-14`,
      farmId: 'farm-sagana-demo',
      pondId: null,
      category: 'Pond Maintenance',
      description: 'Screen cleaning, lime application & embankment repair',
      amountKes: Math.round(11000 + seeded(seedCounter++) * 6000),
      includesFeed: false,
    });
  }
  if (idx >= 6) {
    expenses.push({
      id: `exp-trn-${month}`,
      date: `${month}-26`,
      farmId: idx % 2 === 0 ? 'farm-kisumu-demo' : 'farm-sagana-demo',
      pondId: null,
      category: 'Transport & Cold Chain',
      description: 'Ice, crates and harvest transport logistics',
      amountKes: Math.round(12000 + seeded(seedCounter++) * 5500),
      includesFeed: false,
    });
  }
  if (idx === 2 || idx === 6 || idx === 9) {
    expenses.push({
      id: `exp-vet-${month}`,
      date: `${month}-10`,
      farmId: 'farm-kisumu-demo',
      pondId: null,
      category: 'Veterinary & Inputs',
      description: 'Water testing reagents & biosecurity consumables',
      amountKes: 9500,
      includesFeed: false,
    });
  }
});

export function createSyntheticDemoDataset(): AquaMetricsDataset {
  return {
    source: 'synthetic_demo',
    sourceLabel: SYNTHETIC_DISCLAIMER,
    lastUpdated: '2026-11-28T16:30:00Z',
    farms,
    ponds,
    batches,
    feedLogs,
    growthSamples,
    waterQuality,
    mortalityLogs,
    harvestSales,
    expenses,
  };
}

export function createEmptyUnconnectedDataset(): AquaMetricsDataset {
  return {
    source: 'unconnected',
    sourceLabel: 'No live database connected',
    lastUpdated: null,
    farms: [],
    ponds: [],
    batches: [],
    feedLogs: [],
    growthSamples: [],
    waterQuality: [],
    mortalityLogs: [],
    harvestSales: [],
    expenses: [],
  };
}
