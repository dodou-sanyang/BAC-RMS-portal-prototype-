import { jsPDF } from 'jspdf';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD, numberToWordsGambian } from './numberToWords';
import { BAC_LOGO_DATA_URL } from './councilEmblem';
import {
  buildInvoicePaymentUrl,
  buildReceiptVerificationUrl,
  getPropertyStatutoryValuation,
  normalizeCouncilSettings
} from './valuation';

function sanitizeFilePart(value: string): string {
  return (value || 'UNASSIGNED').replace(/[^A-Za-z0-9_-]/g, '_');
}

function getTodayIso(): string {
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

function triggerBlobPdfDownload(doc: jsPDF, fileName: string): void {
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function drawTopLeftBacLogo(doc: jsPDF, margin: number, y: number): void {
  try {
    doc.setDrawColor(212, 175, 55);
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(0.7);
    doc.circle(margin + 10.5, y + 10.5, 10.5, 'FD');
    doc.addImage(BAC_LOGO_DATA_URL, 'JPEG', margin + 2, y + 2, 17, 17);
  } catch {
    // Fallback crest text if image decode fails
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(55, 65, 81);
    doc.text('BAC', margin + 10.5, y + 11.5, { align: 'center' });
  }
}

function drawCenteredBacWatermark(doc: jsPDF, pageWidth: number): void {
  try {
    const size = 124;
    const x = (pageWidth - size) / 2;
    const y = 86;
    const GStateCtor = (doc as any).GState;
    if (typeof (doc as any).saveGraphicsState === 'function' && GStateCtor) {
      (doc as any).saveGraphicsState();
      (doc as any).setGState(new GStateCtor({ opacity: 0.14 }));
      doc.addImage(BAC_LOGO_DATA_URL, 'JPEG', x, y, size, size);
      (doc as any).restoreGraphicsState();
    } else {
      doc.addImage(BAC_LOGO_DATA_URL, 'JPEG', x, y, size, size);
    }
  } catch {
    // Ignore watermark failure
  }
}

export function exportDemandNotePdf(params: {
  property: CompoundProperty;
  zone: string;
  settings: CouncilSettings;
  qrDataUrl?: string;
}): string {
  const { property, zone, qrDataUrl } = params;
  const settings = normalizeCouncilSettings(params.settings);
  const displayCompoundId = property.compoundId || (property.rowNumber ? `Row-${property.rowNumber}` : 'UNASSIGNED');
  const invoiceRef = `DN-BAC-${displayCompoundId}-${settings.fiscalYear}`;
  const fileName = `BAC_Invoice_${sanitizeFilePart(displayCompoundId)}_${getTodayIso()}.pdf`;

  const valuation = getPropertyStatutoryValuation(property, settings);
  const netAmountDue = property.amountPaid > 0 ? Math.max(0, property.balance) : property.totalAmount;
  const words = numberToWordsGambian(netAmountDue);
  const paymentLinks = buildInvoicePaymentUrl({
    baseUrl: settings.paymentPortalUrl,
    invoiceRef,
    compoundId: displayCompoundId,
    zone,
    amount: netAmountDue,
    fiscalYear: settings.fiscalYear
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Outer official border
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.6);
  doc.rect(10, 10, 190, 277);

  // Top-left BAC Logo + Header text centered + Top-right QR aligned horizontally
  drawTopLeftBacLogo(doc, margin, y);

  const headerCenterX = pageWidth / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('BRIKAMA AREA COUNCIL – WEST COAST REGION', headerCenterX, y + 4, { align: 'center' });

  doc.setFontSize(8);
  doc.text((settings.councilAddress || 'BRIKAMATOWN, KOMBO CENTRAL, THE GAMBIA').toUpperCase(), headerCenterX, y + 9.2, { align: 'center' });
  doc.text(`WEST AFRICA, ${(settings.councilPoBox || 'P.O. BOX 5368').toUpperCase()}`, headerCenterX, y + 13.6, { align: 'center' });
  doc.text(`TELEPHONE: ${settings.councilPhone}`, headerCenterX, y + 18, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(`EMAIL: ${settings.councilEmail}`, headerCenterX, y + 22.4, { align: 'center' });

  if (qrDataUrl && qrDataUrl.startsWith('data:image/')) {
    try {
      doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 21, y - 0.5, 21, 21);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(15, 23, 42);
      doc.text('SCAN TO PAY', pageWidth - margin - 10.5, y + 22.8, { align: 'center' });
    } catch {
      // Ignore image insertion fallback
    }
  }

  y += 26;
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 3.5;

  // Upper Taxpayer & Reference Section
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, 27.5, 'S');
  doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + 27.5);

  const leftColX = margin + 3;
  const leftValX = margin + contentWidth / 2 - 3;
  const rightColX = margin + contentWidth / 2 + 3;
  const rightValX = pageWidth - margin - 3;

  const drawPair = (lx: number, rx: number, py: number, label: string, val: string, boldVal = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, lx, py);
    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val || '—').slice(0, 32), rx, py, { align: 'right' });
  };

  drawPair(leftColX, leftValX, y + 5.5, 'Compound ID:', displayCompoundId, true);
  drawPair(leftColX, leftValX, y + 11.8, 'Owner/Taxpayer:', property.particulars || 'Property Owner', true);
  drawPair(leftColX, leftValX, y + 18.1, 'Care Of:', property.careOf || '—');
  drawPair(leftColX, leftValX, y + 24.4, 'Tel Number:', property.tel || 'N/A');

  drawPair(rightColX, rightValX, y + 5.5, 'Address:', `${zone}, West Coast Region`, true);
  drawPair(rightColX, rightValX, y + 11.8, 'Plus Code:', property.plusCode || 'Pending Survey', true);
  drawPair(rightColX, rightValX, y + 18.1, 'Invoice Ref:', invoiceRef, true);
  drawPair(rightColX, rightValX, y + 24.4, 'Date:', property.invoiceDate || '27/04/26');

  y += 34;

  // Centered INVOICE Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text('INVOICE', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFontSize(9.2);
  doc.setTextColor(31, 41, 55);
  doc.text(`VALUED PROPERTY RATES FEE FOR THE YEAR ${settings.fiscalYear}`, pageWidth / 2, y, { align: 'center' });
  y += 6;

  // Property Statutory Valuation Section
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, 6.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('PROPERTY STATUTORY VALUATION', margin + 3, y + 4.6);
  y += 6.8;

  const drawKeyValueRow = (label: string, value: string, boldVal = false, fillRgb?: [number, number, number]) => {
    const rowH = 6.8;
    if (fillRgb) {
      doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
      doc.rect(margin, y, contentWidth, rowH, 'FD');
    } else {
      doc.rect(margin, y, contentWidth, rowH, 'S');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(label, margin + 3, y + 4.6);

    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(value, pageWidth - margin - 3, y + 4.6, { align: 'right' });
    y += rowH;
  };

  drawKeyValueRow('Property Classification', valuation.categoryName, true);
  if (valuation.hasMinimumValuation) {
    drawKeyValueRow('Minimum Ratable Valuation', valuation.minimumValuationDisplay);
    drawKeyValueRow('Statutory Rate Charged', valuation.rateChargedDisplay);
  } else {
    drawKeyValueRow('Valuation Basis', valuation.minimumValuationDisplay);
  }
  drawKeyValueRow('Annual Valuation Charge', valuation.formulaDisplay, true, [248, 250, 252]);

  y += 4;

  // Arrears, Current & Total Amount Due Section
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('ARREARS', margin + 3, y + 4.4);
  y += 6.5;

  drawKeyValueRow(
    'Arrears Duration',
    property.arrearsDuration || (property.arrearsAmount > 0 ? 'Prior Years' : 'None')
  );
  drawKeyValueRow('Arrears Amount', formatGMD(property.arrearsAmount), true);

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`CURRENT (${settings.fiscalYear})`, margin + 3, y + 4.4);
  y += 6.5;

  drawKeyValueRow('Amount Due', formatGMD(property.amount2026), true);

  if (property.amountPaid > 0) {
    drawKeyValueRow('Total Billed Assessment', formatGMD(property.totalAmount));
    drawKeyValueRow(
      `Less Amount Paid (GTR #${property.gtrNo || 'Official Receipt'})`,
      `- ${formatGMD(property.amountPaid)}`,
      true,
      [248, 250, 252]
    );
  }

  // Total Amount Due in words + bordered GMD box
  const totalBoxH = 15.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.45);
  doc.rect(margin, y, contentWidth, totalBoxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(30, 41, 59);
  doc.text('TOTAL AMOUNT DUE (IN WORDS):', margin + 3, y + 4.8);
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(words, contentWidth - 52);
  doc.text(wordsLines, margin + 3, y + 9.5);

  // Bordered numeric box on right
  doc.setFillColor(255, 255, 255);
  doc.setLineWidth(0.5);
  doc.rect(pageWidth - margin - 44, y + 2, 41, 11.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL AMOUNT DUE', pageWidth - margin - 5, y + 5.4, { align: 'right' });
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(formatGMD(netAmountDue), pageWidth - margin - 5, y + 10.8, { align: 'right' });

  y += totalBoxH + 4.5;

  // 21-Day Legal Notice + Bold Due Date Below
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  const noticeLines = doc.splitTextToSize(
    'Payment should be made within 21 days of the day of receiving this invoice. Failure to pay on the due date may result in LEGAL action being taken against you.',
    contentWidth
  );
  doc.text(noticeLines, margin, y);
  y += noticeLines.length * 3.8 + 2.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`Due Date: ${settings.demandNoteDueDate}`, margin, y);

  y += 5;

  // Approved channels strip
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  const halfW = (contentWidth - 4) / 2;
  doc.rect(margin, y, halfW, 21.5, 'S');
  doc.rect(margin + halfW + 4, y, halfW, 21.5, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(31, 41, 55);
  doc.text('COUNCIL BANK ACCOUNTS:', margin + 3, y + 4.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  settings.bankAccounts.slice(0, 3).forEach((acc, i) => {
    doc.text(`• ${acc.bank}: ${acc.accountNo}`, margin + 3, y + 8.6 + i * 4.1);
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(31, 41, 55);
  doc.text('MOBILE MONEY PAYMENT:', margin + halfW + 7, y + 4.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  settings.mobileMoney.slice(0, 3).forEach((m, i) => {
    doc.text(`• ${m.provider}: ${m.code}`, margin + halfW + 7, y + 8.6 + i * 4.1);
  });
  doc.setFont('helvetica', 'bold');
  doc.text(`Reference: Compound ID ${displayCompoundId}`, margin + halfW + 7, y + 18.2);

  y += 23.5;

  // Clickable Online Payment Link Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 10.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  doc.text('ONLINE PAYMENT LINK (CLICK OR TYPE TO PAY):', margin + 3, y + 4.2);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(29, 78, 216);
  doc.textWithLink(paymentLinks.fullUrl, margin + 3, y + 8.6, { url: paymentLinks.fullUrl });

  // Signatures footer
  const sigY = 264;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, sigY - 5, pageWidth - margin, sigY - 5);

  doc.setDrawColor(55, 65, 81);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.rect(margin, sigY - 1, 58, 9, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(55, 65, 81);
  doc.text('OFFICIAL INVOICE · BAC REVENUE', margin + 29, sigY + 4.5, { align: 'center' });

  doc.setFont('times', 'italic');
  doc.setFontSize(10.5);
  doc.setTextColor(51, 65, 85);
  doc.text('M. K. Bojang', pageWidth - margin - 22, sigY + 2, { align: 'center' });
  doc.line(pageWidth - margin - 46, sigY + 4, pageWidth - margin, sigY + 4);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Director of Finance & Revenue', pageWidth - margin, sigY + 8.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('For: Chief Executive Officer, BAC', pageWidth - margin, sigY + 12.5, { align: 'right' });

  // Centered BAC Logo Watermark (subtle translucent overlay so tables never hide it)
  drawCenteredBacWatermark(doc, pageWidth);

  triggerBlobPdfDownload(doc, fileName);
  return fileName;
}

export function exportReceiptPdf(params: {
  property: CompoundProperty;
  zone: string;
  settings: CouncilSettings;
  gtrNumber: string;
  paidAmount: number;
  paidDate: string;
  qrDataUrl?: string;
}): string {
  const { property, zone, gtrNumber, paidAmount, qrDataUrl } = params;
  const settings = normalizeCouncilSettings(params.settings);
  const displayCompoundId = property.compoundId || (property.rowNumber ? `Row-${property.rowNumber}` : 'UNASSIGNED');
  const resolvedPaidDate = (params.paidDate || property.paidDate || '').trim() || getTodayIso();
  const fileName = `BAC_GTR_${sanitizeFilePart(gtrNumber)}_${sanitizeFilePart(displayCompoundId)}_${getTodayIso()}.pdf`;

  const valuation = getPropertyStatutoryValuation(property, settings);
  const totalAssessed =
    property.totalAmount > 0
      ? property.totalAmount
      : property.arrearsAmount + property.amount2026 || paidAmount;
  const remainingBalance = Math.max(
    0,
    property.balance !== undefined ? property.balance : totalAssessed - paidAmount
  );
  const words = numberToWordsGambian(paidAmount);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Outer official border
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.6);
  doc.rect(10, 10, 190, 277);

  // Top-left BAC Logo + Header text centered + Top-right QR aligned horizontally
  drawTopLeftBacLogo(doc, margin, y);

  const headerCenterX = pageWidth / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text('BRIKAMA AREA COUNCIL – WEST COAST REGION', headerCenterX, y + 4, { align: 'center' });

  doc.setFontSize(8);
  doc.text((settings.councilAddress || 'BRIKAMATOWN, KOMBO CENTRAL, THE GAMBIA').toUpperCase(), headerCenterX, y + 9.2, { align: 'center' });
  doc.text(`WEST AFRICA, ${(settings.councilPoBox || 'P.O. BOX 5368').toUpperCase()}`, headerCenterX, y + 13.6, { align: 'center' });
  doc.text(`TELEPHONE: ${settings.councilPhone}`, headerCenterX, y + 18, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.text(`EMAIL: ${settings.councilEmail}`, headerCenterX, y + 22.4, { align: 'center' });

  const verificationLinks = buildReceiptVerificationUrl({
    gtrNumber,
    compoundId: displayCompoundId,
    zone,
    amountPaid: paidAmount,
    paidDate: resolvedPaidDate
  });

  if (qrDataUrl && qrDataUrl.startsWith('data:image/')) {
    try {
      doc.addImage(qrDataUrl, 'PNG', pageWidth - margin - 21, y - 0.5, 21, 21);
      doc.link(pageWidth - margin - 21, y - 0.5, 21, 21, { url: verificationLinks.fullUrl });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(51, 65, 85);
      doc.text('SCAN TO VERIFY', pageWidth - margin - 10.5, y + 22.8, { align: 'center' });
    } catch {
      // Ignore image insertion fallback
    }
  }

  y += 26;
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 3.5;

  // Upper Taxpayer & Reference Section
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, 27.5, 'S');
  doc.line(margin + contentWidth / 2, y, margin + contentWidth / 2, y + 27.5);

  const leftColX = margin + 3;
  const leftValX = margin + contentWidth / 2 - 3;
  const rightColX = margin + contentWidth / 2 + 3;
  const rightValX = pageWidth - margin - 3;

  const drawPair = (lx: number, rx: number, py: number, label: string, val: string, boldVal = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, lx, py);
    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val || '—').slice(0, 32), rx, py, { align: 'right' });
  };

  drawPair(leftColX, leftValX, y + 5.5, 'Compound ID:', displayCompoundId, true);
  drawPair(leftColX, leftValX, y + 11.8, 'Owner/Taxpayer:', property.particulars || 'Property Owner', true);
  drawPair(leftColX, leftValX, y + 18.1, 'Care Of:', property.careOf || '—');
  drawPair(leftColX, leftValX, y + 24.4, 'Tel Number:', property.tel || 'N/A');

  drawPair(rightColX, rightValX, y + 5.5, 'Address:', `${zone}, West Coast Region`, true);
  drawPair(rightColX, rightValX, y + 11.8, 'Plus Code:', property.plusCode || 'Pending Survey', true);
  drawPair(rightColX, rightValX, y + 18.1, 'Receipt Ref:', `GTR #${gtrNumber}`, true);
  drawPair(rightColX, rightValX, y + 24.4, 'Date:', resolvedPaidDate, true);

  y += 35;

  // Centered OFFICIAL RECEIPT Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text('OFFICIAL RECEIPT', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFontSize(9.2);
  doc.setTextColor(31, 41, 55);
  doc.text(`VALUED PROPERTY RATES PAYMENT FOR THE YEAR ${settings.fiscalYear}`, pageWidth / 2, y, { align: 'center' });
  y += 6.5;

  // Property Statutory Valuation Section
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, 7, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('PROPERTY STATUTORY VALUATION', margin + 3, y + 4.8);
  y += 7;

  const drawKeyValueRow = (label: string, value: string, boldVal = false, fillRgb?: [number, number, number]) => {
    const rowH = 7;
    if (fillRgb) {
      doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
      doc.rect(margin, y, contentWidth, rowH, 'FD');
    } else {
      doc.rect(margin, y, contentWidth, rowH, 'S');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(label, margin + 3, y + 4.7);

    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(value, pageWidth - margin - 3, y + 4.7, { align: 'right' });
    y += rowH;
  };

  drawKeyValueRow('Property Classification', valuation.categoryName, true);
  if (valuation.hasMinimumValuation) {
    drawKeyValueRow('Minimum Ratable Valuation', valuation.minimumValuationDisplay);
    drawKeyValueRow('Statutory Rate Charged', valuation.rateChargedDisplay);
  } else {
    drawKeyValueRow('Valuation Basis', valuation.minimumValuationDisplay);
  }
  drawKeyValueRow('Annual Valuation Charge', valuation.formulaDisplay, true, [248, 250, 252]);

  y += 4.5;

  // Arrears, Current & Payment Settlement Breakdown
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('ARREARS', margin + 3, y + 4.6);
  y += 6.8;

  drawKeyValueRow(
    'Arrears Duration',
    property.arrearsDuration || (property.arrearsAmount > 0 ? 'Prior Years' : 'None')
  );
  drawKeyValueRow('Arrears Amount', formatGMD(property.arrearsAmount), true);

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`CURRENT (${settings.fiscalYear})`, margin + 3, y + 4.6);
  y += 6.8;

  drawKeyValueRow('Amount Due', formatGMD(property.amount2026), true);
  drawKeyValueRow('Total Billed Assessment', formatGMD(totalAssessed));

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('PAYMENT SETTLEMENT', margin + 3, y + 4.6);
  y += 6.8;

  drawKeyValueRow('Receipt / GTR Number', `GTR #${gtrNumber}`, true);
  drawKeyValueRow('Amount Paid', formatGMD(paidAmount), true, [248, 250, 252]);
  drawKeyValueRow(
    'Remaining Balance Due',
    remainingBalance > 0 ? formatGMD(remainingBalance) : 'GMD 0 (Settled in Full)',
    true
  );

  // Amount Paid in words + bordered GMD box
  const totalBoxH = 16.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(31, 41, 55);
  doc.setLineWidth(0.45);
  doc.rect(margin, y, contentWidth, totalBoxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 59);
  doc.text('AMOUNT PAID (IN WORDS):', margin + 3, y + 5);
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(8.4);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(words, contentWidth - 52);
  doc.text(wordsLines, margin + 3, y + 10);

  doc.setFillColor(255, 255, 255);
  doc.setLineWidth(0.5);
  doc.rect(pageWidth - margin - 44, y + 2.2, 41, 12, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('AMOUNT PAID', pageWidth - margin - 5, y + 5.8, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatGMD(paidAmount), pageWidth - margin - 5, y + 11.2, { align: 'right' });

  y += totalBoxH + 5.5;

  // Official Confirmation Notice + Bold Date of Payment Below
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  const noticeLines = doc.splitTextToSize(
    'Official General Tax Receipt issued by Brikama Area Council Treasury upon receipt of valued property rates payment. Retain this receipt for council audit and verification.',
    contentWidth
  );
  doc.text(noticeLines, margin, y);
  y += noticeLines.length * 4 + 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Date of Payment: ${resolvedPaidDate}`, margin, y);

  // Seal & Signature footer
  const sigY = 264;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, sigY - 6, pageWidth - margin, sigY - 6);

  doc.setDrawColor(55, 65, 81);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.rect(margin, sigY - 1, 58, 9, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(55, 65, 81);
  doc.text('OFFICIAL PAID · BAC TREASURY', margin + 29, sigY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    qrDataUrl
      ? `Local Government Act 2002 · Verify: ${verificationLinks.displayShort} (${verificationLinks.token})`
      : 'Local Government Act 2002 · Computer Generated Official Receipt',
    margin,
    sigY + 12.5
  );

  doc.setFont('times', 'italic');
  doc.setFontSize(10.5);
  doc.setTextColor(51, 65, 85);
  doc.text('A. Sanyang', pageWidth - margin - 22, sigY + 2, { align: 'center' });
  doc.line(pageWidth - margin - 46, sigY + 4, pageWidth - margin, sigY + 4);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Authorized Revenue Collector', pageWidth - margin, sigY + 8.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('Brikama Area Council Treasury', pageWidth - margin, sigY + 12.5, { align: 'right' });

  // Centered BAC Logo Watermark
  drawCenteredBacWatermark(doc, pageWidth);

  triggerBlobPdfDownload(doc, fileName);
  return fileName;
}
