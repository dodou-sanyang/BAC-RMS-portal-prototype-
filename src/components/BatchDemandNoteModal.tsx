import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { buildInvoicePaymentUrl, normalizeCouncilSettings } from '../utils/valuation';
import {
  DemandNoteSheet,
  getDemandNoteDisplayCompoundId,
  getDemandNoteInvoiceRef
} from './DemandNoteSheet';
import { MapPin, Printer, X, FileStack, AlertTriangle } from 'lucide-react';

export interface BatchDemandNoteItem {
  key: string;
  zone: string;
  property: CompoundProperty;
}

interface BatchDemandNoteModalProps {
  isOpen: boolean;
  items: BatchDemandNoteItem[];
  settings: CouncilSettings;
  onInvoicesIssued?: (issuedItems: BatchDemandNoteItem[]) => void;
  onClose: () => void;
}

interface ZoneGroup {
  zone: string;
  items: BatchDemandNoteItem[];
  totalDue: number;
}

function isPaidInFullProperty(p: CompoundProperty): boolean {
  const statusLower = String(p?.status ?? 'Pending').trim().toLowerCase();
  const isSettled = (Number(p?.balance) || 0) <= 0 && (Number(p?.totalAmount) || 0) > 0;
  return statusLower === 'paid' || isSettled;
}

