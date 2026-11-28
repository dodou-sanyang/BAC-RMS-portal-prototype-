import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CompoundProperty } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { CreditCard, FileText, Receipt, Edit3, MapPin, Eye, X, Printer } from 'lucide-react';

export type LedgerViewMode = 'compact' | 'detail';

export interface BatchSelectedRecord {
  key: string;
  zone: string;
  property: CompoundProperty;
}

export function getBatchSelectionKey(zone: string, p: CompoundProperty, fallbackIdx?: number): string {
  const cleanZone = String(zone || 'Zone').trim();
  const rowPart = p.rowNumber !== undefined && p.rowNumber !== null ? String(p.rowNumber) : `idx-${fallbackIdx ?? 0}`;
  const idPart = String(p.compoundId || p.particulars || '').trim();
  return `${cleanZone}::${rowPart}::${idPart}`;
}

interface PropertyTableProps {
  properties: CompoundProperty[];
  zone?: string;
  totalZoneCount?: number;
  viewMode: LedgerViewMode;
  hasActiveFilter?: boolean;
  selectedBatchMap: Record<string, BatchSelectedRecord>;
  onToggleSelectProperty: (zone: string, property: CompoundProperty, fallbackIdx?: number) => void;
  onToggleSelectAllVisible: (
    zone: string,
    visibleProperties: CompoundProperty[],
    selectAll: boolean
  ) => void;
  onClearBatchSelection: () => void;
  onOpenBatchPrint: () => void;
  onOpenDetail: (property: CompoundProperty) => void;
  onOpenPayment: (property: CompoundProperty) => void;
  onOpenDemandNote: (property: CompoundProperty) => void;
  onOpenReceipt: (property: CompoundProperty) => void;
  onEditProperty: (property: CompoundProperty) => void;
}

function getPropertyCategoryLabel(p: CompoundProperty): { primary: string; detail: string } {
  const parts: string[] = [];
  if ((Number(p.vr) || 0) > 0) parts.push(`VR (${p.vr})`);
  if ((Number(p.cr) || 0) > 0) parts.push(`CR (${p.cr})`);
  if ((Number(p.elPlot) || 0) > 0) parts.push(`E/L Plot (${p.elPlot})`);

  if (parts.length === 0) {
    return { primary: 'Unclassified', detail: 'No VR/CR/E-L flag' };
  }
  if (parts.length === 1) {
    if (p.vr > 0) return { primary: 'VR', detail: `Residential · ${p.vr} unit${p.vr > 1 ? 's' : ''}` };
    if (p.cr > 0) return { primary: 'CR', detail: `Commercial · ${p.cr} unit${p.cr > 1 ? 's' : ''}` };
    return { primary: 'E/L Plot', detail: `Estate/Lease · ${p.elPlot} plot${p.elPlot > 1 ? 's' : ''}` };
  }
  return { primary: parts.join(' · '), detail: 'Mixed Classification' };
}

