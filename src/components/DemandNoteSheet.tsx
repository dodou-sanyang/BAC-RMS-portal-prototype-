import React from 'react';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD, numberToWordsGambian } from '../utils/numberToWords';
import { CouncilEmblem, BAC_LOGO_DATA_URL } from '../utils/councilEmblem';
import {
  buildInvoicePaymentUrl,
  getPropertyStatutoryValuation,
  normalizeCouncilSettings
} from '../utils/valuation';

interface DemandNoteSheetProps {
  property: CompoundProperty;
  zone: string;
  settings: CouncilSettings;
  qrDataUrl?: string;
  batchZoneBanner?: string;
}

export function getDemandNoteDisplayCompoundId(property: CompoundProperty): string {
  return property.compoundId || (property.rowNumber ? `Row-${property.rowNumber}` : 'UNASSIGNED');
}

export function getDemandNoteInvoiceRef(property: CompoundProperty, fiscalYear: string): string {
  return `DN-BAC-${getDemandNoteDisplayCompoundId(property)}-${fiscalYear}`;
}

export const DemandNoteSheet: React.FC<DemandNoteSheetProps> = ({
  property,
  zone,
  settings,
  qrDataUrl,
  batchZoneBanner
}) => {
  const normSettings = normalizeCouncilSettings(settings);
  const displayCompoundId = getDemandNoteDisplayCompoundId(property);
  const invoiceRef = getDemandNoteInvoiceRef(property, normSettings.fiscalYear);
  const netAmountDue =
    property.amountPaid > 0 ? Math.max(0, property.balance) : property.totalAmount;

  const paymentLinks = buildInvoicePaymentUrl({
    baseUrl: normSettings.paymentPortalUrl,
    invoiceRef,
    compoundId: displayCompoundId,
    zone,
    amount: netAmountDue,
    fiscalYear: normSettings.fiscalYear
  });

  const valuation = getPropertyStatutoryValuation(property, normSettings);
  const amountDueInWords = numberToWordsGambian(netAmountDue);

  return (
    <div className="relative bg-white text-slate-900 font-sans">
      {/* Centered Emblem Watermark (Large & Visible Around Subheadings) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
      >
        <img
          src={BAC_LOGO_DATA_URL}
          alt=""
          className="w-[420px] h-[420px] sm:w-[470px] sm:h-[470px] object-contain opacity-[0.17] mix-blend-multiply print-watermark"
        />
      </div>

      <div className="relative z-10 space-y-4 doc-print-compact">
        {batchZoneBanner && (
          <div className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider flex items-center justify-between border-l-4 border-[#d4af37] doc-print-banner">
            <span>{batchZoneBanner}</span>
            <span className="font-mono text-[#d4af37]">{zone} Zone Batch</span>
          </div>
        )}

        {/* 1. Header Band: Left Logo | Center Official BAC Authority Block | Top-Right QR Aligned with Logo */}
        <div className="flex items-start justify-between gap-4 pb-2.5 border-b-2 border-slate-800 doc-print-header">
          <CouncilEmblem size={72} className="mt-0.5 doc-print-crest" />

          <div className="text-center flex-1 leading-snug">
            <h1 className="text-base sm:text-xl font-black text-slate-900 tracking-wide uppercase doc-print-council">
              BRIKAMA AREA COUNCIL &ndash; WEST COAST REGION
            </h1>
            <p className="text-[11px] sm:text-xs font-bold text-slate-900 uppercase mt-0.5">
              {normSettings.councilAddress}
            </p>
            <p className="text-[11px] sm:text-xs font-bold text-slate-900 uppercase">
              WEST AFRICA, {normSettings.councilPoBox}
            </p>
            <p className="text-[11px] font-bold text-slate-900 mt-0.5 font-mono tabular-nums">
              TELEPHONE: {normSettings.councilPhone}
            </p>
            <p className="text-[11px] text-slate-700 mt-0.5">
              <span className="font-bold text-slate-900">EMAIL:</span>{' '}
              <span className="underline decoration-slate-400">{normSettings.councilEmail}</span>
            </p>
          </div>

          {/* Compact QR Code Horizontally Aligned with Logo (Scan to Pay) */}
          <div className="shrink-0 flex flex-col items-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Scan to Pay QR"
                className="w-[68px] h-[68px] border border-slate-300 bg-white p-0.5 doc-print-qr"
              />
            ) : (
              <div className="w-[68px] h-[68px] bg-slate-100/60 border border-slate-300 flex items-center justify-center text-[10px] text-slate-500 doc-print-qr">
                QR Code
              </div>
            )}
            <span className="text-[9px] text-slate-900 font-bold font-mono mt-0.5 tracking-tight uppercase">
              Scan to Pay
            </span>
          </div>
        </div>

        {/* 2. Upper Taxpayer & Reference Section */}
        <div className="border border-slate-800 grid grid-cols-1 sm:grid-cols-2 text-xs bg-transparent doc-print-grid">
          {/* Left Side: Compound ID, Owner/Taxpayer, Care Of, Tel Number */}
          <div className="p-3 space-y-1.5 sm:border-r border-b sm:border-b-0 border-slate-300 doc-print-grid-col">
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Compound ID:</span>
              <span className="font-mono font-extrabold text-slate-900 text-right tabular-nums">
                {displayCompoundId}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Owner/Taxpayer:</span>
              <span className="font-bold text-slate-900 text-right">
                {property.particulars || 'THE PROPERTY OWNER / OCCUPIER'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Care Of:</span>
              <span className="text-slate-900 text-right">{property.careOf || '—'}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold text-slate-800 shrink-0">Tel Number:</span>
              <span className="font-mono text-slate-900 text-right tabular-nums">
                {property.tel || 'N/A'}
              </span>
            </div>
          </div>

          {/* Right Side: Address, Plus Code, Invoice Ref, Date */}
          <div className="p-3 space-y-1.5 doc-print-grid-col">
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Address:</span>
              <span className="font-semibold text-slate-900 text-right">
                {zone}, West Coast Region
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Plus Code:</span>
              <span className="font-mono font-semibold text-slate-900 text-right">
                {property.plusCode || 'Pending Survey'}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-300 pb-1">
              <span className="font-bold text-slate-800 shrink-0">Invoice Ref:</span>
              <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                {invoiceRef}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold text-slate-800 shrink-0">Date:</span>
              <span className="font-mono text-slate-900 text-right tabular-nums">
                {property.invoiceDate || '27/04/26'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. Centered Invoice Title */}
        <div className="text-center pt-0.5 pb-0.5 doc-print-title-block">
          <h2 className="text-xl font-black tracking-widest uppercase text-slate-900 underline underline-offset-4 doc-print-title">
            INVOICE
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-800 uppercase tracking-wide mt-1.5 doc-print-subtitle">
            VALUED PROPERTY RATES FEE FOR THE YEAR {normSettings.fiscalYear}
          </p>
        </div>

        {/* 4. Property Statutory Valuation Section */}
        <div className="border border-slate-800 bg-transparent">
          <div className="px-3.5 py-1.5 bg-slate-100/35 border-b border-slate-800 flex items-center justify-between doc-print-subhdr">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Property Statutory Valuation
            </h3>
            <span className="text-[11px] font-semibold text-slate-700">
              Assigned Category Basis
            </span>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
              <span className="font-semibold text-slate-700">Property Classification</span>
              <span className="font-bold text-slate-900 text-right">{valuation.categoryName}</span>
            </div>
            {valuation.hasMinimumValuation ? (
              <>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
                  <span className="font-semibold text-slate-700">Minimum Ratable Valuation</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {valuation.minimumValuationDisplay}
                  </span>
                </div>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
                  <span className="font-semibold text-slate-700">Statutory Rate Charged</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {valuation.rateChargedDisplay}
                  </span>
                </div>
              </>
            ) : (
              <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
                <span className="font-semibold text-slate-700">Valuation Basis</span>
                <span className="font-semibold text-slate-900 text-right">
                  {valuation.minimumValuationDisplay}
                </span>
              </div>
            )}
            <div className="px-3.5 py-2 bg-slate-50/30 flex items-center justify-between gap-4 doc-print-row">
              <span className="font-bold text-slate-900">Annual Valuation Charge</span>
              <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                {valuation.formulaDisplay}
              </span>
            </div>
          </div>
        </div>

        {/* 5. Arrears, Current & Total Amount Due Section */}
        <div className="border border-slate-800 bg-transparent">
          <div className="px-3.5 py-1.5 bg-slate-100/35 border-b border-slate-300 doc-print-subhdr">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Arrears
            </span>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
              <span className="font-semibold text-slate-700">Arrears Duration</span>
              <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                {property.arrearsDuration || (property.arrearsAmount > 0 ? 'Prior Years' : 'None')}
              </span>
            </div>
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
              <span className="font-semibold text-slate-700">Arrears Amount</span>
              <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                {formatGMD(property.arrearsAmount)}
              </span>
            </div>
          </div>

          <div className="px-3.5 py-1.5 bg-slate-100/35 border-y border-slate-300 doc-print-subhdr">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Current ({normSettings.fiscalYear})
            </span>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
              <span className="font-semibold text-slate-700">Amount Due</span>
              <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                {formatGMD(property.amount2026)}
              </span>
            </div>

            {property.amountPaid > 0 && (
              <>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 bg-slate-50/30 doc-print-row">
                  <span className="font-semibold text-slate-700">Total Billed Assessment</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {formatGMD(property.totalAmount)}
                  </span>
                </div>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 bg-slate-50/30 doc-print-row">
                  <span className="font-semibold text-slate-700">
                    Less Amount Paid (GTR #{property.gtrNo || 'Official Receipt'})
                  </span>
                  <span className="font-mono font-semibold text-emerald-800 text-right tabular-nums">
                    - {formatGMD(property.amountPaid)}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="px-3.5 py-2.5 bg-slate-50/30 border-t-2 border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 doc-print-total-band">
            <div className="text-xs">
              <span className="font-bold text-slate-900 uppercase tracking-wide block">
                Total Amount Due (In Words):
              </span>
              <span className="font-semibold italic text-slate-800 mt-0.5 block">
                {amountDueInWords}
              </span>
            </div>
            <div className="shrink-0 border-2 border-slate-900 bg-white/75 px-3.5 py-1.5 text-right doc-print-amount-box">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Total Amount Due
              </span>
              <span className="font-mono text-base font-black text-slate-900 tabular-nums doc-print-amount-val">
                {formatGMD(netAmountDue)}
              </span>
            </div>
          </div>
        </div>

        {/* 6. 21-Day Legal Notice + Bold Due Date Directly Below */}
        <div className="pt-0.5 space-y-1.5 text-xs text-slate-900 doc-print-notice">
          <p className="leading-snug">
            Payment should be made within 21 days of the day of receiving this invoice. Failure
            to pay on the due date may result in <strong>LEGAL</strong> action being taken
            against you.
          </p>
          <p className="text-sm font-bold text-slate-950 doc-print-due-date">
            Due Date: {normSettings.demandNoteDueDate}
          </p>
        </div>

        {/* 7. Compact Approved Payment Channels + Clickable Online Payment Link */}
        <div className="space-y-2 pt-0.5 doc-print-channels">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] doc-print-channels-grid">
            <div className="p-2 bg-transparent border border-slate-300 doc-print-channel-box">
              <span className="font-bold text-slate-800 block uppercase tracking-wider mb-0.5">
                Council Bank Accounts:
              </span>
              {normSettings.bankAccounts.map((acc, idx) => (
                <div key={idx} className="leading-snug">
                  <span className="font-semibold text-slate-800">{acc.bank}:</span>{' '}
                  <span className="font-mono text-slate-900">{acc.accountNo}</span>
                </div>
              ))}
            </div>

            <div className="p-2 bg-transparent border border-slate-300 doc-print-channel-box">
              <span className="font-bold text-slate-800 block uppercase tracking-wider mb-0.5">
                Mobile Money Payment:
              </span>
              {normSettings.mobileMoney.map((m, idx) => (
                <div key={idx} className="leading-snug">
                  <span className="font-semibold text-slate-800">{m.provider}:</span>{' '}
                  <span className="font-mono text-slate-900">{m.code}</span>
                </div>
              ))}
              <div className="text-[10px] text-slate-600 mt-0.5">
                Reference: <strong className="text-slate-900 font-mono">{displayCompoundId}</strong>
              </div>
            </div>
          </div>

          <div className="p-2 bg-slate-50/35 border border-slate-300 text-[11px] doc-print-link-box">
            <span className="font-bold text-slate-900 uppercase tracking-wider block">
              Online Payment Link (Click or Type to Pay):
            </span>
            <a
              href={paymentLinks.fullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono font-bold text-blue-700 hover:text-blue-900 underline break-all mt-0.5 inline-block"
            >
              {paymentLinks.fullUrl}
            </a>
          </div>
        </div>

        {/* 8. Official Signatures & Seals */}
        <div className="pt-3 border-t border-slate-300 flex items-end justify-between text-xs doc-print-footer">
          <div className="space-y-1">
            <div className="inline-block border-2 border-dashed border-slate-700 text-slate-800 px-3 py-1 font-bold tracking-widest text-[11px] uppercase">
              OFFICIAL INVOICE &middot; BAC REVENUE
            </div>
            <p className="text-[10px] text-slate-500">
              Local Government Act 2002 &middot; Computer Generated Assessment
            </p>
          </div>

          <div className="text-right space-y-0.5">
            <div className="w-44 border-b border-slate-800 pb-0.5 mb-1 font-serif italic text-slate-800 text-sm">
              M. K. Bojang
            </div>
            <p className="font-bold text-slate-900 text-xs">Director of Finance &amp; Revenue</p>
            <p className="text-[11px] text-slate-600">For: Chief Executive Officer, BAC</p>
          </div>
        </div>
      </div>
    </div>
  );
};
