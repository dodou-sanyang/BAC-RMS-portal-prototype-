import { ActivityLogEntry, CompoundProperty, CouncilSettings, StaffAccount, ZoneLedger } from '../types';

export interface SheetSyncResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  needsDriveAuth?: boolean;
}

async function callAppsScriptPost<T>(scriptUrl: string, payload: Record<string, unknown>): Promise<SheetSyncResult<T>> {
  const url = scriptUrl.trim();
  if (!url) {
    return { ok: false, error: 'No Apps Script Web App URL configured.' };
  }

  try {
    // Use text/plain to avoid CORS preflight OPTIONS request against script.google.com
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    });

    const text = await res.text();
    const trimmed = text.trim();

    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.startsWith('<HTML')) {
      return {
        ok: false,
        error: 'Apps Script returned HTML instead of JSON. Please deploy the latest Code.gs as a Web App ("Execute as: Me", "Who has access: Anyone").'
      };
    }

    const parsed = JSON.parse(trimmed);
    if (parsed && parsed.success === false) {
      return {
        ok: false,
        error: parsed.error || 'Apps Script reported an error.',
        needsDriveAuth: Boolean(parsed.needsDriveAuth)
      };
    }

    return { ok: true, data: parsed as T };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Unable to reach Apps Script endpoint. Check deployment URL and access permissions.'
    };
  }
}

export async function fetchAllZonesFromSheet(scriptUrl: string): Promise<
  SheetSyncResult<{
    spreadsheetId?: string;
    spreadsheetName: string;
    zones: ZoneLedger;
    settings?: Partial<CouncilSettings>;
    staff?: StaffAccount[];
    activityLogs?: ActivityLogEntry[];
  }>
> {
  return callAppsScriptPost(scriptUrl, { action: 'getAllZonesData' });
}

export async function recordPaymentInSheet(
  scriptUrl: string,
  zone: string,
  paymentData: {
    compoundId: string;
    rowNumber?: number;
    amountPaidNow: number;
    paymentMethod: string;
    collectorName: string;
    actorStaffId?: string;
    actorName?: string;
    notes?: string;
    gtrNo?: string;
  }
): Promise<
  SheetSyncResult<{
    rowNumber: number;
    gtrNo: string;
    receiptRef: string;
    paidDate: string;
    newAmountPaid: number;
    newBalance: number;
    status: string;
  }>
> {
  return callAppsScriptPost(scriptUrl, {
    action: 'recordPayment',
    paymentData: {
      zone,
      ...paymentData
    }
  });
}

export async function createPropertyInSheet(
  scriptUrl: string,
  zone: string,
  propertyData: CompoundProperty,
  actor?: { staffId: string; name: string }
): Promise<SheetSyncResult<{ rowNumber: number; compoundId: string }>> {
  return callAppsScriptPost(scriptUrl, {
    action: 'createProperty',
    zone,
    propertyData: {
      ...propertyData,
      actorStaffId: actor?.staffId || '',
      actorName: actor?.name || ''
    }
  });
}

export async function updatePropertyInSheet(
  scriptUrl: string,
  zone: string,
  propertyData: CompoundProperty,
  actor?: { staffId: string; name: string }
): Promise<SheetSyncResult<{ rowNumber: number }>> {
  return callAppsScriptPost(scriptUrl, {
    action: 'updateProperty',
    zone,
    propertyData: {
      ...propertyData,
      actorStaffId: actor?.staffId || '',
      actorName: actor?.name || ''
    }
  });
}

export async function markPropertiesInvoicedInSheet(
  scriptUrl: string,
  targets: Array<{ zone: string; compoundId: string; rowNumber?: number; invoiceDate: string }>
): Promise<SheetSyncResult<{ updatedCount: number }>> {
  return callAppsScriptPost(scriptUrl, {
    action: 'markPropertiesInvoiced',
    targets
  });
}

export async function saveSettingsInSheet(
  scriptUrl: string,
  settings: CouncilSettings
): Promise<SheetSyncResult<{ message: string }>> {
  return callAppsScriptPost(scriptUrl, {
    action: 'saveSettings',
    settings
  });
}

