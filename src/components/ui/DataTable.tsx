import React, { useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { downloadCSV } from '../../utils/format';

export interface ColumnDef<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  sortValue?: (row: T) => string | number | null | undefined;
  render: (row: T) => React.ReactNode;
  csvValue?: (row: T) => string | number | null | undefined;
}

export function DataTable<T extends { id?: string }>({
  rows,
  columns,
  pageSize = 10,
  searchPlaceholder = 'Search table...',
  searchFilter,
  exportFilename,
  emptyMessage = 'No matching records found for the current filters.',
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  pageSize?: number;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  exportFilename?: string;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      if (searchFilter) return searchFilter(row, q);
      return Object.values(row as Record<string, unknown>).some((val) =>
        String(val ?? '').toLowerCase().includes(q),
      );
    });
  }, [rows, query, searchFilter]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return filteredRows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const av = col.sortValue
        ? col.sortValue(a)
        : (a as Record<string, unknown>)[sortKey];
      const bv = col.sortValue
        ? col.sortValue(b)
        : (b as Record<string, unknown>)[sortKey];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [filteredRows, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleExport = () => {
    if (!exportFilename) return;
    const exportRows = sortedRows.map((row) => {
      const obj: Record<string, unknown> = {};
      columns.forEach((c) => {
        obj[c.label] = c.csvValue ? c.csvValue(row) : (row as Record<string, unknown>)[c.key] ?? '';
      });
      return obj;
    });
    downloadCSV(exportFilename, exportRows);
  };

  return (
    <div className="flex flex-col">
      <div className="px-5 py-3 border-b border-[#E6EEEE] flex flex-wrap items-center justify-between gap-3 bg-[#FAFDFD]">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#78909B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 text-[12.5px] bg-white border border-[#DCE5E5] rounded-md text-[#102A36] placeholder:text-[#869CA5] focus:outline-none focus:border-[#248A78]"
          />
        </div>

        <div className="flex items-center gap-3 text-[12px] text-[#5B727D]">
          <span className="font-mono tabular-nums whitespace-nowrap">
            {sortedRows.length} record{sortedRows.length === 1 ? '' : 's'}
          </span>
          {exportFilename && sortedRows.length > 0 && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-[#164E56] bg-white border border-[#DCE5E5] hover:border-[#248A78] hover:text-[#102A36] rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#DCE5E5] bg-[#F5F8F8]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-2.5 text-[11.5px] font-semibold text-[#435B66] whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.sortable !== false ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-[#102A36] transition-colors ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown
                        className={`w-3 h-3 ${
                          sortKey === col.key ? 'text-[#248A78]' : 'text-[#9AB0B8]'
                        }`}
                      />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBF1F1]">
            {pagedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[13px] text-[#647B86]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pagedRows.map((row, idx) => (
                <tr
                  key={row.id ?? `${safePage}-${idx}`}
                  className="hover:bg-[#F5F9F9] transition-colors"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-2.5 text-[12.5px] text-[#102A36] whitespace-nowrap ${
                        col.align === 'right' ? 'text-right font-mono tabular-nums' : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="px-5 py-2.5 border-t border-[#E6EEEE] flex items-center justify-between text-[12px] text-[#5B727D] bg-[#FAFDFD]">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-[#DCE5E5] bg-white text-[#102A36] disabled:opacity-40 hover:border-[#248A78]"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-[#DCE5E5] bg-white text-[#102A36] disabled:opacity-40 hover:border-[#248A78]"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
