export type DataSourceMode = 'supabase' | 'synthetic_demo' | 'unconnected';

export type WorkspacePage =
  | 'overview'
  | 'farms'
  | 'production'
  | 'feed'
  | 'growth'
  | 'water_quality'
  | 'mortality'
  | 'harvest_sales'
  | 'financial'
  | 'predictive'
  | 'research'
  | 'data_management'
  | 'settings';

export type UserRole = 'admin' | 'manager' | 'researcher' | 'analyst' | 'viewer';

export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string | null;
  roleSource?: 'app_metadata' | 'user_roles_table' | 'profiles_table' | 'default' | 'demo';
  lastSignInAt?: string | null;
  authMode: 'supabase' | 'demo_explorer';
}

export interface DiscoveredColumn {
  name: string;
  type: string;
  format?: string;
  required: boolean;
  description?: string;
}

export interface DiscoveredTable {
  name: string;
  columns: DiscoveredColumn[];
  rowCount: number | null;
  lastUpdatedColumn: string | null;
  accessible: boolean;
  error?: string;
}

export interface SupabaseConfigStatus {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  urlHostPreview: string | null;
  checkedAt: string;
  checkFailed?: boolean;
  checkError?: string | null;
}

export interface SupabaseSchemaReport {
  connected: boolean;
  message: string;
  tables: DiscoveredTable[];
  inspectedAt: string;
  errorCode?: string;
  missingVars?: string[];
}

export interface FarmProfile {
  id: string;
  name: string;
  location: string;
  region: string;
  systemType: 'Earthen Ponds' | 'Lined Ponds' | 'Cage Culture' | 'RAS Tanks' | 'Mixed System';
  totalAreaSqm: number;
  managerName: string;
  operationalStatus: 'Active' | 'Seasonal' | 'Maintenance' | 'Inactive';
  establishedYear: number;
  waterSource: string;
  notes?: string;
}

export interface PondRecord {
  id: string;
  farmId: string;
  code: string;
  name: string;
  areaSqm: number;
  depthM: number;
  volumeM3: number;
  species: string;
  capacityFish: number;
  operationalStatus: 'Active' | 'Fallow' | 'Harvesting' | 'Maintenance';
  lastSampledDate: string | null;
}

export interface BatchRecord {
  id: string;
  batchCode: string;
  farmId: string;
  pondId: string;
  species: string;
  stockingDate: string;
  initialCount: number;
  initialAvgWeightG: number;
  supplier: string;
  targetHarvestDate: string | null;
  status: 'Active' | 'Harvested' | 'Partial Harvest' | 'Closed';
}

export interface FeedLog {
  id: string;
  date: string;
  farmId: string;
  pondId: string;
  batchId: string;
  feedType: string;
  proteinPct: number | null;
  quantityKg: number;
  unitCostKes: number;
  totalCostKes: number;
  feedingSessions: number;
  notes?: string;
}

export interface GrowthSample {
  id: string;
  date: string;
  farmId: string;
  pondId: string;
  batchId: string;
  species: string;
  sampleSize: number;
  avgWeightG: number;
  minWeightG: number | null;
  maxWeightG: number | null;
  estimatedBiomassKg: number | null;
}

export interface WaterQualityReading {
  id: string;
  timestamp: string;
  date: string;
  farmId: string;
  pondId: string;
  dissolvedOxygenMgL: number | null;
  ph: number | null;
  temperatureC: number | null;
  ammoniaMgL: number | null;
  turbidityCm: number | null;
  recordedBy: string;
}

export interface MortalityLog {
  id: string;
  date: string;
  farmId: string;
  pondId: string;
  batchId: string;
  count: number;
  suspectedCause: string;
  notes?: string;
}

export interface HarvestSaleRecord {
  id: string;
  date: string;
  farmId: string;
  pondId: string;
  batchId: string;
  species: string;
  fishCount: number;
  biomassKg: number;
  avgWeightG: number | null;
  customer: string;
  pricePerKgKes: number;
  grossRevenueKes: number;
  harvestType: 'Partial' | 'Complete';
}

export interface ExpenseRecord {
  id: string;
  date: string;
  farmId: string;
  pondId: string | null;
  category: 'Fingerlings' | 'Labour' | 'Energy & Pumping' | 'Pond Maintenance' | 'Veterinary & Inputs' | 'Transport & Cold Chain' | 'Administration' | 'Other';
  description: string;
  amountKes: number;
  includesFeed: boolean;
}

export interface WaterThresholds {
  label: string;
  speciesContext: string;
  doMinWarning: number;
  doMinCritical: number;
  phMin: number;
  phMax: number;
  tempMin: number;
  tempMax: number;
  ammoniaMaxWarning: number;
  ammoniaMaxCritical: number;
}

export interface GlobalFilters {
  dateFrom: string;
  dateTo: string;
  pondId: string;
  batchId: string;
  species: string;
  searchQuery: string;
}

export interface AquaMetricsDataset {
  source: DataSourceMode;
  sourceLabel: string;
  lastUpdated: string | null;
  farms: FarmProfile[];
  ponds: PondRecord[];
  batches: BatchRecord[];
  feedLogs: FeedLog[];
  growthSamples: GrowthSample[];
  waterQuality: WaterQualityReading[];
  mortalityLogs: MortalityLog[];
  harvestSales: HarvestSaleRecord[];
  expenses: ExpenseRecord[];
}

export type PredictiveStatus =
  | 'Model Not Connected'
  | 'Insufficient Historical Data'
  | 'Ready for Training'
  | 'Model Connected and Validated';

export interface PredictiveTableReadiness {
  table: string;
  exists: boolean | null;
  accessible: boolean;
  recordCount: number | null;
  columns: string[] | null;
  errorCode: string | null;
  errorMessage: string | null;
  checkedAt: string;
}

export interface PredictiveReadinessReport {
  source: 'supabase';
  supabaseConfigured: boolean;
  authenticated: boolean;
  mlServiceConfigured: boolean;
  checkedAt: string;
  tables: Record<string, PredictiveTableReadiness>;
  missingTables: string[];
  accessDeniedTables: string[];
}

export interface PredictiveEvaluationMetrics {
  evaluated: boolean;
  evaluatedAt: string | null;
  validationSplit: string | null;
  sampleSize: number | null;
  metrics: Record<string, number | string | null>;
}

export interface PredictiveEndpointCheckResult {
  modelId: string;
  status: PredictiveStatus;
  configured: boolean;
  validated: boolean;
  httpStatus: number;
  latencyMs: number;
  checkedAt: string;
  message: string;
  prediction: unknown | null;
  evaluation: PredictiveEvaluationMetrics | null;
}

export interface PredictiveModelSpec {
  id: 'feed-demand' | 'harvest-biomass' | 'mortality-risk' | 'production-trend' | 'water-quality-risk';
  name: string;
  category: 'Feed' | 'Harvest' | 'Mortality' | 'Production' | 'Water Quality';
  taskType: 'regression' | 'classification';
  status: PredictiveStatus;
  description: string;
  primaryTable: string;
  requiredTables: string[];
  requiredInputs: string[];
  targetEndpoint: string;
  minimumRecordsNote: string;
  minimumRequiredRecords: number;
  expectedOutputUnit: string;
  pythonRuntimeNotes: string;
  expectedMetricKeys: string[];
}

export interface KPIValue {
  label: string;
  value: number | null;
  formatted: string;
  unit: string;
  definition: string;
  available: boolean;
  caveat?: string;
}