export async function saveStaffInSheet(
  scriptUrl: string,
  staffAccounts: StaffAccount[]
): Promise<SheetSyncResult<{ message: string }>> {
  return callAppsScriptPost(scriptUrl, {
    action: 'saveStaffList',
    staffAccounts
  });
}

export interface DocumentPdfRequest {
  docType: 'demand_note' | 'receipt';
  zone: string;
  compoundId: string;
  rowNumber?: number;
  particulars?: string;
  careOf?: string;
  tel?: string;
  plusCode?: string;
  arrearsDuration?: string;
  arrearsAmount?: number;
  amount2026?: number;
  totalAmount?: number;
  amountPaid?: number;
  paidDate?: string;
  gtrNo?: string;
  balance?: number;
  clientQrDataUrl?: string;
  actorStaffId?: string;
  actorName?: string;
}

export async function archiveDocumentToDriveInSheet(
  scriptUrl: string,
  payload: DocumentPdfRequest
): Promise<
  SheetSyncResult<{
    fileId: string;
    fileName: string;
    fileUrl: string;
    folderPath: string;
    qrPayload: string;
    timestamp: string;
  }>
> {
  return callAppsScriptPost(scriptUrl, {
    action: 'archiveDocumentToDrive',
    ...payload
  });
}

export async function generateDocumentPdfInSheet(
  scriptUrl: string,
  payload: DocumentPdfRequest
): Promise<
  SheetSyncResult<{
    fileName: string;
    mimeType: string;
    base64: string;
    qrPayload: string;
    timestamp: string;
  }>
