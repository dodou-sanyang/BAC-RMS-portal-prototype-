import React from 'react';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD } from '../utils/numberToWords';
import {
  X,
  Building2,
  MapPin,
  CreditCard,
  FileText,
  Receipt,
  Edit3,
  Phone,
  User
} from 'lucide-react';

interface PropertyDetailModalProps {
  property: CompoundProperty;
  zone: string;
  settings: CouncilSettings;
  onClose: () => void;
  onUpdate: (property: CompoundProperty) => void;
  onOpenPayment: (property: CompoundProperty) => void;
  onOpenDemandNote: (property: CompoundProperty) => void;
  onOpenReceipt: (property: CompoundProperty) => void;
}

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  property,
  zone,
  settings,
  onClose,
  onUpdate,
  onOpenPayment,
  onOpenDemandNote,
  onOpenReceipt
}) => {
  const isSettled = (Number(property.balance) || 0) <= 0 && (Number(property.totalAmount) || 0) > 0;
  const assignedCategories: Array<{ label: string; units: number }> = [];
  if ((Number(property.vr) || 0) > 0) {
    assignedCategories.push({ label: 'VR (Residential)', units: Number(property.vr) });
  }
  if ((Number(property.cr) || 0) > 0) {
    assignedCategories.push({ label: 'CR (Commercial)', units: Number(property.cr) });
  }
  if ((Number(property.elPlot) || 0) > 0) {
    assignedCategories.push({ label: 'E/L Plot (Estate / Lease)', units: Number(property.elPlot) });
  }

  const statusLower = String(property.status || 'Pending').trim().toLowerCase();
  const isPaidInFull = statusLower === 'paid' || isSettled;
  const invoiceDateStr = String(property.invoiceDate || '').trim();
  const isInvoiced = Boolean(
    invoiceDateStr && invoiceDateStr !== '-' && invoiceDateStr !== '—'
  );
  const statusDisplay =
    statusLower === 'paid' ? 'Paid' : statusLower === 'partial' ? 'Partial' : 'Pending';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#374151] text-white border-b-2 border-[#d4af37]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1f2937] text-[#d4af37] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base">
                  {property.particulars || 'Unspecified Property Owner'}
                </h3>
                <span className="font-mono text-xs text-[#d4af37] font-semibold">
                  {property.compoundId || `Row ${property.rowNumber ?? 'N/A'}`}
                </span>
              </div>
              <p className="text-xs text-gray-300">
                {zone} Collection Zone &middot; Assessment Year {settings.fiscalYear} &middot; Row #{property.rowNumber ?? '—'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-300 hover:text-white rounded-lg hover:bg-gray-600/60 cursor-pointer"
            aria-label="Close detail view"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Owner & Location Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-lg border border-slate-200 p-4 space-y-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Owner &amp; Contact Particulars
              </span>
              <div className="space-y-1.5">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Compound ID</span>
                  <span className="font-mono font-bold text-slate-900">
                    {property.compoundId || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Particulars (Owner)</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {property.particulars || '—'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 flex items-center gap-1">
                    <User className="w-3 h-3" /> Care Of
                  </span>
                  <span className="text-slate-800 text-right">{property.careOf || '—'}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Phone className="w-3 h-3" /> Tel NO
                  </span>
                  <span className="font-mono text-slate-800">{property.tel || '—'}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Google Plus Code</span>
                  {property.plusCode ? (
                    <a
                      href={`https://plus.codes/${encodeURIComponent(property.plusCode)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[#374151] hover:underline flex items-center gap-1 font-semibold"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{property.plusCode}</span>
                    </a>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </div>
            </div>

            {/* Property Assessment Classification */}
            <div className="bg-slate-50 rounded-lg border border-slate-200 p-4 space-y-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Compound Category &amp; Units
              </span>
              <div className="space-y-1.5">
                {assignedCategories.length > 0 ? (
                  assignedCategories.map((cat) => (
                    <div key={cat.label} className="flex justify-between gap-3">
                      <span className="text-slate-600 font-medium">{cat.label}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {cat.units} {cat.units === 1 ? 'unit' : 'units'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Category</span>
                    <span className="font-semibold text-slate-700">Unclassified (0 units)</span>
                  </div>
                )}
                <div className="flex justify-between gap-3 pt-1.5 border-t border-slate-200/80">
                  <span className="text-slate-500">Invoice Status</span>
                  <span
                    className={`font-mono ${
                      isInvoiced ? 'font-bold text-emerald-800' : 'text-slate-400'
                    }`}
                  >
                    {isInvoiced ? `Invoiced · ${invoiceDateStr}` : 'Not invoiced'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Financial & Payment Ledger Breakdown */}
          <div className="rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Billing, Arrears &amp; Payment Breakdown
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                  statusDisplay === 'Paid'
                    ? 'bg-gray-200 text-gray-800 border-gray-300'
                    : statusDisplay === 'Partial'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                }`}
              >
                {statusDisplay}
              </span>
            </div>

            <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <span className="text-[11px] text-slate-500 block">
                  Arrears {property.arrearsDuration ? `(${property.arrearsDuration})` : ''}
                </span>
                <span className="font-mono font-bold text-sm text-amber-900 tabular-nums">
                  {formatGMD(property.arrearsAmount)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">
                  {settings.fiscalYear} Rate
                </span>
                <span className="font-mono font-bold text-sm text-slate-800 tabular-nums">
                  {formatGMD(property.amount2026)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Total Amount Billed</span>
                <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                  {formatGMD(property.totalAmount)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Outstanding Balance</span>
                <span className="font-mono font-bold text-sm text-amber-900 tabular-nums">
                  {formatGMD(property.balance)}
                </span>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <span className="text-[11px] text-slate-500 block">Amount Paid</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatGMD(property.amountPaid)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Paid Date</span>
                <span className="font-mono text-slate-800">{property.paidDate || '—'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">GTR NO</span>
                <span className="font-mono text-slate-800">{property.gtrNo || '—'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Receipt NO</span>
                <span className="font-mono text-slate-800">{property.receiptNo || '—'}</span>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Collector Notes / Remarks (Col S)
            </span>
            <p className="text-xs text-slate-700">
              {property.notes || <span className="text-slate-400 italic">No collector remarks recorded.</span>}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              onClose();
              onUpdate(property);
            }}
            className="px-3.5 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Update</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPaidInFull}
              onClick={() => {
                if (isPaidInFull) return;
                onClose();
                onOpenDemandNote(property);
              }}
              title={
                isPaidInFull
                  ? 'Paid in full — invoicing disabled'
                  : isInvoiced
                  ? 'Re-issue Demand Note (Invoice)'
                  : 'Generate official Demand Note (Invoice)'
              }
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                isPaidInFull
                  ? 'text-slate-400 bg-slate-100 border-slate-200 opacity-55 cursor-not-allowed'
                  : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-300 cursor-pointer'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Invoice</span>
            </button>

            {!isPaidInFull && (
              <button
                onClick={() => {
                  onClose();
                  onOpenPayment(property);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay</span>
              </button>
            )}

            {property.amountPaid > 0 && (
              <button
                onClick={() => {
                  onClose();
                  onOpenReceipt(property);
                }}
                className="px-3.5 py-2 text-xs font-bold text-slate-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Receipt</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
