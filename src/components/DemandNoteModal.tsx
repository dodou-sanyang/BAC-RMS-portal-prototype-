import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CompoundProperty, CouncilSettings } from '../types';
import { exportDemandNotePdf } from '../utils/pdfExport';
import { archiveDocumentToDriveInSheet } from '../services/sheetsBridge';
import {
  buildInvoicePaymentUrl,
  normalizeCouncilSettings
} from '../utils/valuation';
import {
  DemandNoteSheet,
  getDemandNoteDisplayCompoundId,
  getDemandNoteInvoiceRef
} from './DemandNoteSheet';
import {
  Printer,
  X,
  Download,
  Share2,
  ChevronDown,
  CloudUpload,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface DemandNoteModalProps {
  property: CompoundProperty | null;
  zone: string;
  settings: CouncilSettings;
  deployedUrl?: string;
  actor?: { staffId: string; name: string };
  onClose: () => void;
}

type ShareBannerState =
  | { type: 'success'; title: string; subtitle?: string; fileUrl?: string }
  | { type: 'warning' | 'error'; title: string; subtitle: string; showDownloadFallback?: boolean }
  | null;

export const DemandNoteModal: React.FC<DemandNoteModalProps> = ({
  property,
  zone,
  settings,
  deployedUrl = '',
  actor,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [shareMenuOpen, setShareMenuOpen] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [busyLabel, setBusyLabel] = useState<string>('');
  const [banner, setBanner] = useState<ShareBannerState>(null);
  const shareMenuRef = useRef<HTMLDivElement>(null);

  const normSettings = normalizeCouncilSettings(settings);
  const displayCompoundId = property ? getDemandNoteDisplayCompoundId(property) : '';

  useEffect(() => {
    setShareMenuOpen(false);
    setBanner(null);
    setIsProcessing(false);
  }, [property]);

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

  const invoiceRef = property ? getDemandNoteInvoiceRef(property, normSettings.fiscalYear) : '';
  const netAmountDue = property
    ? property.amountPaid > 0
      ? Math.max(0, property.balance)
      : property.totalAmount
    : 0;
  const paymentLinks = buildInvoicePaymentUrl({
    baseUrl: normSettings.paymentPortalUrl,
    invoiceRef,
    compoundId: displayCompoundId,
    zone,
    amount: netAmountDue,
    fiscalYear: normSettings.fiscalYear
  });

  useEffect(() => {
    if (!property) return;
    QRCode.toDataURL(paymentLinks.fullUrl, {
      width: 120,
      margin: 1,
      color: {
        dark: '#1f2937',
        light: '#ffffff'
      }
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('QR Code generation error:', err));
  }, [property, paymentLinks.fullUrl]);

  if (!property) return null;

  const handlePrintInvoice = () => {
    setShareMenuOpen(false);
    window.print();
  };

  const handleDownloadPdf = () => {
    setShareMenuOpen(false);
    try {
      const fileName = exportDemandNotePdf({
        property,
        zone,
        settings: normSettings,
        qrDataUrl
      });
      setBanner({
        type: 'success',
        title: 'Official BAC Invoice PDF downloaded to device',
        subtitle: fileName
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        title: 'PDF Export Error',
        subtitle: err?.message || 'Unable to build Invoice PDF.'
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
      docType: 'demand_note',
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
      amountPaid: property.amountPaid,
      paidDate: property.paidDate,
      gtrNo: property.gtrNo,
      balance: property.balance,
      clientQrDataUrl: qrDataUrl,
      actorStaffId: actor?.staffId || '',
      actorName: actor?.name || 'Officer'
    });
    setIsProcessing(false);
    setBusyLabel('');

    if (res.ok && res.data) {
      setBanner({
        type: 'success',
        title: 'Official BAC Invoice PDF archived to Google Drive',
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
        {/* Modal Top Control Bar (Hidden when printing) */}
        <div className="no-print flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-bold uppercase tracking-wider text-slate-900">
              Official Council Invoice
            </span>
            <span className="text-slate-400">&middot;</span>
            <span className="text-slate-600 font-mono tabular-nums">Ref: {invoiceRef}</span>
          </div>

          <div className="flex items-center gap-2">
            <div ref={shareMenuRef} className="relative">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setShareMenuOpen((prev) => !prev)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] disabled:opacity-60 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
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
                    onClick={handlePrintInvoice}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-100 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Print Invoice</span>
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

        {/* Official Brikama Area Council Invoice Body */}
        <div
          className="relative overflow-y-auto p-6 sm:p-8 print-page bg-white text-slate-900 font-sans"
          id="demandNotePrintArea"
        >
          <DemandNoteSheet
            property={property}
            zone={zone}
            settings={normSettings}
            qrDataUrl={qrDataUrl}
          />
        </div>
      </div>
    </div>
  );
};
