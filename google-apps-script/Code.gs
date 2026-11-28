/**
 * =========================================================================
 * BRIKAMA AREA COUNCIL - PROPERTY RATES MANAGEMENT SYSTEM
 * Local Government Revenue Collection Portal
 * West Coast Region, Republic of The Gambia
 * =========================================================================
 *
 * Production Google Apps Script Backend & JSON Sync API
 * Built-in Apps Script Services Integrated:
 *  - LockService: Concurrency protection for payments, GTR sequencing & writes
 *  - CacheService: 240s ScriptCache for Settings, Staff & Zone summaries
 *  - PropertiesService: ScriptProperties for IDs, archive folder, timezone & endpoints
 *  - Utilities: Standardized Africa/Banjul (GMT) timestamps, UUIDs & SHA-256 digests
 *  - DriveApp & UrlFetchApp: QR verification codes & PDF archiving in Drive
 *
 * Matches the live BAC Value Property Ledger template (19 columns A:S):
 * Col 1  (A): Compound ID (e.g., JB0001)
 * Col 2  (B): Particulars (Property Owner Name)
 * Col 3  (C): Care Of (Representative/Tenant Name)
 * Col 4  (D): Tel NO (Phone Numbers)
 * Col 5  (E): VR (Value Property Residential units 1-5 or '-')
 * Col 6  (F): CR (Value Property Commercial units 1-5 or '-')
 * Col 7  (G): E/L Plot (Estate / Lease Plot units 1-5 or '-')
 * Col 8  (H): Google Plus Code (e.g. 78XV+VG9)
 * Col 9  (I): Invoice Date (YYYY-MM-DD / DD/MM/YY)
 * Col 10 (J): Arrears Duration (e.g. 2019-2025)
 * Col 11 (K): Arrears Amount (Currency GMD)
 * Col 12 (L): 2026 (Current Year Rate GMD)
 * Col 13 (M): Total Amount (Arrears + 2026)
 * Col 14 (N): Amount Paid (Currency GMD)
 * Col 15 (O): Paid Date (YYYY-MM-DD in Africa/Banjul)
 * Col 16 (P): GTR NO (Official Receipt Number)
 * Col 17 (Q): Balance (Remaining Balance GMD)
 * Col 18 (R): Status (Paid, Partial, Pending)
 * Col 19 (S): Notes / Remarks
 */

// Consolidated Apps Script manifest configuration (moved from appsscript.json into Code.gs).
// OAuth scopes are automatically detected by Apps Script from SpreadsheetApp, DriveApp, and UrlFetchApp usage:
//  - https://www.googleapis.com/auth/spreadsheets
//  - https://www.googleapis.com/auth/drive
//  - https://www.googleapis.com/auth/script.external_request
var APP_MANIFEST_CONFIG = {
  timeZone: 'Africa/Banjul',
  dependencies: {},
  exceptionLogging: 'STACKDRIVER',
  runtimeVersion: 'V8',
  webapp: {
    executeAs: 'USER_DEPLOYING',
    access: 'ANYONE_ANONYMOUS'
  },
  oauthScopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/script.external_request'
  ]
};

// System sheets that are NOT collection zone property ledgers
var SYSTEM_SHEETS = ['Settings', 'Staff', 'PaymentLogs', 'ActivityLogs', 'Template', 'Dashboard', 'Reports'];

// ScriptCache keys & TTL (240 seconds = 4 minutes)
var CACHE_TTL_SECONDS = 240;
var CACHE_KEY_SETTINGS = 'bac_settings_v1';
var CACHE_KEY_STAFF = 'bac_staff_v1';
var CACHE_KEY_ZONES = 'bac_zones_list_v1';
var CACHE_KEY_ACTIVITY = 'bac_activity_logs_v1';

// ScriptProperties keys (override via File -> Project Properties -> Script Properties or Settings helpers)
var PROP_KEYS = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  ARCHIVE_FOLDER_ID: 'BAC_ARCHIVE_FOLDER_ID',
  ARCHIVE_FOLDER_NAME: 'BAC_ARCHIVE_FOLDER_NAME',
  COUNCIL_TIMEZONE: 'BAC_COUNCIL_TIMEZONE',
  DEFAULT_ZONE: 'BAC_DEFAULT_ZONE',
  QR_API_ENDPOINT: 'BAC_QR_API_ENDPOINT',
  EXTERNAL_API_KEY: 'BAC_EXTERNAL_API_KEY',
  GEMINI_API_KEY: 'GEMINI_API_KEY'
};

var BAC_LOGO_DATA_URI = 'data:image/jpeg;base64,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';

// Default configuration & rate structure
var DEFAULT_SETTINGS = {
  minimumValuation: 500000,
  vrRateFactor: 0.004,
  crRateFactor: 0.01,
  residentialRate: 2000,
  commercialRate: 5000,
  estatePlotRate: 400,
  fiscalYear: '2026',
  councilName: 'Brikama Area Council',
  councilDivision: 'West Coast Region, Republic of The Gambia',
  councilAddress: 'Brikamatown, Kombo Central, The Gambia',
  councilPoBox: 'P.O. BOX 5368',
  councilPhone: '4484736 / 833112017 / 87736964',
  councilEmail: 'info@bac.gm / brikamaareacouncil@gmail.com',
  gtrSequencePrefix: '0000',
  currentGtrCounter: 53265,
  demandNoteDueDate: '30th June 2026',
  paymentPortalUrl: 'https://pay.bac.gm',
  bankAccounts: [
    { bank: 'Trust Bank Ltd (The Gambia)', accountName: 'Brikama Area Council - Revenue Collection', accountNo: '110-384729-01' },
    { bank: 'EcoBank Gambia Ltd', accountName: 'BAC Local Tax & Rates Account', accountNo: '0040-192837-44' },
    { bank: 'Agib Bank Ltd', accountName: 'Brikama Area Council General Revenue', accountNo: '201-994821-09' }
  ],
  mobileMoney: [
    { provider: 'QMoney', code: 'BAC-RATES (Dial *323#)', ref: 'Use Compound ID' },
    { provider: 'Africell Money', code: 'Merchant ID: 88921 (Dial *777#)', ref: 'Use Compound ID' }
  ]
};

/* =========================================================================
 * PROPERTIES SERVICE & STANDARDIZED UTILITIES HELPERS
 * ========================================================================= */

function getConfigProperty_(key, fallbackValue) {
  try {
    var val = PropertiesService.getScriptProperties().getProperty(key);
    if (val !== null && val !== undefined && String(val).trim() !== '') {
      return String(val).trim();
    }
  } catch (e) {
    Logger.log('getConfigProperty_ warning (' + key + '): ' + e.toString());
  }
  return fallbackValue !== undefined ? fallbackValue : '';
}

function setConfigProperty_(key, value) {
  try {
    PropertiesService.getScriptProperties().setProperty(key, String(value || '').trim());
  } catch (e) {
    Logger.log('setConfigProperty_ warning (' + key + '): ' + e.toString());
  }
}

function getCouncilTimezone_() {
  return getConfigProperty_(PROP_KEYS.COUNCIL_TIMEZONE, APP_MANIFEST_CONFIG.timeZone || 'Africa/Banjul');
}

function getProjectManifestConfig() {
  return JSON.parse(JSON.stringify(APP_MANIFEST_CONFIG));
}

function getProjectManifestJson() {
  return JSON.stringify(APP_MANIFEST_CONFIG, null, 2);
}

function getDefaultZone_() {
  return getConfigProperty_(PROP_KEYS.DEFAULT_ZONE, 'Jabang');
}

function getQrEndpoint_() {
  return getConfigProperty_(PROP_KEYS.QR_API_ENDPOINT, 'https://api.qrserver.com/v1/create-qr-code/');
}

function formatBanjulTimestamp_(dateObj) {
  var d = dateObj || new Date();
  return Utilities.formatDate(d, getCouncilTimezone_(), 'yyyy-MM-dd HH:mm:ss');
}

function formatBanjulDate_(dateObj) {
  var d = dateObj || new Date();
  return Utilities.formatDate(d, getCouncilTimezone_(), 'yyyy-MM-dd');
}

function formatBanjulYearMonth_(dateObj) {
  var d = dateObj || new Date();
  return {
    year: Utilities.formatDate(d, getCouncilTimezone_(), 'yyyy'),
    yearMonth: Utilities.formatDate(d, getCouncilTimezone_(), 'yyyy-MM')
  };
}

function generateUuid_() {
  return Utilities.getUuid();
}

/**
 * Safely pads string on the left without relying on ES2017 String.padStart
 */
function padLeft(str, length, padChar) {
  var s = String(str);
  var ch = padChar || '0';
  while (s.length < length) {
    s = ch + s;
  }
  return s;
}

/* =========================================================================
 * CACHE SERVICE HELPERS (240s TTL + 95KB SIZE GUARD)
 * ========================================================================= */