> {
  return callAppsScriptPost(scriptUrl, {
    action: 'generateDocumentPdfBase64',
    ...payload
  });
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCurrency(str: string | undefined): number {
  if (!str) return 0;
  const cleaned = str.replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Parses CSV matching BAC_Value_Property_Ledger (supports dynamic header detection)
 */
export function parseLedgerCsv(csvText: string): CompoundProperty[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerCols = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const findCol = (matcher: (h: string, idx: number) => boolean, fallback: number): number => {
    const found = headerCols.findIndex((h, idx) => matcher(h, idx));
    return found >= 0 ? found : fallback;
  };

  const idxCompoundId = findCol((h) => h.includes('compound'), 0);
  const idxParticulars = findCol((h) => h === 'particulars' || h.includes('owner'), 1);
  const idxCareOf = findCol((h) => h.includes('care'), 2);
  const idxTel = findCol((h) => h.includes('tel') || h.includes('phone'), 3);
  const idxVr = findCol((h) => h === 'vr', 4);
  const idxCr = findCol((h) => h === 'cr', 5);
  const idxEl = findCol((h) => h.includes('e/l') || h.includes('plot'), 6);
  const idxPlus = findCol((h) => h.includes('plus'), 7);
  const idxInvoiceDate = findCol((h) => h.includes('invoice'), 8);
  const idxArrearsDur = findCol((h) => h.includes('duration'), 9);
  const idxArrearsAmt = findCol((h) => h.includes('arrears'), 10);
  const idx2026 = findCol((h) => h === '2026' || h.includes('2026'), 11);
  const idxTotal = findCol((h) => h.includes('total'), 12);
  const idxPaid = findCol((h) => h.includes('amount paid') || h === 'paid', 13);
  const idxPaidDate = findCol((h) => h.includes('paid date'), 14);
  const idxGtr = findCol((h) => h.includes('gtr'), 15);
  const idxBalance = findCol((h) => h.includes('balance'), 16);
  const idxStatus = findCol((h) => h.includes('status'), 17);
  const idxNotes = findCol((h, idx) => h.includes('note') || h.includes('remark') || (h === '' && idx >= 18), 18);

  const records: CompoundProperty[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const compoundId = cols[idxCompoundId] || '';
    const particulars = cols[idxParticulars] || '';
    const careOf = cols[idxCareOf] || '';
    const tel = cols[idxTel] || '';
    const arrearsAmount = parseCurrency(cols[idxArrearsAmt]);
    const amount2026 = parseCurrency(cols[idx2026]);
    let totalAmount = parseCurrency(cols[idxTotal]);
    if (!totalAmount && (arrearsAmount || amount2026)) {
      totalAmount = arrearsAmount + amount2026;
    }
    const amountPaid = parseCurrency(cols[idxPaid]);

    if (!compoundId && !particulars && !careOf && !tel && totalAmount === 0 && amountPaid === 0) {
      continue;
    }

    const rawBal = cols[idxBalance] ? parseCurrency(cols[idxBalance]) : Math.max(0, totalAmount - amountPaid);
    const balance = Math.max(0, totalAmount > 0 ? totalAmount - amountPaid : rawBal);

    let status = (cols[idxStatus] || '').trim();
    if (!status || status === 'Pending') {
      if (amountPaid >= totalAmount && totalAmount > 0) status = 'Paid';
      else if (amountPaid > 0 && amountPaid < totalAmount) status = 'Partial';
      else status = 'Pending';
    }

    records.push({
      rowNumber: i + 1,
      compoundId,
      particulars,
      careOf,
      tel,
      vr: parseInt(cols[idxVr] || '', 10) || 0,
      cr: parseInt(cols[idxCr] || '', 10) || 0,
      elPlot: parseInt(cols[idxEl] || '', 10) || 0,
      plusCode: cols[idxPlus] || '',
      invoiceDate: cols[idxInvoiceDate] || '',
      arrearsDuration: cols[idxArrearsDur] || '',
      arrearsAmount,
      amount2026,
      totalAmount,
      amountPaid,
      paidDate: cols[idxPaidDate] || '',
      gtrNo: cols[idxGtr] || '',
      balance,
      status,
      notes: cols[idxNotes] || ''
    });
  }

  return records;
}

function formatCsvCurrency(val: number): string {
  if (!val) return '';
  return `"GMD${val.toLocaleString('en-US')}"`;
}

/**
 * Exports CSV matching the exact 19-column BAC_Value_Property_Ledger template
 */
export function buildTemplateCsv(records: CompoundProperty[]): string {
  const header = [
    'Compound ID',
    'Particulars',
    'Care Of',
    'Tel NO',
    'VR',
    'CR',
    'E/L Plot',
    'Google Plus Code',
    'Invoice Date',
    'Arrears Duration',
    'Arrears Amount',
    '2026',
    'Total Amount ',
    'Amount Paid',
    'Paid Date ',
    'GTR NO',
    'Balance',
    'Status ',
    'Notes'
  ];

  const escape = (v: string) => {
    const s = v || '';
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows = [header.join(',')];
  records.forEach((p) => {
    const hasCat = (p.vr || 0) > 0 || (p.cr || 0) > 0 || (p.elPlot || 0) > 0;
    rows.push(
      [
        escape(p.compoundId),
        escape(p.particulars),
        escape(p.careOf),
        escape(p.tel),
        p.vr > 0 ? String(p.vr) : hasCat ? '-' : '',
        p.cr > 0 ? String(p.cr) : hasCat ? '-' : '',
        p.elPlot > 0 ? String(p.elPlot) : hasCat ? '-' : '',
        escape(p.plusCode),
        escape(p.invoiceDate),
        escape(p.arrearsDuration),
        formatCsvCurrency(p.arrearsAmount),
        p.amount2026 > 0 ? formatCsvCurrency(p.amount2026) : 'GMD0',
        p.totalAmount > 0 ? formatCsvCurrency(p.totalAmount) : 'GMD0',
        formatCsvCurrency(p.amountPaid),
        escape(p.paidDate),
        escape(p.gtrNo),
        p.amountPaid > 0 && p.balance > 0 ? formatCsvCurrency(p.balance) : '',
        escape(p.status || 'Pending'),
        escape(p.notes || '')
      ].join(',')
    );
  });

  return rows.join('\n');
}
