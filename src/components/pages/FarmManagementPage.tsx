import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { AquaMetricsDataset, PondRecord } from '../../types/aquametrics';
import { formatNumber } from '../../utils/format';
import { DataTable, type ColumnDef } from '../ui/DataTable';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

export function FarmManagementPage({
  dataset,
  canEdit,
  onAddPond,
}: {
  dataset: AquaMetricsDataset;
  canEdit: boolean;
  onAddPond: (pond: PondRecord) => void;
}) {
  const [showAddPond, setShowAddPond] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [farmId, setFarmId] = useState(dataset.farms[0]?.id ?? '');
  const [species, setSpecies] = useState('Nile Tilapia (Oreochromis niloticus)');
  const [areaSqm, setAreaSqm] = useState('1200');
  const [depthM, setDepthM] = useState('1.5');
  const [capacityFish, setCapacityFish] = useState('6000');
  const [formError, setFormError] = useState('');

  const handleSavePond = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!code.trim() || !name.trim()) {
      setFormError('Pond code and name are required.');
      return;
    }
    const area = Number(areaSqm);
    const depth = Number(depthM);
    const capacity = Number(capacityFish);
    if (!Number.isFinite(area) || area <= 0 || !Number.isFinite(depth) || depth <= 0 || !Number.isFinite(capacity) || capacity <= 0) {
      setFormError('Area, depth, and capacity must be positive numbers.');
      return;
    }

    onAddPond({
      id: `pond-custom-${Date.now()}`,
      farmId: farmId || dataset.farms[0]?.id || 'farm-default',
      code: code.trim().toUpperCase(),
      name: name.trim(),
      areaSqm: area,
      depthM: depth,
      volumeM3: Math.round(area * depth),
      species,
      capacityFish: Math.round(capacity),
      operationalStatus: 'Active',
      lastSampledDate: null,
    });
    setCode('');
    setName('');
    setShowAddPond(false);
  };

  const pondColumns: ColumnDef<PondRecord>[] = [
    { key: 'code', label: 'Code', render: (p) => <span className="font-mono font-medium">{p.code}</span> },
    { key: 'name', label: 'Pond Name', render: (p) => p.name },
    {
      key: 'farmId',
      label: 'Site',
      render: (p) => dataset.farms.find((f) => f.id === p.farmId)?.location ?? p.farmId,
      csvValue: (p) => dataset.farms.find((f) => f.id === p.farmId)?.name ?? p.farmId,
    },
    { key: 'species', label: 'Species', render: (p) => p.species },
    {
      key: 'areaSqm',
      label: 'Area (m²)',
      align: 'right',
      render: (p) => formatNumber(p.areaSqm, 0),
    },
    {
      key: 'volumeM3',
      label: 'Volume (m³)',
      align: 'right',
      render: (p) => formatNumber(p.volumeM3, 0),
    },
    {
      key: 'capacityFish',
      label: 'Capacity (fish)',
      align: 'right',
      render: (p) => formatNumber(p.capacityFish, 0),
    },
    {
      key: 'operationalStatus',
      label: 'Status',
      render: (p) => (
        <StatusText
          level={p.operationalStatus === 'Active' ? 'nominal' : p.operationalStatus === 'Harvesting' ? 'warning' : 'neutral'}
          label={p.operationalStatus}
        />
      ),
    },
    {
      key: 'lastSampledDate',
      label: 'Last Sampled',
      render: (p) => <span className="font-mono text-[12px] text-[#5B727D]">{p.lastSampledDate ?? 'Not available'}</span>,
    },
  ];

  const batchColumns = [
    { key: 'batchCode', label: 'Batch ID', render: (b: AquaMetricsDataset['batches'][number]) => <span className="font-mono font-medium">{b.batchCode}</span> },
    {
      key: 'pondId',
      label: 'Pond',
      render: (b: AquaMetricsDataset['batches'][number]) =>
        dataset.ponds.find((p) => p.id === b.pondId)?.code ?? b.pondId,
    },
    { key: 'species', label: 'Species', render: (b: AquaMetricsDataset['batches'][number]) => b.species.split(' (')[0] },
    { key: 'stockingDate', label: 'Stocked On', render: (b: AquaMetricsDataset['batches'][number]) => <span className="font-mono">{b.stockingDate}</span> },
    { key: 'initialCount', label: 'Initial Count', align: 'right' as const, render: (b: AquaMetricsDataset['batches'][number]) => formatNumber(b.initialCount, 0) },
    { key: 'initialAvgWeightG', label: 'Init. Weight (g)', align: 'right' as const, render: (b: AquaMetricsDataset['batches'][number]) => formatNumber(b.initialAvgWeightG, 1) },
    { key: 'supplier', label: 'Hatchery / Source', render: (b: AquaMetricsDataset['batches'][number]) => b.supplier },
    {
      key: 'status',
      label: 'Batch Status',
      render: (b: AquaMetricsDataset['batches'][number]) => (
        <StatusText
          level={b.status === 'Active' ? 'nominal' : b.status === 'Partial Harvest' ? 'warning' : 'neutral'}
          label={b.status}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Farm Profiles, Ponds & Stocking Batches"
        description="Structured register of aquaculture sites, pond dimensions, carrying capacities, species allocations, and stocking batches."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => setShowAddPond((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#164E56] hover:bg-[#102A36] rounded-md transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Pond Record
            </button>
          )
        }
      />

      {showAddPond && (
        <Panel
          title="Register New Pond"
          subtitle={
            dataset.source === 'synthetic_demo'
              ? 'Adds to the in-memory synthetic demonstration workbook for this session.'
              : 'Requires valid Supabase insert permissions under your Row Level Security policy.'
          }
          action={
            <button
              type="button"
              onClick={() => setShowAddPond(false)}
              className="text-[#647B86] hover:text-[#102A36]"
              aria-label="Close form"
            >
              <X className="w-4 h-4" />
            </button>
          }
        >
          <form onSubmit={handleSavePond} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Pond code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. P-05"
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Pond name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="East Nursery Pond"
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Farm site</label>
              <select
                value={farmId}
                onChange={(e) => setFarmId(e.target.value)}
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md bg-white"
              >
                {dataset.farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Species</label>
              <select
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md bg-white"
              >
                <option>Nile Tilapia (Oreochromis niloticus)</option>
                <option>African Catfish (Clarias gariepinus)</option>
                <option>Rainbow Trout (Oncorhynchus mykiss)</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Area (m²)</label>
              <input
                type="number"
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Depth (m)</label>
              <input
                type="number"
                step="0.1"
                value={depthM}
                onChange={(e) => setDepthM(e.target.value)}
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#102A36] mb-1">Capacity (fish)</label>
              <input
                type="number"
                value={capacityFish}
                onChange={(e) => setCapacityFish(e.target.value)}
                className="w-full px-3 py-1.5 text-[13px] border border-[#DCE5E5] rounded-md font-mono"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-1.5 px-4 text-[13px] font-medium text-white bg-[#248A78] hover:bg-[#1D7162] rounded-md"
              >
                Save Pond
              </button>
            </div>
            {formError && (
              <p className="sm:col-span-2 lg:col-span-4 text-[12.5px] text-[#B91C1C]" role="alert">
                {formError}
              </p>
            )}
          </form>
        </Panel>
      )}

      {/* Farm Site Cards */}
      <div className="grid md:grid-cols-2 gap-5">
        {dataset.farms.map((farm) => {
          const farmPonds = dataset.ponds.filter((p) => p.farmId === farm.id);
          const farmArea = farmPonds.reduce((s, p) => s + p.areaSqm, 0);
          return (
            <Panel
              key={farm.id}
              title={farm.name}
              subtitle={`${farm.location} · ${farm.region} · Est. ${farm.establishedYear}`}
              action={
                <StatusText
                  level={farm.operationalStatus === 'Active' ? 'nominal' : 'neutral'}
                  label={farm.operationalStatus}
                />
              }
            >
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-[12.5px]">
                <div>
                  <dt className="text-[#647B86]">System Type</dt>
                  <dd className="font-medium text-[#102A36] mt-0.5">{farm.systemType}</dd>
                </div>
                <div>
                  <dt className="text-[#647B86]">Active Ponds</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#102A36] mt-0.5">
                    {farmPonds.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#647B86]">Surface Area</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#102A36] mt-0.5">
                    {formatNumber(farmArea, 0)} m²
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#647B86]">Water Source</dt>
                  <dd className="font-medium text-[#102A36] mt-0.5">{farm.waterSource}</dd>
                </div>
                <div>
                  <dt className="text-[#647B86]">Site Lead</dt>
                  <dd className="font-medium text-[#102A36] mt-0.5">{farm.managerName}</dd>
                </div>
              </dl>
            </Panel>
          );
        })}
      </div>

      {/* Pond Register */}
      <Panel title="Pond Register" subtitle="Searchable, sortable inventory of rearing units" noPadding>
        <DataTable
          rows={dataset.ponds}
          columns={pondColumns}
          searchPlaceholder="Search ponds or species..."
          exportFilename="aquametrics_ponds.csv"
        />
      </Panel>

      {/* Batch Register */}
      <Panel title="Stocking Batch Register" subtitle="Dated production cohorts linked to ponds and species" noPadding>
        <DataTable
          rows={dataset.batches}
          columns={batchColumns}
          searchPlaceholder="Search batch code or hatchery..."
          exportFilename="aquametrics_batches.csv"
        />
      </Panel>
    </div>
  );
}
