import React, { useState } from 'react';
import Papa from 'papaparse';
import { Database, Download, RefreshCw, Upload, AlertTriangle, CheckCircle2, Table } from 'lucide-react';
import type {
  AquaMetricsDataset,
  DiscoveredTable,
  SupabaseConfigStatus,
  SupabaseSchemaReport,
} from '../../types/aquametrics';
import { fetchSupabaseTableRows } from '../../services/api';
import { downloadCSV, formatNumber } from '../../utils/format';
import { Panel, SectionIntro, StatusText } from '../ui/Primitives';

export function DataManagementPage({
  dataset,
  configStatus,
  schemaReport,
  inspecting,
  onInspectSchema,
  onSwitchToDemo,
}: {
  dataset: AquaMetricsDataset;
  configStatus: SupabaseConfigStatus | null;
  schemaReport: SupabaseSchemaReport | null;
  inspecting: boolean;
  onInspectSchema: () => void;
  onSwitchToDemo: () => void;
}) {
  const [selectedTable, setSelectedTable] = useState<DiscoveredTable | null>(null);
  const [tableRows, setTableRows] = useState<Record<string, unknown>[]>([]);
  const [tableTotal, setTableTotal] = useState<number>(0);
  const [tablePage, setTablePage] = useState<number>(1);
  const [loadingRows, setLoadingRows] = useState(false);
  const [tableError, setTableError] = useState('');

  // CSV upload non-destructive preview state
  const [csvFileName, setCsvFileName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvPreviewRows, setCsvPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [csvMessage, setCsvMessage] = useState('');
  const [csvError, setCsvError] = useState('');

  const handleLoadTable = async (table: DiscoveredTable, page = 1) => {
    setSelectedTable(table);
    setTablePage(page);
    setTableError('');
    setLoadingRows(true);
    try {
      const res = await fetchSupabaseTableRows(table.name, { page, pageSize: 25 });
      setTableRows(res.rows);
      setTableTotal(res.totalCount);
    } catch (err) {
      setTableRows([]);
      setTableTotal(0);
      setTableError(err instanceof Error ? err.message : 'Unable to fetch table rows.');
    } finally {
      setLoadingRows(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCsvError('');
    setCsvMessage('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setCsvError('File exceeds 5 MB limit for in-browser validation preview.');
      return;
    }
    setCsvFileName(file.name);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setCsvError(`CSV parsing reported ${results.errors.length} issue(s): ${results.errors[0].message}`);
        }
        const headers = results.meta.fields ?? [];
        setCsvHeaders(headers);
        setCsvPreviewRows(results.data.slice(0, 10));
        setCsvMessage(
          `Validated ${results.data.length} row(s) with ${headers.length} column(s). Existing records are never silently overwritten; map columns explicitly before committing to Supabase.`,
        );
      },
      error: (err) => {
        setCsvError(err.message);
      },
    });
  };

  return (
    <div className="space-y-6">
      <SectionIntro
        title="Data Management & Supabase Integration"
        description="Inspect your existing AquaMetrics Supabase PostgreSQL schema without altering tables, verify Row Level Security access, validate CSV uploads safely, and export structured tables."
        actions={
          <button
            type="button"
            onClick={onInspectSchema}
            disabled={inspecting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${inspecting ? 'animate-spin' : ''}`} />
            {inspecting ? 'Inspecting Schema...' : 'Inspect Supabase Schema'}
          </button>
        }
      />

      {/* Server-side Supabase Connection Status */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Panel
          className="lg:col-span-7"
          title="Existing Supabase Project Connection"
          subtitle="Credentials remain strictly server-side inside process.env"
          action={
            <StatusText
              level={schemaReport?.connected ? 'nominal' : configStatus?.configured ? 'warning' : 'critical'}
              label={
                schemaReport?.connected
                  ? 'Connected'
                  : configStatus?.configured
                    ? 'Configured (click Inspect)'
                    : 'Missing credentials'
              }
            />
          }
        >
          <div className="space-y-4 text-[13px]">
            <dl className="grid sm:grid-cols-3 gap-4 pb-4 border-b border-[#E6EEEE]">
              <div>
                <dt className="text-[#647B86] text-[12px]">SUPABASE_URL</dt>
                <dd className="font-medium text-[#102A36] mt-0.5">
                  {configStatus?.hasUrl ? configStatus.urlHostPreview ?? 'Set' : 'Not configured'}
                </dd>
              </div>
              <div>
                <dt className="text-[#647B86] text-[12px]">SUPABASE_ANON_KEY</dt>
                <dd className="font-medium text-[#102A36] mt-0.5">
                  {configStatus?.hasAnonKey ? 'Configured (hidden)' : 'Not configured'}
                </dd>
              </div>
              <div>
                <dt className="text-[#647B86] text-[12px]">Active Workspace Source</dt>
                <dd className="font-medium text-[#102A36] mt-0.5 capitalize">
                  {dataset.source === 'synthetic_demo' ? 'Synthetic Demo Workbook' : dataset.source}
                </dd>
              </div>
            </dl>

            {schemaReport ? (
              <div
                className={`p-3.5 rounded-md border text-[12.5px] flex items-start gap-2.5 ${
                  schemaReport.connected
                    ? 'bg-[#EDF7F5] border-[#248A78]/35 text-[#102A36]'
                    : 'bg-[#FFFBEB] border-[#F59E0B]/40 text-[#92400E]'
                }`}
              >
                {schemaReport.connected ? (
                  <CheckCircle2 className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                )}
                <div>
                  <p className="font-medium">{schemaReport.message}</p>
                  <p className="text-[11.5px] opacity-80 mt-0.5 font-mono">
                    Last checked: {new Date(schemaReport.inspectedAt).toLocaleString()}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[#5B727D]">
                Click <strong>Inspect Supabase Schema</strong> to discover actual tables, columns,
                and row counts exposed by your AquaMetrics project.
              </p>
            )}

            {!configStatus?.configured && (
              <div className="bg-[#F5F8F8] border border-[#DCE5E5] rounded-md p-4 text-[12.5px] text-[#435B66] space-y-2">
                <p className="font-semibold text-[#102A36]">How to connect your existing Supabase project:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Open AI Studio <strong>Settings → Secrets</strong> (server-side environment variables).</li>
                  <li>
                    Add <code className="font-mono text-[11.5px]">SUPABASE_URL</code> with your
                    project API URL from Supabase Dashboard → Project Settings → API.
                  </li>
                  <li>
                    Add <code className="font-mono text-[11.5px]">SUPABASE_ANON_KEY</code> with
                    your anon or publishable key (never expose privileged service-role keys in the
                    browser).
                  </li>
                  <li>Return here and click <strong>Inspect Supabase Schema</strong>.</li>
                </ol>
              </div>
            )}
          </div>
        </Panel>

        <Panel
          className="lg:col-span-5"
          title="Current Workspace Record Counts"
          subtitle={`Source: ${dataset.source === 'synthetic_demo' ? 'Synthetic Demo' : dataset.source}`}
        >
          <dl className="divide-y divide-[#E6EEEE] text-[12.5px]">
            {([
              ['Farms', dataset.farms],
              ['Ponds', dataset.ponds],
              ['Stocking Batches', dataset.batches],
              ['Feed Logs', dataset.feedLogs],
              ['Growth Samples', dataset.growthSamples],
              ['Water Quality Readings', dataset.waterQuality],
              ['Mortality Logs', dataset.mortalityLogs],
              ['Harvest & Sales', dataset.harvestSales],
              ['Operating Expenses', dataset.expenses],
            ] as [string, unknown[]][]).map(([label, arr]) => (
              <div key={label} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <dt className="text-[#516873]">{label}</dt>
                <div className="flex items-center gap-3">
                  <dd className="font-mono tabular-nums font-medium text-[#102A36]">
                    {formatNumber(arr.length, 0)}
                  </dd>
                  {arr.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCSV(
                          `aquametrics_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`,
                          arr as unknown as Record<string, unknown>[],
                        )
                      }
                      className="text-[11.5px] text-[#164E56] hover:text-[#102A36] inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      CSV
                    </button>
                  )}
                </div>
              </div>
            ))}
          </dl>
          {dataset.source !== 'synthetic_demo' && (
            <button
              type="button"
              onClick={onSwitchToDemo}
              className="mt-4 w-full py-2 text-[12.5px] font-medium text-[#164E56] bg-[#EDF7F5] border border-[#248A78]/35 rounded-md hover:bg-[#DEF2EE]"
            >
              Load Synthetic Demo Workbook for Preview
            </button>
          )}
        </Panel>
      </div>

      {/* Discovered Supabase Schema Tables */}
      {schemaReport && schemaReport.tables.length > 0 && (
        <Panel
          title="Discovered Supabase Public Tables"
          subtitle="Read-only OpenAPI schema inspection — no tables were created, renamed, or altered"
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE5E5] bg-[#F5F8F8]">
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66]">Table Name</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Columns</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Row Count</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66]">RLS / Read Status</th>
                  <th className="px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBF1F1]">
                {schemaReport.tables.map((t) => (
                  <tr key={t.name} className="hover:bg-[#F5F9F9]">
                    <td className="px-4 py-2.5 font-mono text-[12.5px] font-medium text-[#102A36] flex items-center gap-2">
                      <Table className="w-3.5 h-3.5 text-[#248A78]" />
                      {t.name}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[12.5px] text-right">
                      {t.columns.length}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[12.5px] text-right">
                      {t.rowCount !== null ? formatNumber(t.rowCount, 0) : 'Protected / N/A'}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusText
                        level={t.accessible ? 'nominal' : 'warning'}
                        label={t.accessible ? 'Accessible' : t.error ?? 'Restricted by RLS'}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleLoadTable(t, 1)}
                        className="text-[12px] font-medium text-[#164E56] hover:text-[#102A36] underline-offset-2 hover:underline"
                      >
                        Inspect rows
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Selected Live Table Row Inspector */}
      {selectedTable && (
        <Panel
          title={`Live Table Inspector: ${selectedTable.name}`}
          subtitle={`Columns: ${selectedTable.columns.map((c) => `${c.name} (${c.type})`).join(', ')}`}
          action={
            <button
              type="button"
              onClick={() => setSelectedTable(null)}
              className="text-[12px] text-[#5B727D] hover:text-[#102A36]"
            >
              Close
            </button>
          }
          noPadding
        >
          {loadingRows ? (
            <p className="p-6 text-[13px] text-[#5B727D]">Querying Supabase...</p>
          ) : tableError ? (
            <p className="p-6 text-[13px] text-[#B91C1C]" role="alert">{tableError}</p>
          ) : (
            <div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#DCE5E5] bg-[#F5F8F8]">
                      {selectedTable.columns.map((col) => (
                        <th key={col.name} className="px-4 py-2 text-[11.5px] font-mono font-semibold text-[#435B66] whitespace-nowrap">
                          {col.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBF1F1]">
                    {tableRows.length === 0 ? (
                      <tr>
                        <td colSpan={selectedTable.columns.length} className="p-6 text-center text-[13px] text-[#647B86]">
                          No rows visible for the current authentication context.
                        </td>
                      </tr>
                    ) : (
                      tableRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#F5F9F9]">
                          {selectedTable.columns.map((col) => (
                            <td key={col.name} className="px-4 py-2 text-[12px] font-mono text-[#102A36] whitespace-nowrap max-w-[240px] truncate">
                              {row[col.name] === null || row[col.name] === undefined
                                ? 'null'
                                : String(row[col.name])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-2.5 border-t border-[#E6EEEE] flex items-center justify-between text-[12px] text-[#5B727D]">
                <span className="font-mono">
                  Page {tablePage} · Total rows: {tableTotal}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={tablePage <= 1}
                    onClick={() => handleLoadTable(selectedTable, tablePage - 1)}
                    className="px-2.5 py-1 border border-[#DCE5E5] rounded bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={tablePage * 25 >= tableTotal}
                    onClick={() => handleLoadTable(selectedTable, tablePage + 1)}
                    className="px-2.5 py-1 border border-[#DCE5E5] rounded bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </Panel>
      )}

      {/* Safe CSV Upload Validation */}
      <Panel
        title="CSV Upload & Schema Validation"
        subtitle="Non-destructive parser previews columns and flags malformed lines before database mapping"
      >
        <div className="space-y-4">
          <label className="flex flex-col items-center justify-center border border-dashed border-[#B9CBCB] rounded-lg p-8 cursor-pointer bg-[#FAFDFD] hover:border-[#248A78] transition-colors">
            <Upload className="w-6 h-6 text-[#164E56] mb-2" />
            <span className="text-[13.5px] font-medium text-[#102A36]">
              {csvFileName ? `Selected: ${csvFileName}` : 'Select a CSV file to validate'}
            </span>
            <span className="text-[12px] text-[#647B86] mt-1">
              Max 5 MB · No existing records will be overwritten automatically
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="sr-only" />
          </label>

          {csvError && (
            <p className="text-[12.5px] text-[#B91C1C]" role="alert">
              {csvError}
            </p>
          )}
          {csvMessage && (
            <div className="p-3.5 rounded-md bg-[#EDF7F5] border border-[#248A78]/35 text-[12.5px] text-[#102A36] flex items-start gap-2">
              <Database className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
              <span>{csvMessage}</span>
            </div>
          )}

          {csvPreviewRows.length > 0 && (
            <div className="overflow-x-auto border border-[#DCE5E5] rounded-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F8F8] border-b border-[#DCE5E5]">
                    {csvHeaders.map((h) => (
                      <th key={h} className="px-3 py-2 text-[11.5px] font-mono font-semibold text-[#435B66] whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF1F1]">
                  {csvPreviewRows.map((row, idx) => (
                    <tr key={idx}>
                      {csvHeaders.map((h) => (
                        <td key={h} className="px-3 py-1.5 text-[12px] font-mono text-[#102A36] whitespace-nowrap">
                          {String(row[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
