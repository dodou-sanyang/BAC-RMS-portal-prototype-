import { ActivityActionType, ActivityLogEntry, CompoundProperty, CouncilSettings, StaffAccount, UserRole, ZoneLedger } from '../types';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SheetTabMeta {
  sheetId: number;
  title: string;
}

export interface SheetColumnMap {
  compoundId: number;
  particulars: number;
  careOf: number;
  tel: number;
  vr: number;
  cr: number;
  elPlot: number;
  plusCode: number;
  invoiceDate: number;
  arrearsDuration: number;
  arrearsAmount: number;
  amount2026: number;
  totalAmount: number;
  amountPaid: number;
  paidDate: number;
  gtrNo: number;
  balance: number;
  status: number;
  notes: number;
}

export interface ConnectedSpreadsheetData {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTabs: SheetTabMeta[];
  zones: ZoneLedger;
  settingsPatch?: Partial<CouncilSettings>;
  staffAccounts?: StaffAccount[];
  activityLogs?: ActivityLogEntry[];
  columnMapsByTab: Record<string, SheetColumnMap>;
}

export const TEMPLATE_HEADERS = [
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

export const DEFAULT_COLUMN_MAP: SheetColumnMap = {
  compoundId: 0,
  particulars: 1,
  careOf: 2,
  tel: 3,
  vr: 4,
  cr: 5,
  elPlot: 6,
  plusCode: 7,
  invoiceDate: 8,
  arrearsDuration: 9,
  arrearsAmount: 10,
  amount2026: 11,
  totalAmount: 12,
  amountPaid: 13,
  paidDate: 14,
  gtrNo: 15,
  balance: 16,
  status: 17,
  notes: 18
};

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function columnIndexToLetter(colIdx: number): string {
  let num = colIdx + 1;
  let letter = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

function parseCurrencyValue(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function detectColumnsFromHeader(headerRow: string[] = []): SheetColumnMap {
  if (!headerRow || headerRow.length === 0) {
    return { ...DEFAULT_COLUMN_MAP };
  }

  const normalized = headerRow.map((h) => String(h || '').trim().toLowerCase());
  const findCol = (matcher: (h: string, idx: number) => boolean, fallback: number): number => {
    const idx = normalized.findIndex((h, i) => matcher(h, i));
    return idx >= 0 ? idx : fallback;
  };

  return {
    compoundId: findCol((h) => h.includes('compound'), 0),
    particulars: findCol((h) => h === 'particulars' || h.includes('owner'), 1),
    careOf: findCol((h) => h.includes('care'), 2),
    tel: findCol((h) => h.includes('tel') || h.includes('phone'), 3),
    vr: findCol((h) => h === 'vr', 4),
    cr: findCol((h) => h === 'cr', 5),
    elPlot: findCol((h) => h.includes('e/l') || h.includes('plot'), 6),
    plusCode: findCol((h) => h.includes('plus'), 7),
    invoiceDate: findCol((h) => h.includes('invoice'), 8),
    arrearsDuration: findCol((h) => h.includes('duration'), 9),
    arrearsAmount: findCol((h) => h.includes('arrears') && !h.includes('duration'), 10),
    amount2026: findCol((h) => h === '2026' || h.includes('2026'), 11),
    totalAmount: findCol((h) => h.includes('total'), 12),
    amountPaid: findCol((h) => h.includes('amount paid') || h === 'paid', 13),
    paidDate: findCol((h) => h.includes('paid date'), 14),
    gtrNo: findCol((h) => h.includes('gtr'), 15),
    balance: findCol((h) => h.includes('balance'), 16),
    status: findCol((h) => h.includes('status'), 17),
    notes: findCol((h, idx) => h.includes('note') || h.includes('remark') || (h === '' && idx >= 18), 18)
  };
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (!res.ok) {
    let message = `Google Sheets API error (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // keep default status error
    }
    if (res.status === 401) {
      message = 'Google session expired. Please click "Sign in with Google" again.';
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{ spreadsheetId: string; title: string; sheetTabs: SheetTabMeta[] }> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title)`;

  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(url, accessToken);

  const sheetTabs: SheetTabMeta[] = (data.sheets || [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1'
    }))
    .filter((t) => Boolean(t.title));

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'BAC Value Property Ledger',
    sheetTabs
  };
}

function isSystemTab(title: string): boolean {
  const lower = title.trim().toLowerCase();
  return (
    lower === 'settings' ||
    lower === 'staff' ||
    lower === 'paymentlogs' ||
    lower === 'activitylogs' ||
    lower === 'config' ||
    lower === 'instructions' ||
    lower === 'readme' ||
    lower === 'summary'
  );
}

export async function readSpreadsheetLedger(
  accessToken: string,
  spreadsheetId: string
): Promise<ConnectedSpreadsheetData> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  if (meta.sheetTabs.length === 0) {
    throw new Error('The selected Google Spreadsheet has no sheet tabs.');
  }

  const rangesQuery = meta.sheetTabs
    .map((tab) => `ranges=${encodeURIComponent(`${escapeSheetTitle(tab.title)}!A1:Z1000`)}`)
    .join('&');

  const batchUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values:batchGet?${rangesQuery}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const batchRes = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(batchUrl, accessToken);

  const zones: ZoneLedger = {};
  const columnMapsByTab: Record<string, SheetColumnMap> = {};
  let settingsPatch: Partial<CouncilSettings> | undefined;
  let staffAccounts: StaffAccount[] | undefined;
  let activityLogs: ActivityLogEntry[] | undefined;

  meta.sheetTabs.forEach((tab, tabIdx) => {
    const rawValues = batchRes.valueRanges?.[tabIdx]?.values;
    const rows: string[][] = Array.isArray(rawValues) ? rawValues : [];

    if (tab.title.trim().toLowerCase() === 'settings') {
      const patch: Partial<CouncilSettings> = {};
      rows.forEach((row) => {
        const key = String(row[0] || '').trim().toLowerCase();
        const val = row[1];
        if (!key || val === undefined) return;
        if (key.includes('minimum valuation')) patch.minimumValuation = parseCurrencyValue(val) || 500000;
        else if (key.includes('vr multiplier') || key.includes('vr rate factor')) {
          const parsedFactor = parseFloat(String(val));
          if (Number.isFinite(parsedFactor) && parsedFactor > 0) patch.vrRateFactor = parsedFactor;
        }
        else if (key.includes('cr multiplier') || key.includes('cr rate factor')) {
          const parsedFactor = parseFloat(String(val));
          if (Number.isFinite(parsedFactor) && parsedFactor > 0) patch.crRateFactor = parsedFactor;
        }
        else if (key.includes('residential')) patch.residentialRate = parseCurrencyValue(val) || 2000;
        else if (key.includes('commercial')) patch.commercialRate = parseCurrencyValue(val) || 5000;
        else if (key.includes('estate') || key.includes('lease')) patch.estatePlotRate = parseCurrencyValue(val) || 400;
        else if (key.includes('fiscal')) patch.fiscalYear = String(val).trim();
        else if (key.includes('due date')) patch.demandNoteDueDate = String(val).trim();
        else if (key.includes('po box') || key.includes('p.o. box')) patch.councilPoBox = String(val).trim();
        else if (key.includes('phone')) patch.councilPhone = String(val).trim();
        else if (key.includes('email')) patch.councilEmail = String(val).trim();
        else if (key.includes('address')) patch.councilAddress = String(val).trim();
        else if (key.includes('gtr') && key.includes('counter')) {
          const parsed = parseInt(String(val), 10);
          if (Number.isFinite(parsed)) patch.currentGtrCounter = parsed;
        }
      });
      if (Object.keys(patch).length > 0) {
        settingsPatch = patch;
      }
      return;
    }

    if (tab.title.trim().toLowerCase() === 'staff') {
      const header = (rows[0] || []).map((h) => String(h || '').trim().toLowerCase());
      const findStaffCol = (matcher: (h: string) => boolean, fallback: number): number => {
        const idx = header.findIndex(matcher);
        return idx >= 0 ? idx : fallback;
      };
      const hasIdCol = header.some((h) => h === 'id');
      const sCol = {
        id: hasIdCol ? findStaffCol((h) => h === 'id', 0) : -1,
        staffId: findStaffCol((h) => h === 'staff id' || h === 'staffid', hasIdCol ? 1 : 0),
        pin: findStaffCol((h) => h === 'pin', hasIdCol ? 2 : 1),
        name: findStaffCol((h) => h.includes('name'), hasIdCol ? 3 : 2),
        role: findStaffCol((h) => h.includes('role'), hasIdCol ? 4 : 3),
        assignedZone: findStaffCol((h) => h.includes('zone') || h.includes('ward'), hasIdCol ? 5 : 4),
        passwordHash: findStaffCol((h) => h.includes('password') || h.includes('hash'), hasIdCol ? 6 : 5),
        active: findStaffCol((h) => h === 'active' || h === 'status', hasIdCol ? 7 : 6),
        createdAt: findStaffCol((h) => h.includes('created'), hasIdCol ? 8 : 7),
        lastLoginAt: findStaffCol((h) => h.includes('login'), hasIdCol ? 9 : 8)
      };

      const parsedStaff: StaffAccount[] = [];
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawRowId = sCol.id >= 0 ? String(row[sCol.id] || '').trim() : '';
        const staffId = String(row[sCol.staffId] || '').trim();
        const pin = String(row[sCol.pin] || '').trim();
        const name = String(row[sCol.name] || '').trim();
        if (!staffId && !pin && !name) continue;
        const rawRole = String(row[sCol.role] || 'collector').trim().toLowerCase();
        const role: UserRole = rawRole === 'manager' || rawRole === 'admin' ? 'manager' : 'collector';
        const assignedZone = role === 'manager' ? 'ALL' : String(row[sCol.assignedZone] || 'Jabang').trim() || 'Jabang';
        const passwordHash = String(row[sCol.passwordHash] || '').trim();
        const activeStr = String(row[sCol.active] ?? 'TRUE').trim().toLowerCase();
        const active =
          activeStr !== 'false' &&
          activeStr !== '0' &&
          activeStr !== 'suspended' &&
          activeStr !== 'inactive' &&
          activeStr !== 'no';
        const createdAt = String(row[sCol.createdAt] || '2026-01-01').trim();
        const lastLoginAt = sCol.lastLoginAt >= 0 ? String(row[sCol.lastLoginAt] || '').trim() : '';
        parsedStaff.push({
          id: rawRowId || `sheet-staff-${r}-${staffId || pin}`,
          staffId: staffId || `STAFF-${pin || r}`,
          pin: pin || staffId || String(2000 + r),
          name: name || staffId || 'Council Officer',
          role,
          assignedZone,
          passwordHash,
          active,
          createdAt,
          lastLoginAt: lastLoginAt || undefined
        });
      }
      if (parsedStaff.length > 0) {
        staffAccounts = parsedStaff;
      }
      return;
    }

    if (tab.title.trim().toLowerCase() === 'activitylogs') {
      const parsedLogs: ActivityLogEntry[] = [];
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const timestamp = String(row[1] || '').trim();
        const rawAction = String(row[2] || '').trim().toUpperCase();
        const actionType: ActivityActionType =
          rawAction === 'PAYMENT_RECORDED'
            ? 'PAYMENT_RECORDED'
            : rawAction === 'PROPERTY_CREATED'
            ? 'PROPERTY_CREATED'
            : 'PROPERTY_UPDATED';
        const zone = String(row[3] || '').trim();
        const compoundId = String(row[4] || '').trim();
        const ownerName = String(row[5] || '').trim();
        const staffId = String(row[6] || '').trim();
        const staffName = String(row[7] || '').trim();
        const amount = parseCurrencyValue(row[8]);
        const summary = String(row[9] || '').trim();
        if (!timestamp && !compoundId && !summary) continue;
        parsedLogs.push({
          id: String(row[0] || `act-sheet-${r}`),
          timestamp,
          actionType,
          zone,
          compoundId,
          ownerName,
          staffId,
          staffName,
          amount: amount > 0 ? amount : undefined,
          summary
        });
      }
      if (parsedLogs.length > 0) {
        activityLogs = parsedLogs;
      }
      return;
    }

    if (isSystemTab(tab.title)) {
      return;
    }

    const headerRow = rows[0] || [];
    const colMap = detectColumnsFromHeader(headerRow);
    columnMapsByTab[tab.title] = colMap;

    const records: CompoundProperty[] = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const compoundId = String(row[colMap.compoundId] || '').trim();
      const particulars = String(row[colMap.particulars] || '').trim();
      const careOf = String(row[colMap.careOf] || '').trim();
      const tel = String(row[colMap.tel] || '').trim();
      const arrearsAmount = parseCurrencyValue(row[colMap.arrearsAmount]);
      const amount2026 = parseCurrencyValue(row[colMap.amount2026]);
      let totalAmount = parseCurrencyValue(row[colMap.totalAmount]);
      if (!totalAmount && (arrearsAmount || amount2026)) {
        totalAmount = arrearsAmount + amount2026;
      }
      const amountPaid = parseCurrencyValue(row[colMap.amountPaid]);

      if (!compoundId && !particulars && !careOf && !tel && totalAmount === 0 && amountPaid === 0) {
        continue;
      }

      // Skip summary/total rows at bottom if encountered
      if (
        !compoundId &&
        (particulars.toLowerCase() === 'total' || particulars.toLowerCase().startsWith('grand total'))
      ) {
        continue;
      }

      const rawBalance = row[colMap.balance] !== undefined && row[colMap.balance] !== ''
        ? parseCurrencyValue(row[colMap.balance])
        : Math.max(0, totalAmount - amountPaid);
      const balance = Math.max(0, totalAmount > 0 ? totalAmount - amountPaid : rawBalance);

      let status = String(row[colMap.status] || '').trim();
      if (!status || status.toLowerCase() === 'pending') {
        if (amountPaid >= totalAmount && totalAmount > 0) status = 'Paid';
        else if (amountPaid > 0 && amountPaid < totalAmount) status = 'Partial';
        else status = 'Pending';
      }

      records.push({
        rowNumber: r + 1,
        compoundId,
        particulars,
        careOf,
        tel,
        vr: parseInt(String(row[colMap.vr] || ''), 10) || 0,
        cr: parseInt(String(row[colMap.cr] || ''), 10) || 0,
        elPlot: parseInt(String(row[colMap.elPlot] || ''), 10) || 0,
        plusCode: String(row[colMap.plusCode] || '').trim(),
        invoiceDate: String(row[colMap.invoiceDate] || '').trim(),
        arrearsDuration: String(row[colMap.arrearsDuration] || '').trim(),
        arrearsAmount,
        amount2026,
        totalAmount,
        amountPaid,
        paidDate: String(row[colMap.paidDate] || '').trim(),
        gtrNo: String(row[colMap.gtrNo] || '').trim(),
        balance,
        status,
        notes: String(row[colMap.notes] || '').trim()
      });
    }

    zones[tab.title] = records;
  });

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.title,
    sheetTabs: meta.sheetTabs,
    zones,
    settingsPatch,
    staffAccounts,
    activityLogs,
    columnMapsByTab
  };
}

