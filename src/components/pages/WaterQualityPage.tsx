import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SlidersHorizontal } from 'lucide-react';
import type {
  AquaMetricsDataset,
  WaterThresholds,
  WorkspacePage,
} from '../../types/aquametrics';
import { evaluateWaterReadingStatus } from '../../utils/analytics';
import { formatNumber } from '../../utils/format';
import { DataTable } from '../ui/DataTable';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

export function WaterQualityPage({
  dataset,
  thresholds,
  onNavigateSettings,
}: {
  dataset: AquaMetricsDataset;
  thresholds: WaterThresholds;
  onNavigateSettings: (page: WorkspacePage) => void;
}) {
  const [selectedMetric, setSelectedMetric] = useState<
    'dissolvedOxygenMgL' | 'ph' | 'temperatureC' | 'ammoniaMgL'
  >('dissolvedOxygenMgL');

  const evaluatedRows = useMemo(() => {
    return dataset.waterQuality
      .map((r) => {
        const pond = dataset.ponds.find((p) => p.id === r.pondId);
        const evalRes = evaluateWaterReadingStatus(r, thresholds);
        return {
          ...r,
          pondCode: pond?.code ?? r.pondId,
          statusLevel: evalRes.level,
          flags: evalRes.flags,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [dataset, thresholds]);

  const seriesByDate = useMemo(() => {
    const map = new Map<string, { date: string; vals: number[] }>();
    dataset.waterQuality.forEach((r) => {
      const val = r[selectedMetric];
      if (val === null) return;
      if (!map.has(r.date)) map.set(r.date, { date: r.date, vals: [] });
      map.get(r.date)!.vals.push(val);
    });
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        date: d.date,
        mean: Math.round((d.vals.reduce((a, b) => a + b, 0) / d.vals.length) * 1000) / 1000,
        min: Math.min(...d.vals),
        max: Math.max(...d.vals),
      }));
  }, [dataset.waterQuality, selectedMetric]);

  const pondAverages = useMemo(() => {
    return dataset.ponds.map((p) => {
      const rows = dataset.waterQuality.filter((w) => w.pondId === p.id);
      const avg = (key: 'dissolvedOxygenMgL' | 'ph' | 'temperatureC' | 'ammoniaMgL') => {
        const valid = rows.map((r) => r[key]).filter((v): v is number => v !== null);
        return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
      };
      const warnings = evaluatedRows.filter((r) => r.pondId === p.id && r.statusLevel !== 'nominal').length;
      return {
        id: p.id,
        pondCode: p.code,
        species: p.species.split(' (')[0],
        count: rows.length,
        avgDo: avg('dissolvedOxygenMgL'),
        avgPh: avg('ph'),
        avgTemp: avg('temperatureC'),
        avgAmmonia: avg('ammoniaMgL'),
        warnings,
      };
    });
  }, [dataset, evaluatedRows]);

  const metricMeta = {
    dissolvedOxygenMgL: { label: 'Dissolved Oxygen (mg/L)', unit: 'mg/L', warn: thresholds.doMinWarning, crit: thresholds.doMinCritical },
    ph: { label: 'pH Level', unit: 'pH', warn: thresholds.phMin, crit: thresholds.phMax },
    temperatureC: { label: 'Water Temperature (°C)', unit: '°C', warn: thresholds.tempMin, crit: thresholds.tempMax },
    ammoniaMgL: { label: 'Ammonia (NH₃, mg/L)', unit: 'mg/L', warn: thresholds.ammoniaMaxWarning, crit: thresholds.ammoniaMaxCritical },
  }[selectedMetric];

  const nominalCount = evaluatedRows.filter((r) => r.statusLevel === 'nominal').length;
  const warningCount = evaluatedRows.filter((r) => r.statusLevel === 'warning').length;
  const criticalCount = evaluatedRows.filter((r) => r.statusLevel === 'critical').length;

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Water Quality Monitoring"
        description={`Track dissolved oxygen, pH, temperature, and ammonia against configurable warning thresholds (${thresholds.label}). Thresholds are editable operational guides, not universal scientific constants.`}
        actions={
          <button
            type="button"
            onClick={() => onNavigateSettings('settings')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-medium text-[#164E56] bg-white border border-[#DCE5E5] hover:border-[#248A78] rounded-md"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Configure Thresholds
          </button>
        }
      />

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Total Readings</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#102A36] mt-1">
            {evaluatedRows.length}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Within Threshold</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#1A7A5E] mt-1">
            {nominalCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Warning States</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#B45309] mt-1">
            {warningCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE5E5] rounded-lg p-4">
          <p className="text-[12px] text-[#5B727D]">Critical Alerts</p>
          <p className="font-mono tabular-nums text-[22px] font-semibold text-[#B91C1C] mt-1">
            {criticalCount}
          </p>
        </div>
      </div>

      {/* Interactive Trend Chart */}
      <Panel
        title={`${metricMeta.label} Trend`}
        subtitle="Mean reading across selected ponds with min/max range and configured warning references"
        action={
          <div className="flex items-center gap-1 p-1 bg-[#F5F8F8] border border-[#E6EEEE] rounded-md">
            {(
              [
                ['dissolvedOxygenMgL', 'DO'],
                ['ph', 'pH'],
                ['temperatureC', 'Temp'],
                ['ammoniaMgL', 'Ammonia'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedMetric(key)}
                className={`px-2.5 py-1 text-[12px] font-medium rounded transition-colors ${
                  selectedMetric === key
                    ? 'bg-white text-[#102A36] border border-[#DCE5E5]'
                    : 'text-[#5B727D] hover:text-[#102A36]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={seriesByDate}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6EEEE" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5B727D' }} />
              <YAxis tick={{ fontSize: 11.5, fill: '#5B727D' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#DCE5E5',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine
                y={metricMeta.warn}
                stroke="#B45309"
                strokeDasharray="4 4"
                label={{ value: `Ref ${metricMeta.warn}`, fontSize: 10.5, fill: '#B45309', position: 'insideTopRight' }}
              />
              <ReferenceLine
                y={metricMeta.crit}
                stroke="#B91C1C"
                strokeDasharray="3 3"
                label={{ value: `Ref ${metricMeta.crit}`, fontSize: 10.5, fill: '#B91C1C', position: 'insideBottomRight' }}
              />
              <Line type="monotone" dataKey="max" name="Max reading" stroke="#9AB0B8" strokeWidth={1.3} dot={false} />
              <Line type="monotone" dataKey="mean" name={`Mean (${metricMeta.unit})`} stroke="#164E56" strokeWidth={2.4} dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="min" name="Min reading" stroke="#248A78" strokeWidth={1.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* Pond Water Averages */}
      <Panel title="Pond-Level Water Quality Averages" noPadding>
        <DataTable
          rows={pondAverages}
          columns={[
            { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono font-medium">{r.pondCode}</span> },
            { key: 'species', label: 'Species', render: (r) => r.species },
            { key: 'count', label: 'Readings', align: 'right', render: (r) => formatNumber(r.count, 0) },
            {
              key: 'avgDo',
              label: 'Mean DO (mg/L)',
              align: 'right',
              render: (r) => (r.avgDo !== null ? formatNumber(r.avgDo, 2) : 'Not available'),
            },
            {
              key: 'avgPh',
              label: 'Mean pH',
              align: 'right',
              render: (r) => (r.avgPh !== null ? formatNumber(r.avgPh, 2) : 'Not available'),
            },
            {
              key: 'avgTemp',
              label: 'Mean Temp (°C)',
              align: 'right',
              render: (r) => (r.avgTemp !== null ? formatNumber(r.avgTemp, 1) : 'Not available'),
            },
            {
              key: 'avgAmmonia',
              label: 'Mean Ammonia (mg/L)',
              align: 'right',
              render: (r) => (r.avgAmmonia !== null ? formatNumber(r.avgAmmonia, 3) : 'Not available'),
            },
            {
              key: 'warnings',
              label: 'Out-of-Range Events',
              align: 'right',
              render: (r) => (
                <StatusText
                  level={r.warnings === 0 ? 'nominal' : r.warnings <= 2 ? 'warning' : 'critical'}
                  label={`${r.warnings} event${r.warnings === 1 ? '' : 's'}`}
                />
              ),
            },
          ]}
          exportFilename="aquametrics_water_quality_by_pond.csv"
        />
      </Panel>

      {/* Full Measurement Log */}
      <Panel title="Water Quality Measurement Log" noPadding>
        <DataTable
          rows={evaluatedRows}
          columns={[
            { key: 'date', label: 'Date', render: (r) => <span className="font-mono">{r.date}</span> },
            { key: 'pondCode', label: 'Pond', render: (r) => <span className="font-mono font-medium">{r.pondCode}</span> },
            { key: 'dissolvedOxygenMgL', label: 'DO (mg/L)', align: 'right', render: (r) => r.dissolvedOxygenMgL?.toFixed(2) ?? 'N/A' },
            { key: 'ph', label: 'pH', align: 'right', render: (r) => r.ph?.toFixed(2) ?? 'N/A' },
            { key: 'temperatureC', label: 'Temp (°C)', align: 'right', render: (r) => r.temperatureC?.toFixed(1) ?? 'N/A' },
            { key: 'ammoniaMgL', label: 'Ammonia (mg/L)', align: 'right', render: (r) => r.ammoniaMgL?.toFixed(3) ?? 'N/A' },
            { key: 'recordedBy', label: 'Recorded By', render: (r) => r.recordedBy },
            {
              key: 'statusLevel',
              label: 'Evaluation',
              render: (r) => (
                <StatusText
                  level={r.statusLevel}
                  label={r.statusLevel === 'nominal' ? 'Nominal' : r.flags[0] ?? r.statusLevel}
                />
              ),
            },
          ]}
          exportFilename="aquametrics_water_quality_log.csv"
        />
      </Panel>
    </div>
  );
}
