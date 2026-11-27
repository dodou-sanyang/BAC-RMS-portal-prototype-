import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD, numberToWordsGambian } from '../utils/numberToWords';
import { CouncilEmblem, BAC_LOGO_DATA_URL } from '../utils/councilEmblem';
import { exportReceiptPdf } from '../utils/pdfExport';
import { archiveDocumentToDriveInSheet } from '../services/sheetsBridge';
import { getPropertyStatutoryValuation, normalizeCouncilSettings } from '../utils/valuation';
import {
  Printer,
  X,
  CheckCircle2,
  Share2,
  ChevronDown,
  Download,
  CloudUpload,
  ExternalLink,
  Loader2,
  AlertTriangle
} from 'lucide-react';

interface ReceiptModalProps {
  property: CompoundProperty | null;
  zone: string;
  settings: CouncilSettings;
  deployedUrl?: string;
  actor?: { staffId: string; name: string };
  overrideGtrNo?: string;
  overrideAmount?: number;
  overrideDate?: string;
  onClose: () => void;
}

type ShareBannerState =
  | { type: 'success'; title: string; subtitle?: string; fileUrl?: string }
  | { type: 'warning' | 'error'; title: string; subtitle: string; showDownloadFallback?: boolean }
  | null;

function getBanjulTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Banjul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  property,
  zone,
  settings,
  deployedUrl = '',
  actor,
  overrideGtrNo,
  overrideAmount,
  overrideDate,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [shareMenuOpen, setShareMenuOpen] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [busyLabel, setBusyLabel] = useState<string>('');
  const [banner, setBanner] = useState<ShareBannerState>(null);
  const shareMenuRef = useRef<HTMLDivElement>(null);

  const normSettings = normalizeCouncilSettings(settings);
  const displayCompoundId = property
    ? property.compoundId || (property.rowNumber ? `Row-${property.rowNumber}` : 'UNASSIGNED')
    : '';
  const gtrNumber = overrideGtrNo || property?.gtrNo || '000053265';
  const paidAmount =
    overrideAmount !== undefined
      ? overrideAmount
      : property?.amountPaid || property?.totalAmount || 0;
  const paidDate = (overrideDate || property?.paidDate || '').trim() || getBanjulTodayIso();

  useEffect(() => {
    setShareMenuOpen(false);
    setBanner(null);
    setIsProcessing(false);
  }, [property, overrideGtrNo]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setShareMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShareMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!property) return;
    const payload = `BAC:GTR_RECEIPT|GTR_NO:${gtrNumber}|COMPOUND:${displayCompoundId}|ZONE:${zone}|AMOUNT:GMD_${paidAmount}|DATE:${paidDate}|AUTH:VERIFIED_TREASURY`;

    QRCode.toDataURL(payload, {
      width: 120,
      margin: 1,
      color: {
        dark: '#1f2937',
        light: '#ffffff'
      }
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR code generation error:', err));
  }, [property, zone, gtrNumber, paidAmount, paidDate, displayCompoundId]);

  if (!property) return null;

  const valuation = getPropertyStatutoryValuation(property, normSettings);
  const totalAssessed =
    property.totalAmount > 0
      ? property.totalAmount
      : property.arrearsAmount + property.amount2026 || paidAmount;
  const remainingBalance =
    overrideAmount !== undefined
      ? Math.max(0, totalAssessed - paidAmount)
      : Math.max(0, property.balance ?? Math.max(0, totalAssessed - paidAmount));
  const amountInWords = numberToWordsGambian(paidAmount);

  const handlePrintReceipt = () => {
    setShareMenuOpen(false);
    window.print();
  };

  const handleDownloadPdf = () => {
    setShareMenuOpen(false);
    try {
      const fileName = exportReceiptPdf({
        property,
        zone,
        settings: normSettings,
        gtrNumber,
        paidAmount,
        paidDate,
        qrDataUrl
      });
      setBanner({
        type: 'success',
        title: 'Official Receipt PDF downloaded to device',
        subtitle: fileName
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        title: 'PDF Export Error',
        subtitle: err?.message || 'Unable to build Official Receipt PDF.'
      });
    }
  };

  const handleSaveToDrive = async () => {
    setShareMenuOpen(false);
    if (!deployedUrl.trim()) {
      setBanner({
        type: 'warning',
        title: 'Google Apps Script URL Not Connected',
        subtitle:
          'Connect your Apps Script Web App URL under Settings -> Deployment & Sync to archive PDFs directly to Google Drive, or download the PDF to your device below.',
        showDownloadFallback: true
      });
      return;
    }

    setIsProcessing(true);
    setBusyLabel('Saving to Drive...');
    const res = await archiveDocumentToDriveInSheet(deployedUrl, {
      docType: 'receipt',
      zone,
      compoundId: displayCompoundId,
      rowNumber: property.rowNumber,
      particulars: property.particulars,
      careOf: property.careOf,
      tel: property.tel,
      plusCode: property.plusCode,
      arrearsDuration: property.arrearsDuration,
      arrearsAmount: property.arrearsAmount,
      amount2026: property.amount2026,
      totalAmount: property.totalAmount,
      amountPaid: paidAmount,
      paidDate,
      gtrNo: gtrNumber,
      balance: remainingBalance,
      clientQrDataUrl: qrDataUrl,
      actorStaffId: actor?.staffId || '',
      actorName: actor?.name || 'Officer'
    });
    setIsProcessing(false);
    setBusyLabel('');

    if (res.ok && res.data) {
      setBanner({
        type: 'success',
        title: 'Official Receipt PDF archived to Google Drive',
        subtitle: `${res.data.folderPath} / ${res.data.fileName}`,
        fileUrl: res.data.fileUrl
      });
    } else {
      const msg = res.error || 'Could not archive PDF to Google Drive.';
      const isAuth =
        Boolean(res.needsDriveAuth) ||
        msg.includes('auth/drive') ||
        msg.includes('DriveApp') ||
        msg.toLowerCase().includes('permission');
      setBanner({
        type: isAuth ? 'warning' : 'error',
        title: isAuth ? 'Google Drive Permission Required' : 'Archive to Drive Failed',
        subtitle: msg,
        showDownloadFallback: true
      });
    }
  };

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
      <div className="print-modal-card bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden my-auto">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="no-print flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-800 bg-gray-200 px-2.5 py-1 rounded flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Official Revenue Receipt
            </span>
            <span className="text-xs text-slate-700 font-mono font-bold">GTR #{gtrNumber}</span>
          </div>

          <div className="flex items-center gap-2">
            <div ref={shareMenuRef} className="relative">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setShareMenuOpen((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-900 bg-[#d4af37] hover:bg-[#b89628] disabled:opacity-60 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{busyLabel || 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                  </>
                )}
              </button>

              {shareMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-lg shadow-xl border border-slate-200 py-1.5 z-50 text-slate-800">
                  <button
                    type="button"
                    onClick={handlePrintReceipt}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Download PDF to Device</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToDrive}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-100 flex items-center gap-2.5 border-t border-slate-100 mt-1 pt-2 cursor-pointer"
                  >
                    <CloudUpload className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Save PDF to Drive</span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Share / Archive Feedback Banner */}
        {banner && (
          <div
            className={`no-print mx-6 mt-4 p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : banner.type === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-start gap-2">
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-bold">{banner.title}</p>
                {banner.subtitle && (
                  <p className="text-[11px] opacity-90 mt-0.5 break-words">{banner.subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {banner.type === 'success' && banner.fileUrl && (
                <a
                  href={banner.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Open PDF in Drive</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {banner.type !== 'success' && banner.showDownloadFallback && (
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-3 py-1.5 rounded bg-amber-800 hover:bg-amber-900 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF to Device</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="p-1 rounded hover:bg-black/5 text-current cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Official Brikama Area Council Receipt Body (Matches Invoice Layout) */}
        <div
          className="relative overflow-y-auto p-6 sm:p-8 print-page bg-white text-slate-900 font-sans"
          id="receiptPrintArea"
        >
          {/* Subtle Centered Emblem Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
          >
            <img
              src={BAC_LOGO_DATA_URL}
              alt=""
              className="w-80 h-80 object-contain opacity-[0.11] print-watermark"
            />
          </div>

          <div className="relative z-10 space-y-5">
            {/* 1. Header Band: Left Logo | Center Official BAC Authority Block | Top-Right QR Aligned with Logo */}
            <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-800">
              <CouncilEmblem size={76} className="mt-0.5" />

              <div className="text-center flex-1 leading-snug">
                <h1 className="text-base sm:text-xl font-black text-slate-900 tracking-wide uppercase">
                  BRIKAMA AREA COUNCIL &ndash; WEST COAST REGION
                </h1>
                <p className="text-[11px] sm:text-xs font-bold text-slate-900 uppercase mt-1">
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

              {/* Compact QR Code Horizontally Aligned with Logo (Scan to Verify) */}
              <div className="shrink-0 flex flex-col items-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Receipt Verification QR"
                    className="w-[72px] h-[72px] border border-slate-300 bg-white p-0.5"
                  />
                ) : (
                  <div className="w-[72px] h-[72px] bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] text-slate-500">
                    QR Code
                  </div>
                )}
                <span className="text-[9px] text-slate-700 font-bold font-mono mt-0.5 tracking-tight uppercase">
                  Scan to Verify
                </span>
              </div>
            </div>

            {/* 2. Upper Taxpayer & Reference Section (Date = Date of Payment) */}
            <div className="border border-slate-800 grid grid-cols-1 sm:grid-cols-2 text-xs bg-transparent">
              {/* Left Side: Compound ID, Owner/Taxpayer, Care Of, Tel Number */}
              <div className="p-3.5 space-y-2 sm:border-r border-b sm:border-b-0 border-slate-300">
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

              {/* Right Side: Address, Plus Code, Receipt Ref, Date (Date of Payment) */}
              <div className="p-3.5 space-y-2">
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
                  <span className="font-bold text-slate-800 shrink-0">Receipt Ref:</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    GTR #{gtrNumber}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-slate-800 shrink-0">Date:</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {paidDate}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Centered Official Receipt Title */}
            <div className="text-center pt-1 pb-1">
              <h2 className="text-xl font-black tracking-widest uppercase text-slate-900 underline underline-offset-4">
                OFFICIAL RECEIPT
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-slate-800 uppercase tracking-wide mt-2">
                VALUED PROPERTY RATES PAYMENT FOR THE YEAR {normSettings.fiscalYear}
              </p>
            </div>

            {/* 4. Property Statutory Valuation Section (Single Assigned Category Only; Left Headings / Right Values) */}
            <div className="border border-slate-800 bg-transparent">
              <div className="px-3.5 py-2 bg-slate-100/75 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Property Statutory Valuation
                </h3>
                <span className="text-[11px] font-semibold text-slate-600">
                  Assigned Category Basis
                </span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Property Classification</span>
                  <span className="font-bold text-slate-900 text-right">{valuation.categoryName}</span>
                </div>
                {valuation.hasMinimumValuation ? (
                  <>
                    <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                      <span className="font-semibold text-slate-700">Minimum Ratable Valuation</span>
                      <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                        {valuation.minimumValuationDisplay}
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                      <span className="font-semibold text-slate-700">Statutory Rate Charged</span>
                      <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                        {valuation.rateChargedDisplay}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                    <span className="font-semibold text-slate-700">Valuation Basis</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {valuation.minimumValuationDisplay}
                    </span>
                  </div>
                )}
                <div className="px-3.5 py-2.5 bg-slate-50/75 flex items-center justify-between gap-4">
                  <span className="font-bold text-slate-900">Annual Valuation Charge</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    {valuation.formulaDisplay}
                  </span>
                </div>
              </div>
            </div>

            {/* 5. Arrears, Current & Payment Settlement Breakdown (Left Headings / Right Values) */}
            <div className="border border-slate-800 bg-transparent">
              {/* Arrears Sub-section */}
              <div className="px-3.5 py-1.5 bg-slate-100/75 border-b border-slate-300">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Arrears
                </span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Arrears Duration</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {property.arrearsDuration || (property.arrearsAmount > 0 ? 'Prior Years' : 'None')}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Arrears Amount</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    {formatGMD(property.arrearsAmount)}
                  </span>
                </div>
              </div>

              {/* Current Sub-section */}
              <div className="px-3.5 py-1.5 bg-slate-100 border-y border-slate-300">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Current ({normSettings.fiscalYear})
                </span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Amount Due</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    {formatGMD(property.amount2026)}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Total Billed Assessment</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {formatGMD(totalAssessed)}
                  </span>
                </div>
              </div>

              {/* Payment Settlement Sub-section */}
              <div className="px-3.5 py-1.5 bg-slate-100 border-y border-slate-300">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Payment Settlement
                </span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-semibold text-slate-700">Receipt / GTR Number</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    GTR #{gtrNumber}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-center justify-between gap-4 bg-slate-50/70">
                  <span className="font-bold text-slate-900">Amount Paid</span>
                  <span className="font-mono font-bold text-emerald-800 text-right tabular-nums">
                    {formatGMD(paidAmount)}
                  </span>
                </div>
                <div className="px-3.5 py-2 flex items-center justify-between gap-4">
                  <span className="font-bold text-slate-900">Remaining Balance Due</span>
                  <span
                    className={`font-mono font-bold text-right tabular-nums ${
                      remainingBalance > 0 ? 'text-amber-900' : 'text-slate-900'
                    }`}
                  >
                    {remainingBalance > 0 ? formatGMD(remainingBalance) : 'GMD 0 (Settled in Full)'}
                  </span>
                </div>
              </div>

              {/* Amount Paid in Words + Boxed GMD Callout */}
              <div className="px-3.5 py-3 bg-slate-50 border-t-2 border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold text-slate-900 uppercase tracking-wide block">
                    Amount Paid (In Words):
                  </span>
                  <span className="font-semibold italic text-slate-800 mt-0.5 block">
                    {amountInWords}
                  </span>
                </div>
                <div className="shrink-0 border-2 border-slate-900 bg-white px-4 py-2 text-right">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Amount Paid
                  </span>
                  <span className="font-mono text-base font-black text-slate-900 tabular-nums">
                    {formatGMD(paidAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Official Confirmation Notice + Bold Date of Payment Directly Below */}
            <div className="pt-1 space-y-2 text-xs text-slate-900">
              <p className="leading-relaxed">
                Official General Tax Receipt issued by Brikama Area Council Treasury upon receipt of
                valued property rates payment. Retain this receipt for council audit and verification.
              </p>
              <p className="text-sm font-bold text-slate-950">
                Date of Payment: {paidDate}
              </p>
            </div>

            {/* 7. Official Stamp & Signature */}
            <div className="flex justify-between items-end pt-4 border-t border-slate-300 text-xs">
              <div>
                <div className="inline-block border-2 border-dashed border-slate-700 px-3 py-1 font-bold tracking-widest text-slate-800 uppercase">
                  OFFICIAL PAID &middot; BAC TREASURY
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Local Government Act 2002 &middot; Computer Generated Official Receipt
                </p>
              </div>

              <div className="text-right">
                <div className="w-40 border-b border-slate-800 pb-1 mb-1 font-serif italic text-slate-800 text-sm">
                  A. Sanyang
                </div>
                <p className="font-bold text-slate-900">Authorized Revenue Collector</p>
                <p className="text-[10px] text-slate-500">Brikama Area Council Treasury</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