async function cellHasFormula(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  colIdx: number,
  rowNumber: number
): Promise<boolean> {
  const cellRef = `${escapeSheetTitle(tabName)}!${columnIndexToLetter(colIdx)}${rowNumber}`;
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(cellRef)}?valueRenderOption=FORMULA`;

  try {
    const res = await sheetsFetch<{ values?: unknown[][] }>(url, accessToken);
    const val = res.values?.[0]?.[0];
    return typeof val === 'string' && val.trim().startsWith('=');
  } catch {
    return false;
  }
}

export async function writePaymentToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  property: CompoundProperty,
  colMap: SheetColumnMap = DEFAULT_COLUMN_MAP,
  update: {
    newAmountPaid: number;
    paidDate: string;
    gtrNo: string;
    newBalance: number;
    status: string;
    notes?: string;
  }
): Promise<void> {
  if (!property.rowNumber) {
    throw new Error('Cannot write payment: target spreadsheet row number is missing. Please re-sync from Google Sheets first.');
  }

  const row = property.rowNumber;
  const escapedTab = escapeSheetTitle(tabName);
  const balanceIsFormula = await cellHasFormula(
    accessToken,
    spreadsheetId,
    tabName,
    colMap.balance,
    row
  );

  const data: Array<{ range: string; values: unknown[][] }> = [
    {
      range: `${escapedTab}!${columnIndexToLetter(colMap.amountPaid)}${row}`,
      values: [[update.newAmountPaid]]
    },
    {
      range: `${escapedTab}!${columnIndexToLetter(colMap.paidDate)}${row}`,
      values: [[update.paidDate]]
    },
    {
      range: `${escapedTab}!${columnIndexToLetter(colMap.gtrNo)}${row}`,
      values: [[update.gtrNo]]
    },
    {
      range: `${escapedTab}!${columnIndexToLetter(colMap.status)}${row}`,
      values: [[update.status]]
    }
  ];

  if (!balanceIsFormula) {
    data.push({
      range: `${escapedTab}!${columnIndexToLetter(colMap.balance)}${row}`,
      values: [[update.newBalance]]
    });
  }

  if (update.notes !== undefined && update.notes.trim() !== '') {
    data.push({
      range: `${escapedTab}!${columnIndexToLetter(colMap.notes)}${row}`,
      values: [[update.notes.trim()]]
    });
  }

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  await sheetsFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data
    })
  });
}

function formatCategorySheetCell(val: number, hasAnyCategory: boolean): string | number {
  if (val > 0) return val;
  return hasAnyCategory ? '-' : '';
}

function propertyToTemplateRow(prop: CompoundProperty): unknown[] {
  const hasAnyCategory = (prop.vr || 0) > 0 || (prop.cr || 0) > 0 || (prop.elPlot || 0) > 0;
  return [
    prop.compoundId || '',
    prop.particulars || '',
    prop.careOf || '',
    prop.tel || '',
    formatCategorySheetCell(prop.vr || 0, hasAnyCategory),
    formatCategorySheetCell(prop.cr || 0, hasAnyCategory),
    formatCategorySheetCell(prop.elPlot || 0, hasAnyCategory),
    prop.plusCode || '',
    prop.invoiceDate || '',
    prop.arrearsDuration || '',
    prop.arrearsAmount > 0 ? prop.arrearsAmount : '',
    prop.amount2026,
    prop.totalAmount,
    prop.amountPaid > 0 ? prop.amountPaid : '',
    prop.paidDate || '',
    prop.gtrNo || '',
    prop.amountPaid > 0 && prop.balance > 0 ? prop.balance : '',
    prop.status || 'Pending',
    prop.notes || ''
  ];
}

export async function appendPropertyToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  property: CompoundProperty
): Promise<{ rowNumber?: number }> {
  const escapedTab = escapeSheetTitle(tabName);

  // If the target tab is completely empty (e.g. an empty test sheet), add headers to row 1 first
  try {
    const checkUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`${escapedTab}!A1:S1`)}`;
    const checkRes = await sheetsFetch<{ values?: unknown[][] }>(checkUrl, accessToken);
    if (!checkRes.values || checkRes.values.length === 0 || checkRes.values[0].length === 0) {
      const headerUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1:S1`)}?valueInputOption=USER_ENTERED`;
      await sheetsFetch(headerUrl, accessToken, {
        method: 'PUT',
        body: JSON.stringify({
          majorDimension: 'ROWS',
          values: [TEMPLATE_HEADERS]
        })
      });
    }
  } catch {
    // Proceed with append even if header check is skipped
  }

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A:S`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const rowValues = propertyToTemplateRow(property);
  const res = await sheetsFetch<{
    updates?: { updatedRange?: string };
  }>(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values: [rowValues]
    })
  });

  const updatedRange = res.updates?.updatedRange || '';
  const rowMatch = updatedRange.match(/![A-Z]+(\d+):/);
  return {
    rowNumber: rowMatch ? parseInt(rowMatch[1], 10) : undefined
  };
}

export async function updatePropertyToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  property: CompoundProperty,
  colMap: SheetColumnMap = DEFAULT_COLUMN_MAP
): Promise<void> {
  if (!property.rowNumber) {
    throw new Error('Cannot update row: target spreadsheet row number is missing. Please re-sync first.');
  }

  const row = property.rowNumber;
  const escapedTab = escapeSheetTitle(tabName);
  const [totalIsFormula, balanceIsFormula] = await Promise.all([
    cellHasFormula(accessToken, spreadsheetId, tabName, colMap.totalAmount, row),
    cellHasFormula(accessToken, spreadsheetId, tabName, colMap.balance, row)
  ]);

  const hasAnyCategory = (property.vr || 0) > 0 || (property.cr || 0) > 0 || (property.elPlot || 0) > 0;

  const data: Array<{ range: string; values: unknown[][] }> = [
    { range: `${escapedTab}!${columnIndexToLetter(colMap.compoundId)}${row}`, values: [[property.compoundId || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.particulars)}${row}`, values: [[property.particulars || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.careOf)}${row}`, values: [[property.careOf || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.tel)}${row}`, values: [[property.tel || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.vr)}${row}`, values: [[formatCategorySheetCell(property.vr || 0, hasAnyCategory)]] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.cr)}${row}`, values: [[formatCategorySheetCell(property.cr || 0, hasAnyCategory)]] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.elPlot)}${row}`, values: [[formatCategorySheetCell(property.elPlot || 0, hasAnyCategory)]] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.plusCode)}${row}`, values: [[property.plusCode || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.invoiceDate)}${row}`, values: [[property.invoiceDate || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.arrearsDuration)}${row}`, values: [[property.arrearsDuration || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.arrearsAmount)}${row}`, values: [[property.arrearsAmount > 0 ? property.arrearsAmount : '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.amount2026)}${row}`, values: [[property.amount2026]] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.amountPaid)}${row}`, values: [[property.amountPaid > 0 ? property.amountPaid : '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.paidDate)}${row}`, values: [[property.paidDate || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.gtrNo)}${row}`, values: [[property.gtrNo || '']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.status)}${row}`, values: [[property.status || 'Pending']] },
    { range: `${escapedTab}!${columnIndexToLetter(colMap.notes)}${row}`, values: [[property.notes || '']] }
  ];

  if (!totalIsFormula) {
    data.push({
      range: `${escapedTab}!${columnIndexToLetter(colMap.totalAmount)}${row}`,
      values: [[property.totalAmount]]
    });
  }

  if (!balanceIsFormula) {
    data.push({
      range: `${escapedTab}!${columnIndexToLetter(colMap.balance)}${row}`,
      values: [[property.balance > 0 ? property.balance : '']]
    });
  }

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  await sheetsFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data
    })
  });
}

