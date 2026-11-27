import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { extractSpreadsheetId, SheetTabMeta } from '../services/googleSheetsApi';
import { ZoneLedger } from '../types';
import {
  X,
  FileSpreadsheet,
  RefreshCw,
  UploadCloud,
  PlusCircle,
  ExternalLink,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Link2
} from 'lucide-react';

interface GoogleSheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetTabs: SheetTabMeta[];
  activeZone: string;
  zones: ZoneLedger;
  isSyncing: boolean;
  lastSyncedAt?: string;
  syncError?: string | null;
  onConnectAndPull: (spreadsheetId: string) => Promise<void>;
  onPushActiveZone: (spreadsheetId: string) => void;
  onCreateNewSpreadsheet: (title: string) => void;
  onDisconnect: () => void;
}

export const GoogleSheetsSyncModal: React.FC<GoogleSheetsSyncModalProps> = ({
  isOpen,
  onClose,
  user,
  hasAccessToken,
  isSigningIn,
  onSignIn,
  onSignOut,
  spreadsheetId,
  spreadsheetTitle,
  sheetTabs,
  activeZone,
  zones,
  isSyncing,
  lastSyncedAt,
  syncError,
  onConnectAndPull,
  onPushActiveZone,
  onCreateNewSpreadsheet,
  onDisconnect
}) => {
  const [urlOrIdInput, setUrlOrIdInput] = useState<string>(spreadsheetId);
  const [newSheetTitle, setNewSheetTitle] = useState<string>(
    'Brikama Area Council - Value Property Ledger 2026'
  );
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (spreadsheetId) {
      setUrlOrIdInput(spreadsheetId);
    }
  }, [spreadsheetId]);

  if (!isOpen) return null;

  const handleConnectClick = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const extracted = extractSpreadsheetId(urlOrIdInput);
    if (!extracted) {
      setLocalError('Please paste a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }
    await onConnectAndPull(extracted);
  };

  const activeCount = Array.isArray(zones?.[activeZone]) ? zones[activeZone].length : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-[#374151] text-white border-b-4 border-[#d4af37] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1f2937] border border-gray-600 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div>
              <h2 className="font-bold text-sm sm:text-base">
                Direct Google Sheets Sync
              </h2>
              <p className="text-xs text-gray-300">
                Read and write your BAC Property Rates Ledger directly in Google Sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-300 hover:text-white rounded-lg hover:bg-gray-600/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {/* Step 1: Google Sign-In Status */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Step 1 &middot; Google Account Access
              </span>
              {hasAccessToken && user ? (
                <div className="flex items-center gap-2 mt-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-900">
                    Signed in as {user.email || user.displayName}
                  </span>
                </div>
              ) : user ? (
                <p className="text-amber-800 font-medium mt-1">
                  Signed in as {user.email}. Click Sign in with Google to refresh Sheets access for this session.
                </p>
              ) : (
                <p className="text-slate-600 mt-1">
                  Sign in with your Google account to read and update your spreadsheets.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!hasAccessToken ? (
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                />
              ) : (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>

          {(localError || syncError) && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{localError || syncError}</span>
            </div>
          )}

          {/* Step 2: Connect Existing Google Spreadsheet */}
          <form onSubmit={handleConnectClick} className="p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Step 2 &middot; Connect Your Existing Spreadsheet
              </span>
              {spreadsheetId && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#374151] font-semibold hover:underline flex items-center gap-1"
                >
                  <span>Open in Google Sheets</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={urlOrIdInput}
                onChange={(e) => setUrlOrIdInput(e.target.value)}
                placeholder="Paste Google Sheets URL (https://docs.google.com/spreadsheets/d/...) or Spreadsheet ID"
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-[#374151] outline-none"
              />
              <button
                type="submit"
                disabled={!hasAccessToken || isSyncing}
                className="px-4 py-2 bg-[#374151] hover:bg-[#4b5563] text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Loading...' : 'Connect & Sync'}</span>
              </button>
            </div>

            {spreadsheetId && spreadsheetTitle && (
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Link2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Connected: {spreadsheetTitle}</span>
                  </div>
                  {lastSyncedAt && (
                    <span className="text-[11px] text-slate-500">Last synced: {lastSyncedAt}</span>
                  )}
                </div>

                {sheetTabs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sheetTabs.map((t) => (
                      <span
                        key={t.sheetId}
                        className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[11px] font-medium text-slate-700"
                      >
                        {t.title}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={!hasAccessToken || isSyncing}
                    onClick={() => onPushActiveZone(spreadsheetId)}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <UploadCloud className="w-3.5 h-3.5 text-[#374151]" />
                    <span>Push {activeZone} ({activeCount} rows) to Sheet</span>
                  </button>

                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="text-[11px] text-slate-500 hover:text-red-600 underline cursor-pointer"
                  >
                    Disconnect Sheet
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Step 3: Or Create a Brand-New Ledger Spreadsheet */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              Or Create a New Template-Matched Google Spreadsheet
            </span>
            <p className="text-slate-600">
              Creates a new spreadsheet in your Google account with all Collection Zone tabs, Settings, and your current {activeCount} {activeZone} records pre-loaded.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#374151] outline-none"
              />
              <button
                type="button"
                disabled={!hasAccessToken || isSyncing || !newSheetTitle.trim()}
                onClick={() => onCreateNewSpreadsheet(newSheetTitle.trim())}
                className="px-4 py-2 bg-[#d4af37] hover:bg-[#b89628] text-slate-900 font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Create Spreadsheet</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
