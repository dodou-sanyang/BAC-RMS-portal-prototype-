import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User } from 'firebase/auth';
import { initialZones, initialSettings } from './data/initialData';
import { ActivityLogEntry, AssistantQuickAction, CompoundProperty, CouncilSettings, StaffAccount, ZoneLedger } from './types';
import { StatsCards } from './components/StatsCards';
import {
  PropertyTable,
  LedgerViewMode,
  BatchSelectedRecord,
  getBatchSelectionKey
} from './components/PropertyTable';
import { PropertyMapView } from './components/PropertyMapView';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { LoginScreen } from './components/LoginScreen';
import { PaymentModal } from './components/PaymentModal';
import { DemandNoteModal } from './components/DemandNoteModal';
import { BatchDemandNoteModal } from './components/BatchDemandNoteModal';
import { ReceiptModal } from './components/ReceiptModal';
import { PropertyModal } from './components/PropertyModal';
import { GasCodeModal } from './components/GasCodeModal';
import { GoogleSheetsSyncModal } from './components/GoogleSheetsSyncModal';
import { ConfirmSheetWriteModal, PendingSheetWrite } from './components/ConfirmSheetWriteModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { GeminiAssistantWidget } from './components/GeminiAssistantWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CouncilEmblem } from './utils/councilEmblem';
import { normalizeCouncilSettings } from './utils/valuation';
import {
  loadSavedStaffAccounts,
  saveStaffAccountsLocally,
  loadActiveSessionUser,
  saveActiveSessionUser,
  normalizeStaffAccounts
} from './services/staffAuth';
import {
  initAuth,
  googleSignIn,
  getAccessToken,
  logout as googleLogout
} from './services/googleAuth';
import {
  readSpreadsheetLedger,
  writePaymentToGoogleSheet,
  appendPropertyToGoogleSheet,
  updatePropertyToGoogleSheet,
  pushZoneRecordsToGoogleSheet,
  createNewCouncilSpreadsheet,
  saveSettingsToGoogleSheet,
  saveStaffToGoogleSheet,
  appendActivityLogToGoogleSheet,
  SheetTabMeta,
  SheetColumnMap,
  DEFAULT_COLUMN_MAP
} from './services/googleSheetsApi';
import {
  fetchAllZonesFromSheet,
  recordPaymentInSheet,
  createPropertyInSheet,
  updatePropertyInSheet,
  saveSettingsInSheet,
  saveStaffInSheet,
  parseLedgerCsv,
  buildTemplateCsv
} from './services/sheetsBridge';
import {
  Search,
  Plus,
  FileSpreadsheet,
  FileCode,
  Download,
  RotateCcw,
  CheckCircle,
  RefreshCw,
  Upload,
  Link2,
  AlertTriangle,
  BarChart3,
  TableProperties,
  Settings,
  LayoutList,
  Columns3,
  LogOut,
  Shield,
  MapPin,
  Map as MapIcon
} from 'lucide-react';

const LOCAL_STORAGE_KEY_ZONES = 'bac_property_rates_zones_v2';
const LOCAL_STORAGE_KEY_SETTINGS = 'bac_property_rates_settings_v2';
const LOCAL_STORAGE_KEY_DEPLOYED_URL = 'bac_property_rates_deployed_url_v1';
const LOCAL_STORAGE_KEY_SPREADSHEET_ID = 'bac_google_spreadsheet_id_v1';
const LOCAL_STORAGE_KEY_ACTIVITY_LOG = 'bac_property_rates_activity_log_v1';

function toFiniteNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined || val === '') return 0;
  const parsed = Number(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeProperty(raw: unknown, idx: number): CompoundProperty {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const arrearsAmount = toFiniteNumber(r.arrearsAmount);
  const amount2026 = toFiniteNumber(r.amount2026);
  const rawTotal = toFiniteNumber(r.totalAmount);
  const totalAmount = rawTotal === 0 && (arrearsAmount > 0 || amount2026 > 0)
    ? arrearsAmount + amount2026
    : rawTotal;
  const amountPaid = toFiniteNumber(r.amountPaid);
  const balance = Math.max(
    0,
    totalAmount > 0 ? totalAmount - amountPaid : toFiniteNumber(r.balance)
  );
  let status = String(r.status ?? '').trim();
  if (!status || status.toLowerCase() === 'pending') {
    if (amountPaid >= totalAmount && totalAmount > 0) status = 'Paid';
    else if (amountPaid > 0 && amountPaid < totalAmount) status = 'Partial';
    else status = 'Pending';
  }

  return {
    rowNumber: typeof r.rowNumber === 'number' && Number.isFinite(r.rowNumber) ? r.rowNumber : idx + 2,
    compoundId: String(r.compoundId ?? '').trim(),
    particulars: String(r.particulars ?? '').trim(),
    careOf: String(r.careOf ?? '').trim(),
    tel: String(r.tel ?? '').trim(),
    vr: Math.trunc(toFiniteNumber(r.vr)),
    cr: Math.trunc(toFiniteNumber(r.cr)),
    elPlot: Math.trunc(toFiniteNumber(r.elPlot)),
    plusCode: String(r.plusCode ?? '').trim(),
    invoiceDate: String(r.invoiceDate ?? '').trim(),
    arrearsDuration: String(r.arrearsDuration ?? '').trim(),
    arrearsAmount,
    amount2026,
    totalAmount,
    amountPaid,
    paidDate: String(r.paidDate ?? '').trim(),
    gtrNo: String(r.gtrNo ?? '').trim(),
    receiptNo: String(r.receiptNo ?? '').trim(),
    balance,
    status,
    notes: String(r.notes ?? '').trim()
  };
}

function normalizeZonesLedger(rawZones: unknown): ZoneLedger {
  if (!rawZones || typeof rawZones !== 'object' || Array.isArray(rawZones)) {
    return initialZones;
  }
  const normalized: ZoneLedger = {};
  Object.entries(rawZones as Record<string, unknown>).forEach(([zoneKey, records]) => {
    const cleanKey = String(zoneKey ?? '').trim();
    if (!cleanKey) return;
    normalized[cleanKey] = Array.isArray(records)
      ? records.filter((item) => item !== null && item !== undefined).map((item, idx) => normalizeProperty(item, idx))
      : [];
  });
  return Object.keys(normalized).length > 0 ? normalized : initialZones;
}

export default function App() {
  const [zones, setZones] = useState<ZoneLedger>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_ZONES);
      if (saved) return normalizeZonesLedger(JSON.parse(saved));
    } catch (e) {
      console.error('Failed to load saved zones', e);
    }
    return normalizeZonesLedger(initialZones);
  });

  const [settings, setSettings] = useState<CouncilSettings>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_SETTINGS);
      if (saved) return normalizeCouncilSettings(JSON.parse(saved));
    } catch (e) {
      console.error('Failed to load saved settings', e);
    }
    return normalizeCouncilSettings(initialSettings);
  });

  const [deployedUrl, setDeployedUrl] = useState<string>(() => {
    return (
      localStorage.getItem(LOCAL_STORAGE_KEY_DEPLOYED_URL) ||
      'https://script.google.com/macros/s/AKfycbwrzw7Gaq2q-2tXb3OXssM6q6Jo9UqryREPPgE3tm5C_7HRrznJvPBbET0VYROUf0kt/exec'
    );
  });

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() => loadSavedStaffAccounts());
  const [currentUser, setCurrentUser] = useState<StaffAccount | null>(() =>
    loadActiveSessionUser(loadSavedStaffAccounts())
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY_ACTIVITY_LOG);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (e) {
      console.error('Failed to load activity logs', e);
    }
    return [];
  });

  const zoneNames = useMemo(() => Object.keys(zones), [zones]);
  const [activeSection, setActiveSection] = useState<'analytics' | 'ledger' | 'map' | 'settings'>('analytics');
  const [activeZone, setActiveZone] = useState<string>('Jabang');
  const [ledgerViewMode, setLedgerViewMode] = useState<LedgerViewMode>('compact');

  const isManager = currentUser?.role === 'manager';
  const collectorAssignedZone = useMemo(() => {
    if (!currentUser || currentUser.role === 'manager') return activeZone;
    const target = String(currentUser.assignedZone || '').trim().toLowerCase();
    const matched = zoneNames.find((z) => z.trim().toLowerCase() === target);
    return matched || currentUser.assignedZone || zoneNames[0] || 'Jabang';
  }, [currentUser, zoneNames, activeZone]);

  const effectiveActiveZone = !currentUser ? activeZone : isManager ? activeZone : collectorAssignedZone;

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PARTIAL' | 'PAID' | 'ARREARS'>('ALL');

  const [detailProperty, setDetailProperty] = useState<CompoundProperty | null>(null);
  const [paymentProperty, setPaymentProperty] = useState<CompoundProperty | null>(null);
  const [demandNoteProperty, setDemandNoteProperty] = useState<CompoundProperty | null>(null);
  const [selectedBatchMap, setSelectedBatchMap] = useState<Record<string, BatchSelectedRecord>>({});
  const [isBatchPrintOpen, setIsBatchPrintOpen] = useState<boolean>(false);
  const [receiptProperty, setReceiptProperty] = useState<CompoundProperty | null>(null);
  const [editProperty, setEditProperty] = useState<CompoundProperty | null>(null);
  const [isAddingProperty, setIsAddingProperty] = useState<boolean>(false);
  const [isGasModalOpen, setIsGasModalOpen] = useState<boolean>(false);
  const [isGoogleSyncModalOpen, setIsGoogleSyncModalOpen] = useState<boolean>(false);

  // Google Sheets OAuth state (access token is kept strictly in memory via googleAuth.ts)
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [googleSpreadsheetId, setGoogleSpreadsheetId] = useState<string>(() => {
    return localStorage.getItem(LOCAL_STORAGE_KEY_SPREADSHEET_ID) || '';
  });
  const [googleSpreadsheetTitle, setGoogleSpreadsheetTitle] = useState<string>('');
  const [googleSheetTabs, setGoogleSheetTabs] = useState<SheetTabMeta[]>([]);
  const [columnMapsByTab, setColumnMapsByTab] = useState<Record<string, SheetColumnMap>>({});
  const [pendingSheetWrite, setPendingSheetWrite] = useState<PendingSheetWrite | null>(null);
  const [isExecutingSheetWrite, setIsExecutingSheetWrite] = useState<boolean>(false);

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [sheetStatus, setSheetStatus] = useState<{
    connected: boolean;
    source?: 'google_sheets' | 'apps_script';
    sheetName?: string;
    lastSynced?: string;
    error?: string;
  }>({ connected: false });

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' | 'warn' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'info' | 'warn' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(getAccessToken()));
      },
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(false);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_ZONES, JSON.stringify(zones));
    } catch (e) {
      console.error('Failed to save zones to localStorage', e);
    }
  }, [zones]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings to localStorage', e);
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_DEPLOYED_URL, deployedUrl);
    } catch (e) {
      console.error('Failed to save deployed URL', e);
    }
  }, [deployedUrl]);

  useEffect(() => {
    try {
      if (googleSpreadsheetId) {
        localStorage.setItem(LOCAL_STORAGE_KEY_SPREADSHEET_ID, googleSpreadsheetId);
      } else {
        localStorage.removeItem(LOCAL_STORAGE_KEY_SPREADSHEET_ID);
      }
    } catch (e) {
      console.error('Failed to save spreadsheet ID', e);
    }
  }, [googleSpreadsheetId]);

  useEffect(() => {
    saveStaffAccountsLocally(staffAccounts);
  }, [staffAccounts]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_ACTIVITY_LOG, JSON.stringify(activityLogs));
    } catch (e) {
      console.error('Failed to save activity logs', e);
    }
  }, [activityLogs]);

  const recordActivityLog = (
    entryInput: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'staffId' | 'staffName'>
  ) => {
    const newEntry: ActivityLogEntry = {
      id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      staffId: currentUser?.staffId || 'SYSTEM',
      staffName: currentUser?.name || 'System Officer',
      ...entryInput
    };
    setActivityLogs((prev) => [newEntry, ...prev].slice(0, 500));

    const accessToken = getAccessToken();
    if (accessToken && googleSpreadsheetId) {
      const tabTitles = googleSheetTabs.map((t) => t.title);
      appendActivityLogToGoogleSheet(accessToken, googleSpreadsheetId, newEntry, tabTitles)
        .then(() => {
          if (!tabTitles.some((t) => t.toLowerCase() === 'activitylogs')) {
            setGoogleSheetTabs((prev) =>
              prev.some((t) => t.title.toLowerCase() === 'activitylogs')
                ? prev
                : [...prev, { sheetId: Date.now(), title: 'ActivityLogs' }]
            );
          }
        })
        .catch((err) => {
          console.warn('ActivityLogs Google Sheet append skipped:', err);
        });
    }
  };

  // Enforce collector isolation whenever user or zone assignments change
  useEffect(() => {
    if (currentUser && currentUser.role !== 'manager') {
      if (activeSection === 'settings') {
        setActiveSection('analytics');
      }
      if (collectorAssignedZone && activeZone !== collectorAssignedZone) {
        setActiveZone(collectorAssignedZone);
      }
    }
  }, [currentUser, activeSection, collectorAssignedZone, activeZone]);

  const handleStaffLoginSuccess = (user: StaffAccount) => {
    const nowIso = new Date().toISOString();
    const updatedUser: StaffAccount = { ...user, lastLoginAt: nowIso };
    setStaffAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id || acc.staffId === user.staffId ? updatedUser : acc))
    );
    setCurrentUser(updatedUser);
    saveActiveSessionUser(updatedUser);

    if (updatedUser.role === 'collector') {
      const targetLower = String(updatedUser.assignedZone || '').trim().toLowerCase();
      const matchedZone = zoneNames.find((z) => z.trim().toLowerCase() === targetLower);
      setActiveZone(matchedZone || updatedUser.assignedZone || zoneNames[0] || 'Jabang');
    }
    setActiveSection('analytics');
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  const handleStaffLogout = () => {
    saveActiveSessionUser(null);
    setCurrentUser(null);
    setDetailProperty(null);
    setPaymentProperty(null);
    setDemandNoteProperty(null);
    setSelectedBatchMap({});
    setIsBatchPrintOpen(false);
    setReceiptProperty(null);
    setEditProperty(null);
    setIsAddingProperty(false);
    setIsGasModalOpen(false);
    setIsGoogleSyncModalOpen(false);
  };

  const handleSaveStaffAccounts = async (updated: StaffAccount[]) => {
    const normalized = normalizeStaffAccounts(updated);
    setStaffAccounts(normalized);

    if (currentUser) {
      const refreshedMe = normalized.find(
        (a) => a.id === currentUser.id || a.staffId === currentUser.staffId
      );
      if (refreshedMe && refreshedMe.active) {
        setCurrentUser(refreshedMe);
        saveActiveSessionUser(refreshedMe);
      }
    }

    const accessToken = getAccessToken();
    if (accessToken && googleSpreadsheetId) {
      try {
        await saveStaffToGoogleSheet(
          accessToken,
          googleSpreadsheetId,
          normalized,
          googleSheetTabs.map((t) => t.title)
        );
        showNotification('Staff roles & zone assignments saved and synced to Google Sheets.');
        return;
      } catch (err: any) {
        showNotification(
          err?.message || 'Saved locally, but Google Sheets Staff tab sync failed.',
          'warn'
        );
        return;
      }
    }

    if (deployedUrl.trim()) {
      const res = await saveStaffInSheet(deployedUrl, normalized);
      if (res.ok) {
        showNotification('Staff roles & zone assignments saved to Apps Script Sheet.');
        return;
      }
    }

    showNotification('Staff roles & collector zone assignments updated.');
  };

  const applySyncedSheetData = (
    payload: {
      spreadsheetId?: string;
      spreadsheetName: string;
      zones: ZoneLedger;
      settings?: Partial<CouncilSettings>;
      staff?: StaffAccount[];
      staffAccounts?: StaffAccount[];
      activityLogs?: ActivityLogEntry[];
    },
    source: 'google_sheets' | 'apps_script' = 'apps_script'
  ) => {
    if (payload.spreadsheetId && !googleSpreadsheetId) {
      setGoogleSpreadsheetId(payload.spreadsheetId);
    }
    if (payload.zones && Object.keys(payload.zones).length > 0) {
      const safeZones = normalizeZonesLedger(payload.zones);
      setZones(safeZones);
      if (!Object.prototype.hasOwnProperty.call(safeZones, activeZone)) {
        setActiveZone(Object.keys(safeZones)[0]);
      }
    }
    if (payload.settings) {
      setSettings((prev) => normalizeCouncilSettings({ ...prev, ...payload.settings }));
    }
    const incomingStaff = payload.staffAccounts || payload.staff;
    if (Array.isArray(incomingStaff) && incomingStaff.length > 0) {
      const normalizedStaff = normalizeStaffAccounts(incomingStaff);
      setStaffAccounts(normalizedStaff);
      if (currentUser) {
        const matched = normalizedStaff.find((a) => a.staffId === currentUser.staffId);
        if (matched && matched.active) {
          setCurrentUser(matched);
          saveActiveSessionUser(matched);
        }
      }
    }
    if (Array.isArray(payload.activityLogs) && payload.activityLogs.length > 0) {
      setActivityLogs((prev) => {
        const byId = new Map<string, ActivityLogEntry>();
        payload.activityLogs!.forEach((item) => {
          if (item && item.id) byId.set(item.id, item);
        });
        prev.forEach((item) => {
          if (item && item.id && !byId.has(item.id)) byId.set(item.id, item);
        });
        return Array.from(byId.values())
          .sort((a, b) => (new Date(b.timestamp).getTime() || 0) - (new Date(a.timestamp).getTime() || 0))
          .slice(0, 500);
      });
    }
    setSheetStatus({
      connected: true,
      source,
      sheetName: payload.spreadsheetName || 'BAC Value Property Ledger',
      lastSynced: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    });
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setHasGoogleToken(true);
      showNotification(`Signed in with Google (${result.user.email}).`);

      let targetId = googleSpreadsheetId;
      if (!targetId && deployedUrl.trim()) {
        const res = await fetchAllZonesFromSheet(deployedUrl);
        if (res.ok && res.data) {
          applySyncedSheetData(res.data, 'apps_script');
          if (res.data.spreadsheetId) {
            targetId = res.data.spreadsheetId;
            setGoogleSpreadsheetId(targetId);
          }
        }
      }

      if (targetId) {
        await handleSyncGoogleSpreadsheet(targetId, result.accessToken);
      }
    } catch (err: any) {
      showNotification(err?.message || 'Google sign-in was cancelled or failed.', 'warn');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleLogout();
    setGoogleUser(null);
    setHasGoogleToken(false);
    if (sheetStatus.source === 'google_sheets') {
      setSheetStatus({ connected: false });
    }
    showNotification('Signed out of Google.', 'info');
  };

  const handleSyncGoogleSpreadsheet = async (targetId: string, tokenOverride?: string) => {
    const token = tokenOverride || getAccessToken();
    if (!token) {
      setIsGoogleSyncModalOpen(true);
      showNotification('Please sign in with Google to sync your spreadsheet.', 'info');
      return;
    }

    setIsSyncing(true);
    try {
      const data = await readSpreadsheetLedger(token, targetId);
      setGoogleSpreadsheetId(data.spreadsheetId);
      setGoogleSpreadsheetTitle(data.spreadsheetTitle);
      setGoogleSheetTabs(data.sheetTabs);
      setColumnMapsByTab(data.columnMapsByTab);

      applySyncedSheetData(
        {
          spreadsheetName: data.spreadsheetTitle,
          zones: data.zones,
          settings: data.settingsPatch,
          staffAccounts: data.staffAccounts,
          activityLogs: data.activityLogs
        },
        'google_sheets'
      );

      const zoneCount = Object.keys(data.zones).length;
      showNotification(
        `Synced "${data.spreadsheetTitle}" (${zoneCount} zone tab${zoneCount === 1 ? '' : 's'}) from Google Sheets!`
      );
    } catch (err: any) {
      const message = err?.message || 'Failed to read Google Spreadsheet.';
      setSheetStatus({
        connected: false,
        source: 'google_sheets',
        error: message
      });
      showNotification(message, 'warn');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncFromSheet = async (silent = false) => {
    const token = getAccessToken();
    if (token && googleSpreadsheetId) {
      await handleSyncGoogleSpreadsheet(googleSpreadsheetId, token);
      return;
    }

    if (!silent && !deployedUrl.trim()) {
      setIsGoogleSyncModalOpen(true);
      return;
    }

    if (!deployedUrl.trim()) return;

    setIsSyncing(true);
    const res = await fetchAllZonesFromSheet(deployedUrl);
    setIsSyncing(false);

    if (res.ok && res.data) {
      applySyncedSheetData(res.data, 'apps_script');
      if (!silent) {
        showNotification(`Synced live ledger from "${res.data.spreadsheetName}"!`);
      }
    } else {
      setSheetStatus({
        connected: false,
        error: res.error
      });
      if (!silent) {
        if (!token) {
          setIsGoogleSyncModalOpen(true);
        }
        showNotification(res.error || 'Could not sync live Google Sheet.', 'warn');
      }
    }
  };

  // Attempt automatic silent live sync on startup
  useEffect(() => {
    handleSyncFromSheet(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentZoneRecords = useMemo(
    () => (Array.isArray(zones?.[effectiveActiveZone]) ? zones[effectiveActiveZone] : []),
    [zones, effectiveActiveZone]
  );

  const filteredRecords = useMemo(() => {
    let list = currentZoneRecords;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((p) => {
        if (!p || typeof p !== 'object') return false;
        return (
          String(p.compoundId ?? '').toLowerCase().includes(q) ||
          String(p.particulars ?? '').toLowerCase().includes(q) ||
          String(p.careOf ?? '').toLowerCase().includes(q) ||
          String(p.tel ?? '').toLowerCase().includes(q) ||
          String(p.plusCode ?? '').toLowerCase().includes(q) ||
          String(p.gtrNo ?? '').toLowerCase().includes(q) ||
          String(p.notes ?? '').toLowerCase().includes(q)
        );
      });
    }

    if (statusFilter === 'PAID') {
      list = list.filter((p) => String(p?.status ?? '').trim().toLowerCase() === 'paid');
    } else if (statusFilter === 'PARTIAL') {
      list = list.filter((p) => String(p?.status ?? '').trim().toLowerCase() === 'partial');
    } else if (statusFilter === 'PENDING') {
      list = list.filter((p) => String(p?.status ?? 'Pending').trim().toLowerCase() === 'pending');
    } else if (statusFilter === 'ARREARS') {
      list = list.filter((p) => (Number(p?.arrearsAmount) || 0) > 0);
    }

    return list;
  }, [currentZoneRecords, searchQuery, statusFilter]);

  const handleZoneChange = (zoneName: string) => {
    if (!isManager) return;
    setActiveZone(zoneName);
    setSearchQuery('');
  };

  const handleToggleSelectProperty = (
    zoneName: string,
    prop: CompoundProperty,
    fallbackIdx?: number
  ) => {
    const key = getBatchSelectionKey(zoneName, prop, fallbackIdx);
    setSelectedBatchMap((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = { key, zone: zoneName, property: prop };
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = (
    zoneName: string,
    visibleProps: CompoundProperty[],
    selectAll: boolean
  ) => {
    setSelectedBatchMap((prev) => {
      const next = { ...prev };
      visibleProps.forEach((prop, idx) => {
        const key = getBatchSelectionKey(zoneName, prop, idx);
        if (selectAll) {
          next[key] = { key, zone: zoneName, property: prop };
        } else {
          delete next[key];
        }
      });
      return next;
    });
  };

  const handleClearBatchSelection = () => {
    setSelectedBatchMap({});
  };

  const handleRecordPayment = async (paymentData: {
    compoundId: string;
    rowNumber?: number;
    amountPaidNow: number;
    paymentMethod: string;
    collectorName: string;
    notes?: string;
  }) => {
    const targetZone = effectiveActiveZone;
    const list = [...(zones[targetZone] || [])];
    const index = list.findIndex((p) =>
      paymentData.rowNumber !== undefined && p.rowNumber === paymentData.rowNumber
        ? true
        : paymentData.compoundId !== '' && p.compoundId === paymentData.compoundId
    );
    if (index === -1) return;

    const current = list[index];
    const newPaid = current.amountPaid + paymentData.amountPaidNow;
    const newBalance = Math.max(0, current.totalAmount - newPaid);

    let newStatus = 'Pending';
    if (newPaid >= current.totalAmount && current.totalAmount > 0) {
      newStatus = 'Paid';
    } else if (newPaid > 0) {
      newStatus = 'Partial';
    }

    const nextCounter = settings.currentGtrCounter + 1;
    let finalGtrNo = `${settings.gtrSequencePrefix}${nextCounter}`;
    let finalPaidDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });
    let finalAmountPaid = newPaid;
    let finalBalance = newBalance;
    let finalStatus = newStatus;

    const accessToken = getAccessToken();
    const isGoogleSheetsDirect = Boolean(accessToken && googleSpreadsheetId);

    const finalizeLocalUpdate = (sheetSynced: boolean, sourceLabel?: string) => {
      const updatedRecord: CompoundProperty = {
        ...current,
        amountPaid: finalAmountPaid,
        paidDate: finalPaidDate,
        gtrNo: finalGtrNo,
        balance: finalBalance,
        status: finalStatus,
        notes: paymentData.notes ? paymentData.notes : current.notes
      };

      const nextList = [...(zones[targetZone] || [])];
      nextList[index] = updatedRecord;

      setZones((prev) => ({
        ...prev,
        [targetZone]: nextList
      }));

      setSettings((prev) => ({
        ...prev,
        currentGtrCounter: nextCounter
      }));

      recordActivityLog({
        actionType: 'PAYMENT_RECORDED',
        zone: targetZone,
        compoundId: updatedRecord.compoundId || `Row #${updatedRecord.rowNumber || 'N/A'}`,
        ownerName: updatedRecord.particulars || 'Property Owner',
        amount: paymentData.amountPaidNow,
        summary: `Recorded payment of GMD ${paymentData.amountPaidNow.toLocaleString()} via ${paymentData.paymentMethod} (GTR #${finalGtrNo}) · Remaining Balance: GMD ${finalBalance.toLocaleString()}`
      });

      setPaymentProperty(null);
      showNotification(
        sheetSynced
          ? `Saved to ${sourceLabel || 'Google Sheet'}! Payment GMD ${paymentData.amountPaidNow.toLocaleString()} recorded (GTR #${finalGtrNo}).`
          : `Payment GMD ${paymentData.amountPaidNow.toLocaleString()} recorded locally (GTR #${finalGtrNo}).`,
        sheetSynced ? 'success' : 'info'
      );

      setTimeout(() => {
        setReceiptProperty(updatedRecord);
      }, 300);
    };

    if (isGoogleSheetsDirect && accessToken) {
      const targetLabel = current.compoundId || (current.rowNumber ? `Row ${current.rowNumber}` : 'Property');
      setPendingSheetWrite({
        title: 'Confirm Payment Write to Google Sheets',
        description: `You are about to update payment columns for ${targetLabel} (${current.particulars || 'Property Owner'}) in your Google Spreadsheet.`,
        spreadsheetTitle: googleSpreadsheetTitle || googleSpreadsheetId,
        tabName: targetZone,
        confirmButtonLabel: 'Confirm & Record Payment',
        changes: [
          { label: 'Target Row', value: `${targetLabel} (Row #${current.rowNumber || 'N/A'})` },
          { label: 'New Amount Paid', value: `GMD ${finalAmountPaid.toLocaleString()}` },
          { label: 'Paid Date', value: finalPaidDate },
          { label: 'GTR Receipt No', value: finalGtrNo },
          { label: 'Remaining Balance', value: `GMD ${finalBalance.toLocaleString()}` },
          { label: 'Status', value: finalStatus },
          ...(paymentData.notes ? [{ label: 'Notes', value: paymentData.notes }] : [])
        ],
        onConfirm: async () => {
          await writePaymentToGoogleSheet(
            accessToken,
            googleSpreadsheetId,
            targetZone,
            current,
            columnMapsByTab[targetZone] || DEFAULT_COLUMN_MAP,
            {
              newAmountPaid: finalAmountPaid,
              paidDate: finalPaidDate,
              gtrNo: finalGtrNo,
              newBalance: finalBalance,
              status: finalStatus,
              notes: paymentData.notes
            }
          );
          finalizeLocalUpdate(true, 'Google Sheets');
        }
      });
      return;
    }

    // Fallback: Apps Script bridge if configured
    let sheetWritten = false;
    if (deployedUrl.trim()) {
      const sheetRes = await recordPaymentInSheet(deployedUrl, targetZone, {
        ...paymentData,
        actorStaffId: currentUser?.staffId,
        actorName: currentUser?.name,
        gtrNo: finalGtrNo
      });
      if (sheetRes.ok && sheetRes.data) {
        sheetWritten = true;
        finalGtrNo = sheetRes.data.gtrNo || finalGtrNo;
        finalPaidDate = sheetRes.data.paidDate || finalPaidDate;
        finalAmountPaid = sheetRes.data.newAmountPaid ?? finalAmountPaid;
        finalBalance = sheetRes.data.newBalance ?? finalBalance;
        finalStatus = sheetRes.data.status || finalStatus;
      }
    }

    finalizeLocalUpdate(sheetWritten, 'Google Sheet');
  };

  const describeCategorySummary = (prop: CompoundProperty): string => {
    if (prop.vr > 0) return `VR (${prop.vr} unit${prop.vr > 1 ? 's' : ''})`;
    if (prop.cr > 0) return `CR (${prop.cr} unit${prop.cr > 1 ? 's' : ''})`;
    if (prop.elPlot > 0) return `E/L Plot (${prop.elPlot} plot${prop.elPlot > 1 ? 's' : ''})`;
    return 'Unclassified';
  };

  const handleSaveProperty = async (prop: CompoundProperty) => {
    const targetZone = effectiveActiveZone;
    const list = [...(zones[targetZone] || [])];
    const existingIndex = list.findIndex((p) =>
      prop.rowNumber !== undefined && p.rowNumber === prop.rowNumber
        ? true
        : prop.compoundId !== '' && p.compoundId === prop.compoundId
    );

    const actor = currentUser ? { staffId: currentUser.staffId, name: currentUser.name } : undefined;
    const accessToken = getAccessToken();
    const isGoogleSheetsDirect = Boolean(accessToken && googleSpreadsheetId);

    if (isGoogleSheetsDirect && accessToken) {
      if (existingIndex !== -1) {
        setPendingSheetWrite({
          title: 'Confirm Compound Update in Google Sheets',
          description: `You are about to overwrite row #${prop.rowNumber || existingIndex + 2} in your live Google Spreadsheet.`,
          spreadsheetTitle: googleSpreadsheetTitle || googleSpreadsheetId,
          tabName: targetZone,
          confirmButtonLabel: 'Confirm & Update Row',
          changes: [
            { label: 'Compound ID', value: prop.compoundId || `Row #${prop.rowNumber}` },
            { label: 'Particulars (Owner)', value: prop.particulars || 'N/A' },
            { label: 'Tel NO', value: prop.tel || 'N/A' },
            { label: 'Category', value: describeCategorySummary(prop) },
            { label: 'Arrears Duration', value: prop.arrearsDuration || '—' },
            { label: 'Arrears Amount', value: `GMD ${prop.arrearsAmount.toLocaleString()}` },
            { label: `${settings.fiscalYear} Amount`, value: `GMD ${prop.amount2026.toLocaleString()}` },
            { label: 'Total Amount', value: `GMD ${prop.totalAmount.toLocaleString()}` },
            { label: 'Amount Paid / Status', value: `GMD ${prop.amountPaid.toLocaleString()} (${prop.status})` }
          ],
          onConfirm: async () => {
            await updatePropertyToGoogleSheet(
              accessToken,
              googleSpreadsheetId,
              targetZone,
              prop,
              columnMapsByTab[targetZone] || DEFAULT_COLUMN_MAP
            );
            const nextList = [...(zones[targetZone] || [])];
            nextList[existingIndex] = prop;
            setZones((prev) => ({ ...prev, [targetZone]: nextList }));
            recordActivityLog({
              actionType: 'PROPERTY_UPDATED',
              zone: targetZone,
              compoundId: prop.compoundId || `Row #${prop.rowNumber || existingIndex + 2}`,
              ownerName: prop.particulars || 'Property Owner',
              amount: prop.totalAmount,
              summary: `Updated property details (${describeCategorySummary(prop)} · Total: GMD ${prop.totalAmount.toLocaleString()}, Paid: GMD ${prop.amountPaid.toLocaleString()})`
            });
            setIsAddingProperty(false);
            setEditProperty(null);
            showNotification(`Updated ${prop.compoundId || prop.particulars} directly in Google Sheets.`);
          }
        });
      } else {
        setPendingSheetWrite({
          title: 'Confirm Adding New Compound to Google Sheets',
          description: `You are about to append a new row to the "${targetZone}" tab of your Google Spreadsheet.`,
          spreadsheetTitle: googleSpreadsheetTitle || googleSpreadsheetId,
          tabName: targetZone,
          confirmButtonLabel: 'Confirm & Append Row',
          changes: [
            { label: 'Compound ID', value: prop.compoundId || '(Auto)' },
            { label: 'Particulars (Owner)', value: prop.particulars || 'N/A' },
            { label: 'Tel NO', value: prop.tel || 'N/A' },
            { label: 'Category', value: describeCategorySummary(prop) },
            { label: 'Total Billed', value: `GMD ${prop.totalAmount.toLocaleString()}` }
          ],
          onConfirm: async () => {
            const appended = await appendPropertyToGoogleSheet(
              accessToken,
              googleSpreadsheetId,
              targetZone,
              prop
            );
            const createdProp: CompoundProperty = {
              ...prop,
              rowNumber: appended.rowNumber || list.length + 2
            };
            const nextList = [...(zones[targetZone] || []), createdProp];
            setZones((prev) => ({ ...prev, [targetZone]: nextList }));
            recordActivityLog({
              actionType: 'PROPERTY_CREATED',
              zone: targetZone,
              compoundId: createdProp.compoundId || `Row #${createdProp.rowNumber}`,
              ownerName: createdProp.particulars || 'Property Owner',
              amount: createdProp.totalAmount,
              summary: `Added new compound (${describeCategorySummary(createdProp)} · ${settings.fiscalYear} Rate: GMD ${createdProp.amount2026.toLocaleString()})`
            });
            setIsAddingProperty(false);
            setEditProperty(null);
            showNotification(
              `Added ${createdProp.compoundId || createdProp.particulars} directly to Google Sheets (${targetZone}).`
            );
          }
        });
      }
      return;
    }

    let sheetWritten = false;
    if (existingIndex !== -1) {
      if (deployedUrl.trim()) {
        const res = await updatePropertyInSheet(deployedUrl, targetZone, prop, actor);
        if (res.ok) sheetWritten = true;
      }
      list[existingIndex] = prop;
      recordActivityLog({
        actionType: 'PROPERTY_UPDATED',
        zone: targetZone,
        compoundId: prop.compoundId || `Row #${prop.rowNumber || existingIndex + 2}`,
        ownerName: prop.particulars || 'Property Owner',
        amount: prop.totalAmount,
        summary: `Updated property details (${describeCategorySummary(prop)} · Total: GMD ${prop.totalAmount.toLocaleString()}, Paid: GMD ${prop.amountPaid.toLocaleString()})`
      });
      showNotification(
        sheetWritten
          ? `Updated ${prop.compoundId || prop.particulars} directly in Google Sheet.`
          : `Updated ${prop.compoundId || prop.particulars} locally.`
      );
    } else {
      let createdProp = { ...prop, rowNumber: list.length + 2 };
      if (deployedUrl.trim()) {
        const res = await createPropertyInSheet(deployedUrl, targetZone, prop, actor);
        if (res.ok && res.data) {
          sheetWritten = true;
          createdProp = {
            ...createdProp,
            rowNumber: res.data.rowNumber || createdProp.rowNumber,
            compoundId: res.data.compoundId || createdProp.compoundId
          };
        }
      }
      list.push(createdProp);
      recordActivityLog({
        actionType: 'PROPERTY_CREATED',
        zone: targetZone,
        compoundId: createdProp.compoundId || `Row #${createdProp.rowNumber}`,
        ownerName: createdProp.particulars || 'Property Owner',
        amount: createdProp.totalAmount,
        summary: `Added new compound (${describeCategorySummary(createdProp)} · ${settings.fiscalYear} Rate: GMD ${createdProp.amount2026.toLocaleString()})`
      });
      showNotification(
        sheetWritten
          ? `Registered ${createdProp.compoundId || createdProp.particulars} directly in Google Sheet (${targetZone}).`
          : `Registered ${createdProp.compoundId || createdProp.particulars} into local ${targetZone} ledger.`
      );
    }

    setZones((prev) => ({
      ...prev,
      [targetZone]: list
    }));

    setIsAddingProperty(false);
    setEditProperty(null);
  };

  const handleRequestPushActiveZone = (targetSpreadsheetId: string) => {
    const token = getAccessToken();
    if (!token) {
      showNotification('Please sign in with Google first.', 'warn');
      return;
    }
    const records = zones[activeZone] || [];
    setPendingSheetWrite({
      title: `Confirm Overwrite of "${activeZone}" Tab`,
      description: `This will replace the contents of the "${activeZone}" tab in your Google Spreadsheet with all ${records.length} current portal records.`,
      spreadsheetTitle: googleSpreadsheetTitle || targetSpreadsheetId,
      tabName: activeZone,
      confirmButtonLabel: `Push ${records.length} Rows to Sheet`,
      changes: [
        { label: 'Target Sheet Tab', value: activeZone },
        { label: 'Rows to Write', value: `${records.length} records + 19-column header` },
        { label: 'Action', value: 'Clear A1:S2000 & write portal ledger' }
      ],
      onConfirm: async () => {
        await pushZoneRecordsToGoogleSheet(
          token,
          targetSpreadsheetId,
          activeZone,
          records,
          googleSheetTabs.map((t) => t.title)
        );
        await handleSyncGoogleSpreadsheet(targetSpreadsheetId, token);
        showNotification(`Pushed ${records.length} records to "${activeZone}" in Google Sheets.`);
      }
    });
  };

  const handleRequestCreateNewSpreadsheet = (title: string) => {
    const token = getAccessToken();
    if (!token) {
      showNotification('Please sign in with Google first.', 'warn');
      return;
    }
    const totalRecords = Object.values(zones).reduce((sum, list) => sum + list.length, 0);
    setPendingSheetWrite({
      title: 'Confirm Create New Google Spreadsheet',
      description: `This will create a new Google Spreadsheet in your Google account populated with all ${Object.keys(zones).length} Collection Zone tabs and Settings.`,
      spreadsheetTitle: title,
      confirmButtonLabel: 'Create Google Spreadsheet',
      changes: [
        { label: 'Spreadsheet Title', value: title },
        { label: 'Collection Zone Tabs', value: Object.keys(zones).join(', ') },
        { label: 'Total Records', value: `${totalRecords} property records` }
      ],
      onConfirm: async () => {
        const created = await createNewCouncilSpreadsheet(token, title, zones, settings);
        setGoogleSpreadsheetId(created.spreadsheetId);
        await handleSyncGoogleSpreadsheet(created.spreadsheetId, token);
        showNotification(`Created & connected new Google Spreadsheet "${title}"!`);
      }
    });
  };

  const executePendingSheetWrite = async () => {
    if (!pendingSheetWrite) return;
    setIsExecutingSheetWrite(true);
    try {
      await pendingSheetWrite.onConfirm();
      setPendingSheetWrite(null);
    } catch (err: any) {
      showNotification(err?.message || 'Google Sheets update failed.', 'warn');
    } finally {
      setIsExecutingSheetWrite(false);
    }
  };

  const handleResetData = () => {
    setPendingSheetWrite({
      title: 'Reset Local Ledger Data',
      description: 'Are you sure you want to reset local browser records back to the attached BAC Value Property Ledger? Your connected Google Sheet will not be modified.',
      confirmButtonLabel: 'Reset Local Records',
      changes: [
        { label: 'Scope', value: 'Local browser storage only' },
        { label: 'Source', value: 'BAC Value Property Ledger (206 Jabang rows)' }
      ],
      onConfirm: async () => {
        localStorage.removeItem(LOCAL_STORAGE_KEY_ZONES);
        localStorage.removeItem(LOCAL_STORAGE_KEY_SETTINGS);
        setZones(initialZones);
        setSettings(normalizeCouncilSettings(initialSettings));
        showNotification('Local ledger restored to attached BAC Value Property Ledger.', 'info');
      }
    });
  };

  const handleAssistantOpenProperty = (
    targetZone: string,
    compoundId: string,
    action: 'invoice' | 'detail' | 'payment' | 'edit' | 'receipt'
  ) => {
    if (
      !isManager &&
      targetZone &&
      targetZone.trim().toLowerCase() !== effectiveActiveZone.trim().toLowerCase()
    ) {
      showNotification(
        `Access restricted to your assigned ${effectiveActiveZone} Zone.`,
        'warn'
      );
      return;
    }

    const matchedZone =
      zoneNames.find(
        (z) => z.trim().toLowerCase() === String(targetZone || '').trim().toLowerCase()
      ) || effectiveActiveZone;
    const targetId = String(compoundId || '').trim().toLowerCase();
    const list = zones[matchedZone] || [];
    const found = list.find((p) => {
      const pid = String(p.compoundId || '').trim().toLowerCase();
      const fallbackRowId = p.rowNumber ? `row-${p.rowNumber}` : '';
      return pid === targetId || (fallbackRowId && fallbackRowId === targetId);
    });

    if (!found) {
      showNotification(
        `Property ${compoundId} was not found in ${matchedZone} Zone.`,
        'warn'
      );
      return;
    }

    if (isManager && matchedZone !== activeZone) {
      setActiveZone(matchedZone);
    }

    setPaymentProperty(null);
    setReceiptProperty(null);
    setEditProperty(null);
    setIsAddingProperty(false);
    setDetailProperty(null);
    setDemandNoteProperty(null);

    if (action === 'invoice') {
      setDemandNoteProperty(found);
    } else if (action === 'payment') {
      setPaymentProperty(found);
    } else if (action === 'edit') {
      setEditProperty(found);
    } else if (action === 'receipt') {
      if ((Number(found.amountPaid) || 0) > 0 || found.gtrNo) {
        setReceiptProperty(found);
      } else {
        showNotification(`${found.compoundId} has no payment recorded yet. Opening Payment modal.`, 'info');
        setPaymentProperty(found);
      }
    } else {
      setDetailProperty(found);
    }
  };

  const handleAssistantExecuteAction = (action: AssistantQuickAction) => {
    if (!action || !action.type) return;

    if (action.type === 'switch_zone') {
      if (!isManager) {
        showNotification(`Collectors are locked to ${effectiveActiveZone} Zone.`, 'warn');
        return;
      }
      const matched = zoneNames.find(
        (z) => z.trim().toLowerCase() === String(action.zone || '').trim().toLowerCase()
      );
      if (matched) {
        setActiveZone(matched);
        setActiveSection('ledger');
        showNotification(`Switched to ${matched} Zone.`, 'info');
      }
      return;
    }

    if (action.type === 'navigate_tab') {
      const targetTab = action.tab || 'ledger';
      if (targetTab === 'settings' && !isManager) {
        showNotification('Settings access is restricted to Managers.', 'warn');
        return;
      }
      setActiveSection(targetTab);
      return;
    }

    if (action.type === 'filter_ledger') {
      if (isManager && action.zone) {
        const matched = zoneNames.find(
          (z) => z.trim().toLowerCase() === String(action.zone || '').trim().toLowerCase()
        );
        if (matched) setActiveZone(matched);
      }
      const nextStatus = action.statusFilter || 'ALL';
      setStatusFilter(nextStatus);
      setSearchQuery(action.search || '');
      setActiveSection('ledger');
      showNotification(`Ledger filtered (${nextStatus}${action.search ? ` · "${action.search}"` : ''}).`, 'info');
      return;
    }

    if (action.type === 'open_add_property') {
      if (isManager && action.zone) {
        const matched = zoneNames.find(
          (z) => z.trim().toLowerCase() === String(action.zone || '').trim().toLowerCase()
        );
        if (matched) setActiveZone(matched);
      }
      setActiveSection('ledger');
      setEditProperty(null);
      setIsAddingProperty(true);
      return;
    }

    if (action.compoundId) {
      const targetZone = isManager ? (action.zone || effectiveActiveZone) : effectiveActiveZone;
      if (action.type === 'open_payment') {
        handleAssistantOpenProperty(targetZone, action.compoundId, 'payment');
      } else if (action.type === 'open_edit') {
        handleAssistantOpenProperty(targetZone, action.compoundId, 'edit');
      } else if (action.type === 'open_invoice') {
        handleAssistantOpenProperty(targetZone, action.compoundId, 'invoice');
      } else if (action.type === 'open_receipt') {
        handleAssistantOpenProperty(targetZone, action.compoundId, 'receipt');
      } else if (action.type === 'open_detail') {
        handleAssistantOpenProperty(targetZone, action.compoundId, 'detail');
      }
    }
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      const parsed = parseLedgerCsv(content);
      if (parsed.length === 0) {
        showNotification('No valid property rows found in CSV file.', 'warn');
        return;
      }
      setZones((prev) => ({
        ...prev,
        [activeZone]: parsed
      }));
      showNotification(`Imported ${parsed.length} rows into ${activeZone} Zone matching spreadsheet template.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCSV = () => {
    const csvContent = buildTemplateCsv(currentZoneRecords);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BAC_Value_Property_Ledger_${effectiveActiveZone}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotification(`Exported ${currentZoneRecords.length} records in BAC Value Property Ledger template format.`);
  };

  const nextSuggestedId = useMemo(() => {
    const defaultPrefix =
      effectiveActiveZone.toLowerCase() === 'jabang'
        ? 'JB'
        : effectiveActiveZone.toLowerCase() === 'brusubi'
        ? 'BR'
        : effectiveActiveZone.toLowerCase() === 'kerr serign'
        ? 'KS'
        : effectiveActiveZone.toLowerCase() === 'bijilo'
        ? 'BJ'
        : effectiveActiveZone.toLowerCase() === 'sukuta'
        ? 'SK'
        : effectiveActiveZone.replace(/[^A-Za-z]/g, '').substring(0, 2).toUpperCase() || 'BC';

    let lastPrefix = defaultPrefix;
    let lastNum = 0;
    let maxNum = 0;
    let padWidth = 4;

    for (let i = currentZoneRecords.length - 1; i >= 0; i--) {
      const rawId = String(currentZoneRecords[i]?.compoundId || '').trim();
      const match = rawId.match(/^([A-Za-z]+?)(\d+)$/);
      if (match) {
        const numVal = parseInt(match[2], 10);
        if (lastNum === 0) {
          lastPrefix = match[1].toUpperCase();
          lastNum = numVal;
          padWidth = Math.max(4, match[2].length);
        }
        if (numVal > maxNum) maxNum = numVal;
      }
    }

    const nextNum = Math.max(lastNum, maxNum) + 1;
    return `${lastPrefix}${String(nextNum).padStart(padWidth, '0')}`;
  }, [effectiveActiveZone, currentZoneRecords]);

  if (!currentUser) {
    return (
      <LoginScreen
        staffAccounts={staffAccounts}
        onLoginSuccess={handleStaffLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-100/80 text-gray-800 flex flex-col font-sans selection:bg-gray-200 selection:text-gray-900">
      
      {/* TOP BAR: Ash Charcoal Header with Gold Seal Trim */}
      <header className="bg-[#374151] text-white shadow-md border-b-4 border-[#d4af37] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          
          {/* Brand Logo & Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <CouncilEmblem size={42} />
            <div>
              <span className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap block">
                Brikama Area Council
              </span>
              <span className="text-[11px] text-gray-300 block -mt-0.5 whitespace-nowrap">
                Property Rates Portal
              </span>
            </div>
          </div>

          {/* Primary Navigation Buttons: Analytics | Ledger | Map | (Manager Only: Settings) */}
          <nav
            aria-label="Primary Sections"
            className="hidden md:flex items-center gap-1 bg-[#1f2937] p-1 rounded-lg border border-gray-600 shrink-0"
          >
            <button
              onClick={() => setActiveSection('analytics')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSection === 'analytics'
                  ? 'bg-white text-gray-900 shadow-sm font-bold'
                  : 'text-gray-300 hover:text-white hover:bg-gray-700/70'
              }`}
            >
              <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'analytics' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
              <span>Analytics</span>
            </button>

            <button
              onClick={() => setActiveSection('ledger')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSection === 'ledger'
                  ? 'bg-white text-gray-900 shadow-sm font-bold'
                  : 'text-gray-300 hover:text-white hover:bg-gray-700/70'
              }`}
            >
              <TableProperties className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'ledger' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
              <span>Ledger</span>
            </button>

            <button
              onClick={() => setActiveSection('map')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSection === 'map'
                  ? 'bg-white text-gray-900 shadow-sm font-bold'
                  : 'text-gray-300 hover:text-white hover:bg-gray-700/70'
              }`}
            >
              <MapIcon className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'map' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
              <span>Map</span>
            </button>

            {isManager && (
              <button
                onClick={() => setActiveSection('settings')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeSection === 'settings'
                    ? 'bg-white text-gray-900 shadow-sm font-bold'
                    : 'text-gray-300 hover:text-white hover:bg-gray-700/70'
                }`}
              >
                <Settings className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'settings' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
                <span>Settings</span>
              </button>
            )}
          </nav>

          {/* Primary Actions, Officer Identity & Logout */}
          <div className="flex items-center gap-2 shrink-0">
            {isManager && (
              <>
                <button
                  onClick={() => setIsGasModalOpen(true)}
                  title="Deployment Codes & Google Apps Script"
                  className="hidden lg:flex px-2.5 py-1.5 text-xs font-semibold text-gray-200 hover:text-white bg-[#1f2937] hover:bg-gray-700 border border-gray-600 rounded-lg transition-colors items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileCode className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Deploy Codes</span>
                </button>

                <button
                  onClick={() => setIsGoogleSyncModalOpen(true)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-gray-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Google Sheets</span>
                </button>
              </>
            )}

            <div className="hidden sm:flex items-center gap-2 pl-2 ml-1 border-l border-gray-600">
              <div className="text-right leading-tight">
                <span className="text-xs font-bold text-white block whitespace-nowrap">
                  {currentUser.name}
                </span>
                <span className="text-[10px] font-mono text-[#d4af37] block whitespace-nowrap">
                  {currentUser.staffId} &middot; {isManager ? 'Manager' : `${effectiveActiveZone} Zone`}
                </span>
              </div>
              <button
                onClick={handleStaffLogout}
                title="Sign Out"
                className="p-1.5 text-gray-300 hover:text-white hover:bg-[#1f2937] rounded-lg border border-gray-600 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleStaffLogout}
              title="Sign Out"
              className="sm:hidden p-1.5 text-gray-300 hover:text-white hover:bg-[#1f2937] rounded-lg border border-gray-600 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Section Navigation Strip */}
        <div
          className={`md:hidden border-t border-gray-600/70 bg-[#1f2937] px-4 py-1.5 grid gap-1 ${
            isManager ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <button
            onClick={() => setActiveSection('analytics')}
            className={`py-1.5 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeSection === 'analytics' ? 'bg-white text-gray-900 font-bold' : 'text-gray-300'
            }`}
          >
            <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'analytics' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
            <span>Analytics</span>
          </button>
          <button
            onClick={() => setActiveSection('ledger')}
            className={`py-1.5 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeSection === 'ledger' ? 'bg-white text-gray-900 font-bold' : 'text-gray-300'
            }`}
          >
            <TableProperties className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'ledger' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
            <span>Ledger</span>
          </button>
          <button
            onClick={() => setActiveSection('map')}
            className={`py-1.5 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeSection === 'map' ? 'bg-white text-gray-900 font-bold' : 'text-gray-300'
            }`}
          >
            <MapIcon className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'map' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
            <span>Map</span>
          </button>
          {isManager && (
            <button
              onClick={() => setActiveSection('settings')}
              className={`py-1.5 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeSection === 'settings' ? 'bg-white text-gray-900 font-bold' : 'text-gray-300'
              }`}
            >
              <Settings className={`w-3.5 h-3.5 shrink-0 ${activeSection === 'settings' ? 'text-[#374151]' : 'text-[#d4af37]'}`} />
              <span>Settings</span>
            </button>
          )}
        </div>
      </header>

      {/* NOTIFICATION TOAST */}
      {notification && (
        <div className="fixed top-16 right-4 z-50 bg-[#374151] text-white text-xs px-4 py-2.5 rounded-lg shadow-lg border border-[#d4af37] flex items-center gap-2 max-w-md">
          {notification.type === 'warn' ? (
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-[#d4af37] shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* MAIN VIEWPORT CONTAINER */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        {activeSection === 'analytics' && (
          <ErrorBoundary resetKey="analytics">
            <AnalyticsView
              zones={zones}
              activeZone={effectiveActiveZone}
              settings={settings}
              lockedZone={!isManager ? effectiveActiveZone : undefined}
              onNavigateToLedger={(zoneName, filter = 'ALL') => {
                if (isManager) {
                  setActiveZone(zoneName);
                }
                setStatusFilter(filter);
                setActiveSection('ledger');
              }}
            />
          </ErrorBoundary>
        )}

        {activeSection === 'ledger' && (
          <>
            {/* ZONE SELECTOR & SPREADSHEET SYNC CONTROLS */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-200">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-gray-900">
                    {effectiveActiveZone} Zone Property Rates Ledger
                  </h1>
                  <span className="text-xs text-gray-500 font-medium">
                    &middot; Year {settings.fiscalYear}
                  </span>
                  {sheetStatus.connected ? (
                    isManager ? (
                      <button
                        onClick={() => setIsGoogleSyncModalOpen(true)}
                        className="text-[11px] bg-gray-800 text-white font-medium px-2 py-0.5 rounded flex items-center gap-1 hover:bg-gray-700 cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-[#d4af37]" />
                        Live Sheet: {sheetStatus.sheetName} {sheetStatus.lastSynced ? `(${sheetStatus.lastSynced})` : ''}
                      </button>
                    ) : (
                      <span className="text-[11px] bg-gray-800 text-white font-medium px-2 py-0.5 rounded flex items-center gap-1">
                        <Link2 className="w-3 h-3 text-[#d4af37]" />
                        Live Sheet: {sheetStatus.sheetName}
                      </span>
                    )
                  ) : isSyncing ? (
                    <span className="text-[11px] bg-gray-100 text-gray-700 border border-gray-300 font-medium px-2 py-0.5 rounded flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      Auto-connecting to Google Sheet...
                    </span>
                  ) : null}
                </div>

                {/* Collection Zone Tabs (Manager Only) or Assigned Zone Badge (Collector) */}
                {isManager ? (
                  <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-lg w-fit">
                    {zoneNames.map((z) => {
                      const isActive = effectiveActiveZone === z;
                      return (
                        <button
                          key={z}
                          onClick={() => handleZoneChange(z)}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            isActive
                              ? 'bg-[#374151] text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                          }`}
                        >
                          {z} Zone
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-[#374151]" />
                    <span>Assigned Zone: {effectiveActiveZone} Zone (Collector Access)</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setIsAddingProperty(true)}
                  className="px-3 py-1.5 text-xs font-bold text-gray-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Compound</span>
                </button>

                {isManager && !hasGoogleToken && (
                  <GoogleSignInButton
                    onClick={handleGoogleSignIn}
                    disabled={isSigningIn}
                    label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  />
                )}

                <button
                  onClick={() => handleSyncFromSheet(false)}
                  disabled={isSyncing}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing Sheet...' : 'Sync Live Sheet'}</span>
                </button>

                {isManager && (
                  <>
                    <input
                      ref={csvInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleImportCSV}
                      className="hidden"
                    />
                    <button
                      onClick={() => csvInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-300 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-gray-500" />
                      <span>Import CSV</span>
                    </button>
                  </>
                )}

                <button
                  onClick={handleExportCSV}
                  className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-300 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-gray-500" />
                  <span>Export CSV</span>
                </button>

                {isManager && (
                  <button
                    onClick={handleResetData}
                    title="Reset records to attached BAC Value Property Ledger"
                    className="p-1.5 text-gray-500 hover:text-gray-800 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <ErrorBoundary
              resetKey={effectiveActiveZone}
              onResetZone={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
                handleSyncFromSheet(false);
              }}
            >
              {/* ZONE FINANCIAL SUMMARY KPI CARDS */}
              <StatsCards properties={currentZoneRecords} zone={effectiveActiveZone} />

              {/* SEARCH, STATUS FILTER & COMPACT / DETAIL VIEW SWITCHER */}
              <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex-1 relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                    <Search className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    placeholder={`Search ${effectiveActiveZone} Zone by Compound ID (e.g. JB0001), Owner Name, Tel, or Plus Code...`}
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                    }}
                    className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-[#374151] focus:border-transparent outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-between lg:justify-end">
                  {/* Status Filter Segmented Buttons */}
                  <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg overflow-x-auto">
                    {(['ALL', 'PENDING', 'PARTIAL', 'PAID', 'ARREARS'] as const).map((status) => (
                      <button
                        key={status}
                        onClick={() => {
                          setStatusFilter(status);
                        }}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          statusFilter === status
                            ? 'bg-white text-gray-900 shadow-xs font-semibold'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {status === 'ALL'
                          ? 'All'
                          : status === 'ARREARS'
                          ? 'In Arrears'
                          : status.charAt(0) + status.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>

                  {/* Ledger View Switcher: Compact View | Detail View */}
                  <div
                    role="group"
                    aria-label="Ledger View Mode"
                    className="flex items-center gap-1 bg-[#374151]/10 p-1 rounded-lg border border-slate-200 shrink-0"
                  >
                    <button
                      onClick={() => setLedgerViewMode('compact')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        ledgerViewMode === 'compact'
                          ? 'bg-[#374151] text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      <LayoutList className={`w-3.5 h-3.5 shrink-0 ${ledgerViewMode === 'compact' ? 'text-[#d4af37]' : 'text-slate-500'}`} />
                      <span>Compact View</span>
                    </button>

                    <button
                      onClick={() => setLedgerViewMode('detail')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        ledgerViewMode === 'detail'
                          ? 'bg-[#374151] text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      <Columns3 className={`w-3.5 h-3.5 shrink-0 ${ledgerViewMode === 'detail' ? 'text-[#d4af37]' : 'text-slate-500'}`} />
                      <span>Detail View</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* PROPERTY LEDGER TABLE (COMPACT OR DETAIL VIEW) */}
              <PropertyTable
                properties={filteredRecords}
                zone={effectiveActiveZone}
                totalZoneCount={currentZoneRecords.length}
                viewMode={ledgerViewMode}
                hasActiveFilter={Boolean(searchQuery.trim() || statusFilter !== 'ALL')}
                selectedBatchMap={selectedBatchMap}
                onToggleSelectProperty={handleToggleSelectProperty}
                onToggleSelectAllVisible={handleToggleSelectAllVisible}
                onClearBatchSelection={handleClearBatchSelection}
                onOpenBatchPrint={() => setIsBatchPrintOpen(true)}
                onOpenDetail={(p) => setDetailProperty(p)}
                onOpenPayment={(p) => setPaymentProperty(p)}
                onOpenDemandNote={(p) => setDemandNoteProperty(p)}
                onOpenReceipt={(p) => setReceiptProperty(p)}
                onEditProperty={(p) => setEditProperty(p)}
              />
            </ErrorBoundary>
          </>
        )}

        {activeSection === 'map' && (
          <div className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-200">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <MapIcon className="w-5 h-5 text-[#374151]" />
                    <span>{effectiveActiveZone} Zone Property Map</span>
                  </h1>
                  <span className="text-xs text-gray-500 font-medium">
                    &middot; Year {settings.fiscalYear}
                  </span>
                </div>

                {isManager ? (
                  <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-lg w-fit">
                    {zoneNames.map((z) => {
                      const isActive = effectiveActiveZone === z;
                      return (
                        <button
                          key={z}
                          onClick={() => handleZoneChange(z)}
                          className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-[#374151] text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                          }`}
                        >
                          {z} Zone
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-[#374151]" />
                    <span>Assigned Zone: {effectiveActiveZone} Zone (Collector Access)</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setActiveSection('ledger')}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-gray-300 rounded-lg shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <TableProperties className="w-3.5 h-3.5 text-[#374151]" />
                  <span>Open Zone Ledger</span>
                </button>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                  <Search className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  placeholder={`Search ${effectiveActiveZone} Zone markers by Compound ID, Owner Name, Tel, or Plus Code...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 border border-gray-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-[#374151] focus:border-transparent outline-none"
                />
              </div>

              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg overflow-x-auto">
                {(['ALL', 'PENDING', 'PARTIAL', 'PAID', 'ARREARS'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === status
                        ? 'bg-white text-gray-900 shadow-xs font-semibold'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {status === 'ALL'
                      ? 'All'
                      : status === 'ARREARS'
                      ? 'In Arrears'
                      : status.charAt(0) + status.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <ErrorBoundary
              resetKey={`map-${effectiveActiveZone}`}
              onResetZone={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
              }}
            >
              <PropertyMapView
                properties={filteredRecords}
                zone={effectiveActiveZone}
                hasActiveFilter={Boolean(searchQuery.trim() || statusFilter !== 'ALL')}
                onOpenPayment={(p) => setPaymentProperty(p)}
              />
            </ErrorBoundary>
          </div>
        )}

        {isManager && activeSection === 'settings' && (
          <ErrorBoundary resetKey="settings">
            <SettingsView
              settings={settings}
              staffAccounts={staffAccounts}
              activityLogs={activityLogs}
              zoneNames={zoneNames}
              currentUser={currentUser}
              sheetConnected={sheetStatus.connected}
              sheetName={sheetStatus.sheetName}
              onOpenGoogleSync={() => setIsGoogleSyncModalOpen(true)}
              onOpenGasModal={() => setIsGasModalOpen(true)}
              onResetLocalData={handleResetData}
              onSaveStaffAccounts={handleSaveStaffAccounts}
              onSaveSettings={async (newSettings) => {
                const accessToken = getAccessToken();
                if (accessToken && googleSpreadsheetId) {
                  setPendingSheetWrite({
                    title: 'Confirm Settings Update in Google Sheets',
                    description:
                      'You are about to update the "Settings" tab in your connected Google Spreadsheet with the updated statutory regulations.',
                    spreadsheetTitle: googleSpreadsheetTitle || googleSpreadsheetId,
                    tabName: 'Settings',
                    confirmButtonLabel: 'Confirm & Save Regulations',
                    changes: [
                      { label: 'Residential Rate (VR)', value: `GMD ${newSettings.residentialRate.toLocaleString()}` },
                      { label: 'Commercial Rate (CR)', value: `GMD ${newSettings.commercialRate.toLocaleString()}` },
                      { label: 'Estate / Lease Plot (E/L)', value: `GMD ${newSettings.estatePlotRate.toLocaleString()}` },
                      { label: 'Fiscal Year', value: newSettings.fiscalYear },
                      { label: 'Demand Note Due Date', value: newSettings.demandNoteDueDate }
                    ],
                    onConfirm: async () => {
                      await saveSettingsToGoogleSheet(
                        accessToken,
                        googleSpreadsheetId,
                        newSettings,
                        googleSheetTabs.map((t) => t.title)
                      );
                      setSettings(newSettings);
                      showNotification('Council regulations & tariffs saved directly to Google Sheets.');
                    }
                  });
                  return;
                }

                setSettings(newSettings);
                if (deployedUrl.trim()) {
                  const res = await saveSettingsInSheet(deployedUrl, newSettings);
                  if (res.ok) {
                    showNotification('Council regulations & tariffs saved directly to Google Sheet.');
                    return;
                  }
                }
                showNotification('Council regulations & rate settings updated locally.');
              }}
            />
          </ErrorBoundary>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-gray-200 bg-white py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-700">Brikama Area Council</span>
            <span>&middot;</span>
            <span>West Coast Region &middot; Republic of The Gambia</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-gray-600 font-medium">
              <Shield className="w-3.5 h-3.5 text-[#374151]" />
              {isManager ? 'Manager Administrator Session' : `${effectiveActiveZone} Zone Collector Session`}
            </span>
            <span>&middot;</span>
            <span>Local Government Act 2002</span>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      {paymentProperty && (
        <PaymentModal
          property={paymentProperty}
          zone={effectiveActiveZone}
          settings={settings}
          defaultCollectorName={`${currentUser.name} (${currentUser.staffId})`}
          onRecordPayment={handleRecordPayment}
          onClose={() => setPaymentProperty(null)}
        />
      )}

      {demandNoteProperty && (
        <DemandNoteModal
          property={demandNoteProperty}
          zone={effectiveActiveZone}
          settings={settings}
          onClose={() => setDemandNoteProperty(null)}
        />
      )}

      <BatchDemandNoteModal
        isOpen={isBatchPrintOpen}
        items={Object.values(selectedBatchMap)}
        settings={settings}
        onClose={() => setIsBatchPrintOpen(false)}
      />

      {receiptProperty && (
        <ReceiptModal
          property={receiptProperty}
          zone={effectiveActiveZone}
          settings={settings}
          onClose={() => setReceiptProperty(null)}
        />
      )}

      {(isAddingProperty || editProperty) && (
        <PropertyModal
          zone={effectiveActiveZone}
          settings={settings}
          existingProperty={editProperty}
          nextSuggestedId={nextSuggestedId}
          onSave={handleSaveProperty}
          onClose={() => {
            setIsAddingProperty(false);
            setEditProperty(null);
          }}
        />
      )}

      {detailProperty && (
        <PropertyDetailModal
          property={detailProperty}
          zone={effectiveActiveZone}
          settings={settings}
          onClose={() => setDetailProperty(null)}
          onUpdate={(p) => setEditProperty(p)}
          onOpenPayment={(p) => setPaymentProperty(p)}
          onOpenDemandNote={(p) => setDemandNoteProperty(p)}
          onOpenReceipt={(p) => setReceiptProperty(p)}
        />
      )}

      {isManager && isGasModalOpen && (
        <GasCodeModal
          onClose={() => setIsGasModalOpen(false)}
          deployedUrl={deployedUrl}
          onUpdateDeployedUrl={setDeployedUrl}
          onSheetSynced={(payload) => applySyncedSheetData(payload, 'apps_script')}
        />
      )}

      <GoogleSheetsSyncModal
        isOpen={isGoogleSyncModalOpen}
        onClose={() => setIsGoogleSyncModalOpen(false)}
        user={googleUser}
        hasAccessToken={hasGoogleToken}
        isSigningIn={isSigningIn}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        spreadsheetId={googleSpreadsheetId}
        spreadsheetTitle={googleSpreadsheetTitle}
        sheetTabs={googleSheetTabs}
        activeZone={activeZone}
        zones={zones}
        isSyncing={isSyncing}
        lastSyncedAt={sheetStatus.source === 'google_sheets' ? sheetStatus.lastSynced : undefined}
        syncError={sheetStatus.source === 'google_sheets' ? sheetStatus.error : null}
        onConnectAndPull={(id) => handleSyncGoogleSpreadsheet(id)}
        onPushActiveZone={handleRequestPushActiveZone}
        onCreateNewSpreadsheet={handleRequestCreateNewSpreadsheet}
        onDisconnect={() => {
          setGoogleSpreadsheetId('');
          setGoogleSpreadsheetTitle('');
          setGoogleSheetTabs([]);
          setColumnMapsByTab({});
          if (sheetStatus.source === 'google_sheets') {
            setSheetStatus({ connected: false });
          }
          showNotification('Disconnected Google Spreadsheet.', 'info');
        }}
      />

      <ConfirmSheetWriteModal
        pendingWrite={pendingSheetWrite}
        isExecuting={isExecutingSheetWrite}
        onConfirm={executePendingSheetWrite}
        onCancel={() => {
          if (!isExecutingSheetWrite) setPendingSheetWrite(null);
        }}
      />

      <GeminiAssistantWidget
        currentUser={currentUser}
        activeZone={effectiveActiveZone}
        zones={zones}
        settings={settings}
        activityLogs={activityLogs}
        onOpenInvoice={(zoneName, cid) => handleAssistantOpenProperty(zoneName, cid, 'invoice')}
        onOpenDetail={(zoneName, cid) => handleAssistantOpenProperty(zoneName, cid, 'detail')}
        onExecuteAction={handleAssistantExecuteAction}
      />
    </div>
  );
}
