import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD, numberToWordsGambian } from '../utils/numberToWords';
import { CouncilEmblem, BAC_LOGO_DATA_URL } from '../utils/councilEmblem';
import { exportReceiptPdf } from '../utils/pdfExport';
import {
  buildReceiptVerificationUrl,
  getPropertyStatutoryValuation,
  normalizeCouncilSettings
} from '../utils/valuation';
import {
  Printer,
  X,
  CheckCircle2,
  Share2,
  ChevronDown,
  Download,
  AlertTriangle,
  QrCode,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  RefreshCw
} from 'lucide-react';

interface ReceiptModalProps {
  property: CompoundProperty | null;
  zone: string;
  settings: CouncilSettings;
  overrideGtrNo?: string;
  overrideAmount?: number;
  overrideDate?: string;
  onClose: () => void;
}

type ShareBannerState =
  | { type: 'success'; title: string; subtitle?: string }
  | { type: 'warning' | 'error'; title: string; subtitle: string }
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
  overrideGtrNo,
  overrideAmount,
  overrideDate,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isGeneratingQr, setIsGeneratingQr] = useState<boolean>(false);
  const [qrGeneratedAt, setQrGeneratedAt] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [showVerificationPreview, setShowVerificationPreview] = useState<boolean>(false);
  const [shareMenuOpen, setShareMenuOpen] = useState<boolean>(false);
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

  const verificationLinks = useMemo(
    () =>
      buildReceiptVerificationUrl({
        gtrNumber,
        compoundId: displayCompoundId,
        zone,
        amountPaid: paidAmount,
        paidDate
      }),
    [gtrNumber, displayCompoundId, zone, paidAmount, paidDate]
  );

  useEffect(() => {
    setShareMenuOpen(false);
    setBanner(null);
    setQrDataUrl('');
    setQrGeneratedAt('');
    setCopiedUrl(false);
    setShowVerificationPreview(false);
  }, [property, overrideGtrNo, overrideAmount, overrideDate, zone]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setShareMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShareMenuOpen(false);
        setShowVerificationPreview(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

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

  const handleGenerateQrCode = async () => {
    if (isGeneratingQr) return;
    setIsGeneratingQr(true);
    try {
      const url = await QRCode.toDataURL(verificationLinks.fullUrl, {
        width: 140,
        margin: 1,
        color: {
          dark: '#1f2937',
          light: '#ffffff'
        }
      });
      setQrDataUrl(url);
      const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setQrGeneratedAt(stamp);
      setBanner({
        type: 'success',
        title: `Verification QR Code generated for GTR #${gtrNumber}`,
        subtitle: `Public Verification URL (Simulated): ${verificationLinks.fullUrl}`
      });
    } catch (err: any) {
      console.error('QR code generation error:', err);
      setBanner({
        type: 'error',
        title: 'QR Generation Failed',
        subtitle: err?.message || 'Unable to generate verification QR code.'
      });
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const handleCopyVerificationUrl = async () => {
    try {
      await navigator.clipboard.writeText(verificationLinks.fullUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setBanner({
        type: 'warning',
        title: 'Clipboard Unavailable',
        subtitle: verificationLinks.fullUrl
      });
    }
  };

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

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
      <div className="print-modal-card bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden my-auto">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-800 bg-gray-200 px-2.5 py-1 rounded flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Official Revenue Receipt
            </span>
            <span className="text-xs text-slate-700 font-mono font-bold">GTR #{gtrNumber}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleGenerateQrCode}
              disabled={isGeneratingQr}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                qrDataUrl
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                  : 'bg-[#374151] hover:bg-[#1f2937] text-white border-[#374151]'
              }`}
              title="Generate a scannable verification QR code linking to the simulated public verification URL"
            >
              {qrDataUrl ? (
                <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingQr ? 'animate-spin' : ''}`} />
              ) : (
                <QrCode className="w-4 h-4" />
              )}
              <span>{qrDataUrl ? 'Regenerate QR' : 'Generate QR Code'}</span>
            </button>

            <div ref={shareMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShareMenuOpen((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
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

        {/* Public Verification Strip (Shown once QR code is generated; hidden on print) */}
        {qrDataUrl && (
          <div className="no-print px-5 py-2.5 bg-emerald-50/90 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-start sm:items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-emerald-950">Public Verification URL (Simulated):</span>
                  <span className="font-mono text-[11px] font-bold text-emerald-800 bg-white border border-emerald-200 px-1.5 py-0.5 rounded">
                    {verificationLinks.token}
                  </span>
                  {qrGeneratedAt && (
                    <span className="text-[10px] text-emerald-700">Generated {qrGeneratedAt}</span>
                  )}
                </div>
                <p className="font-mono text-[11px] text-emerald-800 truncate max-w-md mt-0.5" title={verificationLinks.fullUrl}>
                  {verificationLinks.fullUrl}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyVerificationUrl}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {copiedUrl ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVerificationPreview((prev) => !prev)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{showVerificationPreview ? 'Hide Portal Preview' : 'Verify Link Preview'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Simulated Public Receipt Verification Portal Preview */}
        {qrDataUrl && showVerificationPreview && (
          <div className="no-print mx-5 mt-3 p-4 rounded-xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-slate-50 shadow-sm text-xs">
            <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-emerald-200">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
                    verify.bac.gm &middot; Simulated Public Verification Portal
                  </p>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Authentic Brikama Area Council Receipt Verified
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVerificationPreview(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                title="Close verification preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">GTR Receipt No.</span>
                <span className="font-mono font-bold text-slate-900">#{gtrNumber}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Compound ID</span>
                <span className="font-mono font-bold text-slate-900">{displayCompoundId}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Amount Verified</span>
                <span className="font-mono font-bold text-emerald-800">{formatGMD(paidAmount)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Payment Date</span>
                <span className="font-mono font-bold text-slate-900">{paidDate}</span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Taxpayer / Particulars</span>
                <span className="font-bold text-slate-900">
                  {property.particulars || 'THE PROPERTY OWNER / OCCUPIER'}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Collection Zone</span>
                <span className="font-semibold text-slate-900">{zone}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-semibold text-slate-500 block">Treasury Token</span>
                <span className="font-mono font-bold text-emerald-800">{verificationLinks.token}</span>
              </div>
            </div>
          </div>
        )}

        {/* Share Feedback Banner */}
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
            <div className="flex items-start gap-2 min-w-0">
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-bold">{banner.title}</p>
                {banner.subtitle && (
                  <p className="text-[11px] opacity-90 mt-0.5 break-all">{banner.subtitle}</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setBanner(null)}
              className="p-1 rounded hover:bg-black/5 text-current cursor-pointer self-end sm:self-center shrink-0"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Official Brikama Area Council Receipt Body (Matches Invoice Layout) */}
        <div
          className="relative overflow-y-auto p-6 sm:p-8 print-page bg-white text-slate-900 font-sans"
          id="receiptPrintArea"
        >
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

              {/* Compact QR Code Horizontally Aligned with Logo (Scan to Verify) */}
              <div className="shrink-0 flex flex-col items-center">
                {qrDataUrl ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowVerificationPreview(true)}
                      className="cursor-pointer focus:outline-none"
                      title="Click to preview simulated public verification page"
                    >
                      <img
                        src={qrDataUrl}
                        alt="Receipt Verification QR"
                        className="w-[68px] h-[68px] border border-slate-300 bg-white p-0.5 doc-print-qr"
                      />
                    </button>
                    <span className="text-[9px] text-slate-700 font-bold font-mono mt-0.5 tracking-tight uppercase">
                      Scan to Verify
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleGenerateQrCode}
                    className="no-print w-[68px] h-[68px] bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-400 flex flex-col items-center justify-center gap-1 text-[9px] font-semibold text-slate-600 p-1 text-center cursor-pointer transition-colors"
                    title="Click to generate verification QR code for this receipt"
                  >
                    <QrCode className="w-5 h-5 text-slate-500" />
                    <span className="leading-tight">Generate QR</span>
                  </button>
                )}
              </div>
            </div>

            {/* 2. Upper Taxpayer & Reference Section (Date = Date of Payment) */}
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

              {/* Right Side: Address, Plus Code, Receipt Ref, Date (Date of Payment) */}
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
            <div className="text-center pt-0.5 pb-0.5 doc-print-title-block">
              <h2 className="text-xl font-black tracking-widest uppercase text-slate-900 underline underline-offset-4 doc-print-title">
                OFFICIAL RECEIPT
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-slate-800 uppercase tracking-wide mt-1.5 doc-print-subtitle">
                VALUED PROPERTY RATES PAYMENT FOR THE YEAR {normSettings.fiscalYear}
              </p>
            </div>

            {/* 4. Property Statutory Valuation Section (Single Assigned Category Only; Left Headings / Right Values) */}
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

            {/* 5. Arrears, Current & Payment Settlement Breakdown (Left Headings / Right Values) */}
            <div className="border border-slate-800 bg-transparent">
              {/* Arrears Sub-section */}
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

              {/* Current Sub-section */}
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
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
                  <span className="font-semibold text-slate-700">Total Billed Assessment</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {formatGMD(totalAssessed)}
                  </span>
                </div>
              </div>

              {/* Payment Settlement Sub-section */}
              <div className="px-3.5 py-1.5 bg-slate-100/35 border-y border-slate-300 doc-print-subhdr">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Payment Settlement
                </span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
                  <span className="font-semibold text-slate-700">Receipt / GTR Number</span>
                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                    GTR #{gtrNumber}
                  </span>
                </div>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 bg-slate-50/30 doc-print-row">
                  <span className="font-bold text-slate-900">Amount Paid</span>
                  <span className="font-mono font-bold text-emerald-800 text-right tabular-nums">
                    {formatGMD(paidAmount)}
                  </span>
                </div>
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-4 doc-print-row">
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
              <div className="px-3.5 py-2.5 bg-slate-50/30 border-t-2 border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 doc-print-total-band">
                <div className="text-xs">
                  <span className="font-bold text-slate-900 uppercase tracking-wide block">
                    Amount Paid (In Words):
                  </span>
                  <span className="font-semibold italic text-slate-800 mt-0.5 block">
                    {amountInWords}
                  </span>
                </div>
                <div className="shrink-0 border-2 border-slate-900 bg-white/75 px-3.5 py-1.5 text-right doc-print-amount-box">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Amount Paid
                  </span>
                  <span className="font-mono text-base font-black text-slate-900 tabular-nums doc-print-amount-val">
                    {formatGMD(paidAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Official Confirmation Notice + Bold Date of Payment Directly Below */}
            <div className="pt-0.5 space-y-1.5 text-xs text-slate-900 doc-print-notice">
              <p className="leading-snug">
                Official General Tax Receipt issued by Brikama Area Council Treasury upon receipt of
                valued property rates payment. Retain this receipt for council audit and verification.
              </p>
              <p className="text-sm font-bold text-slate-950 doc-print-due-date">
                Date of Payment: {paidDate}
              </p>
            </div>

            {/* 7. Official Stamp & Signature */}
            <div className="flex justify-between items-end pt-3 border-t border-slate-300 text-xs doc-print-footer">
              <div>
                <div className="inline-block border-2 border-dashed border-slate-700 px-3 py-1 font-bold tracking-widest text-slate-800 uppercase">
                  OFFICIAL PAID &middot; BAC TREASURY
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  {qrDataUrl ? (
                    <>
                      Verify: <span className="font-mono font-semibold text-slate-700">{verificationLinks.displayShort}</span> &middot; {verificationLinks.token}
                    </>
                  ) : (
                    'Local Government Act 2002 \u00b7 Computer Generated Official Receipt'
                  )}
                </p>
              </div>

              <div className="text-right">
                <div className="w-40 border-b border-slate-800 pb-0.5 mb-1 font-serif italic text-slate-800 text-sm">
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