function getCachedJson_(key) {
  try {
    var raw = CacheService.getScriptCache().get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function setCachedJson_(key, value, ttlSeconds) {
  try {
    var serialized = JSON.stringify(value);
    // Apps Script CacheService has a 100KB limit per key
    if (serialized && serialized.length <= 95000) {
      CacheService.getScriptCache().put(key, serialized, ttlSeconds || CACHE_TTL_SECONDS);
    }
  } catch (e) {
    Logger.log('Cache put skipped (' + key + '): ' + e.toString());
  }
}

function invalidateCacheKeys_(keys) {
  try {
    if (Array.isArray(keys) && keys.length > 0) {
      CacheService.getScriptCache().removeAll(keys);
    }
  } catch (e) {
    Logger.log('Cache invalidation warning: ' + e.toString());
  }
}

function normalizeCacheZoneKey_(zoneName) {
  return String(zoneName || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function invalidateZoneCaches_(zoneName) {
  var zKey = normalizeCacheZoneKey_(zoneName);
  invalidateCacheKeys_([
    'bac_zone_parsed_' + zKey,
    'bac_zone_metrics_' + zKey,
    CACHE_KEY_ACTIVITY,
    CACHE_KEY_ZONES
  ]);
}

/* =========================================================================
 * HTTP ENTRYPOINTS (doGet / doPost) & TEMPLATE INCLUDE
 * ========================================================================= */

function doGet(e) {
  if (e && e.parameter && e.parameter.action) {
    var action = String(e.parameter.action);
    var res;
    if (action === 'getBootstrapData') {
      res = getBootstrapData(e.parameter.zone || '');
    } else if (action === 'getAllZonesData') {
      res = getAllZonesData();
    } else if (action === 'getZones') {
      res = getZones();
    } else if (action === 'getSettings') {
      res = getSettings();
    } else if (action === 'getProperties') {
      res = getProperties(
        e.parameter.zone || getDefaultZone_(),
        e.parameter.search || '',
        e.parameter.statusFilter || 'ALL',
        e.parameter.page || 1,
        e.parameter.pageSize || 'ALL'
      );
    } else if (action === 'getActivityLogs') {
      res = getActivityLogs();
    } else if (action === 'getConfigStatus') {
      res = getScriptConfigurationStatus();
    } else {
      res = { success: false, error: 'Unknown GET action: ' + action };
    }
    return ContentService.createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var template = HtmlService.createTemplateFromFile('Index');
  return template.evaluate()
    .setTitle('Brikama Area Council - Property Rates Management System')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action;
    var result;

    if (action === 'getBootstrapData') {
      result = getBootstrapData(data.zone);
    } else if (action === 'getAllZonesData') {
      result = getAllZonesData();
    } else if (action === 'getProperties') {
      result = getProperties(data.zone, data.search, data.statusFilter, data.page, data.pageSize || 'ALL');
    } else if (action === 'recordPayment') {
      result = recordPayment(data.paymentData || data);
    } else if (action === 'createProperty') {
      result = createProperty(data.zone, data.propertyData || data.data);
    } else if (action === 'updateProperty') {
      result = updateProperty(data.zone, data.propertyData || data.data);
    } else if (action === 'getZones') {
      result = getZones();
    } else if (action === 'getSettings') {
      result = getSettings();
    } else if (action === 'saveSettings') {
      result = saveSettings(data.settings);
    } else if (action === 'authenticateStaff') {
      result = authenticateStaff(data.identifier, data.password);
    } else if (action === 'getStaffList') {
      result = getStaffList();
    } else if (action === 'saveStaffList') {
      result = saveStaffList(data.staff || data.staffAccounts);
    } else if (action === 'assignCollectorZone') {
      result = assignCollectorZone(data.staffId, data.zone);
    } else if (action === 'deleteStaffMember') {
      result = deleteStaffMember(data.staffId || data.id);
    } else if (action === 'getActivityLogs') {
      result = getActivityLogs();
    } else if (action === 'archiveDocumentToDrive') {
      result = archiveDocumentToDrive(data);
    } else if (action === 'generateDocumentPdfBase64') {
      result = generateDocumentPdfBase64(data);
    } else if (action === 'askGeminiAssistant') {
      result = askGeminiAssistant(data);
    } else {
      result = { success: false, error: 'Unknown action: ' + action };
    }

    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* =========================================================================
 * SPREADSHEET RESOLUTION & SCHEMA DETECTION
 * ========================================================================= */

function extractSpreadsheetId(urlOrId) {
  var input = String(urlOrId || '').trim();
  if (!input) return '';
  var match = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return input;
}

/**
 * Resolves target Google Spreadsheet strictly from PropertiesService, active bound sheet, or Drive discovery.
 */
function getSpreadsheetOrNull() {
  try {
    var savedId = getConfigProperty_(PROP_KEYS.SPREADSHEET_ID, '');

    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      if (savedId !== active.getId()) {
        setConfigProperty_(PROP_KEYS.SPREADSHEET_ID, active.getId());
      }
      return active;
    }

    if (savedId) {
      try {
        var savedSheet = SpreadsheetApp.openById(extractSpreadsheetId(savedId));
        if (savedSheet) return savedSheet;
      } catch (openErr) {
        Logger.log('Cached SPREADSHEET_ID invalid, re-discovering: ' + openErr.toString());
      }
    }

    try {
      var files = DriveApp.getFilesByType(MimeType.GOOGLE_SHEETS);
      var firstSheetId = '';
      while (files.hasNext()) {
        var f = files.next();
        var fName = String(f.getName() || '').toLowerCase();
        if (!firstSheetId) firstSheetId = f.getId();
        if (
          fName.indexOf('bac') !== -1 ||
          fName.indexOf('brikama') !== -1 ||
          fName.indexOf('property') !== -1 ||
          fName.indexOf('rates') !== -1 ||
          fName.indexOf('ledger') !== -1
        ) {
          setConfigProperty_(PROP_KEYS.SPREADSHEET_ID, f.getId());
          return SpreadsheetApp.openById(f.getId());
        }
      }
      if (firstSheetId) {
        setConfigProperty_(PROP_KEYS.SPREADSHEET_ID, firstSheetId);
        return SpreadsheetApp.openById(firstSheetId);
      }
    } catch (driveErr) {
      Logger.log('Drive auto-discovery skipped: ' + driveErr.toString());
    }
  } catch (e) {
    Logger.log('getSpreadsheetOrNull error: ' + e.toString());
  }
  return null;
}

function getSpreadsheet() {
  var ss = getSpreadsheetOrNull();
  if (!ss) {
    throw new Error('Could not locate the BAC Google Spreadsheet. Open this script via Extensions -> Apps Script or configure SPREADSHEET_ID in Script Properties.');
  }
  return ss;
}

function setSpreadsheetId(urlOrId) {
  try {
    var id = extractSpreadsheetId(urlOrId);
    if (!id) {
      return { success: false, error: 'Please enter a valid Google Sheets URL or Spreadsheet ID.' };
    }
    var ss = SpreadsheetApp.openById(id);
    if (!ss) {
      return { success: false, error: 'Could not open spreadsheet with ID: ' + id };
    }
    setConfigProperty_(PROP_KEYS.SPREADSHEET_ID, id);
    invalidateCacheKeys_([CACHE_KEY_SETTINGS, CACHE_KEY_STAFF, CACHE_KEY_ZONES, CACHE_KEY_ACTIVITY]);
    return getBootstrapData('');
  } catch (e) {
    return { success: false, error: 'Cannot access Spreadsheet: ' + e.toString() };
  }
}

function getScriptConfigurationStatus() {
  return {
    success: true,
    timezone: getCouncilTimezone_(),
    defaultZone: getDefaultZone_(),
    hasSpreadsheetId: Boolean(getConfigProperty_(PROP_KEYS.SPREADSHEET_ID, '')),
    archiveFolderId: getConfigProperty_(PROP_KEYS.ARCHIVE_FOLDER_ID, ''),
    archiveFolderName: getConfigProperty_(PROP_KEYS.ARCHIVE_FOLDER_NAME, 'BAC Property Rates Archive'),
    qrEndpoint: getQrEndpoint_(),
    hasExternalApiKey: Boolean(getConfigProperty_(PROP_KEYS.EXTERNAL_API_KEY, '')),
    hasGeminiApiKey: Boolean(getConfigProperty_(PROP_KEYS.GEMINI_API_KEY, '')),
    manifest: getProjectManifestConfig()
  };
}

function findZoneSheet(ss, zoneName) {
  if (!ss || !zoneName) return null;
  var exact = ss.getSheetByName(zoneName);
  if (exact) return exact;

  var target = String(zoneName).trim().toLowerCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName();
    if (String(name).trim().toLowerCase() === target) {
      return sheets[i];
    }
  }
  return null;
}

/**
 * Inspects Row 1 headers of a sheet tab to map 0-based column indices dynamically.
 */
function detectSheetColumns(sheet) {
  var lastRow = sheet ? sheet.getLastRow() : 0;
  var lastCol = sheet ? Math.max(19, sheet.getLastColumn()) : 19;
  var headerRow = lastRow >= 1 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var map = {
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
    notes: 18,
    receiptNo: -1,
    totalCols: lastCol
  };

  for (var c = 0; c < headerRow.length; c++) {
    var h = String(headerRow[c] || '').trim().toLowerCase();
    if (!h) {
      if (c >= 18) map.notes = c;
      continue;
    }
    if (h === 'compound id' || h.indexOf('compound') !== -1) map.compoundId = c;
    else if (h === 'particulars' || h.indexOf('owner') !== -1) map.particulars = c;
    else if (h.indexOf('care') !== -1) map.careOf = c;
    else if (h.indexOf('tel') !== -1 || h.indexOf('phone') !== -1) map.tel = c;
    else if (h === 'vr') map.vr = c;
    else if (h === 'cr') map.cr = c;
    else if (h.indexOf('e/l') !== -1 || h.indexOf('plot') !== -1) map.elPlot = c;
    else if (h.indexOf('plus') !== -1) map.plusCode = c;
    else if (h.indexOf('invoice') !== -1) map.invoiceDate = c;
    else if (h.indexOf('duration') !== -1) map.arrearsDuration = c;
    else if (h.indexOf('arrears') !== -1) map.arrearsAmount = c;
    else if (h === '2026' || h.indexOf('2026') !== -1) map.amount2026 = c;
    else if (h.indexOf('total') !== -1) map.totalAmount = c;
    else if (h.indexOf('amount paid') !== -1 || h === 'paid') map.amountPaid = c;
    else if (h.indexOf('paid date') !== -1) map.paidDate = c;
    else if (h.indexOf('gtr') !== -1) map.gtrNo = c;
    else if (h.indexOf('receipt') !== -1) map.receiptNo = c;
    else if (h.indexOf('balance') !== -1) map.balance = c;
    else if (h.indexOf('status') !== -1) map.status = c;
    else if (h.indexOf('note') !== -1 || h.indexOf('remark') !== -1) map.notes = c;
  }
  return map;
}

/* =========================================================================
 * BOOTSTRAP, ZONES & SETTINGS (WITH CACHESERVICE)
 * ========================================================================= */

function getBootstrapData(preferredZone) {
  try {
    var ss = getSpreadsheetOrNull();
    var fallbackZone = getDefaultZone_();
    if (!ss) {
      return {
        success: true,
        spreadsheetConnected: false,
        spreadsheetName: '',
        zones: ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'],
        activeZone: fallbackZone,
        settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
        propertiesData: {
          success: false,
          error: 'NO_SPREADSHEET_CONNECTED',
          records: [],
          totalCount: 0,
          page: 1,
          pageSize: 50,
          totalPages: 1,
          metrics: {
            totalBilled: 0, totalCollected: 0, totalBalance: 0, complianceRate: 0,
            paidCount: 0, partialCount: 0, pendingCount: 0, totalProperties: 0
          }
        }
      };
    }

    var zonesRes = getZones();
    var zones = zonesRes.zones || [];

    var activeZone = preferredZone || '';
    if (!activeZone || !findZoneSheet(ss, activeZone)) {
      activeZone = zones.length > 0 ? zones[0] : fallbackZone;
    } else {
      activeZone = findZoneSheet(ss, activeZone).getName();
    }

    var settingsRes = getSettings();
    var propsRes = getProperties(activeZone, '', 'ALL', 1, 'ALL');

    return {
      success: true,
      spreadsheetConnected: true,
      spreadsheetId: String(ss.getId()),
      spreadsheetName: String(ss.getName() || 'BAC Property Ledger'),
      zones: zones,
      activeZone: String(activeZone),
      settings: settingsRes.settings,
      propertiesData: propsRes
    };
  } catch (e) {
    return {
      success: false,
      spreadsheetConnected: false,
      error: e.toString()
    };
  }
}

function getAllZonesData() {
  try {
    var ss = getSpreadsheet();
    var zonesRes = getZones();
    var zonesList = zonesRes.zones || [];
    var zonesMap = {};

    for (var i = 0; i < zonesList.length; i++) {
      var zName = String(zonesList[i]);
      try {
        var parsed = getZoneParsedRecords_(ss, zName);
        zonesMap[zName] = parsed.records || [];
      } catch (zoneErr) {
        Logger.log('Error reading zone ' + zName + ': ' + zoneErr.toString());
        zonesMap[zName] = [];
      }
    }

    var settingsRes = getSettings();
    var staffRes = getStaffList();
    var logsRes = getActivityLogs();
    return {
      success: true,
      spreadsheetId: String(ss.getId()),
      spreadsheetName: String(ss.getName() || 'BAC Property Ledger'),
      zones: zonesMap,
      settings: settingsRes.settings,
      staff: staffRes.staff || [],
      activityLogs: logsRes.logs || []
    };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

function getZones() {
  try {
    var cached = getCachedJson_(CACHE_KEY_ZONES);
    if (cached && Array.isArray(cached.zones) && cached.zones.length > 0) {
      return { success: true, zones: cached.zones, fromCache: true };
    }

    var ss = getSpreadsheetOrNull();
    if (!ss) {
      return { success: false, error: 'No active spreadsheet', zones: ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'] };
    }
    var sheets = ss.getSheets();
    var zones = [];
    var sysLower = SYSTEM_SHEETS.map(function(s) { return s.toLowerCase(); });

    for (var i = 0; i < sheets.length; i++) {
      var name = String(sheets[i].getName());
      if (sysLower.indexOf(name.trim().toLowerCase()) === -1) {
        zones.push(name);
      }
    }

    if (zones.length === 0) {
      zones = ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'];
    }

    setCachedJson_(CACHE_KEY_ZONES, { zones: zones }, CACHE_TTL_SECONDS);
    return { success: true, zones: zones };
  } catch (e) {
    return { success: false, error: e.toString(), zones: ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'] };
  }
}

function getSettings() {
  try {
    var cached = getCachedJson_(CACHE_KEY_SETTINGS);
    if (cached && cached.settings) {
      return { success: true, settings: cached.settings, fromCache: true };
    }

    var ss = getSpreadsheetOrNull();
    var settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!ss) {
      return { success: true, settings: settings };
    }

    var sheet = findZoneSheet(ss, 'Settings');
    if (!sheet || sheet.getLastRow() < 2) {
      setCachedJson_(CACHE_KEY_SETTINGS, { settings: settings }, CACHE_TTL_SECONDS);
      return { success: true, settings: settings };
    }

    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      var key = String(data[i][0] || '').trim();
      var val = data[i][1];
      if (key && val !== undefined && val !== '') {
        var keyLower = key.toLowerCase();
        if (key === 'minimumValuation' || keyLower === 'minimum valuation') {
          var mv = parseCurrency(val);
          settings.minimumValuation = mv > 0 ? mv : DEFAULT_SETTINGS.minimumValuation;
        } else if (key === 'vrRateFactor' || keyLower.indexOf('vr multiplier') !== -1 || keyLower.indexOf('vr rate factor') !== -1) {
          var vrf = Number(val);
          settings.vrRateFactor = isFinite(vrf) && vrf > 0 ? vrf : DEFAULT_SETTINGS.vrRateFactor;
        } else if (key === 'crRateFactor' || keyLower.indexOf('cr multiplier') !== -1 || keyLower.indexOf('cr rate factor') !== -1) {
          var crf = Number(val);
          settings.crRateFactor = isFinite(crf) && crf > 0 ? crf : DEFAULT_SETTINGS.crRateFactor;
        } else if (key === 'residentialRate' || keyLower.indexOf('residential rate') !== -1) {
          var numVr = parseCurrency(val);
          settings.residentialRate = numVr > 0 ? numVr : DEFAULT_SETTINGS.residentialRate;
        } else if (key === 'commercialRate' || keyLower.indexOf('commercial rate') !== -1) {
          var numCr = parseCurrency(val);
          settings.commercialRate = numCr > 0 ? numCr : DEFAULT_SETTINGS.commercialRate;
        } else if (key === 'estatePlotRate' || keyLower.indexOf('estate') !== -1 || keyLower.indexOf('lease') !== -1) {
          var numEl = parseCurrency(val);
          settings.estatePlotRate = numEl > 0 ? numEl : DEFAULT_SETTINGS.estatePlotRate;
        } else if (key === 'currentGtrCounter' || (keyLower.indexOf('gtr') !== -1 && keyLower.indexOf('counter') !== -1)) {
          var gtrNum = Number(val);
          settings.currentGtrCounter = isFinite(gtrNum) ? gtrNum : DEFAULT_SETTINGS.currentGtrCounter;
        } else if (key === 'fiscalYear' || keyLower.indexOf('fiscal') !== -1) {
          settings.fiscalYear = String(val).trim();
        } else if (key === 'demandNoteDueDate' || keyLower.indexOf('due date') !== -1) {
          settings.demandNoteDueDate = String(val).trim();
        } else if (key === 'paymentPortalUrl' || keyLower.indexOf('payment portal') !== -1) {
          settings.paymentPortalUrl = String(val).trim() || DEFAULT_SETTINGS.paymentPortalUrl;
        } else if (key === 'councilPoBox' || keyLower.indexOf('po box') !== -1 || keyLower.indexOf('p.o. box') !== -1) {
          settings.councilPoBox = String(val).trim();
        } else if (key === 'councilPhone' || keyLower.indexOf('phone') !== -1) {
          settings.councilPhone = String(val).trim();
        } else if (key === 'councilEmail' || keyLower.indexOf('email') !== -1) {
          settings.councilEmail = String(val).trim();
        } else if (key === 'councilAddress' || keyLower.indexOf('address') !== -1) {
          settings.councilAddress = String(val).trim();
        } else if (key === 'bankAccounts' || key === 'mobileMoney') {
          try {
            settings[key] = typeof val === 'string' ? JSON.parse(val) : val;
          } catch (parseErr) {
            settings[key] = DEFAULT_SETTINGS[key];
          }
        } else {
          settings[key] = String(val);
        }
      }
    }

    if (settings.councilPhone === '+220 448 4801 / +220 448 4802') {
      settings.councilPhone = DEFAULT_SETTINGS.councilPhone;
    }
    if (settings.councilEmail === 'rates-revenue@bac.gov.gm' || settings.councilEmail === 'revenue@bac.gov.gm') {
      settings.councilEmail = DEFAULT_SETTINGS.councilEmail;
    }
    if (settings.councilAddress === 'Council Headquarters, Brikama Town, West Coast Region, The Gambia') {
      settings.councilAddress = DEFAULT_SETTINGS.councilAddress;
    }

    setCachedJson_(CACHE_KEY_SETTINGS, { settings: settings }, CACHE_TTL_SECONDS);
    return { success: true, settings: settings };
  } catch (e) {
    return { success: true, settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), note: 'Default settings loaded: ' + e.toString() };
  }
}

/**
 * Internal batch-write helper for Settings (assumes caller holds ScriptLock).
 */
function saveSettingsInternal_(ss, newSettings) {
  var sheet = findZoneSheet(ss, 'Settings');
  if (!sheet) {
    sheet = ss.insertSheet('Settings');
  }

  var rows = [['Setting Key', 'Value', 'Description']];
  var keys = Object.keys(newSettings);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = newSettings[k];
    var cellValue = (typeof v === 'object' && v !== null) ? JSON.stringify(v) : v;
    rows.push([k, cellValue, 'System Parameter']);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, 3).setValues(rows);
  sheet.getRange(1, 1, 1, 3)
    .setFontWeight('bold')
    .setBackground('#374151')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);

  setCachedJson_(CACHE_KEY_SETTINGS, { settings: newSettings }, CACHE_TTL_SECONDS);
}

function saveSettings(newSettings) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSpreadsheet();
    saveSettingsInternal_(ss, newSettings || DEFAULT_SETTINGS);
    return { success: true, message: 'Settings saved successfully' };
  } catch (e) {
    var msg = e.toString();
    if (msg.indexOf('Lock') !== -1 || msg.indexOf('lock') !== -1) {
      msg = 'Server busy updating configuration. Please retry in a moment.';
    }
    return { success: false, error: msg };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* =========================================================================
 * PARSING, FORMATTING & BATCHED ZONE LEDGER READS
 * ========================================================================= */

function parseCurrency(val) {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  if (!val) return 0;
  var cleaned = String(val).replace(/[^0-9.-]/g, '');
  var num = parseFloat(cleaned);
  return isFinite(num) ? num : 0;
}

function formatDate(d) {
  if (!d) return '';
  if (Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime())) {
    return formatBanjulDate_(d);
  }
  return String(d).trim();
}

/**
 * Reads and parses a zone sheet in a single batched getValues() call,
 * caching the parsed records (if <= 95KB) and zone summary metrics in CacheService.
 */
function getZoneParsedRecords_(ss, zoneName) {
  var sheet = findZoneSheet(ss, zoneName);
  if (!sheet) {
    throw new Error('Zone tab "' + zoneName + '" was not found in the spreadsheet.');
  }

  var actualZoneName = String(sheet.getName());
  var zKey = normalizeCacheZoneKey_(actualZoneName);
  var cacheKeyParsed = 'bac_zone_parsed_' + zKey;
  var cacheKeyMetrics = 'bac_zone_metrics_' + zKey;

  var cached = getCachedJson_(cacheKeyParsed);
  if (cached && Array.isArray(cached.records) && cached.metrics) {
    return {
      actualZoneName: actualZoneName,
      records: cached.records,
      metrics: cached.metrics,
      fromCache: true
    };
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    var emptyMetrics = {
      totalBilled: 0, totalCollected: 0, totalBalance: 0, complianceRate: 0,
      paidCount: 0, partialCount: 0, pendingCount: 0, totalProperties: 0
    };
    setCachedJson_(cacheKeyParsed, { records: [], metrics: emptyMetrics }, CACHE_TTL_SECONDS);
    setCachedJson_(cacheKeyMetrics, emptyMetrics, CACHE_TTL_SECONDS);
    return { actualZoneName: actualZoneName, records: [], metrics: emptyMetrics };
  }

  var colMap = detectSheetColumns(sheet);
  var numCols = Math.max(colMap.totalCols, 19);
  var values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

  var parsedRecords = [];
  var totalBilled = 0;
  var totalCollected = 0;
  var totalBalance = 0;
  var paidCount = 0;
  var partialCount = 0;
  var pendingCount = 0;
  var validPropertyCount = 0;

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var compoundId = String(row[colMap.compoundId] || '').trim();
    var particulars = String(row[colMap.particulars] || '').trim();
    var careOf = String(row[colMap.careOf] || '').trim();
    var tel = String(row[colMap.tel] || '').trim();
    var arrearsAmount = parseCurrency(row[colMap.arrearsAmount]);
    var amount2026 = parseCurrency(row[colMap.amount2026]);
    var totalAmount = parseCurrency(row[colMap.totalAmount]);
    if (totalAmount === 0 && (arrearsAmount > 0 || amount2026 > 0)) {
      totalAmount = arrearsAmount + amount2026;
    }
    var amountPaid = parseCurrency(row[colMap.amountPaid]);

    if (!compoundId && !particulars && !careOf && !tel && totalAmount === 0 && amountPaid === 0) {
      continue;
    }
    var partLower = particulars.toLowerCase();
    if (!compoundId && (partLower === 'total' || partLower.indexOf('grand total') === 0)) {
      continue;
    }

    validPropertyCount++;
    var vr = Number(row[colMap.vr]) || 0;
    var cr = Number(row[colMap.cr]) || 0;
    var elPlot = Number(row[colMap.elPlot]) || 0;
    var plusCode = String(row[colMap.plusCode] || '').trim();
    var invoiceDate = formatDate(row[colMap.invoiceDate]);
    var arrearsDuration = String(row[colMap.arrearsDuration] || '').trim();
    var paidDate = formatDate(row[colMap.paidDate]);
    var gtrNo = String(row[colMap.gtrNo] || '').trim();
    var receiptNo = colMap.receiptNo >= 0 ? String(row[colMap.receiptNo] || '').trim() : '';
    var notes = colMap.notes >= 0 ? String(row[colMap.notes] || '').trim() : '';

    var sheetBalance = colMap.balance >= 0 && row[colMap.balance] !== '' && row[colMap.balance] !== null
      ? parseCurrency(row[colMap.balance])
      : Math.max(0, totalAmount - amountPaid);
    var balance = Math.max(0, totalAmount > 0 ? (totalAmount - amountPaid) : sheetBalance);

    var status = String(row[colMap.status] || '').trim();
    if (!status || status === 'Pending') {
      if (amountPaid >= totalAmount && totalAmount > 0) {
        status = 'Paid';
      } else if (amountPaid > 0 && amountPaid < totalAmount) {
        status = 'Partial';
      } else {
        status = 'Pending';
      }
    }

    var stLower = status.toLowerCase();
    totalBilled += totalAmount;
    totalCollected += amountPaid;
    totalBalance += balance;
    if (stLower === 'paid') paidCount++;
    else if (stLower === 'partial') partialCount++;
    else pendingCount++;

    parsedRecords.push({
      rowNumber: i + 2,
      compoundId: compoundId,
      particulars: particulars,
      careOf: careOf,
      tel: tel,
      vr: isFinite(vr) ? vr : 0,
      cr: isFinite(cr) ? cr : 0,
      elPlot: isFinite(elPlot) ? elPlot : 0,
      plusCode: plusCode,
      invoiceDate: String(invoiceDate),
      arrearsDuration: arrearsDuration,
      arrearsAmount: arrearsAmount,
      amount2026: amount2026,
      totalAmount: totalAmount,
      gtrNo: gtrNo,
      amountPaid: amountPaid,
      paidDate: String(paidDate),
      receiptNo: receiptNo,
      balance: balance,
      status: status,
      notes: notes,
      zone: actualZoneName
    });
  }

  var complianceRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
  var metrics = {
    totalBilled: totalBilled,
    totalCollected: totalCollected,
    totalBalance: totalBalance,
    complianceRate: complianceRate,
    paidCount: paidCount,
    partialCount: partialCount,
    pendingCount: pendingCount,
    totalProperties: validPropertyCount
  };

  setCachedJson_(cacheKeyMetrics, metrics, CACHE_TTL_SECONDS);
  setCachedJson_(cacheKeyParsed, { records: parsedRecords, metrics: metrics }, CACHE_TTL_SECONDS);

  return {
    actualZoneName: actualZoneName,
    records: parsedRecords,
    metrics: metrics
  };
}

function getProperties(zoneName, search, statusFilter, page, pageSize) {
  try {
    var ss = getSpreadsheet();
    var zone = String(zoneName || getDefaultZone_()).trim();
    var zoneData = getZoneParsedRecords_(ss, zone);
    var parsed = zoneData.records || [];

    var searchLower = String(search || '').toLowerCase().trim();
    var filterStatus = String(statusFilter || 'ALL').toUpperCase();
    var filtered = [];

    for (var i = 0; i < parsed.length; i++) {
      var r = parsed[i];
      if (searchLower) {
        var matchSearch = (
          String(r.compoundId || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.particulars || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.careOf || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.tel || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.plusCode || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.gtrNo || '').toLowerCase().indexOf(searchLower) !== -1 ||
          String(r.notes || '').toLowerCase().indexOf(searchLower) !== -1
        );
        if (!matchSearch) continue;
      }

      var stLower = String(r.status || 'Pending').toLowerCase();
      if (filterStatus === 'PAID' && stLower !== 'paid') continue;
      if (filterStatus === 'PARTIAL' && stLower !== 'partial') continue;
      if (filterStatus === 'PENDING' && stLower !== 'pending') continue;
      if (filterStatus === 'ARREARS' && !(Number(r.arrearsAmount) > 0)) continue;

      filtered.push(r);
    }

    var totalRecords = filtered.length;
    var showAll = (pageSize === undefined || pageSize === null || pageSize === '' || String(pageSize).toUpperCase() === 'ALL');
    var p = parseInt(page, 10) || 1;
    var ps = showAll ? Math.max(totalRecords, 1) : (parseInt(pageSize, 10) || totalRecords || 1);
    var paginatedRecords = showAll ? filtered : filtered.slice((p - 1) * ps, (p - 1) * ps + ps);

    return {
      success: true,
      zone: zoneData.actualZoneName,
      records: paginatedRecords,
      totalCount: totalRecords,
      totalZoneCount: parsed.length,
      page: showAll ? 1 : p,
      pageSize: showAll ? totalRecords : ps,
      totalPages: showAll ? 1 : (Math.ceil(totalRecords / ps) || 1),
      metrics: zoneData.metrics
    };
  } catch (err) {
    return { success: false, error: err.toString() };
  }
}

function findTargetRowIndex(sheet, colMap, compoundId, rowNumber) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var values = sheet.getRange(2, 1, lastRow - 1, Math.max(colMap.totalCols, 18)).getValues();

  if (rowNumber && rowNumber >= 2 && rowNumber <= lastRow) {
    var rIdx = rowNumber - 2;
    var rowId = String(values[rIdx][colMap.compoundId] || '').trim();
    if (!compoundId || rowId === String(compoundId).trim()) {
      return rowNumber;
    }
  }

  if (compoundId) {
    var targetId = String(compoundId).trim();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][colMap.compoundId] || '').trim() === targetId) {
        return i + 2;
      }
    }
  }
  return -1;
}