export async function pushZoneRecordsToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  records: CompoundProperty[],
  existingTabTitles: string[]
): Promise<void> {
  if (!existingTabTitles.includes(tabName)) {
    const addSheetUrl = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
    await sheetsFetch(addSheetUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: tabName } } }]
      })
    });
  }

  const escapedTab = escapeSheetTitle(tabName);
  const clearUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A1:S2000`)}:clear`;
  await sheetsFetch(clearUrl, accessToken, { method: 'POST', body: '{}' });

  const values = [TEMPLATE_HEADERS, ...records.map(propertyToTemplateRow)];
  const updateUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A1`)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(updateUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values
    })
  });
}

export async function createNewCouncilSpreadsheet(
  accessToken: string,
  title: string,
  zones: ZoneLedger,
  settings: CouncilSettings
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const zoneNames = Object.keys(zones);
  const sheetRequests = [
    ...zoneNames.map((name) => ({ properties: { title: name } })),
    { properties: { title: 'Settings' } }
  ];

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: sheetRequests
    })
  });

  const data: Array<{ range: string; values: unknown[][] }> = zoneNames.map((name) => ({
    range: `${escapeSheetTitle(name)}!A1`,
    values: [TEMPLATE_HEADERS, ...(zones[name] || []).map(propertyToTemplateRow)]
  }));

  data.push({
    range: `'Settings'!A1`,
    values: [
      ['Setting Parameter', 'Value', 'Description'],
      ['Minimum Valuation', settings.minimumValuation ?? 500000, 'Statutory minimum ratable valuation for VR & CR in GMD'],
      ['VR Multiplier', settings.vrRateFactor ?? 0.004, 'Residential rate factor applied to Minimum Valuation'],
      ['CR Multiplier', settings.crRateFactor ?? 0.01, 'Commercial rate factor applied to Minimum Valuation'],
      ['Residential Rate', settings.residentialRate, 'Annual base rate for Value Property Residential (VR) in GMD'],
      ['Commercial Rate', settings.commercialRate, 'Annual base rate for Value Property Commercial (CR) in GMD'],
      ['Estate / Lease Plot Rate', settings.estatePlotRate, 'Fixed annual tariff for Estate/Lease Plot (E/L) in GMD'],
      ['Fiscal Year', settings.fiscalYear, 'Active Rating Fiscal Year'],
      ['Demand Note Due Date', settings.demandNoteDueDate, 'Official Invoice Due Date'],
      ['P.O. Box', settings.councilPoBox || 'P.O. BOX 5368', 'Council P.O. Box'],
      ['Council Phone', settings.councilPhone, 'Official Council Telephone Numbers'],
      ['Council Email', settings.councilEmail, 'Official Council Email Addresses'],
      ['GTR Counter', settings.currentGtrCounter, 'Last issued receipt counter']
    ]
  });

  const batchUrl = `${SHEETS_API_BASE}/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`;
  await sheetsFetch(batchUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data
    })
  });

  return created;
}

export async function saveSettingsToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  settings: CouncilSettings,
  existingTabTitles: string[]
): Promise<void> {
  if (!existingTabTitles.some((t) => t.toLowerCase() === 'settings')) {
    const addSheetUrl = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
    await sheetsFetch(addSheetUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: 'Settings' } } }]
      })
    });
  }

  const targetTab = existingTabTitles.find((t) => t.toLowerCase() === 'settings') || 'Settings';
  const values = [
    ['Setting Parameter', 'Value', 'Description'],
    ['Minimum Valuation', settings.minimumValuation ?? 500000, 'Statutory minimum ratable valuation for VR & CR in GMD'],
    ['VR Multiplier', settings.vrRateFactor ?? 0.004, 'Residential rate factor applied to Minimum Valuation'],
    ['CR Multiplier', settings.crRateFactor ?? 0.01, 'Commercial rate factor applied to Minimum Valuation'],
    ['Residential Rate', settings.residentialRate, 'Annual base rate for Value Property Residential (VR) in GMD'],
    ['Commercial Rate', settings.commercialRate, 'Annual base rate for Value Property Commercial (CR) in GMD'],
    ['Estate / Lease Plot Rate', settings.estatePlotRate, 'Fixed annual tariff for Estate/Lease Plot (E/L) in GMD'],
    ['Fiscal Year', settings.fiscalYear, 'Active Rating Fiscal Year'],
    ['Demand Note Due Date', settings.demandNoteDueDate, 'Official Invoice Due Date'],
    ['P.O. Box', settings.councilPoBox || 'P.O. BOX 5368', 'Council P.O. Box'],
    ['Council Phone', settings.councilPhone, 'Official Council Telephone Numbers'],
    ['Council Email', settings.councilEmail, 'Official Council Email Addresses'],
    ['GTR Counter', settings.currentGtrCounter, 'Last issued receipt counter']
  ];

  const clearUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapeSheetTitle(targetTab)}!A1:C30`)}:clear`;
  await sheetsFetch(clearUrl, accessToken, { method: 'POST', body: '{}' });

  const updateUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapeSheetTitle(targetTab)}!A1`)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(updateUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values
    })
  });
}