export const BatchDemandNoteModal: React.FC<BatchDemandNoteModalProps> = ({
  isOpen,
  items,
  settings,
  onInvoicesIssued,
  onClose
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [includeZoneBannerOnFirstNote, setIncludeZoneBannerOnFirstNote] = useState<boolean>(true);

  const normSettings = useMemo(() => normalizeCouncilSettings(settings), [settings]);

  const { billableItems, skippedPaidCount } = useMemo(() => {
    const eligible: BatchDemandNoteItem[] = [];
    let skipped = 0;
    for (const item of items) {
      if (isPaidInFullProperty(item.property)) {
        skipped += 1;
      } else {
        eligible.push(item);
      }
    }
    return { billableItems: eligible, skippedPaidCount: skipped };
  }, [items]);

  const zoneGroups = useMemo<ZoneGroup[]>(() => {
    const grouped = new Map<string, BatchDemandNoteItem[]>();
    for (const item of billableItems) {
      const z = String(item.zone || 'Unassigned').trim();
      const bucket = grouped.get(z) || [];
      bucket.push(item);
      grouped.set(z, bucket);
    }

    return Array.from(grouped.entries()).map(([zone, groupItems]) => {
      const totalDue = groupItems.reduce((sum, entry) => {
        const net =
          entry.property.amountPaid > 0
            ? Math.max(0, entry.property.balance)
            : entry.property.totalAmount;
        return sum + (Number(net) || 0);
      }, 0);
      return { zone, items: groupItems, totalDue };
    });
  }, [billableItems]);

  const totalBatchDue = useMemo(
    () => zoneGroups.reduce((sum, g) => sum + g.totalDue, 0),
    [zoneGroups]
  );

  // Flattened ordered sequence (grouped by zone) so we know exact last-page print boundary
  const orderedGroupsWithIndices = useMemo(() => {
    let runningIndex = 0;
    const totalCount = billableItems.length;
    return zoneGroups.map((group) => ({
      ...group,
      entries: group.items.map((item, idxInZone) => {
        const currentGlobal = runningIndex;
        runningIndex += 1;
        return {
          item,
          isFirstInZone: idxInZone === 0,
          isLastOverall: currentGlobal === totalCount - 1
        };
      })
    }));
  }, [zoneGroups, billableItems.length]);

  useEffect(() => {
    if (!isOpen || billableItems.length === 0) return;
    let cancelled = false;

    const generateAllQr = async () => {
      const entries = await Promise.all(
        billableItems.map(async (item) => {
          const cid = getDemandNoteDisplayCompoundId(item.property);
          const ref = getDemandNoteInvoiceRef(item.property, normSettings.fiscalYear);
          const netDue =
            item.property.amountPaid > 0
              ? Math.max(0, item.property.balance)
              : item.property.totalAmount;
          const paymentLinks = buildInvoicePaymentUrl({
            baseUrl: normSettings.paymentPortalUrl,
            invoiceRef: ref,
            compoundId: cid,
            zone: item.zone,
            amount: netDue,
            fiscalYear: normSettings.fiscalYear
          });
          try {
            const dataUrl = await QRCode.toDataURL(paymentLinks.fullUrl, {
              width: 120,
              margin: 1,
              color: { dark: '#1f2937', light: '#ffffff' }
            });
            return [item.key, dataUrl] as const;
          } catch {
            return [item.key, ''] as const;
          }
        })
      );

      if (!cancelled) {
        const nextMap: Record<string, string> = {};
        for (const [k, url] of entries) {
          if (url) nextMap[k] = url;
        }
        setQrMap(nextMap);
      }
    };

    void generateAllQr();

    return () => {
      cancelled = true;
    };
  }, [isOpen, billableItems, normSettings]);

  if (!isOpen || items.length === 0) return null;

  const handlePrintBatch = () => {
    if (billableItems.length === 0) return;
    if (onInvoicesIssued) {
      onInvoicesIssued(billableItems);
    }
    window.print();
  };

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="print-modal-card bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden my-auto">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-900">
              <FileStack className="w-4 h-4 text-[#374151]" />
              <span>Batch Demand Notes Print Queue</span>
            </div>
            <span className="text-slate-400" aria-hidden="true">
              &middot;
            </span>
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {billableItems.length} invoice{billableItems.length === 1 ? '' : 's'}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              &middot;
            </span>
            <span className="text-slate-700 font-semibold">
              {zoneGroups.length} zone{zoneGroups.length === 1 ? '' : 's'}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              &middot;
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              Total Due: {formatGMD(totalBatchDue)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {billableItems.length > 0 && (
              <>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeZoneBannerOnFirstNote}
                    onChange={(e) => setIncludeZoneBannerOnFirstNote(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#374151] rounded cursor-pointer"
                  />
                  <span>Print zone group banner</span>
                </label>

                <button
                  type="button"
                  onClick={handlePrintBatch}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print All ({billableItems.length})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              title="Close batch print dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Non-blocking Paid-in-Full Skip Notice */}
        {skippedPaidCount > 0 && (
          <div className="no-print px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-950 text-xs flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {skippedPaidCount} selected compound{skippedPaidCount === 1 ? ' is' : 's are'} marked{' '}
              <strong>Paid in full</strong> and {skippedPaidCount === 1 ? 'was' : 'were'} excluded
              from invoicing.
            </span>
          </div>
        )}

        {billableItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-bold text-slate-800">
              All selected compounds are Paid in full
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Invoicing is disabled for compounds whose property rates balance is already settled in
              full. Select Pending or Partial compounds to batch-print Demand Notes.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            {/* Zone Summary Quick Overview Strip (Hidden on Print) */}
            <div className="no-print px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] shrink-0">
              <span className="font-bold uppercase tracking-wider text-slate-500">
                Grouped By Zone:
              </span>
              {zoneGroups.map((g) => (
                <a
                  key={g.zone}
                  href={`#batch-zone-${encodeURIComponent(g.zone)}`}
                  className="inline-flex items-center gap-1.5 text-slate-800 hover:text-blue-700 font-semibold hover:underline"
                >
                  <MapPin className="w-3 h-3 text-[#374151]" />
                  <span>{g.zone} Zone</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    ({g.items.length} &middot; {formatGMD(g.totalDue)})
                  </span>
                </a>
              ))}
            </div>

            {/* Scrollable Preview & Printable Sheets Grouped by Zone */}
            <div className="batch-print-scroll-body flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 space-y-8 custom-scrollbar">
              {orderedGroupsWithIndices.map((group) => (
                <section
                  key={group.zone}
                  id={`batch-zone-${encodeURIComponent(group.zone)}`}
                  className="space-y-5"
                >
                  {/* On-Screen Zone Group Divider (Hidden on Print so no blank cover gaps; zone banner prints atop first sheet if enabled) */}
                  <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-[#374151] text-white border-l-4 border-[#d4af37] shadow-xs">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <MapPin className="w-4 h-4 text-[#d4af37]" />
                      <span>{group.zone} Collection Zone</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      <span>
                        {group.items.length} Demand Note{group.items.length === 1 ? '' : 's'}
                      </span>
                      <span className="text-slate-400">|</span>
                      <span className="text-[#d4af37] font-bold">
                        Zone Due: {formatGMD(group.totalDue)}
                      </span>
                    </div>
                  </div>

                  {group.entries.map(({ item, isFirstInZone, isLastOverall }, idxInZone) => (
                    <div
                      key={item.key}
                      className={`batch-print-page bg-white border border-slate-300 shadow-sm p-6 sm:p-8 ${
                        isLastOverall ? 'batch-print-page--last' : ''
                      }`}
                    >
                      <DemandNoteSheet
                        property={item.property}
                        zone={item.zone}
                        settings={normSettings}
                        qrDataUrl={qrMap[item.key]}
                        batchZoneBanner={
                          includeZoneBannerOnFirstNote && isFirstInZone
                            ? `${group.zone} Zone (${group.items.length} Demand Note${
                                group.items.length === 1 ? '' : 's'
                              } · Total Due: ${formatGMD(group.totalDue)})`
                            : undefined
                        }
                      />
                      <div className="no-print mt-4 pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                        <span>
                          {group.zone} Zone &middot; Sheet {idxInZone + 1} of {group.items.length}
                        </span>
                        <span>Page breaks automatically when printed</span>
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

