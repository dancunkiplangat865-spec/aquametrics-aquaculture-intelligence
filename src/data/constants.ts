import type { WaterThresholds } from '../types/aquametrics';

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