/* =========================================================================
 * CONCURRENCY-SAFE PAYMENT RECORDING (LOCKSERVICE + BATCH SETVALUES)
 * ========================================================================= */

function recordPayment(data) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var zone = String(data.zone || getDefaultZone_()).trim();
    var compoundId = String(data.compoundId || '').trim();
    var rowNumber = data.rowNumber ? parseInt(data.rowNumber, 10) : 0;
    var paymentAmount = parseCurrency(data.amountPaidNow);
    var paymentMethod = String(data.paymentMethod || 'Cash');
    var collectorName = String(data.collectorName || 'BAC Revenue Officer');
    var notes = String(data.notes || '');

    if (!compoundId && !rowNumber) {
      throw new Error('Compound ID or row number is required to record payment.');
    }
    if (!isFinite(paymentAmount) || paymentAmount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    var ss = getSpreadsheet();
    var sheet = findZoneSheet(ss, zone);
    if (!sheet) {
      throw new Error('Zone sheet "' + zone + '" not found.');
    }

    var colMap = detectSheetColumns(sheet);
    var targetRowIndex = findTargetRowIndex(sheet, colMap, compoundId, rowNumber);
    if (targetRowIndex === -1) {
      throw new Error('Property record ' + (compoundId || ('Row ' + rowNumber)) + ' not found in ' + zone + ' ledger.');
    }

    var numCols = Math.max(colMap.totalCols, 19);
    var rowRange = sheet.getRange(targetRowIndex, 1, 1, numCols);
    var rowValues = rowRange.getValues()[0];

    var resolvedCompoundId = String(rowValues[colMap.compoundId] || compoundId || ('ROW-' + targetRowIndex)).trim();
    var currentPaid = parseCurrency(rowValues[colMap.amountPaid]);
    var arrearsAmount = parseCurrency(rowValues[colMap.arrearsAmount]);
    var amount2026 = parseCurrency(rowValues[colMap.amount2026]);
    var totalAmount = parseCurrency(rowValues[colMap.totalAmount]);
    if (totalAmount === 0) totalAmount = arrearsAmount + amount2026;

    var newAmountPaid = currentPaid + paymentAmount;
    var newBalance = Math.max(0, totalAmount - newAmountPaid);

    var newStatus = 'Pending';
    if (newAmountPaid >= totalAmount && totalAmount > 0) {
      newStatus = 'Paid';
    } else if (newAmountPaid > 0) {
      newStatus = 'Partial';
    }

    // Read fresh GTR counter from Settings sheet (bypass cache inside lock for strict sequential integrity)
    invalidateCacheKeys_([CACHE_KEY_SETTINGS]);
    var settingsRes = getSettings();
    var settings = settingsRes.settings || JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    var currentCounter = Number(settings.currentGtrCounter) || 53265;
    var nextCounter = currentCounter + 1;
    var gtrNo = data.gtrNo ? String(data.gtrNo) : ((settings.gtrSequencePrefix || '0000') + String(nextCounter));

    settings.currentGtrCounter = nextCounter;
    saveSettingsInternal_(ss, settings);

    var now = new Date();
    var todayStr = formatBanjulDate_(now);
    var timestampStr = formatBanjulTimestamp_(now);
    var txUuid = generateUuid_();
    var receiptRef = 'BAC-' + zone.replace(/[^A-Za-z]/g, '').substring(0, 2).toUpperCase() + '-' + nextCounter;

    // Update target row values in memory and write in a single batched setValues() call
    rowValues[colMap.amountPaid] = newAmountPaid;
    rowValues[colMap.paidDate] = todayStr;
    rowValues[colMap.gtrNo] = gtrNo;
    if (colMap.balance >= 0) {
      rowValues[colMap.balance] = newBalance;
    }
    if (colMap.receiptNo >= 0) {
      rowValues[colMap.receiptNo] = receiptRef;
    }
    rowValues[colMap.status] = newStatus;
    if (notes && colMap.notes >= 0) {
      rowValues[colMap.notes] = notes;
    }

    rowRange.setValues([rowValues]);
    sheet.getRange(targetRowIndex, colMap.amountPaid + 1).setNumberFormat('"GMD"#,##0');
    if (colMap.balance >= 0) {
      sheet.getRange(targetRowIndex, colMap.balance + 1).setNumberFormat('"GMD"#,##0');
    }

    var actualZoneName = String(sheet.getName());
    logPaymentTransaction(ss, {
      timestamp: timestampStr,
      zone: actualZoneName,
      compoundId: resolvedCompoundId,
      owner: String(rowValues[colMap.particulars] || ''),
      amountPaid: paymentAmount,
      totalAmount: totalAmount,
      balanceRemaining: newBalance,
      gtrNo: gtrNo,
      receiptRef: receiptRef,
      paymentMethod: paymentMethod,
      collectorName: collectorName,
      status: newStatus,
      notes: notes,
      transactionUuid: txUuid
    });

    logActivityEvent_(ss, {
      id: txUuid,
      timestamp: timestampStr,
      actionType: 'PAYMENT_RECORDED',
      zone: actualZoneName,
      compoundId: resolvedCompoundId,
      ownerName: String(rowValues[colMap.particulars] || ''),
      staffId: String(data.actorStaffId || ''),
      staffName: String(data.actorName || collectorName),
      amount: paymentAmount,
      summary: 'Recorded payment of GMD ' + paymentAmount.toLocaleString() + ' via ' + paymentMethod + ' (GTR #' + gtrNo + ' · Ref ' + txUuid.substring(0, 8) + ') · Remaining Balance: GMD ' + newBalance.toLocaleString()
    });

    invalidateZoneCaches_(actualZoneName);

    return {
      success: true,
      message: 'Payment of GMD ' + paymentAmount.toLocaleString() + ' recorded successfully.',
      rowNumber: targetRowIndex,
      transactionUuid: txUuid,
      gtrNo: gtrNo,
      receiptRef: receiptRef,
      paidDate: todayStr,
      timestamp: timestampStr,
      newAmountPaid: newAmountPaid,
      newBalance: newBalance,
      status: newStatus,
      compoundId: String(rowValues[colMap.compoundId] || '').trim(),
      owner: String(rowValues[colMap.particulars] || ''),
      particulars: String(rowValues[colMap.particulars] || ''),
      careOf: String(rowValues[colMap.careOf] || ''),
      tel: String(rowValues[colMap.tel] || ''),
      zone: actualZoneName
    };
  } catch (err) {
    var msg = err.toString();
    if (msg.indexOf('Lock') !== -1 || msg.indexOf('lock') !== -1 || msg.indexOf('timed out') !== -1) {
      msg = 'Another collector is currently saving a payment. Lock timed out after 10s — please click Confirm again.';
    }
    return { success: false, error: msg };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* =========================================================================
 * PAYMENT LOGS & ACTIVITY LOGS (STANDARDIZED TIMESTAMPS & UUIDS)
 * ========================================================================= */

function logPaymentTransaction(ss, entry) {
  try {
    var logSheet = findZoneSheet(ss, 'PaymentLogs');
    if (!logSheet) {
      logSheet = ss.insertSheet('PaymentLogs');
      var headers = [
        'Timestamp', 'Zone', 'Compound ID', 'Owner Name', 'Amount Paid (GMD)',
        'Total Due (GMD)', 'Remaining Balance (GMD)', 'GTR NO', 'Receipt Ref',
        'Payment Method', 'Collector', 'Status', 'Notes', 'Transaction UUID'
      ];
      logSheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      logSheet.getRange(1, 1, 1, headers.length)
        .setFontWeight('bold')
        .setBackground('#374151')
        .setFontColor('#ffffff');
      logSheet.setFrozenRows(1);
    }

    logSheet.appendRow([
      entry.timestamp || formatBanjulTimestamp_(new Date()),
      entry.zone || '',
      entry.compoundId || '',
      entry.owner || '',
      entry.amountPaid || 0,
      entry.totalAmount || 0,
      entry.balanceRemaining || 0,
      entry.gtrNo || '',
      entry.receiptRef || '',
      entry.paymentMethod || '',
      entry.collectorName || '',
      entry.status || '',
      entry.notes || '',
      entry.transactionUuid || generateUuid_()
    ]);
  } catch (e) {
    Logger.log('Error logging payment: ' + e.toString());
  }
}

function ensureActivityLogsSheet_(ss) {
  var sheet = findZoneSheet(ss, 'ActivityLogs');
  var headers = ['Log ID', 'Timestamp', 'Action Type', 'Collection Zone', 'Compound ID', 'Owner Name', 'Staff ID', 'Staff Member', 'Amount (GMD)', 'Summary'];
  if (!sheet) {
    sheet = ss.insertSheet('ActivityLogs');
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#374151')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function logActivityEvent_(ss, entry) {
  try {
    var logSheet = ensureActivityLogsSheet_(ss);
    var id = entry.id || generateUuid_();
    var ts = entry.timestamp || formatBanjulTimestamp_(new Date());
    logSheet.appendRow([
      id,
      ts,
      String(entry.actionType || 'PROPERTY_UPDATED'),
      String(entry.zone || ''),
      String(entry.compoundId || ''),
      String(entry.ownerName || ''),
      String(entry.staffId || 'SYSTEM'),
      String(entry.staffName || 'System Officer'),
      Number(entry.amount) > 0 ? Number(entry.amount) : '',
      String(entry.summary || '')
    ]);
    invalidateCacheKeys_([CACHE_KEY_ACTIVITY]);
  } catch (e) {
    Logger.log('Error logging activity event: ' + e.toString());
  }
}

function getActivityLogs() {
  try {
    var cached = getCachedJson_(CACHE_KEY_ACTIVITY);
    if (cached && Array.isArray(cached.logs)) {
      return { success: true, logs: cached.logs, fromCache: true };
    }

    var ss = getSpreadsheetOrNull();
    if (!ss) return { success: true, logs: [] };
    var sheet = findZoneSheet(ss, 'ActivityLogs');
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: true, logs: [] };
    }
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.max(10, sheet.getLastColumn())).getValues();
    var logs = [];
    for (var i = 0; i < values.length; i++) {
      var r = values[i];
      var tsRaw = r[1];
      var tsStr = '';
      if (Object.prototype.toString.call(tsRaw) === '[object Date]' && !isNaN(tsRaw.getTime())) {
        tsStr = formatBanjulTimestamp_(tsRaw);
      } else {
        tsStr = String(tsRaw || '').trim();
      }
      var actionType = String(r[2] || '').trim();
      var compoundId = String(r[4] || '').trim();
      if (!tsStr && !actionType && !compoundId) continue;
      logs.push({
        id: String(r[0] || ('ACT-SHEET-' + (i + 2))),
        timestamp: tsStr,
        actionType: actionType || 'PROPERTY_UPDATED',
        zone: String(r[3] || '').trim(),
        compoundId: compoundId,
        ownerName: String(r[5] || '').trim(),
        staffId: String(r[6] || '').trim(),
        staffName: String(r[7] || '').trim(),
        amount: parseCurrency(r[8]),
        summary: String(r[9] || '').trim()
      });
    }
    logs.sort(function(a, b) {
      var ta = new Date(String(a.timestamp).replace(' ', 'T') + (String(a.timestamp).indexOf('T') === -1 && String(a.timestamp).indexOf('Z') === -1 ? 'Z' : '')).getTime() || 0;
      var tb = new Date(String(b.timestamp).replace(' ', 'T') + (String(b.timestamp).indexOf('T') === -1 && String(b.timestamp).indexOf('Z') === -1 ? 'Z' : '')).getTime() || 0;
      return tb - ta;
    });
    var resultLogs = logs.slice(0, 500);
    setCachedJson_(CACHE_KEY_ACTIVITY, { logs: resultLogs }, CACHE_TTL_SECONDS);
    return { success: true, logs: resultLogs };
  } catch (e) {
    return { success: false, error: e.toString(), logs: [] };
  }
}

/* =========================================================================
 * CREATE & UPDATE COMPOUND PROPERTIES (LOCKSERVICE + BATCH WRITES)
 * ========================================================================= */