export async function saveStaffToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  staffAccounts: StaffAccount[],
  existingTabTitles: string[]
): Promise<void> {
  if (!existingTabTitles.some((t) => t.toLowerCase() === 'staff')) {
    const addSheetUrl = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
    await sheetsFetch(addSheetUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title: 'Staff' } } }]
      })
    });
  }

  const targetTab = existingTabTitles.find((t) => t.toLowerCase() === 'staff') || 'Staff';
  const escapedTab = escapeSheetTitle(targetTab);
  const clearUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A1:J500`)}:clear`;
  await sheetsFetch(clearUrl, accessToken, { method: 'POST', body: '{}' });

  const values = [
    ['ID', 'Staff ID', 'PIN', 'Full Name', 'Role', 'Assigned Zone', 'Password Hash', 'Active', 'Created At', 'Last Login'],
    ...staffAccounts.map((acc) => [
      acc.id,
      acc.staffId,
      acc.pin,
      acc.name,
      acc.role,
      acc.role === 'manager' ? 'ALL' : acc.assignedZone,
      acc.passwordHash,
      acc.active ? 'TRUE' : 'FALSE',
      acc.createdAt || '2026-01-01',
      acc.lastLoginAt || ''
    ])
  ];

  const updateUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A1`)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(updateUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values
    })
  });
}

export async function appendActivityLogToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  entry: ActivityLogEntry,
  existingTabTitles: string[]
): Promise<void> {
  const hasTab = existingTabTitles.some((t) => t.toLowerCase() === 'activitylogs');
  const targetTab = existingTabTitles.find((t) => t.toLowerCase() === 'activitylogs') || 'ActivityLogs';
  const escapedTab = escapeSheetTitle(targetTab);

  if (!hasTab) {
    try {
      const addSheetUrl = `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
      await sheetsFetch(addSheetUrl, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: 'ActivityLogs' } } }]
        })
      });
      const headerUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`${escapedTab}!A1:J1`)}?valueInputOption=USER_ENTERED`;
      await sheetsFetch(headerUrl, accessToken, {
        method: 'PUT',
        body: JSON.stringify({
          majorDimension: 'ROWS',
          values: [[
            'Log ID',
            'Timestamp',
            'Action Type',
            'Collection Zone',
            'Compound ID',
            'Owner Name',
            'Staff ID',
            'Staff Member',
            'Amount (GMD)',
            'Summary'
          ]]
        })
      });
    } catch {
      // Tab may already exist concurrently
    }
  }

  const appendUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${escapedTab}!A:J`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  await sheetsFetch(appendUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      majorDimension: 'ROWS',
      values: [[
        entry.id,
        entry.timestamp,
        entry.actionType,
        entry.zone,
        entry.compoundId,
        entry.ownerName,
        entry.staffId,
        entry.staffName,
        entry.amount && entry.amount > 0 ? entry.amount : '',
        entry.summary
      ]]
    })
  });
}