export const PropertyTable: React.FC<PropertyTableProps> = ({
  properties,
  zone = 'this zone',
  totalZoneCount,
  viewMode,
  hasActiveFilter = false,
  selectedBatchMap,
  onToggleSelectProperty,
  onToggleSelectAllVisible,
  onClearBatchSelection,
  onOpenBatchPrint,
  onOpenDetail,
  onOpenPayment,
  onOpenDemandNote,
  onOpenReceipt,
  onEditProperty
}) => {
  const safeProperties = Array.isArray(properties) ? properties : [];
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const [selectedRowLabel, setSelectedRowLabel] = useState<string>('');
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  // Clear row trace highlight when switching zones
  useEffect(() => {
    setSelectedRowKey(null);
    setSelectedRowLabel('');
  }, [zone]);

  const { visibleSelectedCount, allVisibleSelected, someVisibleSelected, totalBatchCount, totalBatchZones } =
    useMemo(() => {
      let visibleCount = 0;
      for (let i = 0; i < safeProperties.length; i++) {
        const key = getBatchSelectionKey(zone, safeProperties[i], i);
        if (selectedBatchMap[key]) visibleCount++;
      }
      const allSelected = safeProperties.length > 0 && visibleCount === safeProperties.length;
      const someSelected = visibleCount > 0 && visibleCount < safeProperties.length;
      const allBatchEntries = Object.values(selectedBatchMap);
      const zoneSet = new Set(allBatchEntries.map((item) => item.zone));
      return {
        visibleSelectedCount: visibleCount,
        allVisibleSelected: allSelected,
        someVisibleSelected: someSelected,
        totalBatchCount: allBatchEntries.length,
        totalBatchZones: zoneSet.size
      };
    }, [safeProperties, zone, selectedBatchMap]);

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected, viewMode]);

  const handleRowInteraction = (
    e: React.MouseEvent<HTMLTableRowElement>,
    rowKey: string,
    label: string
  ) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, label')) {
      return;
    }
    const isActionElement = Boolean(target?.closest('button, a'));
    if (isActionElement) {
      setSelectedRowKey(rowKey);
      setSelectedRowLabel(label);
      return;
    }
    setSelectedRowKey((prev) => {
      if (prev === rowKey) {
        setSelectedRowLabel('');
        return null;
      }
      setSelectedRowLabel(label);
      return rowKey;
    });
  };

  if (safeProperties.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-xs">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <FileText className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold text-slate-800">
          {hasActiveFilter
            ? 'No matching compound records found'
            : `No property records in ${zone} Zone yet`}
        </h4>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          {hasActiveFilter
            ? 'Try clearing your search query or switching status filters to view records in this collection zone.'
            : `This "${zone}" spreadsheet tab is currently empty. Use "Add New Compound" above to register a property directly.`}
        </p>
      </div>
    );
  }

  const stickyHeaderClass =
    'sticky top-0 z-20 bg-slate-200 text-slate-900 font-extrabold uppercase tracking-wider text-xs whitespace-nowrap border-b-2 border-slate-400 shadow-[inset_0_-2px_0_0_#94a3b8] select-none';

  return (
    <div className="space-y-2.5">
      {/* Batch Selection & Print Demand Notes Action Bar */}
      {totalBatchCount > 0 && (
        <div className="bg-[#374151] text-white px-4 py-2.5 rounded-xl border border-slate-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold text-[#d4af37] tabular-nums">
              {totalBatchCount} compound{totalBatchCount === 1 ? '' : 's'} selected
            </span>
            <span className="text-slate-400" aria-hidden="true">
              &middot;
            </span>
            <span className="text-slate-200">
              {totalBatchZones} zone{totalBatchZones === 1 ? '' : 's'}
              {visibleSelectedCount !== totalBatchCount
                ? ` (${visibleSelectedCount} in current view)`
                : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenBatchPrint}
              className="px-3.5 py-1.5 text-xs font-bold text-slate-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Batch Print Demand Notes ({totalBatchCount})</span>
            </button>

            <button
              type="button"
              onClick={onClearBatchSelection}
              className="px-3 py-1.5 text-xs font-semibold text-gray-200 hover:text-white bg-[#1f2937] hover:bg-slate-700 border border-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* COMPACT VIEW: All zone records vertically scrollable with frozen bold header & row tracer */}
      {viewMode === 'compact' ? (
        <div className="overflow-auto max-h-[70vh] min-h-[280px] rounded-xl border border-slate-300/90 bg-white shadow-xs custom-scrollbar">
          <table className="w-full border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th className={`${stickyHeaderClass} py-3.5 px-3 w-10 text-center`}>
                  <label className="inline-flex items-center justify-center gap-1 cursor-pointer" title="Select all visible properties">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) =>
                        onToggleSelectAllVisible(zone, safeProperties, e.target.checked)
                      }
                      aria-label="Select all visible properties"
                      className="w-4 h-4 accent-[#374151] rounded border-slate-400 cursor-pointer"
                    />
                  </label>
                </th>
                <th className={`${stickyHeaderClass} py-3.5 px-4`}>Compound ID</th>
                <th className={`${stickyHeaderClass} py-3.5 px-4`}>Particulars / Owner</th>
                <th className={`${stickyHeaderClass} py-3.5 px-4`}>Care Of</th>
                <th className={`${stickyHeaderClass} py-3.5 px-4`}>Tel NO</th>
                <th className={`${stickyHeaderClass} py-3.5 px-4`}>Category</th>
                <th className={`${stickyHeaderClass} py-3.5 px-4 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {safeProperties.map((p, idx) => {
                const rowKey = `${String(p?.compoundId || 'unnumbered')}-${p?.rowNumber ?? idx}-${idx}`;
                const batchKey = getBatchSelectionKey(zone, p, idx);
                const isBatchChecked = Boolean(selectedBatchMap[batchKey]);
                const rowLabel = p.compoundId || `Row ${p.rowNumber ?? idx + 2}`;
                const cat = getPropertyCategoryLabel(p);
                const isSelected = selectedRowKey === rowKey;
                const cellBase = isSelected
                  ? 'bg-slate-200/65 border-b border-slate-300'
                  : isBatchChecked
                  ? 'bg-slate-100/80 border-b border-slate-200 group-hover:bg-slate-100'
                  : 'border-b border-slate-100 group-hover:bg-slate-100/90';

                return (
                  <tr
                    key={rowKey}
                    onClick={(e) => handleRowInteraction(e, rowKey, rowLabel)}
                    aria-selected={isSelected}
                    className={`group cursor-pointer transition-colors duration-75 ${
                      isSelected ? 'bg-slate-200/65' : 'hover:bg-slate-100/90'
                    }`}
                  >
                    {/* Batch Select Checkbox */}
                    <td
                      onClick={(e) => e.stopPropagation()}
                      className={`py-3 px-3 text-center whitespace-nowrap ${cellBase} ${
                        isSelected ? 'shadow-[inset_3px_0_0_0_#374151]' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isBatchChecked}
                        onChange={() => onToggleSelectProperty(zone, p, idx)}
                        aria-label={`Select ${rowLabel} for batch demand note`}
                        className="w-4 h-4 accent-[#374151] rounded border-slate-400 cursor-pointer"
                      />
                    </td>

                    {/* Compound ID */}
                    <td className={`py-3 px-4 font-mono font-bold text-[#374151] whitespace-nowrap ${cellBase}`}>
                      {p.compoundId ? (
                        p.compoundId
                      ) : (
                        <span className="text-[11px] font-sans font-semibold text-amber-800">
                          Row {p.rowNumber ?? idx + 2}
                        </span>
                      )}
                    </td>

                    {/* Particulars / Owner */}
                    <td
                      className={`py-3 px-4 font-semibold text-slate-900 max-w-[260px] truncate ${cellBase}`}
                      title={p.particulars}
                    >
                      {p.particulars || <span className="text-slate-400 italic font-normal">Unspecified</span>}
                    </td>

                    {/* Care Of */}
                    <td
                      className={`py-3 px-4 text-slate-600 max-w-[200px] truncate ${cellBase}`}
                      title={p.careOf}
                    >
                      {p.careOf || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Tel NO */}
                    <td className={`py-3 px-4 font-mono text-slate-700 whitespace-nowrap ${cellBase}`}>
                      {p.tel || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Category (VR, CR, or E/L Plot) */}
                    <td className={`py-3 px-4 whitespace-nowrap ${cellBase}`}>
                      <span className="font-semibold text-slate-900">{cat.primary}</span>
                      <span className="text-[11px] text-slate-500 ml-1.5">&middot; {cat.detail}</span>
                    </td>

                    {/* Actions: Detail + Update */}
                    <td className={`py-3 px-4 text-right whitespace-nowrap ${cellBase}`}>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(p)}
                          title="View full property ledger details"
                          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-600" />
                          <span>Detail</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditProperty(p)}
                          title="Update owner and property information"
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-md shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Update</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* DETAIL VIEW: Full 19-column spreadsheet-aligned row arrangement, all compounds vertically scrollable */
        <div className="overflow-auto max-h-[70vh] min-h-[280px] rounded-xl border border-slate-300/90 bg-white shadow-xs custom-scrollbar">
          <table className="w-full border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th className={`${stickyHeaderClass} py-3.5 px-3 w-10 text-center`}>
                  <label className="inline-flex items-center justify-center gap-1 cursor-pointer" title="Select all visible properties">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) =>
                        onToggleSelectAllVisible(zone, safeProperties, e.target.checked)
                      }
                      aria-label="Select all visible properties"
                      className="w-4 h-4 accent-[#374151] rounded border-slate-400 cursor-pointer"
                    />
                  </label>
                </th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Compound ID</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Particulars</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Care Of</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Tel NO</th>
                <th className={`${stickyHeaderClass} py-3.5 px-2 text-center`} title="Value Residential">VR</th>
                <th className={`${stickyHeaderClass} py-3.5 px-2 text-center`} title="Value Commercial">CR</th>
                <th className={`${stickyHeaderClass} py-3.5 px-2 text-center`} title="Estate / Lease Plot">E/L</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Google Plus Code</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3`}>Invoice Date</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>Arrears</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>2026</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>Total Amount</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>Amount Paid</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>Balance</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-center`}>Status</th>
                <th className={`${stickyHeaderClass} py-3.5 px-3 text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {safeProperties.map((p, idx) => {
                const statusLower = String(p?.status ?? 'Pending').trim().toLowerCase();
                let statusBadgeClass = 'bg-red-50 text-red-700 border-red-200';
                let statusLabel = 'Pending';

                if (statusLower === 'paid') {
                  statusBadgeClass = 'bg-gray-200 text-gray-800 border-gray-300 font-bold';
                  statusLabel = 'Paid';
                } else if (statusLower === 'partial') {
                  statusBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200 font-semibold';
                  statusLabel = 'Partial';
                }

                const isSettled =
                  statusLower === 'paid' ||
                  ((Number(p?.balance) || 0) <= 0 && (Number(p?.totalAmount) || 0) > 0);
                const rowKey = `${String(p?.compoundId || 'unnumbered')}-${p?.rowNumber ?? idx}-${idx}`;
                const batchKey = getBatchSelectionKey(zone, p, idx);
                const isBatchChecked = Boolean(selectedBatchMap[batchKey]);
                const rowLabel = p.compoundId || `Row ${p.rowNumber ?? idx + 2}`;
                const isSelected = selectedRowKey === rowKey;
                const cellBase = isSelected
                  ? 'bg-slate-200/65 border-b border-slate-300'
                  : isBatchChecked
                  ? 'bg-slate-100/80 border-b border-slate-200 group-hover:bg-slate-100'
                  : 'border-b border-slate-100 group-hover:bg-slate-100/90';

                return (
                  <tr
                    key={rowKey}
                    onClick={(e) => handleRowInteraction(e, rowKey, rowLabel)}
                    aria-selected={isSelected}
                    className={`group cursor-pointer transition-colors duration-75 ${
                      isSelected ? 'bg-slate-200/65' : 'hover:bg-slate-100/90'
                    }`}
                  >
                    {/* Batch Select Checkbox */}
                    <td
                      onClick={(e) => e.stopPropagation()}
                      className={`py-2.5 px-3 text-center whitespace-nowrap ${cellBase} ${
                        isSelected ? 'shadow-[inset_3px_0_0_0_#374151]' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isBatchChecked}
                        onChange={() => onToggleSelectProperty(zone, p, idx)}
                        aria-label={`Select ${rowLabel} for batch demand note`}
                        className="w-4 h-4 accent-[#374151] rounded border-slate-400 cursor-pointer"
                      />
                    </td>

                    {/* Col A: Compound ID */}
                    <td className={`py-2.5 px-3 font-mono font-bold text-[#374151] whitespace-nowrap ${cellBase}`}>
                      {p.compoundId ? (
                        p.compoundId
                      ) : (
                        <span className="text-[10px] font-sans font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded">
                          Row {p.rowNumber ?? idx + 2}
                        </span>
                      )}
                    </td>

                    {/* Col B: Particulars */}
                    <td
                      className={`py-2.5 px-3 font-medium text-slate-900 max-w-[190px] truncate ${cellBase}`}
                      title={p.particulars}
                    >
                      {p.particulars || <span className="text-slate-400 italic">Unspecified</span>}
                    </td>

                    {/* Col C: Care Of */}
                    <td
                      className={`py-2.5 px-3 text-slate-600 max-w-[150px] truncate ${cellBase}`}
                      title={p.careOf}
                    >
                      {p.careOf || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Col D: Tel NO */}
                    <td className={`py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap ${cellBase}`}>
                      {p.tel || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Col E: VR */}
                    <td className={`py-2.5 px-2 text-center font-mono whitespace-nowrap ${cellBase}`}>
                      {p.vr > 0 ? (
                        <span className="inline-block px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded font-bold text-[11px]">
                          {p.vr}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Col F: CR */}
                    <td className={`py-2.5 px-2 text-center font-mono whitespace-nowrap ${cellBase}`}>
                      {p.cr > 0 ? (
                        <span className="inline-block px-1.5 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded font-bold text-[11px]">
                          {p.cr}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Col G: E/L Plot */}
                    <td className={`py-2.5 px-2 text-center font-mono whitespace-nowrap ${cellBase}`}>
                      {p.elPlot > 0 ? (
                        <span className="inline-block px-1.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded font-bold text-[11px]">
                          {p.elPlot}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Col H: Google Plus Code */}
                    <td className={`py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap ${cellBase}`}>
                      {p.plusCode ? (
                        <a
                          href={`https://plus.codes/${encodeURIComponent(p.plusCode)}`}
                          target="_blank"
                          rel="noreferrer"
                          title="View Plus Code on Google Maps"
                          className="hover:text-[#374151] hover:underline flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3 text-gray-500 shrink-0" />
                          <span>{p.plusCode}</span>
                        </a>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Col I: Invoice Date */}
                    <td className={`py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap ${cellBase}`}>
                      {p.invoiceDate || <span className="text-slate-300">—</span>}
                    </td>

                    {/* Col J & K: Arrears Duration + Arrears Amount */}
                    <td className={`py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums ${cellBase}`}>
                      {p.arrearsAmount > 0 ? (
                        <div>
                          <span className="text-amber-800 font-bold">{formatGMD(p.arrearsAmount)}</span>
                          {p.arrearsDuration && (
                            <div className="text-[10px] text-amber-600">{p.arrearsDuration}</div>
                          )}
                        </div>
                      ) : p.arrearsDuration ? (
                        <span className="text-[10px] text-amber-700 font-medium">{p.arrearsDuration}</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Col L: 2026 */}
                    <td className={`py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums ${cellBase}`}>
                      {formatGMD(p.amount2026)}
                    </td>

                    {/* Col M: Total Amount */}
                    <td className={`py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap tabular-nums ${cellBase}`}>
                      {formatGMD(p.totalAmount)}
                    </td>

                    {/* Col N, O, P: Amount Paid, Paid Date, GTR NO */}
                    <td className={`py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums ${cellBase}`}>
                      <div className="font-bold text-gray-800">
                        {p.amountPaid > 0 ? formatGMD(p.amountPaid) : <span className="text-slate-300 font-normal">—</span>}
                      </div>
                      {p.paidDate && (
                        <div className="text-[10px] text-slate-500">{p.paidDate}</div>
                      )}
                      {p.gtrNo && (
                        <div className="text-[10px] text-slate-400 font-mono">GTR: {p.gtrNo}</div>
                      )}
                    </td>

                    {/* Col Q: Balance */}
                    <td className={`py-2.5 px-3 text-right font-mono whitespace-nowrap tabular-nums ${cellBase}`}>
                      {p.balance > 0 ? (
                        <span className="font-bold text-amber-900">{formatGMD(p.balance)}</span>
                      ) : (
                        <span className="text-slate-400">GMD 0</span>
                      )}
                    </td>

                    {/* Col R: Status */}
                    <td className={`py-2.5 px-3 text-center whitespace-nowrap ${cellBase}`}>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] border ${statusBadgeClass}`}>
                        {statusLabel}
                      </span>
                    </td>

                    {/* Row Actions */}
                    <td className={`py-2.5 px-3 text-right whitespace-nowrap ${cellBase}`}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isSettled}
                          onClick={() => {
                            if (!isSettled) onOpenDemandNote(p);
                          }}
                          title={
                            isSettled
                              ? 'Rates settled in full — Invoice disabled'
                              : 'Generate official Demand Note (Invoice)'
                          }
                          className={`px-2 py-1 text-xs font-medium border rounded transition-colors inline-flex items-center gap-1 ${
                            isSettled
                              ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed'
                              : 'text-slate-700 bg-slate-100 hover:bg-slate-200 border-slate-200 cursor-pointer'
                          }`}
                        >
                          <FileText
                            className={`w-3.5 h-3.5 ${isSettled ? 'text-slate-400' : 'text-slate-500'}`}
                          />
                          <span>Invoice</span>
                        </button>

                        {!isSettled && (
                          <button
                            type="button"
                            onClick={() => onOpenPayment(p)}
                            title="Record payment"
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Pay</span>
                          </button>
                        )}

                        {p.amountPaid > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(p)}
                            title="Print official General Tax Receipt"
                            className="px-2 py-1 text-xs font-bold text-slate-900 bg-[#d4af37] hover:bg-[#b89628] rounded shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>Receipt</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditProperty(p)}
                          title="Update owner and property information"
                          className="px-2 py-1 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                          <span>Update</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Full Ledger Footer Summary & Row Highlight Indicator */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-600 gap-2 px-1">
        <div className="font-medium">
          Showing all <span className="font-mono font-bold text-slate-900">{safeProperties.length}</span>{' '}
          compound{safeProperties.length === 1 ? '' : 's'}
          {typeof totalZoneCount === 'number' && totalZoneCount !== safeProperties.length
            ? ` (filtered from ${totalZoneCount} total in ${zone} Zone)`
            : ` in ${zone} Zone`}
          <span className="text-slate-400 mx-1.5">&middot;</span>
          <span className="text-slate-500">Scroll vertically to view entire ledger</span>
        </div>

        <div className="flex items-center gap-2">
          {selectedRowKey ? (
            <button
              type="button"
              onClick={() => {
                setSelectedRowKey(null);
                setSelectedRowLabel('');
              }}
              className="px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Highlighted: {selectedRowLabel}</span>
              <X className="w-3 h-3" />
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">
              Tip: Hover, tap, or click any row to highlight and trace across columns
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