function createProperty(zoneName, data) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSpreadsheet();
    var sheet = findZoneSheet(ss, zoneName);
    if (!sheet) {
      throw new Error('Zone ' + zoneName + ' does not exist.');
    }

    var colMap = detectSheetColumns(sheet);
    if (sheet.getLastRow() === 0) {
      var defaultHeaders = [
        'Compound ID', 'Particulars', 'Care Of', 'Tel NO', 'VR', 'CR', 'E/L Plot',
        'Google Plus Code', 'Invoice Date', 'Arrears Duration', 'Arrears Amount',
        '2026', 'Total Amount ', 'Amount Paid', 'Paid Date ', 'GTR NO', 'Balance', 'Status ', 'Notes'
      ];
      sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
      sheet.getRange(1, 1, 1, defaultHeaders.length)
        .setFontWeight('bold')
        .setBackground('#374151')
        .setFontColor('#ffffff')
        .setHorizontalAlignment('center');
      sheet.setFrozenRows(1);
    }

    var defaultPrefix = String(zoneName || '').replace(/[^A-Za-z]/g, '').substring(0, 2).toUpperCase() || 'BC';
    var zLower = String(zoneName).trim().toLowerCase();
    if (zLower === 'jabang') defaultPrefix = 'JB';
    if (zLower === 'brusubi') defaultPrefix = 'BR';
    if (zLower === 'kerr serign') defaultPrefix = 'KS';
    if (zLower === 'bijilo') defaultPrefix = 'BJ';
    if (zLower === 'sukuta') defaultPrefix = 'SK';

    var computedPrefix = defaultPrefix;
    var lastNum = 0;
    var maxNum = 0;
    var padWidth = 4;
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var idVals = sheet.getRange(2, colMap.compoundId + 1, lastRow - 1, 1).getValues();
      for (var idx = idVals.length - 1; idx >= 0; idx--) {
        var rawId = String(idVals[idx][0] || '').trim();
        var idMatch = rawId.match(/^([A-Za-z]+?)(\d+)$/);
        if (idMatch) {
          var nVal = parseInt(idMatch[2], 10);
          if (lastNum === 0) {
            computedPrefix = idMatch[1].toUpperCase();
            lastNum = nVal;
            padWidth = Math.max(4, idMatch[2].length);
          }
          if (nVal > maxNum) maxNum = nVal;
        }
      }
    }
    var autoNextId = computedPrefix + padLeft(Math.max(lastNum, maxNum) + 1, padWidth, '0');
    var nextId = (data.compoundId !== undefined && String(data.compoundId).trim() !== '')
      ? String(data.compoundId).trim()
      : autoNextId;
    var vr = parseInt(data.vr, 10) || 0;
    var cr = parseInt(data.cr, 10) || 0;
    var el = parseInt(data.elPlot, 10) || 0;
    var hasAnyCat = vr > 0 || cr > 0 || el > 0;

    var settings = getSettings().settings;
    var rate2026 = 0;
    if (cr > 0) rate2026 += cr * settings.commercialRate;
    if (vr > 0) rate2026 += vr * settings.residentialRate;
    if (el > 0) rate2026 += el * settings.estatePlotRate;
    if (rate2026 === 0 && data.amount2026 === undefined) rate2026 = settings.residentialRate;
    if (data.amount2026 !== undefined && data.amount2026 !== '') rate2026 = parseCurrency(data.amount2026);

    var arrearsAmount = parseCurrency(data.arrearsAmount);
    var totalAmount = arrearsAmount + rate2026;
    var amountPaid = parseCurrency(data.amountPaid);
    var balance = Math.max(0, totalAmount - amountPaid);
    var status = data.status || (amountPaid >= totalAmount && totalAmount > 0 ? 'Paid' : (amountPaid > 0 ? 'Partial' : 'Pending'));
    var invoiceDate = data.invoiceDate || formatBanjulDate_(new Date());

    var numCols = Math.max(colMap.totalCols, 19);
    var rowArray = [];
    for (var c = 0; c < numCols; c++) rowArray.push('');

    rowArray[colMap.compoundId] = nextId;
    rowArray[colMap.particulars] = data.particulars || '';
    rowArray[colMap.careOf] = data.careOf || '';
    rowArray[colMap.tel] = data.tel || '';
    rowArray[colMap.vr] = vr > 0 ? vr : (hasAnyCat ? '-' : '');
    rowArray[colMap.cr] = cr > 0 ? cr : (hasAnyCat ? '-' : '');
    rowArray[colMap.elPlot] = el > 0 ? el : (hasAnyCat ? '-' : '');
    rowArray[colMap.plusCode] = data.plusCode || '';
    rowArray[colMap.invoiceDate] = invoiceDate;
    rowArray[colMap.arrearsDuration] = data.arrearsDuration || '';
    rowArray[colMap.arrearsAmount] = arrearsAmount > 0 ? arrearsAmount : '';
    rowArray[colMap.amount2026] = rate2026;
    rowArray[colMap.totalAmount] = totalAmount;
    rowArray[colMap.amountPaid] = amountPaid > 0 ? amountPaid : '';
    rowArray[colMap.paidDate] = data.paidDate || '';
    rowArray[colMap.gtrNo] = data.gtrNo || '';
    if (colMap.balance >= 0) rowArray[colMap.balance] = balance > 0 ? balance : '';
    if (colMap.receiptNo >= 0) rowArray[colMap.receiptNo] = data.receiptNo || '';
    rowArray[colMap.status] = status;
    if (colMap.notes >= 0) rowArray[colMap.notes] = data.notes || '';

    var insertedRow = sheet.getLastRow() + 1;
    sheet.getRange(insertedRow, 1, 1, numCols).setValues([rowArray]);

    var actualZoneName = String(sheet.getName());
    logActivityEvent_(ss, {
      id: generateUuid_(),
      timestamp: formatBanjulTimestamp_(new Date()),
      actionType: 'PROPERTY_CREATED',
      zone: actualZoneName,
      compoundId: nextId,
      ownerName: String(data.particulars || ''),
      staffId: String(data.actorStaffId || ''),
      staffName: String(data.actorName || 'Officer'),
      amount: totalAmount,
      summary: 'Added new compound (' + (vr > 0 ? ('VR:' + vr) : cr > 0 ? ('CR:' + cr) : el > 0 ? ('E/L:' + el) : 'Unclassified') + ' · Annual Rate: GMD ' + rate2026.toLocaleString() + ')'
    });

    invalidateZoneCaches_(actualZoneName);

    return {
      success: true,
      rowNumber: insertedRow,
      compoundId: nextId,
      message: 'Compound ' + (nextId || data.particulars) + ' registered successfully.'
    };
  } catch (err) {
    var msg = err.toString();
    if (msg.indexOf('Lock') !== -1 || msg.indexOf('lock') !== -1) {
      msg = 'Server busy registering another record. Please retry in a moment.';
    }
    return { success: false, error: msg };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function updateProperty(zoneName, data) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSpreadsheet();
    var sheet = findZoneSheet(ss, zoneName);
    if (!sheet) {
      throw new Error('Zone ' + zoneName + ' does not exist.');
    }

    var colMap = detectSheetColumns(sheet);
    var targetRowIndex = findTargetRowIndex(sheet, colMap, data.compoundId, data.rowNumber);
    if (targetRowIndex === -1) {
      throw new Error('Record not found in ' + zoneName + ' ledger.');
    }

    var vr = parseInt(data.vr, 10) || 0;
    var cr = parseInt(data.cr, 10) || 0;
    var el = parseInt(data.elPlot, 10) || 0;
    var hasAnyCat = vr > 0 || cr > 0 || el > 0;
    var arrearsAmount = parseCurrency(data.arrearsAmount);
    var amount2026 = parseCurrency(data.amount2026);
    var totalAmount = arrearsAmount + amount2026;
    var amountPaid = parseCurrency(data.amountPaid);
    var balance = Math.max(0, totalAmount - amountPaid);
    var status = data.status || (amountPaid >= totalAmount && totalAmount > 0 ? 'Paid' : (amountPaid > 0 ? 'Partial' : 'Pending'));

    var numCols = Math.max(colMap.totalCols, 19);
    var rowRange = sheet.getRange(targetRowIndex, 1, 1, numCols);
    var rowValues = rowRange.getValues()[0];

    var existingCompoundId = String(rowValues[colMap.compoundId] || '').trim();
    if (!existingCompoundId && data.compoundId) {
      rowValues[colMap.compoundId] = String(data.compoundId).trim();
    }
    rowValues[colMap.particulars] = data.particulars || '';
    rowValues[colMap.careOf] = data.careOf || '';
    rowValues[colMap.tel] = data.tel || '';
    rowValues[colMap.vr] = vr > 0 ? vr : (hasAnyCat ? '-' : '');
    rowValues[colMap.cr] = cr > 0 ? cr : (hasAnyCat ? '-' : '');
    rowValues[colMap.elPlot] = el > 0 ? el : (hasAnyCat ? '-' : '');
    rowValues[colMap.plusCode] = data.plusCode || '';
    if (data.invoiceDate !== undefined) {
      rowValues[colMap.invoiceDate] = data.invoiceDate || '';
    }
    rowValues[colMap.arrearsDuration] = data.arrearsDuration || '';
    rowValues[colMap.arrearsAmount] = arrearsAmount > 0 ? arrearsAmount : '';
    rowValues[colMap.amount2026] = amount2026;
    rowValues[colMap.totalAmount] = totalAmount;
    rowValues[colMap.amountPaid] = amountPaid > 0 ? amountPaid : '';
    if (data.paidDate !== undefined) {
      rowValues[colMap.paidDate] = data.paidDate || '';
    }
    if (data.gtrNo !== undefined) {
      rowValues[colMap.gtrNo] = data.gtrNo || '';
    }
    if (colMap.balance >= 0) {
      rowValues[colMap.balance] = balance > 0 ? balance : '';
    }
    rowValues[colMap.status] = status;
    if (colMap.notes >= 0 && data.notes !== undefined) {
      rowValues[colMap.notes] = data.notes || '';
    }

    rowRange.setValues([rowValues]);

    var actualZoneName = String(sheet.getName());
    logActivityEvent_(ss, {
      id: generateUuid_(),
      timestamp: formatBanjulTimestamp_(new Date()),
      actionType: 'PROPERTY_UPDATED',
      zone: actualZoneName,
      compoundId: String(existingCompoundId || data.compoundId || ('Row #' + targetRowIndex)),
      ownerName: String(data.particulars || ''),
      staffId: String(data.actorStaffId || ''),
      staffName: String(data.actorName || 'Officer'),
      amount: totalAmount,
      summary: 'Updated property details (' + (vr > 0 ? ('VR:' + vr) : cr > 0 ? ('CR:' + cr) : el > 0 ? ('E/L:' + el) : 'Unclassified') + ' · Total: GMD ' + totalAmount.toLocaleString() + ', Paid: GMD ' + amountPaid.toLocaleString() + ')'
    });

    invalidateZoneCaches_(actualZoneName);

    return { success: true, rowNumber: targetRowIndex, message: 'Compound updated in Google Sheet.' };
  } catch (err) {
    var msg = err.toString();
    if (msg.indexOf('Lock') !== -1 || msg.indexOf('lock') !== -1) {
      msg = 'Server busy updating another record. Please retry in a moment.';
    }
    return { success: false, error: msg };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* =========================================================================
 * QR VERIFICATION (UrlFetchApp) & DRIVE PDF ARCHIVING (DriveApp)
 * ========================================================================= */

function fetchQrDataUri_(qrPayload) {
  try {
    var endpoint = getQrEndpoint_();
    if (!endpoint) return '';
    var url = endpoint + (endpoint.indexOf('?') === -1 ? '?' : '&') +
      'size=140x140&margin=4&data=' + encodeURIComponent(String(qrPayload || ''));
    var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (resp && resp.getResponseCode() === 200) {
      var blob = resp.getBlob();
      var b64 = Utilities.base64Encode(blob.getBytes());
      var mime = blob.getContentType() || 'image/png';
      return 'data:' + mime + ';base64,' + b64;
    }
  } catch (e) {
    Logger.log('QR UrlFetchApp fallback triggered: ' + e.toString());
  }
  return '';
}

function getQrCodeDataUrl(qrPayload) {
  var dataUri = fetchQrDataUri_(qrPayload);
  return {
    success: Boolean(dataUri),
    dataUrl: dataUri,
    payload: String(qrPayload || '')
  };
}

function getOrCreateSubfolder_(parentFolder, name) {
  var cleanName = String(name || '').trim() || 'General';
  var iter = parentFolder.getFoldersByName(cleanName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(cleanName);
}

function getOrCreateArchiveRootFolder_() {
  var configuredId = getConfigProperty_(PROP_KEYS.ARCHIVE_FOLDER_ID, '');
  if (configuredId) {
    try {
      var folder = DriveApp.getFolderById(configuredId);
      if (folder) return folder;
    } catch (err) {
      Logger.log('Configured archive folder ID inaccessible, recreating: ' + err.toString());
    }
  }

  var folderName = getConfigProperty_(PROP_KEYS.ARCHIVE_FOLDER_NAME, 'BAC Property Rates Archive');
  var existing = DriveApp.getFoldersByName(folderName);
  var rootFolder = existing.hasNext() ? existing.next() : DriveApp.createFolder(folderName);
  setConfigProperty_(PROP_KEYS.ARCHIVE_FOLDER_ID, rootFolder.getId());
  return rootFolder;
}

function escapePdfHtml_(str) {
  return String(str === null || str === undefined ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function numberToWordsGmdServer_(amount) {
  var num = Math.floor(Number(amount) || 0);
  if (num === 0) return 'Zero Gambian Dalasi Only';
  var ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function group(n) {
    var s = '';
    if (n >= 100) { s += ones[Math.floor(n / 100)] + ' Hundred '; n %= 100; }
    if (n >= 20) { s += tens[Math.floor(n / 10)] + (n % 10 > 0 ? '-' + ones[n % 10] : '') + ' '; }
    else if (n > 0) { s += ones[n] + ' '; }
    return s;
  }
  var res = '';
  if (num >= 1000000) res += group(Math.floor(num / 1000000)) + 'Million ';
  var th = Math.floor((num % 1000000) / 1000);
  if (th > 0) res += group(th) + 'Thousand ';
  var rem = num % 1000;
  if (rem > 0) res += group(rem);
  return res.trim() + ' Gambian Dalasi Only (GMD)';
}

/**
 * Explicit helper to prompt & verify Google Sheets, Google Drive (https://www.googleapis.com/auth/drive),
 * and UrlFetchApp External Requests (https://www.googleapis.com/auth/script.external_request)
 * in the Apps Script Editor before deploying as a Web App.
 */
function authorizeAllServices() {
  var ssName = '';
  try {
    var ss = getSpreadsheetOrNull();
    if (ss) ssName = ss.getName();
  } catch (eSs) {
    Logger.log('Spreadsheet auth check: ' + eSs.toString());
  }

  DriveApp.getRootFolder().getName();
  var rootFolder = getOrCreateArchiveRootFolder_();

  var externalOk = false;
  var externalStatus = 0;
  try {
    var probeResp = UrlFetchApp.fetch('https://www.gstatic.com/generate_204', { muteHttpExceptions: true });
    externalStatus = probeResp.getResponseCode();
    externalOk = externalStatus >= 200 && externalStatus < 400;
  } catch (eFetch) {
    var errMsg = eFetch.toString();
    Logger.log('UrlFetchApp blocked (' + errMsg + '). If your Apps Script project still has a custom appsscript.json with "oauthScopes", remove "oauthScopes" or include "https://www.googleapis.com/auth/script.external_request":\n' + getProjectManifestJson());
    throw new Error(
      'UrlFetchApp authorization failed (' + errMsg + '). ' +
      'FIX IN APPS SCRIPT: Click Project Settings (gear icon) -> check "Show appsscript.json manifest file in editor" -> open appsscript.json and either REMOVE the "oauthScopes" array (recommended so Apps Script auto-detects from Code.gs) OR add "https://www.googleapis.com/auth/script.external_request" inside "oauthScopes", save, and run authorizeAllServices again.'
    );
  }

  Logger.log('authorizeAllServices OK -> Spreadsheet: ' + ssName + ' | Drive Folder: ' + rootFolder.getName() + ' | External Request HTTP ' + externalStatus);
  return {
    success: true,
    spreadsheetName: ssName,
    folderId: rootFolder.getId(),
    folderName: rootFolder.getName(),
    externalRequestAuthorized: externalOk,
    externalProbeStatus: externalStatus,
    message: 'All required services (Google Sheets, Google Drive, and External Request / Gemini API) are authorized! Now click Deploy -> Manage deployments -> Edit -> New version.'
  };
}

function authorizeDriveAccess() {
  return authorizeAllServices();
}

function formatGmdPdf_(val) {
  return 'GMD ' + Math.round(Number(val) || 0).toLocaleString();
}

function getPropertyValuationServer_(record, settings) {
  var minVal = Number(settings && settings.minimumValuation) || 500000;
  var vrFactor = Number(settings && settings.vrRateFactor) || 0.004;
  var crFactor = Number(settings && settings.crRateFactor) || 0.01;
  var elRate = Number(settings && settings.estatePlotRate) || 400;

  var vrUnits = Number(record.vr) || 0;
  var crUnits = Number(record.cr) || 0;
  var elUnits = Number(record.elPlot) || 0;

  if (crUnits > 0) {
    var crUnitCharge = Math.round(minVal * crFactor);
    var crTotal = crUnitCharge * crUnits;
    var crFactorStr = crFactor.toFixed(3);
    return {
      categoryName: 'Commercial (CR) \u00b7 ' + crUnits + (crUnits === 1 ? ' Unit' : ' Units'),
      hasMinimumValuation: true,
      minimumValuationDisplay: formatGmdPdf_(minVal),
      rateChargedDisplay: crFactorStr,
      formulaDisplay: crUnits > 1
        ? (formatGmdPdf_(minVal) + ' \u00d7 ' + crFactorStr + ' \u00d7 ' + crUnits + ' = ' + formatGmdPdf_(crTotal))
        : (formatGmdPdf_(minVal) + ' \u00d7 ' + crFactorStr + ' = ' + formatGmdPdf_(crTotal))
    };
  }

  if (vrUnits > 0) {
    var vrUnitCharge = Math.round(minVal * vrFactor);
    var vrTotal = vrUnitCharge * vrUnits;
    var vrFactorStr = vrFactor.toFixed(3);
    return {
      categoryName: 'Residential (VR) \u00b7 ' + vrUnits + (vrUnits === 1 ? ' Unit' : ' Units'),
      hasMinimumValuation: true,
      minimumValuationDisplay: formatGmdPdf_(minVal),
      rateChargedDisplay: vrFactorStr,
      formulaDisplay: vrUnits > 1
        ? (formatGmdPdf_(minVal) + ' \u00d7 ' + vrFactorStr + ' \u00d7 ' + vrUnits + ' = ' + formatGmdPdf_(vrTotal))
        : (formatGmdPdf_(minVal) + ' \u00d7 ' + vrFactorStr + ' = ' + formatGmdPdf_(vrTotal))
    };
  }

  if (elUnits > 0) {
    var elTotal = elRate * elUnits;
    return {
      categoryName: 'Estate / Leasehold Plot (E/L) \u00b7 ' + elUnits + (elUnits === 1 ? ' Plot' : ' Plots'),
      hasMinimumValuation: false,
      minimumValuationDisplay: 'Not Applicable (Fixed Plot Tariff)',
      rateChargedDisplay: 'Flat Fee (No Percentage)',
      formulaDisplay: elUnits > 1
        ? (formatGmdPdf_(elRate) + ' \u00d7 ' + elUnits + ' plots = ' + formatGmdPdf_(elTotal))
        : (formatGmdPdf_(elTotal) + ' (Fixed Plot Tariff)')
    };
  }

  return {
    categoryName: 'Standard Property Assessment',
    hasMinimumValuation: false,
    minimumValuationDisplay: 'Not Specified',
    rateChargedDisplay: 'Standard Tariff',
    formulaDisplay: formatGmdPdf_(Number(record.amount2026) || 0)
  };
}

/**
 * Builds the Phase 2 online payment URL for a BAC Invoice / Demand Note.
 */
function buildInvoicePaymentUrlServer_(settings, invoiceRef, compoundId, zone, amount, fiscalYr) {
  var baseUrl = String((settings && settings.paymentPortalUrl) || DEFAULT_SETTINGS.paymentPortalUrl || 'https://pay.bac.gm').trim();
  baseUrl = baseUrl.replace(/\/+$/, '') || 'https://pay.bac.gm';
  var safeId = encodeURIComponent(compoundId || 'UNASSIGNED');
  var shortUrl = baseUrl + '/' + safeId;
  var query = 'ref=' + encodeURIComponent(invoiceRef || '') +
    '&zone=' + encodeURIComponent(zone || '') +
    '&amount=' + Math.round(Number(amount) || 0) +
    '&year=' + encodeURIComponent(fiscalYr || '2026');
  return {
    fullUrl: shortUrl + '?' + query,
    shortUrl: shortUrl
  };
}

function buildReceiptVerificationUrlServer_(gtrNumber, compoundId, zone, amountPaid, paidDate) {
  var seed = String(gtrNumber || '') + '|' + String(compoundId || '') + '|' + String(zone || '') + '|' + Math.round(Number(amountPaid) || 0) + '|' + String(paidDate || '');
  var hash = 0x811c9dc5;
  for (var i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul ? Math.imul(hash, 0x01000193) : (((hash * 0x01000193) | 0));
  }
  var hex = (hash >>> 0).toString(16).toUpperCase();
  while (hex.length < 8) hex = '0' + hex;
  var token = 'BAC-' + hex;
  var safeGtr = encodeURIComponent(gtrNumber || '000053265');
  var shortUrl = 'https://verify.bac.gm/receipt/' + safeGtr;
  var query = 'compound=' + encodeURIComponent(compoundId || 'UNASSIGNED') +
    '&zone=' + encodeURIComponent(zone || '') +
    '&amount=' + Math.round(Number(amountPaid) || 0) +
    '&date=' + encodeURIComponent(paidDate || '') +
    '&token=' + encodeURIComponent(token);
  return {
    fullUrl: shortUrl + '?' + query,
    shortUrl: shortUrl,
    displayShort: 'verify.bac.gm/receipt/' + safeGtr,
    token: token
  };
}

/**
 * Shared builder for official BAC Demand Note & GTR Receipt PDF blobs (no DriveApp dependency).
 */
function buildDocumentPdfContext_(request) {
  var req = request || {};
  var docType = String(req.docType || 'receipt').toLowerCase() === 'demand_note' ? 'demand_note' : 'receipt';
  var zone = String(req.zone || getDefaultZone_()).trim();
  var compoundId = String(req.compoundId || '').trim();
  var rowNumber = req.rowNumber ? parseInt(req.rowNumber, 10) : 0;

  var ss = getSpreadsheet();
  var settings = getSettings().settings || DEFAULT_SETTINGS;
  var zoneData = getZoneParsedRecords_(ss, zone);
  var records = zoneData.records || [];

  var record = null;
  for (var i = 0; i < records.length; i++) {
    if (rowNumber && records[i].rowNumber === rowNumber) { record = records[i]; break; }
    if (compoundId && records[i].compoundId === compoundId) { record = records[i]; break; }
  }
  if (!record) {
    record = {
      compoundId: compoundId || ('ROW-' + (rowNumber || '1')),
      particulars: String(req.particulars || 'The Property Owner'),
      careOf: String(req.careOf || 'N/A'),
      tel: String(req.tel || '\u2014'),
      vr: Number(req.vr) || 0,
      cr: Number(req.cr) || 0,
      elPlot: Number(req.elPlot) || 0,
      plusCode: String(req.plusCode || 'N/A'),
      invoiceDate: formatBanjulDate_(new Date()),
      arrearsDuration: String(req.arrearsDuration || ''),
      arrearsAmount: parseCurrency(req.arrearsAmount),
      amount2026: parseCurrency(req.amount2026),
      totalAmount: parseCurrency(req.totalAmount),
      amountPaid: parseCurrency(req.amountPaid),
      paidDate: String(req.paidDate || formatBanjulDate_(new Date())),
      gtrNo: String(req.gtrNo || '000053265'),
      balance: parseCurrency(req.balance)
    };
  }

  var now = new Date();
  var tzParts = formatBanjulYearMonth_(now);
  var generatedAt = formatBanjulTimestamp_(now);
  var docUuid = generateUuid_();
  var actualZone = zoneData.actualZoneName || zone;

  var resolvedId = record.compoundId || ('ROW-' + (record.rowNumber || '1'));
  var gtrNum = String(req.gtrNo || record.gtrNo || 'PENDING');
  var paidAmt = Number(req.amountPaid !== undefined ? req.amountPaid : record.amountPaid) || 0;
  var totalDue = Number(record.totalAmount) || ((Number(record.arrearsAmount) || 0) + (Number(record.amount2026) || 0)) || paidAmt;
  var netDue = paidAmt > 0 ? Math.max(0, Number(record.balance) || Math.max(0, totalDue - paidAmt)) : totalDue;
  var paidDateStr = String(req.paidDate || record.paidDate || '').trim() || formatBanjulDate_(now);
  var remainingBal = (req.amountPaid !== undefined && req.balance === undefined)
    ? Math.max(0, totalDue - paidAmt)
    : Math.max(0, Number(record.balance !== undefined ? record.balance : Math.max(0, totalDue - paidAmt)) || 0);
  var fiscalYr = String(settings.fiscalYear || '2026');
  var invoiceNum = 'DN-BAC-' + resolvedId + '-' + fiscalYr;
  var payLinks = buildInvoicePaymentUrlServer_(settings, invoiceNum, resolvedId, actualZone, netDue, fiscalYr);
  var verifyLinks = buildReceiptVerificationUrlServer_(gtrNum, resolvedId, actualZone, paidAmt, paidDateStr);

  var qrPayload = docType === 'receipt'
    ? verifyLinks.fullUrl
    : payLinks.fullUrl;
  var qrCaption = docType === 'receipt' ? 'Scan to Verify' : 'Scan to Pay';

  var clientQr = String(req.clientQrDataUrl || '');
  var qrDataUri = (clientQr.indexOf('data:image/') === 0) ? clientQr : fetchQrDataUri_(qrPayload);
  var qrImgOrBox = qrDataUri
    ? '<img src="' + qrDataUri + '" alt="' + escapePdfHtml_(qrCaption) + ' QR" style="width:68px;height:68px;border:1px solid #cbd5e1;padding:2px;background:#fff;display:block;margin:0 auto;" />'
    : '<div style="width:68px;height:68px;border:1px dashed #64748b;display:flex;align-items:center;justify-content:center;font-size:8px;text-align:center;padding:4px;margin:0 auto;background:#fff;">QR REF<br/>' + escapePdfHtml_(docUuid.substring(0, 8)) + '</div>';
  var qrBlockHtml = '<div style="text-align:center;">' + qrImgOrBox +
    '<div style="font-size:8px;font-weight:bold;text-transform:uppercase;color:#0f172a;margin-top:3px;font-family:monospace;">' + escapePdfHtml_(qrCaption) + '</div></div>';

  var valInfo = getPropertyValuationServer_(record, settings);
  var addressStr = String(settings.councilAddress || DEFAULT_SETTINGS.councilAddress).toUpperCase();
  var poBoxStr = String(settings.councilPoBox || DEFAULT_SETTINGS.councilPoBox).toUpperCase();
  var phoneStr = String(settings.councilPhone || DEFAULT_SETTINGS.councilPhone);
  var emailStr = String(settings.councilEmail || DEFAULT_SETTINGS.councilEmail);
  var dueStr = String(settings.demandNoteDueDate || '30th June 2026');
  var arrDurationLabel = record.arrearsDuration || (Number(record.arrearsAmount) > 0 ? 'Prior Years' : 'None');

  var sharedDocCss =
    '@page{size:A4 portrait;margin:6mm 8mm;}' +
    'body{font-family:Helvetica,Arial,sans-serif;color:#0f172a;margin:8px;font-size:9.5px;}' +
    '.doc{border:1.5px solid #1e293b;padding:12px 14px;position:relative;overflow:hidden;background:#ffffff;}' +
    '.wm-layer{position:absolute;top:155px;left:50%;margin-left:-190px;width:380px;height:380px;opacity:0.16;z-index:0;}' +
    '.doc-fg{position:relative;z-index:2;}' +
    '.hdr{width:100%;border-collapse:collapse;border-bottom:2px solid #1e293b;margin-bottom:7px;}' +
    '.hdr td{vertical-align:top;padding-bottom:6px;}' +
    '.crest{width:58px;height:58px;border-radius:29px;border:2px solid #d4af37;background:#ffffff;padding:2px;box-sizing:border-box;overflow:hidden;}' +
    '.box{width:100%;border-collapse:collapse;border:1px solid #1e293b;margin-bottom:7px;background:transparent;}' +
    '.box td{width:50%;vertical-align:top;padding:5px 8px;}' +
    '.kv{width:100%;border-collapse:collapse;}' +
    '.kv td{padding:2px 0;border-bottom:1px dotted #cbd5e1;width:auto;}' +
    '.kv tr:last-child td{border-bottom:none;}' +
    '.kv-r{text-align:right;font-weight:700;}' +
    '.sec{border:1px solid #1e293b;margin-bottom:7px;background:transparent;}' +
    '.sec-hdr{background:rgba(241,245,249,0.40);border-bottom:1px solid #1e293b;padding:3.5px 8px;font-weight:bold;text-transform:uppercase;font-size:9px;letter-spacing:0.6px;}' +
    '.sub-hdr{background:rgba(241,245,249,0.40);border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:3.5px 8px;font-weight:bold;text-transform:uppercase;font-size:9px;}' +
    '.row-tbl{width:100%;border-collapse:collapse;background:transparent;}' +
    '.row-tbl td{padding:3.5px 8px;border-bottom:1px solid #e2e8f0;}' +
    '.row-tbl tr:last-child td{border-bottom:none;}' +
    '.val-r{text-align:right;font-family:monospace;font-weight:700;}';

  var watermarkHtml = '<div class="wm-layer"><img src="' + BAC_LOGO_DATA_URI + '" alt="" style="width:380px;height:380px;object-fit:contain;" /></div>';

  var headerHtml =
    '<table class="hdr"><tr>' +
    '<td style="width:66px;"><div class="crest"><img src="' + BAC_LOGO_DATA_URI + '" alt="BAC Logo" style="width:100%;height:100%;object-fit:contain;border-radius:26px;display:block;" /></div></td>' +
    '<td style="text-align:center;padding:0 8px 6px;">' +
    '<div style="font-size:13.5px;font-weight:900;letter-spacing:0.5px;">BRIKAMA AREA COUNCIL &ndash; WEST COAST REGION</div>' +
    '<div style="font-size:9px;font-weight:700;margin-top:1.5px;">' + escapePdfHtml_(addressStr) + '</div>' +
    '<div style="font-size:9px;font-weight:700;">WEST AFRICA, ' + escapePdfHtml_(poBoxStr) + '</div>' +
    '<div style="font-size:9px;font-weight:700;margin-top:1.5px;">TELEPHONE: ' + escapePdfHtml_(phoneStr) + '</div>' +
    '<div style="font-size:9px;"><strong>EMAIL:</strong> ' + escapePdfHtml_(emailStr) + '</div>' +
    '</td>' +
    '<td style="width:76px;text-align:right;">' + qrBlockHtml + '</td>' +
    '</tr></table>';

  var valuationSectionHtml =
    '<div class="sec">' +
    '<div class="sec-hdr">Property Statutory Valuation</div>' +
    '<table class="row-tbl">' +
    '<tr><td>Property Classification</td><td class="val-r">' + escapePdfHtml_(valInfo.categoryName) + '</td></tr>' +
    (valInfo.hasMinimumValuation
      ? ('<tr><td>Minimum Ratable Valuation</td><td class="val-r">' + escapePdfHtml_(valInfo.minimumValuationDisplay) + '</td></tr>' +
         '<tr><td>Statutory Rate Charged</td><td class="val-r">' + escapePdfHtml_(valInfo.rateChargedDisplay) + '</td></tr>')
      : ('<tr><td>Valuation Basis</td><td class="val-r">' + escapePdfHtml_(valInfo.minimumValuationDisplay) + '</td></tr>')) +
    '<tr style="background:rgba(248,250,252,0.35);"><td><strong>Annual Valuation Charge</strong></td><td class="val-r"><strong>' + escapePdfHtml_(valInfo.formulaDisplay) + '</strong></td></tr>' +
    '</table></div>';

  var html = '';

  if (docType === 'demand_note') {
    var bankList = Array.isArray(settings.bankAccounts) && settings.bankAccounts.length > 0 ? settings.bankAccounts : DEFAULT_SETTINGS.bankAccounts;
    var mobileList = Array.isArray(settings.mobileMoney) && settings.mobileMoney.length > 0 ? settings.mobileMoney : DEFAULT_SETTINGS.mobileMoney;
    var bankHtml = '';
    for (var b = 0; b < bankList.length; b++) {
      bankHtml += '<div style="margin-bottom:1.5px;"><strong>' + escapePdfHtml_(bankList[b].bank || '') + ':</strong> ' + escapePdfHtml_(bankList[b].accountNo || '') + '</div>';
    }
    var mobHtml = '';
    for (var m = 0; m < mobileList.length; m++) {
      mobHtml += '<div style="margin-bottom:1.5px;"><strong>' + escapePdfHtml_(mobileList[m].provider || '') + ':</strong> ' + escapePdfHtml_(mobileList[m].code || '') + '</div>';
    }

    html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + sharedDocCss + '</style></head><body><div class="doc">' +
      watermarkHtml +
      '<div class="doc-fg">' +
      headerHtml +
      '<table class="box"><tr>' +
      '<td style="border-right:1px solid #cbd5e1;"><table class="kv">' +
      '<tr><td><strong>Compound ID:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(resolvedId) + '</td></tr>' +
      '<tr><td><strong>Owner/Taxpayer:</strong></td><td class="kv-r">' + escapePdfHtml_(record.particulars || 'Property Owner') + '</td></tr>' +
      '<tr><td><strong>Care Of:</strong></td><td class="kv-r">' + escapePdfHtml_(record.careOf || '\u2014') + '</td></tr>' +
      '<tr><td><strong>Tel Number:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(record.tel || 'N/A') + '</td></tr>' +
      '</table></td>' +
      '<td><table class="kv">' +
      '<tr><td><strong>Address:</strong></td><td class="kv-r">' + escapePdfHtml_(actualZone) + ', West Coast Region</td></tr>' +
      '<tr><td><strong>Plus Code:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(record.plusCode || 'Pending Survey') + '</td></tr>' +
      '<tr><td><strong>Invoice Ref:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(invoiceNum) + '</td></tr>' +
      '<tr><td><strong>Date:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(record.invoiceDate || formatBanjulDate_(now)) + '</td></tr>' +
      '</table></td>' +
      '</tr></table>' +
      '<div style="text-align:center;margin:4px 0 7px;">' +
      '<div style="font-size:14px;font-weight:900;letter-spacing:2px;text-decoration:underline;">INVOICE</div>' +
      '<div style="font-size:9.5px;font-weight:700;margin-top:2px;">VALUED PROPERTY RATES FEE FOR THE YEAR ' + escapePdfHtml_(fiscalYr) + '</div>' +
      '</div>' +
      valuationSectionHtml +
      '<div class="sec">' +
      '<div class="sec-hdr">Arrears</div>' +
      '<table class="row-tbl">' +
      '<tr><td>Arrears Duration</td><td class="val-r">' + escapePdfHtml_(arrDurationLabel) + '</td></tr>' +
      '<tr><td>Arrears Amount</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(record.arrearsAmount)) + '</td></tr>' +
      '</table>' +
      '<div class="sub-hdr">Current (' + escapePdfHtml_(fiscalYr) + ')</div>' +
      '<table class="row-tbl">' +
      '<tr><td>Amount Due</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(record.amount2026)) + '</td></tr>' +
      (paidAmt > 0
        ? ('<tr><td>Total Billed Assessment</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(totalDue)) + '</td></tr>' +
           '<tr><td>Less Amount Paid (GTR #' + escapePdfHtml_(gtrNum) + ')</td><td class="val-r">- ' + escapePdfHtml_(formatGmdPdf_(paidAmt)) + '</td></tr>')
        : '') +
      '</table>' +
      '<table style="width:100%;border-collapse:collapse;background:rgba(248,250,252,0.35);border-top:2px solid #1e293b;"><tr>' +
      '<td style="padding:5px 8px;"><strong>TOTAL AMOUNT DUE (IN WORDS):</strong><br/><em>' + escapePdfHtml_(numberToWordsGmdServer_(netDue)) + '</em></td>' +
      '<td style="padding:5px 8px;text-align:right;width:155px;"><div style="border:2px solid #0f172a;background:rgba(255,255,255,0.82);padding:4px 8px;display:inline-block;">' +
      '<div style="font-size:8px;font-weight:bold;color:#64748b;">TOTAL AMOUNT DUE</div>' +
      '<div style="font-size:12.5px;font-weight:900;font-family:monospace;">' + escapePdfHtml_(formatGmdPdf_(netDue)) + '</div>' +
      '</div></td></tr></table>' +
      '</div>' +
      '<p style="line-height:1.35;margin:0 0 3px;">Payment should be made within 21 days of the day of receiving this invoice. Failure to pay on the due date may result in <strong>LEGAL</strong> action being taken against you.</p>' +
      '<p style="font-size:10.5px;font-weight:900;margin:0 0 6px;">Due Date: ' + escapePdfHtml_(dueStr) + '</p>' +
      '<table style="width:100%;border-collapse:collapse;margin-bottom:5px;"><tr>' +
      '<td style="width:50%;vertical-align:top;padding:4.5px 6px;border:1px solid #cbd5e1;font-size:8.5px;"><strong style="display:block;margin-bottom:1.5px;">COUNCIL BANK ACCOUNTS</strong>' + bankHtml + '</td>' +
      '<td style="width:50%;vertical-align:top;padding:4.5px 6px;border:1px solid #cbd5e1;font-size:8.5px;"><strong style="display:block;margin-bottom:1.5px;">MOBILE MONEY PAYMENT</strong>' + mobHtml + '<div style="margin-top:1.5px;">Reference: <strong>' + escapePdfHtml_(resolvedId) + '</strong></div></td>' +
      '</tr></table>' +
      '<div style="border:1px solid #cbd5e1;background:rgba(248,250,252,0.35);padding:4.5px 7px;margin-bottom:6px;font-size:8.5px;">' +
      '<div style="font-weight:bold;text-transform:uppercase;color:#0f172a;margin-bottom:1.5px;">ONLINE PAYMENT LINK (CLICK OR TYPE TO PAY):</div>' +
      '<a href="' + escapePdfHtml_(payLinks.fullUrl) + '" style="color:#1d4ed8;font-family:monospace;font-weight:bold;text-decoration:underline;word-break:break-all;">' + escapePdfHtml_(payLinks.fullUrl) + '</a>' +
      '</div>' +
      '<table style="width:100%;border-top:1px solid #cbd5e1;padding-top:5px;font-size:9px;"><tr>' +
      '<td><div style="border:1.5px dashed #334155;padding:2.5px 6px;display:inline-block;font-weight:bold;">OFFICIAL INVOICE &middot; BAC REVENUE</div><br/><span style="color:#64748b;font-size:8px;">Audit UUID: ' + escapePdfHtml_(docUuid) + ' &middot; ' + escapePdfHtml_(generatedAt) + '</span></td>' +
      '<td style="text-align:right;"><strong>Director of Finance &amp; Revenue</strong><br/><span style="color:#64748b;">For: Chief Executive Officer, Brikama Area Council</span></td>' +
      '</tr></table>' +
      '</div></div></body></html>';
  } else {
    html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + sharedDocCss + '</style></head><body><div class="doc">' +
      watermarkHtml +
      '<div class="doc-fg">' +
      headerHtml +
      '<table class="box"><tr>' +
      '<td style="border-right:1px solid #cbd5e1;"><table class="kv">' +
      '<tr><td><strong>Compound ID:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(resolvedId) + '</td></tr>' +
      '<tr><td><strong>Owner/Taxpayer:</strong></td><td class="kv-r">' + escapePdfHtml_(record.particulars || 'Property Owner') + '</td></tr>' +
      '<tr><td><strong>Care Of:</strong></td><td class="kv-r">' + escapePdfHtml_(record.careOf || '\u2014') + '</td></tr>' +
      '<tr><td><strong>Tel Number:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(record.tel || 'N/A') + '</td></tr>' +
      '</table></td>' +
      '<td><table class="kv">' +
      '<tr><td><strong>Address:</strong></td><td class="kv-r">' + escapePdfHtml_(actualZone) + ', West Coast Region</td></tr>' +
      '<tr><td><strong>Plus Code:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(record.plusCode || 'Pending Survey') + '</td></tr>' +
      '<tr><td><strong>Receipt Ref:</strong></td><td class="kv-r" style="font-family:monospace;">GTR #' + escapePdfHtml_(gtrNum) + '</td></tr>' +
      '<tr><td><strong>Date:</strong></td><td class="kv-r" style="font-family:monospace;">' + escapePdfHtml_(paidDateStr) + '</td></tr>' +
      '</table></td>' +
      '</tr></table>' +
      '<div style="text-align:center;margin:4px 0 7px;">' +
      '<div style="font-size:14px;font-weight:900;letter-spacing:2px;text-decoration:underline;">OFFICIAL RECEIPT</div>' +
      '<div style="font-size:9.5px;font-weight:700;margin-top:2px;">VALUED PROPERTY RATES PAYMENT FOR THE YEAR ' + escapePdfHtml_(fiscalYr) + '</div>' +
      '</div>' +
      valuationSectionHtml +
      '<div class="sec">' +
      '<div class="sec-hdr">Arrears</div>' +
      '<table class="row-tbl">' +
      '<tr><td>Arrears Duration</td><td class="val-r">' + escapePdfHtml_(arrDurationLabel) + '</td></tr>' +
      '<tr><td>Arrears Amount</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(record.arrearsAmount)) + '</td></tr>' +
      '</table>' +
      '<div class="sub-hdr">Current (' + escapePdfHtml_(fiscalYr) + ')</div>' +
      '<table class="row-tbl">' +
      '<tr><td>Amount Due</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(record.amount2026)) + '</td></tr>' +
      '<tr><td>Total Billed Assessment</td><td class="val-r">' + escapePdfHtml_(formatGmdPdf_(totalDue)) + '</td></tr>' +
      '</table>' +
      '<div class="sub-hdr">Payment Settlement</div>' +
      '<table class="row-tbl">' +
      '<tr><td>Receipt / GTR Number</td><td class="val-r">GTR #' + escapePdfHtml_(gtrNum) + '</td></tr>' +
      '<tr style="background:rgba(248,250,252,0.35);"><td><strong>Amount Paid</strong></td><td class="val-r"><strong>' + escapePdfHtml_(formatGmdPdf_(paidAmt)) + '</strong></td></tr>' +
      '<tr><td><strong>Remaining Balance Due</strong></td><td class="val-r"><strong>' + (remainingBal > 0 ? escapePdfHtml_(formatGmdPdf_(remainingBal)) : 'GMD 0 (Settled in Full)') + '</strong></td></tr>' +
      '</table>' +
      '<table style="width:100%;border-collapse:collapse;background:rgba(248,250,252,0.35);border-top:2px solid #1e293b;"><tr>' +
      '<td style="padding:5px 8px;"><strong>AMOUNT PAID (IN WORDS):</strong><br/><em>' + escapePdfHtml_(numberToWordsGmdServer_(paidAmt)) + '</em></td>' +
      '<td style="padding:5px 8px;text-align:right;width:155px;"><div style="border:2px solid #0f172a;background:rgba(255,255,255,0.82);padding:4px 8px;display:inline-block;">' +
      '<div style="font-size:8px;font-weight:bold;color:#64748b;">AMOUNT PAID</div>' +
      '<div style="font-size:12.5px;font-weight:900;font-family:monospace;">' + escapePdfHtml_(formatGmdPdf_(paidAmt)) + '</div>' +
      '</div></td></tr></table>' +
      '</div>' +
      '<p style="line-height:1.35;margin:0 0 3px;">Official General Tax Receipt issued by Brikama Area Council Treasury upon receipt of property rates payment. Retain this receipt for council audit and verification.</p>' +
      '<p style="font-size:10.5px;font-weight:900;margin:0 0 7px;">Date of Payment: ' + escapePdfHtml_(paidDateStr) + '</p>' +
      '<table style="width:100%;border-top:1px solid #cbd5e1;padding-top:5px;font-size:9px;"><tr>' +
      '<td><div style="border:1.5px dashed #334155;padding:2.5px 6px;display:inline-block;font-weight:bold;">OFFICIAL PAID &middot; BAC TREASURY</div><br/><span style="color:#64748b;font-size:8px;">Verify: ' + escapePdfHtml_(verifyLinks.displayShort) + ' (' + escapePdfHtml_(verifyLinks.token) + ') &middot; ' + escapePdfHtml_(generatedAt) + '</span></td>' +
      '<td style="text-align:right;"><strong>Authorized Revenue Collector</strong><br/><span style="color:#64748b;">Brikama Area Council Treasury</span></td>' +
      '</tr></table>' +
      '</div></div></body></html>';
  }

  var safeId = resolvedId.replace(/[^A-Za-z0-9_-]/g, '_');
  var baseName = (docType === 'receipt' ? ('BAC_GTR_' + gtrNum + '_') : ('BAC_Invoice_')) + safeId + '_' + formatBanjulDate_(now);
  var pdfBlob = Utilities.newBlob(html, 'text/html', baseName + '.html')
    .getAs('application/pdf')
    .setName(baseName + '.pdf');

  return {
    ss: ss,
    req: req,
    docType: docType,
    actualZone: actualZone,
    record: record,
    resolvedId: resolvedId,
    gtrNum: gtrNum,
    paidAmt: paidAmt,
    totalDue: totalDue,
    tzParts: tzParts,
    generatedAt: generatedAt,
    docUuid: docUuid,
    qrPayload: qrPayload,
    fileName: baseName + '.pdf',
    pdfBlob: pdfBlob
  };
}

/**
 * Generates an official BAC Demand Note or GTR Receipt PDF and returns Base64 bytes for direct device download.
 * Works immediately without requiring DriveApp scopes.
 */
function generateDocumentPdfBase64(request) {
  try {
    var ctx = buildDocumentPdfContext_(request);
    return {
      success: true,
      fileName: ctx.fileName,
      mimeType: 'application/pdf',
      base64: Utilities.base64Encode(ctx.pdfBlob.getBytes()),
      qrPayload: ctx.qrPayload,
      timestamp: ctx.generatedAt
    };
  } catch (err) {
    return { success: false, error: 'PDF generation failed: ' + err.toString() };
  }
}

/**
 * Generates an official BAC Receipt or Demand Note PDF with embedded QR verification code
 * and archives it into an organized Drive folder (<Root>/<Year>/<YYYY-MM>/<Zone>).
 */
function archiveDocumentToDrive(request) {
  try {
    var ctx = buildDocumentPdfContext_(request);

    var rootFolder = getOrCreateArchiveRootFolder_();
    var yearFolder = getOrCreateSubfolder_(rootFolder, ctx.tzParts.year);
    var monthFolder = getOrCreateSubfolder_(yearFolder, ctx.tzParts.yearMonth);
    var zoneFolder = getOrCreateSubfolder_(monthFolder, ctx.actualZone);

    var savedFile = zoneFolder.createFile(ctx.pdfBlob);
    var folderPath = rootFolder.getName() + ' / ' + ctx.tzParts.year + ' / ' + ctx.tzParts.yearMonth + ' / ' + ctx.actualZone;

    logActivityEvent_(ctx.ss, {
      id: ctx.docUuid,
      timestamp: ctx.generatedAt,
      actionType: 'DOCUMENT_ARCHIVED',
      zone: ctx.actualZone,
      compoundId: ctx.resolvedId,
      ownerName: String(ctx.record.particulars || ''),
      staffId: String(ctx.req.actorStaffId || ''),
      staffName: String(ctx.req.actorName || 'Officer'),
      amount: ctx.docType === 'receipt' ? ctx.paidAmt : ctx.totalDue,
      summary: 'Archived ' + (ctx.docType === 'receipt' ? ('Official GTR #' + ctx.gtrNum) : 'Demand Note') + ' PDF to Drive (' + folderPath + ')'
    });

    return {
      success: true,
      fileId: savedFile.getId(),
      fileName: savedFile.getName(),
      fileUrl: savedFile.getUrl(),
      folderPath: folderPath,
      qrPayload: ctx.qrPayload,
      timestamp: ctx.generatedAt
    };
  } catch (err) {
    var errStr = err.toString();
    var needsDriveAuth = (
      errStr.indexOf('auth/drive') !== -1 ||
      errStr.indexOf('DriveApp') !== -1 ||
      errStr.indexOf('permission') !== -1 ||
      errStr.indexOf('Permission') !== -1
    );
    if (needsDriveAuth) {
      return {
        success: false,
        needsDriveAuth: true,
        error: 'Google Drive permission (https://www.googleapis.com/auth/drive) is not authorized yet on this Apps Script deployment. Open your Apps Script Editor -> Select "authorizeDriveAccess" (or "initializeCouncilSpreadsheet") -> Click Run and Allow Drive access -> Then click Deploy -> Manage deployments -> Edit -> New version -> Deploy. You can still use "Download PDF to Device" right now.'
      };
    }
    return { success: false, needsDriveAuth: false, error: 'Archive to Drive failed: ' + errStr };
  }
}

/* =========================================================================
 * STAFF ACCOUNTS & AUTHENTICATION (WITH LOCKSERVICE, CACHESERVICE & BATCH I/O)
 * ========================================================================= */

function hashStaffSecret_(secret) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(secret || ''),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function getDefaultStaffAccounts_() {
  return [
    {
      id: 'staff-mgr-1001',
      staffId: 'MGR-1001',
      pin: '1001',
      name: 'Council Revenue Manager',
      role: 'manager',
      assignedZone: 'ALL',
      passwordHash: hashStaffSecret_('manager123'),
      active: true,
      createdAt: '2026-01-01',
      lastLoginAt: ''
    },
    {
      id: 'staff-col-2001',
      staffId: 'COL-2001',
      pin: '2001',
      name: 'A. Sanyang',
      role: 'collector',
      assignedZone: 'Jabang',
      passwordHash: hashStaffSecret_('collector123'),
      active: true,
      createdAt: '2026-01-01',
      lastLoginAt: ''
    },
    {
      id: 'staff-col-2002',
      staffId: 'COL-2002',
      pin: '2002',
      name: 'F. Jallow',
      role: 'collector',
      assignedZone: 'Brusubi',
      passwordHash: hashStaffSecret_('collector123'),
      active: true,
      createdAt: '2026-01-01',
      lastLoginAt: ''
    }
  ];
}

function ensureStaffSheet_(ss) {
  var sheet = findZoneSheet(ss, 'Staff');
  var headers = ['ID', 'Staff ID', 'PIN', 'Full Name', 'Role', 'Assigned Zone', 'Password Hash', 'Active', 'Created At', 'Last Login'];
  if (!sheet) {
    sheet = ss.insertSheet('Staff');
  }
  if (sheet.getLastRow() === 0) {
    var defaults = getDefaultStaffAccounts_();
    var rows = [headers];
    for (var i = 0; i < defaults.length; i++) {
      var u = defaults[i];
      rows.push([u.id, u.staffId, u.pin, u.name, u.role, u.assignedZone, u.passwordHash, u.active ? 'TRUE' : 'FALSE', u.createdAt, u.lastLoginAt]);
    }
    sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#374151')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getStaffList() {
  try {
    var cached = getCachedJson_(CACHE_KEY_STAFF);
    if (cached && Array.isArray(cached.staff) && cached.staff.length > 0) {
      return { success: true, staff: cached.staff, fromCache: true };
    }

    var ss = getSpreadsheetOrNull();
    if (!ss) {
      return { success: true, staff: getDefaultStaffAccounts_() };
    }
    var sheet = findZoneSheet(ss, 'Staff');
    if (!sheet || sheet.getLastRow() < 2) {
      return { success: true, staff: getDefaultStaffAccounts_() };
    }
    var lastCol = Math.max(8, sheet.getLastColumn());
    var allValues = sheet.getRange(1, 1, sheet.getLastRow(), lastCol).getValues();
    var headerRow = allValues[0] || [];
    var header = [];
    for (var h = 0; h < headerRow.length; h++) {
      header.push(String(headerRow[h] || '').trim().toLowerCase());
    }
    function findColIdx(matchFn, fallback) {
      for (var k = 0; k < header.length; k++) {
        if (matchFn(header[k])) return k;
      }
      return fallback;
    }
    var hasIdCol = header.indexOf('id') !== -1;
    var cId = hasIdCol ? header.indexOf('id') : -1;
    var cStaffId = findColIdx(function(v) { return v === 'staff id' || v === 'staffid'; }, hasIdCol ? 1 : 0);
    var cPin = findColIdx(function(v) { return v === 'pin'; }, hasIdCol ? 2 : 1);
    var cName = findColIdx(function(v) { return v.indexOf('name') !== -1; }, hasIdCol ? 3 : 2);
    var cRole = findColIdx(function(v) { return v.indexOf('role') !== -1; }, hasIdCol ? 4 : 3);
    var cZone = findColIdx(function(v) { return v.indexOf('zone') !== -1 || v.indexOf('ward') !== -1; }, hasIdCol ? 5 : 4);
    var cPass = findColIdx(function(v) { return v.indexOf('password') !== -1 || v.indexOf('hash') !== -1; }, hasIdCol ? 6 : 5);
    var cActive = findColIdx(function(v) { return v === 'active' || v === 'status'; }, hasIdCol ? 7 : 6);
    var cCreated = findColIdx(function(v) { return v.indexOf('created') !== -1; }, hasIdCol ? 8 : 7);
    var cLogin = findColIdx(function(v) { return v.indexOf('login') !== -1; }, hasIdCol ? 9 : 8);

    var staff = [];
    for (var i = 1; i < allValues.length; i++) {
      var row = allValues[i];
      var staffId = String(row[cStaffId] || '').trim();
      var pin = String(row[cPin] || '').trim();
      var fullName = String(row[cName] || '').trim();
      if (!staffId && !pin && !fullName) continue;
      var roleRaw = String(row[cRole] || 'collector').trim().toLowerCase();
      var role = (roleRaw === 'manager' || roleRaw === 'admin') ? 'manager' : 'collector';
      var activeRaw = row[cActive] === undefined || row[cActive] === '' ? 'TRUE' : row[cActive];
      var activeStr = String(activeRaw).trim().toLowerCase();
      var rawPass = String(row[cPass] || '').trim();
      staff.push({
        id: cId >= 0 && row[cId] ? String(row[cId]).trim() : ('staff-' + i + '-' + (staffId || pin)),
        staffId: staffId || ('STAFF-' + (pin || i)),
        pin: pin || staffId || String(2000 + i),
        name: fullName || staffId || 'Council Officer',
        role: role,
        assignedZone: role === 'manager' ? 'ALL' : (String(row[cZone] || getDefaultZone_()).trim() || getDefaultZone_()),
        passwordHash: rawPass || hashStaffSecret_(role === 'manager' ? 'manager123' : 'collector123'),
        active: activeStr !== 'false' && activeStr !== '0' && activeStr !== 'no' && activeStr !== 'suspended' && activeStr !== 'inactive',
        createdAt: String(row[cCreated] || '2026-01-01'),
        lastLoginAt: cLogin >= 0 ? String(row[cLogin] || '') : ''
      });
    }
    if (staff.length === 0) staff = getDefaultStaffAccounts_();
    setCachedJson_(CACHE_KEY_STAFF, { staff: staff }, CACHE_TTL_SECONDS);
    return { success: true, staff: staff };
  } catch (e) {
    return { success: true, staff: getDefaultStaffAccounts_(), note: e.toString() };
  }
}

function saveStaffListInternal_(ss, staffList) {
  var sheet = findZoneSheet(ss, 'Staff');
  if (!sheet) {
    sheet = ss.insertSheet('Staff');
  }
  var headers = ['ID', 'Staff ID', 'PIN', 'Full Name', 'Role', 'Assigned Zone', 'Password Hash', 'Active', 'Created At', 'Last Login'];
  var rows = [headers];
  var list = Array.isArray(staffList) && staffList.length > 0 ? staffList : getDefaultStaffAccounts_();
  var normalized = [];

  for (var i = 0; i < list.length; i++) {
    var u = list[i] || {};
    var role = String(u.role || 'collector').toLowerCase() === 'manager' ? 'manager' : 'collector';
    var pwHash = String(u.passwordHash || '').trim();
    if (u.plainPassword) {
      pwHash = hashStaffSecret_(u.plainPassword);
    } else if (!pwHash) {
      pwHash = hashStaffSecret_(role === 'manager' ? 'manager123' : 'collector123');
    }
    var idVal = String(u.id || ('staff-' + (i + 1)));
    var zoneVal = role === 'manager' ? 'ALL' : String(u.assignedZone || getDefaultZone_());
    var createdVal = String(u.createdAt || formatBanjulDate_(new Date()));
    var loginVal = String(u.lastLoginAt || '');

    rows.push([
      idVal,
      String(u.staffId || ''),
      String(u.pin || ''),
      String(u.name || ''),
      role,
      zoneVal,
      pwHash,
      u.active === false ? 'FALSE' : 'TRUE',
      createdVal,
      loginVal
    ]);

    normalized.push({
      id: idVal,
      staffId: String(u.staffId || ''),
      pin: String(u.pin || ''),
      name: String(u.name || ''),
      role: role,
      assignedZone: zoneVal,
      passwordHash: pwHash,
      active: u.active !== false,
      createdAt: createdVal,
      lastLoginAt: loginVal
    });
  }

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#374151')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);

  setCachedJson_(CACHE_KEY_STAFF, { staff: normalized }, CACHE_TTL_SECONDS);
  return normalized;
}

function saveStaffList(staffList) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSpreadsheet();
    var saved = saveStaffListInternal_(ss, staffList);
    return { success: true, message: 'Staff accounts saved to Google Sheet.', staff: saved };
  } catch (e) {
    return { success: false, error: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function authenticateStaff(identifier, password) {
  try {
    var cleanId = String(identifier || '').trim().toLowerCase();
    var cleanPw = String(password || '');
    if (!cleanId || !cleanPw) {
      return { success: false, error: 'Staff ID / PIN and password are required.' };
    }
    var ss = getSpreadsheetOrNull();
    if (ss) ensureStaffSheet_(ss);
    var staff = getStaffList().staff || getDefaultStaffAccounts_();
    var matched = null;
    for (var i = 0; i < staff.length; i++) {
      var u = staff[i];
      if (String(u.staffId || '').trim().toLowerCase() === cleanId || String(u.pin || '').trim().toLowerCase() === cleanId) {
        matched = u;
        break;
      }
    }
    if (!matched) {
      return { success: false, error: 'Invalid Staff ID / PIN or password.' };
    }
    if (!matched.active) {
      return { success: false, error: 'This account is suspended. Contact your Revenue Manager.' };
    }
    var inputHash = hashStaffSecret_(cleanPw);
    var stored = String(matched.passwordHash || '').trim();
    if (stored !== inputHash && stored !== cleanPw) {
      return { success: false, error: 'Invalid Staff ID / PIN or password.' };
    }
    matched.lastLoginAt = formatBanjulTimestamp_(new Date());
    if (ss) {
      try {
        var lock = LockService.getScriptLock();
        if (lock.tryLock(3000)) {
          try { saveStaffListInternal_(ss, staff); } finally { lock.releaseLock(); }
        }
      } catch (ignoreErr) {}
    }
    return {
      success: true,
      user: {
        id: matched.id,
        staffId: matched.staffId,
        pin: matched.pin,
        name: matched.name,
        role: matched.role,
        assignedZone: matched.assignedZone,
        active: matched.active
      }
    };
  } catch (e) {
    return { success: false, error: e.toString() };
  }
}

function assignCollectorZone(staffId, zone) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    invalidateCacheKeys_([CACHE_KEY_STAFF]);
    var staff = getStaffList().staff || [];
    var updated = false;
    for (var i = 0; i < staff.length; i++) {
      if (String(staff[i].staffId).trim().toLowerCase() === String(staffId || '').trim().toLowerCase()) {
        staff[i].assignedZone = String(zone || getDefaultZone_()).trim();
        updated = true;
        break;
      }
    }
    if (!updated) return { success: false, error: 'Staff account not found: ' + staffId };
    var ss = getSpreadsheet();
    var saved = saveStaffListInternal_(ss, staff);
    return { success: true, message: 'Collector zone updated.', staff: saved };
  } catch (e) {
    return { success: false, error: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function deleteStaffMember(staffIdOrRowId) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var key = String(staffIdOrRowId || '').trim().toLowerCase();
    if (!key) return { success: false, error: 'Staff ID is required.' };
    invalidateCacheKeys_([CACHE_KEY_STAFF]);
    var staff = getStaffList().staff || [];
    var target = null;
    var remaining = [];
    for (var i = 0; i < staff.length; i++) {
      var u = staff[i];
      if (
        String(u.id || '').trim().toLowerCase() === key ||
        String(u.staffId || '').trim().toLowerCase() === key
      ) {
        target = u;
      } else {
        remaining.push(u);
      }
    }
    if (!target) {
      return { success: false, error: 'Staff account not found: ' + staffIdOrRowId };
    }
    if (target.role === 'manager') {
      var otherActiveMgrs = 0;
      for (var m = 0; m < remaining.length; m++) {
        if (remaining[m].role === 'manager' && remaining[m].active) otherActiveMgrs++;
      }
      if (otherActiveMgrs === 0) {
        return { success: false, error: 'Cannot delete the last active Manager administrator account.' };
      }
    }
    var ss = getSpreadsheet();
    var saved = saveStaffListInternal_(ss, remaining);
    return { success: true, message: 'Staff account permanently deleted.', staff: saved };
  } catch (e) {
    return { success: false, error: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* =========================================================================
 * SPREADSHEET INITIALIZATION
 * ========================================================================= */

function initializeCouncilSpreadsheet() {
  var ss = getSpreadsheet();
  try {
    if (ss.getSpreadsheetTimeZone() !== APP_MANIFEST_CONFIG.timeZone) {
      ss.setSpreadsheetTimeZone(APP_MANIFEST_CONFIG.timeZone);
    }
    if (!getConfigProperty_(PROP_KEYS.COUNCIL_TIMEZONE, '')) {
      setConfigProperty_(PROP_KEYS.COUNCIL_TIMEZONE, APP_MANIFEST_CONFIG.timeZone);
    }
  } catch (tzErr) {
    Logger.log('Timezone setup notice: ' + tzErr.toString());
  }
  var zones = ['Jabang', 'Brusubi', 'Kerr Serign', 'Bijilo', 'Sukuta'];
  var headers = [
    'Compound ID', 'Particulars', 'Care Of', 'Tel NO', 'VR', 'CR', 'E/L Plot',
    'Google Plus Code', 'Invoice Date', 'Arrears Duration', 'Arrears Amount',
    '2026', 'Total Amount ', 'Amount Paid', 'Paid Date ', 'GTR NO', 'Balance', 'Status ', 'Notes'
  ];

  for (var z = 0; z < zones.length; z++) {
    var zName = zones[z];
    var sheet = findZoneSheet(ss, zName);
    if (!sheet) {
      sheet = ss.insertSheet(zName);
    }

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setFontWeight('bold')
                 .setBackground('#374151')
                 .setFontColor('#ffffff')
                 .setHorizontalAlignment('center');
      sheet.setFrozenRows(1);
    }
  }

  saveSettings(DEFAULT_SETTINGS);
  ensureStaffSheet_(ss);
  ensureActivityLogsSheet_(ss);
  try {
    authorizeAllServices();
  } catch (authErr) {
    Logger.log('Service authorization notice: ' + authErr.toString());
  }
  invalidateCacheKeys_([CACHE_KEY_SETTINGS, CACHE_KEY_STAFF, CACHE_KEY_ZONES, CACHE_KEY_ACTIVITY]);

  return { success: true, message: 'All Council zone sheets, Settings, Staff, ActivityLogs tabs, Google Drive Archive, and External Request scopes initialized successfully.' };
}

/* =========================================================================
 * GEMINI ASSISTANT (SERVER-SIDE ROLE-SCOPED LEDGER AI)
 * ========================================================================= */

function scoreAssistantRecord_(record, tokens, questionLower) {
  var hay = (
    String(record.compoundId || '') + ' ' +
    String(record.particulars || '') + ' ' +
    String(record.careOf || '') + ' ' +
    String(record.tel || '') + ' ' +
    String(record.plusCode || '') + ' ' +
    String(record.gtrNo || '') + ' ' +
    String(record.status || '') + ' ' +
    String(record.arrearsDuration || '')
  ).toLowerCase();

  var score = 0;
  var cidLower = String(record.compoundId || '').trim().toLowerCase();
  if (cidLower && questionLower.indexOf(cidLower) !== -1) score += 100;
  for (var i = 0; i < tokens.length; i++) {
    if (tokens[i].length >= 2 && hay.indexOf(tokens[i]) !== -1) {
      score += 20;
    }
  }
  if (questionLower.indexOf('unpaid') !== -1 || questionLower.indexOf('owing') !== -1 || questionLower.indexOf('owe') !== -1 || questionLower.indexOf('balance') !== -1 || questionLower.indexOf('highest') !== -1 || questionLower.indexOf('top') !== -1) {
    if (Number(record.balance) > 0) score += 10;
  }
  if (questionLower.indexOf('arrear') !== -1 && Number(record.arrearsAmount) > 0) {
    score += 12;
  }
  if (questionLower.indexOf('paid') !== -1 && String(record.status || '').toLowerCase() === 'paid') {
    score += 8;
  }
  return score;
}

function resolveGeminiApiKey_() {
  var candidates = [
    PROP_KEYS.GEMINI_API_KEY,
    'GOOGLE_API_KEY',
    'BAC_GEMINI_API_KEY',
    PROP_KEYS.EXTERNAL_API_KEY
  ];
  for (var i = 0; i < candidates.length; i++) {
    var val = getConfigProperty_(candidates[i], '');
    if (val) return val;
  }
  return '';
}

function configureGeminiApiKey(apiKey) {
  var trimmed = String(apiKey || '').trim();
  if (!trimmed) {
    return { success: false, error: 'A valid Gemini API key is required.' };
  }
  setConfigProperty_(PROP_KEYS.GEMINI_API_KEY, trimmed);
  return { success: true, message: 'GEMINI_API_KEY saved in Apps Script Script Properties.' };
}

function buildInteractiveDraftNotice_(rec, settings, assignedZone) {
  if (!rec) return '';
  var dueStr = String((settings && settings.demandNoteDueDate) || '30th June 2026');
  var cid = String(rec.compoundId || '');
  var zoneName = String(rec.zone || assignedZone || '');
  var owner = String(rec.particulars || 'Valued Property Owner');
  var bal = Number(rec.balance) || 0;
  var total = Number(rec.totalAmount) || 0;
  var dueAmt = bal > 0 ? bal : total;
  return 'BRIKAMA AREA COUNCIL (BAC) - PROPERTY RATES REMINDER\n' +
    'Dear ' + owner + ',\n' +
    'This is a polite reminder regarding Property Rates for Compound ' + cid + ' (' + zoneName + ' Zone).\n' +
    'Current Outstanding Balance: ' + formatGmdPdf_(dueAmt) + ' (Due Date: ' + dueStr + ').\n' +
    'Payment Channels:\n' +
    '- Trust Bank Ltd: 110-384729-01\n' +
    '- EcoBank Gambia: 0040-192837-44\n' +
    '- Agib Bank Ltd: 201-994821-09\n' +
    '- QMoney: *323# (BAC-RATES) | Africell Money: *777# (88921)\n' +
    'Please quote Compound ID "' + cid + '" as payment reference and collect your official GTR receipt.';
}

function sanitizeAssistantActions_(rawActions, userRole, assignedZone) {
  var out = [];
  if (!Array.isArray(rawActions)) return out;
  for (var i = 0; i < rawActions.length && out.length < 4; i++) {
    var act = rawActions[i];
    if (!act || !act.type || !act.label) continue;
    var t = String(act.type);
    if (userRole === 'collector') {
      if (t === 'switch_zone') continue;
      if (t === 'navigate_tab' && String(act.tab || '') === 'settings') continue;
      if (act.zone && String(act.zone).trim().toLowerCase() !== String(assignedZone).trim().toLowerCase()) continue;
    }
    out.push({
      type: t,
      label: String(act.label),
      tab: act.tab ? String(act.tab) : '',
      zone: act.zone ? String(act.zone) : '',
      statusFilter: act.statusFilter ? String(act.statusFilter) : '',
      search: act.search ? String(act.search) : '',
      compoundId: act.compoundId ? String(act.compoundId) : ''
    });
  }
  return out;
}

function answerFromLedgerContextLocally_(question, userRole, assignedZone, activeZone, settings, permittedZonesSummary, scoredCandidates, fallbackNote) {
  var q = String(question || '').toLowerCase();
  var targetZone = userRole === 'manager' ? (activeZone || assignedZone) : assignedZone;

  var wantsInvoice = q.indexOf('invoice') !== -1 || q.indexOf('demand') !== -1 || q.indexOf('bill') !== -1 || q.indexOf('owe') !== -1 || q.indexOf('owing') !== -1 || q.indexOf('arrear') !== -1 || q.indexOf('balance') !== -1 || q.indexOf('unpaid') !== -1;
  var suggestedAction = wantsInvoice ? 'invoice' : 'detail';

  var minVal = Number(settings.minimumValuation) || 500000;
  var vrFactor = Number(settings.vrRateFactor) || 0.004;
  var crFactor = Number(settings.crRateFactor) || 0.01;
  var vrRate = Number(settings.residentialRate) || Math.round(minVal * vrFactor);
  var crRate = Number(settings.commercialRate) || Math.round(minVal * crFactor);
  var elRate = Number(settings.estatePlotRate) || 400;
  var dueDateStr = String(settings.demandNoteDueDate || '30th June 2026');

  var lines = [];
  var refs = [];
  var seenRefs = {};
  var actions = [];
  var followUps = [];
  var draftMessage = '';

  function addRef(rec) {
    if (!rec || !rec.compoundId || refs.length >= 6) return;
    var key = String(rec.zone || targetZone) + '::' + String(rec.compoundId);
    if (seenRefs[key]) return;
    seenRefs[key] = true;
    refs.push({
      zone: String(rec.zone || targetZone),
      compoundId: String(rec.compoundId),
      particulars: String(rec.particulars || 'Property Owner'),
      suggestedAction: suggestedAction
    });
  }

  function addAction(act) {
    if (!act || !act.type || !act.label || actions.length >= 4) return;
    actions.push(act);
  }

  // 1. Collect matched & top unpaid candidates
  var matched = [];
  var unpaidTop = [];
  for (var i = 0; i < scoredCandidates.length; i++) {
    var cand = scoredCandidates[i];
    if (!cand || !cand.payload) continue;
    if (cand.score >= 20) {
      matched.push(cand.payload);
    }
    if (Number(cand.payload.balance) > 0 && unpaidTop.length < 6) {
      unpaidTop.push(cand.payload);
    }
  }
  var primaryRec = matched.length > 0 ? matched[0] : (unpaidTop.length > 0 ? unpaidTop[0] : null);

  // 2. Greetings / Help / Capabilities
  var isGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|help|what can you do)\b/.test(q);
  if (isGreeting) {
    lines.push('I am your interactive BAC Revenue & Operations Assistant (' + (userRole === 'manager' ? 'Manager · All Zones' : ('Collector · ' + assignedZone + ' Zone')) + ').');
    lines.push('Here is what I can do for you right now:');
    lines.push('- Look up compounds, arrears, or zone totals and open Invoices, Receipts, or Edit modals.');
    lines.push('- Filter the ledger (e.g., "Filter pending accounts") or open Registration.');
    lines.push('- Calculate VR, CR, or E/L property rates (e.g., "Calculate 2 VR and 1 CR").');
    lines.push('- Draft SMS / WhatsApp payment reminders ready to copy.');
    addAction({ type: 'filter_ledger', label: 'Show Pending Bills', zone: targetZone, statusFilter: 'PENDING' });
    addAction({ type: 'open_add_property', label: '+ Register Compound', zone: targetZone });
    addAction({ type: 'navigate_tab', label: 'Open Analytics', tab: 'analytics' });
    followUps.push('Filter pending accounts in ' + targetZone + ' Zone');
    followUps.push('Calculate annual rates for 2 VR and 1 CR');
    followUps.push('Draft SMS reminder for top unpaid compound');
  }

  // 3. Interactive Rate Calculator (e.g. "calculate 2 vr and 1 cr", "3 e/l plots")
  var asksCalc = q.indexOf('calculate') !== -1 || q.indexOf('estimate') !== -1 || q.indexOf('how much') !== -1 || /\b\d+\s*(vr|cr|e\/l|el|plot)/.test(q);
  var vrMatch = q.match(/(\d+)\s*(?:vr|residential)/);
  var crMatch = q.match(/(\d+)\s*(?:cr|commercial)/);
  var elMatch = q.match(/(\d+)\s*(?:e\/l|el|estate|plot)/);
  if (asksCalc && (vrMatch || crMatch || elMatch)) {
    var uVr = vrMatch ? parseInt(vrMatch[1], 10) : 0;
    var uCr = crMatch ? parseInt(crMatch[1], 10) : 0;
    var uEl = elMatch ? parseInt(elMatch[1], 10) : 0;
    var cVr = uVr * vrRate;
    var cCr = uCr * crRate;
    var cEl = uEl * elRate;
    var cTotal = cVr + cCr + cEl;
    lines.push((lines.length > 0 ? '\n' : '') + 'Interactive Property Rate Calculation:');
    if (uVr > 0) lines.push('- Residential (VR): ' + uVr + ' unit(s) \u00d7 ' + formatGmdPdf_(vrRate) + ' (' + vrFactor.toFixed(3) + ' of ' + formatGmdPdf_(minVal) + ') = ' + formatGmdPdf_(cVr));
    if (uCr > 0) lines.push('- Commercial (CR): ' + uCr + ' unit(s) \u00d7 ' + formatGmdPdf_(crRate) + ' (' + crFactor.toFixed(3) + ' of ' + formatGmdPdf_(minVal) + ') = ' + formatGmdPdf_(cCr));
    if (uEl > 0) lines.push('- Estate / Leasehold (E/L): ' + uEl + ' plot(s) \u00d7 ' + formatGmdPdf_(elRate) + ' fixed = ' + formatGmdPdf_(cEl));
    lines.push('Estimated Annual Rate Total: ' + formatGmdPdf_(cTotal) + '.');
    addAction({ type: 'open_add_property', label: '+ Register New Compound', zone: targetZone });
    followUps.push('Explain VR, CR, and E/L statutory rules');
  }

  // 4. Draft SMS / WhatsApp / Demand Notice Letter
  var asksDraft = q.indexOf('draft') !== -1 || q.indexOf('sms') !== -1 || q.indexOf('whatsapp') !== -1 || q.indexOf('message') !== -1 || q.indexOf('reminder') !== -1 || q.indexOf('letter') !== -1 || q.indexOf('write') !== -1;
  if (asksDraft) {
    if (primaryRec) {
      draftMessage = buildInteractiveDraftNotice_(primaryRec, settings, targetZone);
      lines.push((lines.length > 0 ? '\n' : '') + 'I prepared a ready-to-copy payment reminder for ' + primaryRec.compoundId + ' (' + primaryRec.particulars + '). Use "Copy Draft" below to send via SMS or WhatsApp.');
      addRef(primaryRec);
      addAction({ type: 'open_invoice', label: 'Open Invoice \u00b7 ' + primaryRec.compoundId, zone: primaryRec.zone || targetZone, compoundId: primaryRec.compoundId });
      addAction({ type: 'open_payment', label: 'Record Payment \u00b7 ' + primaryRec.compoundId, zone: primaryRec.zone || targetZone, compoundId: primaryRec.compoundId });
    } else {
      draftMessage = buildInteractiveDraftNotice_({ compoundId: '[COMPOUND_ID]', zone: targetZone, particulars: 'Valued Taxpayer', balance: 2000 }, settings, targetZone);
      lines.push((lines.length > 0 ? '\n' : '') + 'I prepared a BAC payment reminder template below. Specify a Compound ID (e.g. "Draft SMS reminder for JB0001") to pre-fill exact owner details.');
    }
  }

  // 5. Interactive Workspace Commands (Filter, Switch Zone, Register, Pay, Edit, Receipt)
  var asksAddProp = q.indexOf('register') !== -1 || q.indexOf('add new') !== -1 || q.indexOf('create compound') !== -1 || q.indexOf('new property') !== -1;
  if (asksAddProp) {
    lines.push((lines.length > 0 ? '\n' : '') + 'Click "+ Register New Compound" below to open the Property Registration form for ' + targetZone + ' Zone.');
    addAction({ type: 'open_add_property', label: '+ Register New Compound', zone: targetZone });
  }

  var asksFilter = q.indexOf('filter') !== -1 || q.indexOf('show pending') !== -1 || q.indexOf('show unpaid') !== -1 || q.indexOf('show partial') !== -1 || q.indexOf('show paid') !== -1 || q.indexOf('show arrears') !== -1;
  if (asksFilter) {
    var fType = 'PENDING';
    if (q.indexOf('partial') !== -1) fType = 'PARTIAL';
    else if (q.indexOf('paid') !== -1 && q.indexOf('unpaid') === -1) fType = 'PAID';
    else if (q.indexOf('arrear') !== -1) fType = 'ARREARS';
    lines.push((lines.length > 0 ? '\n' : '') + 'Click below to filter the ' + targetZone + ' Ledger to ' + fType + ' accounts.');
    addAction({ type: 'filter_ledger', label: 'Filter ' + fType + ' in ' + targetZone, zone: targetZone, statusFilter: fType });
  }

  var asksPay = q.indexOf('record payment') !== -1 || q.indexOf('collect') !== -1 || q.indexOf('pay ') === 0 || q.indexOf('make payment') !== -1;
  if (asksPay && primaryRec) {
    addAction({ type: 'open_payment', label: 'Record Payment \u00b7 ' + primaryRec.compoundId, zone: primaryRec.zone || targetZone, compoundId: primaryRec.compoundId });
  }

  var asksEdit = q.indexOf('edit ') !== -1 || q.indexOf('update ') !== -1;
  if (asksEdit && primaryRec) {
    addAction({ type: 'open_edit', label: 'Edit Compound \u00b7 ' + primaryRec.compoundId, zone: primaryRec.zone || targetZone, compoundId: primaryRec.compoundId });
  }

  // Manager zone switching command
  if (userRole === 'manager' && (q.indexOf('switch') !== -1 || q.indexOf('open ') !== -1 || q.indexOf('go to') !== -1)) {
    for (var zn = 0; zn < permittedZonesSummary.length; zn++) {
      var zCandidate = String(permittedZonesSummary[zn].zone || '');
      if (zCandidate && q.indexOf(zCandidate.toLowerCase()) !== -1) {
        addAction({ type: 'switch_zone', label: 'Switch to ' + zCandidate + ' Zone', zone: zCandidate });
        break;
      }
    }
  }

  // 6. Step-by-step How-To Guidance
  if (q.indexOf('how do i') !== -1 || q.indexOf('how to') !== -1 || q.indexOf('guide') !== -1) {
    if (q.indexOf('pay') !== -1 || q.indexOf('gtr') !== -1 || q.indexOf('receipt') !== -1) {
      lines.push((lines.length > 0 ? '\n' : '') + 'How to Record a Payment & Issue a GTR Receipt:\n1. Locate the compound in the Ledger (or ask me for it).\n2. Click "Pay" to open the Payment Modal, enter the amount in GMD and method (Cash/Bank/Mobile Money).\n3. Click "Confirm & Generate GTR" — the Google Sheet, PaymentLogs, ActivityLogs, and sequential GTR receipt update automatically.');
    } else if (q.indexOf('plus code') !== -1 || q.indexOf('map') !== -1) {
      lines.push((lines.length > 0 ? '\n' : '') + 'Google Plus Codes & Map View:\nEnter full or short Plus Codes (e.g. 78XV+VG9) in the Compound modal. The portal automatically recovers Greater Banjul/Brikama coordinates and plots Paid, Partial, and Pending pins on the Map view.');
    }
  }

  // 7. Statutory valuation rules (unless already printed from calculator)
  var asksRates = !asksCalc && (q.indexOf('rate') !== -1 || q.indexOf('valuation') !== -1 || q.indexOf('vr') !== -1 || q.indexOf('cr') !== -1 || q.indexOf('e/l') !== -1 || q.indexOf('estate') !== -1 || q.indexOf('percent') !== -1 || q.indexOf('tariff') !== -1 || q.indexOf('due date') !== -1 || q.indexOf('minimum') !== -1);
  if (asksRates) {
    lines.push((lines.length > 0 ? '\n' : '') + 'BAC Statutory Property Valuation & Rates (' + String(settings.fiscalYear || '2026') + '):');
    lines.push('- Residential (VR): ' + vrFactor.toFixed(3) + ' of ' + formatGmdPdf_(minVal) + ' minimum valuation = ' + formatGmdPdf_(vrRate) + ' per VR unit.');
    lines.push('- Commercial (CR): ' + crFactor.toFixed(3) + ' of ' + formatGmdPdf_(minVal) + ' minimum valuation = ' + formatGmdPdf_(crRate) + ' per CR unit.');
    lines.push('- Estate / Leasehold Plot (E/L): Fixed fee of ' + formatGmdPdf_(elRate) + ' per plot (no minimum valuation or percentage).');
    lines.push('- Statutory Invoice Due Date: ' + dueDateStr + '.');
  }

  // 8. Ledger Matches & Summaries
  var asksSummary = q.indexOf('summary') !== -1 || q.indexOf('total') !== -1 || q.indexOf('collect') !== -1 || q.indexOf('revenue') !== -1 || q.indexOf('overview') !== -1 || q.indexOf('report') !== -1 || q.indexOf('how many') !== -1 || q.indexOf('count') !== -1 || q.indexOf('compare') !== -1 || q.indexOf('zone') !== -1;

  if (!asksDraft && matched.length > 0) {
    lines.push((lines.length > 0 ? '\n' : '') + 'Matching Ledger Records (' + Math.min(matched.length, 6) + ' shown):');
    for (var m = 0; m < Math.min(6, matched.length); m++) {
      var rec = matched[m];
      lines.push(
        '- ' + rec.compoundId + ' (' + rec.zone + ') \u2014 ' + rec.particulars +
        ' | Category: ' + (rec.category || 'Standard') +
        ' | Arrears: ' + formatGmdPdf_(rec.arrearsAmount) +
        ' | Annual: ' + formatGmdPdf_(rec.annualRate) +
        ' | Total: ' + formatGmdPdf_(rec.totalAmount) +
        ' | Paid: ' + formatGmdPdf_(rec.amountPaid) +
        ' | Balance: ' + formatGmdPdf_(rec.balance) +
        ' | Status: ' + (rec.status || 'Pending') +
        (rec.tel ? (' | Tel: ' + rec.tel) : '')
      );
      addRef(rec);
    }
    if (matched[0]) {
      followUps.push('Draft SMS reminder for ' + matched[0].compoundId);
    }
  }

  if (asksSummary || (lines.length === 0 && permittedZonesSummary.length > 0)) {
    var grandBilled = 0;
    var grandCollected = 0;
    var grandBalance = 0;
    var grandProps = 0;
    var highestBalZone = null;

    lines.push((lines.length > 0 ? '\n' : '') + (userRole === 'manager' ? 'Zone Revenue Summary (All Permitted Zones):' : ('Zone Revenue Summary (' + assignedZone + '):')));
    for (var z = 0; z < permittedZonesSummary.length; z++) {
      var zs = permittedZonesSummary[z];
      grandBilled += Number(zs.totalBilledGMD) || 0;
      grandCollected += Number(zs.totalCollectedGMD) || 0;
      grandBalance += Number(zs.totalBalanceGMD) || 0;
      grandProps += Number(zs.propertyCount) || 0;
      if (!highestBalZone || (Number(zs.totalBalanceGMD) || 0) > (Number(highestBalZone.totalBalanceGMD) || 0)) {
        highestBalZone = zs;
      }
      lines.push(
        '- ' + zs.zone + ': ' + zs.propertyCount + ' properties | Billed ' + formatGmdPdf_(zs.totalBilledGMD) +
        ' | Collected ' + formatGmdPdf_(zs.totalCollectedGMD) +
        ' | Balance ' + formatGmdPdf_(zs.totalBalanceGMD) +
        ' (Paid: ' + zs.paidCount + ', Partial: ' + zs.partialCount + ', Pending: ' + zs.pendingCount + ')'
      );
    }
    if (permittedZonesSummary.length > 1) {
      lines.push('Council Total: ' + grandProps + ' properties | Billed ' + formatGmdPdf_(grandBilled) + ' | Collected ' + formatGmdPdf_(grandCollected) + ' | Outstanding ' + formatGmdPdf_(grandBalance) + '.');
      if (highestBalZone) {
        lines.push('Highest Outstanding Balance Zone: ' + highestBalZone.zone + ' (' + formatGmdPdf_(highestBalZone.totalBalanceGMD) + ').');
        if (userRole === 'manager') {
          addAction({ type: 'switch_zone', label: 'Open ' + highestBalZone.zone + ' Zone', zone: highestBalZone.zone });
        }
      }
    }
  }

  if (!isGreeting && !asksDraft && !asksCalc && matched.length === 0 && unpaidTop.length > 0) {
    lines.push((lines.length > 0 ? '\n' : '') + 'Top Accounts with Outstanding Balances:');
    for (var u = 0; u < Math.min(5, unpaidTop.length); u++) {
      var uRec = unpaidTop[u];
      lines.push(
        '- ' + uRec.compoundId + ' (' + uRec.zone + ') \u2014 ' + uRec.particulars +
        ' | Total: ' + formatGmdPdf_(uRec.totalAmount) +
        ' | Balance: ' + formatGmdPdf_(uRec.balance) +
        ' | Status: ' + (uRec.status || 'Pending')
      );
      addRef(uRec);
    }
  }

  if (lines.length === 0) {
    lines.push('I did not find a direct compound match in ' + (userRole === 'manager' ? 'your zones' : assignedZone) + '. You can search by Compound ID (e.g. JB0001), ask me to filter Pending bills, calculate VR/CR/E/L rates, or draft an SMS reminder.');
    addAction({ type: 'filter_ledger', label: 'Filter Pending Bills', zone: targetZone, statusFilter: 'PENDING' });
  }

  if (followUps.length === 0) {
    if (unpaidTop[0]) {
      followUps.push('Draft SMS reminder for ' + unpaidTop[0].compoundId);
    }
    followUps.push('Filter pending accounts in ' + targetZone + ' Zone');
    followUps.push('Calculate rates for 1 CR + 2 VR');
  }

  if (fallbackNote) {
    lines.push('\n[Note: ' + fallbackNote + ']');
  }

  return {
    answer: lines.join('\n'),
    draftMessage: draftMessage,
    referencedRecords: refs,
    suggestedActions: sanitizeAssistantActions_(actions, userRole, assignedZone),
    followUpSuggestions: followUps.slice(0, 3)
  };
}

function askGeminiAssistant(request) {
  try {
    var req = request || {};
    var question = String(req.question || '').trim();
    if (!question) {
      return { success: false, error: 'Please enter a question for the BAC Interactive Assistant.' };
    }

    var userRole = String(req.userRole || 'collector').toLowerCase() === 'manager' ? 'manager' : 'collector';
    var assignedZone = String(req.assignedZone || req.activeZone || getDefaultZone_()).trim();
    var activeZone = String(req.activeZone || assignedZone).trim();
    var userName = String(req.userName || 'Council Officer');
    var staffId = String(req.staffId || 'STAFF');

    var settings = getSettings().settings || DEFAULT_SETTINGS;
    var ss = getSpreadsheetOrNull();

    var permittedZonesSummary = [];
    var allCandidates = [];
    var questionLower = question.toLowerCase();
    var rawTokens = questionLower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/);
    var tokens = [];
    for (var t = 0; t < rawTokens.length; t++) {
      if (rawTokens[t].length >= 2) tokens.push(rawTokens[t]);
    }

    if (ss) {
      var zonesList = userRole === 'manager' ? (getZones().zones || [activeZone]) : [assignedZone];
      for (var z = 0; z < zonesList.length; z++) {
        var zName = String(zonesList[z] || '').trim();
        if (!zName) continue;
        try {
          var parsedZone = getZoneParsedRecords_(ss, zName);
          var recs = parsedZone.records || [];
          var m = parsedZone.metrics || {};
          var arrearsSum = 0;
          var arrearsCnt = 0;
          for (var r = 0; r < recs.length; r++) {
            var item = recs[r];
            var arrAmt = Number(item.arrearsAmount) || 0;
            arrearsSum += arrAmt;
            if (arrAmt > 0) arrearsCnt++;
            allCandidates.push({
              score: scoreAssistantRecord_(item, tokens, questionLower),
              balance: Number(item.balance) || 0,
              payload: {
                zone: parsedZone.actualZoneName,
                compoundId: item.compoundId || ('Row-' + (item.rowNumber || r + 2)),
                particulars: item.particulars || 'Property Owner',
                careOf: item.careOf || '',
                tel: item.tel || '',
                category: item.cr > 0 ? ('CR ' + item.cr) : (item.vr > 0 ? ('VR ' + item.vr) : (item.elPlot > 0 ? ('E/L ' + item.elPlot) : 'Standard')),
                plusCode: item.plusCode || '',
                arrearsDuration: item.arrearsDuration || '',
                arrearsAmount: arrAmt,
                annualRate: Number(item.amount2026) || 0,
                totalAmount: Number(item.totalAmount) || 0,
                amountPaid: Number(item.amountPaid) || 0,
                balance: Number(item.balance) || 0,
                status: item.status || 'Pending',
                gtrNo: item.gtrNo || ''
              }
            });
          }
          permittedZonesSummary.push({
            zone: parsedZone.actualZoneName,
            propertyCount: m.totalProperties || recs.length,
            totalBilledGMD: m.totalBilled || 0,
            totalCollectedGMD: m.totalCollected || 0,
            totalBalanceGMD: m.totalBalance || 0,
            totalArrearsGMD: arrearsSum,
            arrearsCount: arrearsCnt,
            paidCount: m.paidCount || 0,
            partialCount: m.partialCount || 0,
            pendingCount: m.pendingCount || 0
          });
        } catch (zoneErr) {
          Logger.log('Assistant zone skip (' + zName + '): ' + zoneErr.toString());
        }
      }
    }

    if (allCandidates.length === 0 && Array.isArray(req.fallbackRecords)) {
      for (var fb = 0; fb < req.fallbackRecords.length; fb++) {
        var fRec = req.fallbackRecords[fb] || {};
        if (userRole === 'collector' && fRec.zone && String(fRec.zone).toLowerCase() !== assignedZone.toLowerCase()) {
          continue;
        }
        allCandidates.push({
          score: scoreAssistantRecord_(fRec, tokens, questionLower),
          balance: Number(fRec.balance) || 0,
          payload: {
            zone: fRec.zone || activeZone,
            compoundId: fRec.compoundId || '',
            particulars: fRec.particulars || 'Property Owner',
            careOf: fRec.careOf || '',
            tel: fRec.tel || '',
            category: fRec.category || (fRec.cr > 0 ? ('CR ' + fRec.cr) : (fRec.vr > 0 ? ('VR ' + fRec.vr) : (fRec.elPlot > 0 ? ('E/L ' + fRec.elPlot) : 'Standard'))),
            plusCode: fRec.plusCode || '',
            arrearsDuration: fRec.arrearsDuration || '',
            arrearsAmount: Number(fRec.arrearsAmount) || 0,
            annualRate: Number(fRec.annualRate || fRec.amount2026) || 0,
            totalAmount: Number(fRec.totalAmount) || 0,
            amountPaid: Number(fRec.amountPaid) || 0,
            balance: Number(fRec.balance) || 0,
            status: fRec.status || 'Pending',
            gtrNo: fRec.gtrNo || ''
          }
        });
      }
    }

    allCandidates.sort(function(a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return b.balance - a.balance;
    });

    var topCandidates = [];
    for (var c = 0; c < Math.min(45, allCandidates.length); c++) {
      topCandidates.push(allCandidates[c].payload);
    }

    var apiKey = resolveGeminiApiKey_();
    if (!apiKey) {
      var localRes = answerFromLedgerContextLocally_(question, userRole, assignedZone, activeZone, settings, permittedZonesSummary, allCandidates, '');
      return {
        success: true,
        mode: 'local-ledger',
        answer: localRes.answer,
        draftMessage: localRes.draftMessage,
        referencedRecords: localRes.referencedRecords,
        suggestedActions: localRes.suggestedActions,
        followUpSuggestions: localRes.followUpSuggestions
      };
    }

    var systemInstruction = [
      'You are the interactive Brikama Area Council (BAC) Revenue & Operations Assistant for council officers in West Coast Region, The Gambia.',
      'Active Officer: ' + userName + ' (' + staffId + '), Role: ' + userRole + '.',
      userRole === 'manager'
        ? 'Access Scope: MANAGER - authorized to inspect all permitted collection zones, switch zones, and open Analytics/Settings.'
        : 'Access Scope: COLLECTOR - strictly locked to "' + assignedZone + '" zone. NEVER switch zones, open Settings, or invent records from other zones.',
      'Statutory Valuation Rules (always quote figures in "GMD XXX", never "D XXX"):',
      '- Residential (VR): ' + (Number(settings.vrRateFactor) || 0.004).toFixed(3) + ' of GMD ' + (Number(settings.minimumValuation) || 500000).toLocaleString() + ' minimum valuation = GMD ' + (Number(settings.residentialRate) || 2000).toLocaleString() + ' per VR unit.',
      '- Commercial (CR): ' + (Number(settings.crRateFactor) || 0.01).toFixed(3) + ' of GMD ' + (Number(settings.minimumValuation) || 500000).toLocaleString() + ' minimum valuation = GMD ' + (Number(settings.commercialRate) || 5000).toLocaleString() + ' per CR unit.',
      '- Estate / Leasehold Plot (E/L): Fixed fee of GMD ' + (Number(settings.estatePlotRate) || 400).toLocaleString() + ' per plot (no minimum valuation, no percentage calculation).',
      'Interactive Capabilities:',
      '- Guide officers conversationally, calculate VR/CR/E/L rate estimates, and draft SMS/WhatsApp reminders or formal notices in draftMessage.',
      '- Populate suggestedActions (up to 4) using valid types: navigate_tab, switch_zone (MANAGER ONLY), filter_ledger, open_add_property, open_payment, open_edit, open_invoice, open_detail, open_receipt.',
      '- Include cited compounds from candidateRecords in referencedRecords and provide 2-3 followUpSuggestions.',
      '- Do not fabricate compound IDs, amounts, or phone numbers.'
    ].join('\n');

    var promptPayload = {
      officerQuestion: question,
      recentConversation: Array.isArray(req.history) ? req.history.slice(-6) : [],
      rateSettings: {
        fiscalYear: settings.fiscalYear || '2026',
        minimumValuation: Number(settings.minimumValuation) || 500000,
        vrRateFactor: Number(settings.vrRateFactor) || 0.004,
        crRateFactor: Number(settings.crRateFactor) || 0.01,
        residentialRate: Number(settings.residentialRate) || 2000,
        commercialRate: Number(settings.commercialRate) || 5000,
        estatePlotRate: Number(settings.estatePlotRate) || 400,
        demandNoteDueDate: settings.demandNoteDueDate || '30th June 2026'
      },
      permittedZonesSummary: permittedZonesSummary,
      candidateRecords: topCandidates
    };

    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=' + encodeURIComponent(apiKey);
    var body = {
      system_instruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: JSON.stringify(promptPayload) }]
        }
      ],
      generationConfig: {
        thinkingConfig: { thinkingLevel: 'LOW' },
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            answer: { type: 'STRING' },
            draftMessage: { type: 'STRING' },
            referencedRecords: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  zone: { type: 'STRING' },
                  compoundId: { type: 'STRING' },
                  particulars: { type: 'STRING' },
                  suggestedAction: { type: 'STRING', enum: ['invoice', 'detail'] }
                },
                required: ['zone', 'compoundId', 'particulars', 'suggestedAction']
              }
            },
            suggestedActions: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  type: { type: 'STRING' },
                  label: { type: 'STRING' },
                  tab: { type: 'STRING' },
                  zone: { type: 'STRING' },
                  statusFilter: { type: 'STRING' },
                  search: { type: 'STRING' },
                  compoundId: { type: 'STRING' }
                },
                required: ['type', 'label']
              }
            },
            followUpSuggestions: {
              type: 'ARRAY',
              items: { type: 'STRING' }
            }
          },
          required: ['answer', 'referencedRecords', 'suggestedActions', 'followUpSuggestions']
        }
      }
    };

    try {
      var resp = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(body),
        muteHttpExceptions: true
      });

      var code = resp.getResponseCode();
      var respText = resp.getContentText() || '{}';
      var respJson = JSON.parse(respText);

      if (code < 200 || code >= 300) {
        var apiErr = (respJson && respJson.error && respJson.error.message) ? respJson.error.message : ('Gemini HTTP ' + code);
        var httpFallback = answerFromLedgerContextLocally_(question, userRole, assignedZone, activeZone, settings, permittedZonesSummary, allCandidates, 'Gemini upstream returned (' + apiErr + '); answered via Built-in Interactive BAC Assistant.');
        return {
          success: true,
          mode: 'local-ledger',
          answer: httpFallback.answer,
          draftMessage: httpFallback.draftMessage,
          referencedRecords: httpFallback.referencedRecords,
          suggestedActions: httpFallback.suggestedActions,
          followUpSuggestions: httpFallback.followUpSuggestions
        };
      }

      var candidateText = '';
      if (respJson && respJson.candidates && respJson.candidates[0] && respJson.candidates[0].content && respJson.candidates[0].content.parts) {
        var parts = respJson.candidates[0].content.parts;
        for (var p = 0; p < parts.length; p++) {
          if (parts[p] && parts[p].text) {
            candidateText += parts[p].text;
          }
        }
      }

      var parsedOut = {};
      try {
        parsedOut = JSON.parse(candidateText || '{}');
      } catch (eParse) {
        parsedOut = { answer: candidateText || 'No response generated.', referencedRecords: [], suggestedActions: [], followUpSuggestions: [] };
      }

      var refs = Array.isArray(parsedOut.referencedRecords) ? parsedOut.referencedRecords.slice(0, 6) : [];
      if (userRole === 'collector') {
        var filteredRefs = [];
        for (var k = 0; k < refs.length; k++) {
          if (!refs[k].zone || String(refs[k].zone).trim().toLowerCase() === assignedZone.toLowerCase()) {
            filteredRefs.push(refs[k]);
          }
        }
        refs = filteredRefs;
      }

      return {
        success: true,
        mode: 'gemini',
        answer: String(parsedOut.answer || 'No response generated from ledger context.'),
        draftMessage: parsedOut.draftMessage ? String(parsedOut.draftMessage).trim() : '',
        referencedRecords: refs,
        suggestedActions: sanitizeAssistantActions_(parsedOut.suggestedActions, userRole, assignedZone),
        followUpSuggestions: Array.isArray(parsedOut.followUpSuggestions) ? parsedOut.followUpSuggestions.slice(0, 3) : []
      };
    } catch (fetchErr) {
      var errStr = fetchErr.toString();
      var friendlyNote = (errStr.indexOf('script.external_request') !== -1 || errStr.indexOf('UrlFetchApp') !== -1 || errStr.indexOf('permission') !== -1)
        ? 'One-time Apps Script External Request authorization needed for live Gemini calls: open Extensions -> Apps Script, select "authorizeAllServices" at the top, click Run -> Review permissions -> Allow, then Deploy -> Manage deployments -> Edit -> New version. Answered below via Built-in Interactive BAC Assistant.'
        : ('Gemini request failed (' + errStr + '); answered via Built-in Interactive BAC Assistant.');
      var netFallback = answerFromLedgerContextLocally_(question, userRole, assignedZone, activeZone, settings, permittedZonesSummary, allCandidates, friendlyNote);
      return {
        success: true,
        mode: 'local-ledger',
        answer: netFallback.answer,
        draftMessage: netFallback.draftMessage,
        referencedRecords: netFallback.referencedRecords,
        suggestedActions: netFallback.suggestedActions,
        followUpSuggestions: netFallback.followUpSuggestions
      };
    }
  } catch (err) {
    return {
      success: false,
      error: 'Assistant request failed: ' + err.toString()
    };
  }
}
