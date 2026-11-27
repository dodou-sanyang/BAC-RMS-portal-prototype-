import React, { useState, useEffect } from 'react';
import { ActivityLogEntry, CouncilSettings, StaffAccount } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { normalizeCouncilSettings } from '../utils/valuation';
import { StaffManagementPanel } from './StaffManagementPanel';
import { ActivityLogPanel } from './ActivityLogPanel';
import {
  Scale,
  Save,
  Check,
  Landmark,
  Smartphone,
  FileSpreadsheet,
  FileCode,
  RotateCcw,
  Plus,
  Trash2,
  Building2,
  Users,
  Rocket,
  History
} from 'lucide-react';

interface SettingsViewProps {
  settings: CouncilSettings;
  staffAccounts: StaffAccount[];
  activityLogs: ActivityLogEntry[];
  zoneNames: string[];
  currentUser: StaffAccount;
  onSaveSettings: (newSettings: CouncilSettings) => Promise<void> | void;
  onSaveStaffAccounts: (updated: StaffAccount[]) => Promise<void> | void;
  onOpenGoogleSync: () => void;
  onOpenGasModal: () => void;
  onResetLocalData: () => void;
  sheetConnected: boolean;
  sheetName?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  staffAccounts,
  activityLogs,
  zoneNames,
  currentUser,
  onSaveSettings,
  onSaveStaffAccounts,
  onOpenGoogleSync,
  onOpenGasModal,
  onResetLocalData,
  sheetConnected,
  sheetName
}) => {
  const [activeTab, setActiveTab] = useState<'staff' | 'activity' | 'regulations' | 'deployment'>('staff');
  const [formData, setFormData] = useState<CouncilSettings>(() => normalizeCouncilSettings(settings));
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  useEffect(() => {
    setFormData(normalizeCouncilSettings(settings));
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 1800);
  };

  const handleBankChange = (idx: number, field: 'bank' | 'accountName' | 'accountNo', val: string) => {
    const next = [...(formData.bankAccounts || [])];
    next[idx] = { ...next[idx], [field]: val };
    setFormData({ ...formData, bankAccounts: next });
  };

  const handleAddBank = () => {
    setFormData({
      ...formData,
      bankAccounts: [
        ...(formData.bankAccounts || []),
        { bank: '', accountName: formData.councilName, accountNo: '' }
      ]
    });
  };

  const handleRemoveBank = (idx: number) => {
    setFormData({
      ...formData,
      bankAccounts: (formData.bankAccounts || []).filter((_, i) => i !== idx)
    });
  };

  const handleMobileMoneyChange = (idx: number, field: 'provider' | 'code' | 'ref', val: string) => {
    const next = [...(formData.mobileMoney || [])];
    next[idx] = { ...next[idx], [field]: val };
    setFormData({ ...formData, mobileMoney: next });
  };

  const handleAddMobileMoney = () => {
    setFormData({
      ...formData,
      mobileMoney: [...(formData.mobileMoney || []), { provider: '', code: '', ref: 'Compound ID' }]
    });
  };

  const handleRemoveMobileMoney = (idx: number) => {
    setFormData({
      ...formData,
      mobileMoney: (formData.mobileMoney || []).filter((_, i) => i !== idx)
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Admin Sub-Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Council Administration, Staff &amp; Regulations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manager Control Center &middot; Collector Zone Assignment, Statutory Tariffs &amp; Deployment Codes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'staff' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staff &amp; Zone Assignment</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'activity' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Activity Log</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('regulations')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'regulations' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Rating Regulations</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('deployment')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'deployment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Deployment &amp; Sync</span>
          </button>
        </div>
      </div>

      {activeTab === 'staff' && (
        <StaffManagementPanel
          staffAccounts={staffAccounts}
          zoneNames={zoneNames}
          currentUser={currentUser}
          onSaveStaffAccounts={onSaveStaffAccounts}
        />
      )}

      {activeTab === 'activity' && (
        <ActivityLogPanel
          logs={activityLogs}
          zoneNames={zoneNames}
        />
      )}

      {activeTab === 'deployment' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center">
                <FileCode className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Google Apps Script Deployment Suite</h2>
                <p className="text-xs text-slate-500">
                  Complete Code.gs, Index.html, Styles.html &amp; JavaScript.html with Manager/Collector login
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2 leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-200">
              <p><strong>1.</strong> Open your Google Spreadsheet &rarr; <strong>Extensions &rarr; Apps Script</strong>.</p>
              <p><strong>2.</strong> Create or paste <code>Code.gs</code>, <code>Index.html</code>, <code>Styles.html</code>, and <code>JavaScript.html</code> from the Deployment Codes viewer.</p>
              <p><strong>3.</strong> Click <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as <em>Me</em>, Access: <em>Anyone</em>).</p>
              <p><strong>4.</strong> Run <code>initializeCouncilSpreadsheet</code> once or sign in via the portal to auto-create the <code>Staff</code> tab.</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenGasModal}
                className="px-4 py-2 text-xs font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
              >
                <FileCode className="w-4 h-4 text-[#d4af37]" />
                <span>Open Deployment Codes &amp; Guide</span>
              </button>
              <button
                type="button"
                onClick={onOpenGoogleSync}
                className="px-4 py-2 text-xs font-semibold text-gray-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg transition-colors flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Manage Google Sheets Sync</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center">
                <Rocket className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Standalone Web App Deployment</h2>
                <p className="text-xs text-slate-500">
                  Production Vite + React + TypeScript bundle &amp; Google Sheets OAuth setup
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-2 leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-200 font-mono">
              <p className="text-slate-800 font-sans font-semibold">Build &amp; Host Commands:</p>
              <p>npm install</p>
              <p>npm run build</p>
              <p className="text-slate-500 font-sans pt-1">
                Deploy the generated <code>dist/</code> folder to Firebase Hosting, Vercel, Netlify, or any static web server, and authorize your domain in Google Cloud OAuth Client settings.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
              <span className="text-slate-600">
                {sheetConnected
                  ? `Connected Sheet: ${sheetName || 'BAC Value Property Ledger'}`
                  : 'Currently synced with local browser storage'}
              </span>
              <button
                type="button"
                onClick={onResetLocalData}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Local Cache</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'regulations' && (
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            {savedSuccess ? <Check className="w-4 h-4 text-[#d4af37]" /> : <Save className="w-4 h-4" />}
            <span>{savedSuccess ? 'Regulations Saved' : 'Save Regulation Settings'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Column 1 & 2: Tariffs, Fiscal Rules, Gazette Info & Treasury Channels */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Statutory Property Rate Tariffs */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Statutory Property Rating Tariffs (Annual GMD)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Base assessment fee per unit/plot applied when registering or updating compounds
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-b border-slate-200 pb-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Council Minimum Valuation (GMD)
                </label>
                <input
                  type="number"
                  min="10000"
                  step="10000"
                  required
                  value={formData.minimumValuation ?? 500000}
                  onChange={(e) => {
                    const minVal = parseFloat(e.target.value) || 0;
                    const vrFactor = formData.vrRateFactor ?? 0.004;
                    const crFactor = formData.crRateFactor ?? 0.01;
                    setFormData({
                      ...formData,
                      minimumValuation: minVal,
                      residentialRate: Math.round(minVal * vrFactor),
                      commercialRate: Math.round(minVal * crFactor)
                    });
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block">
                  Applies to VR &amp; CR assessments only
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  VR Statutory Multiplier
                </label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={formData.vrRateFactor ?? 0.004}
                  onChange={(e) => {
                    const factor = parseFloat(e.target.value) || 0;
                    const minVal = formData.minimumValuation ?? 500000;
                    setFormData({
                      ...formData,
                      vrRateFactor: factor,
                      residentialRate: Math.round(minVal * factor)
                    });
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block font-mono tabular-nums">
                  {formatGMD(formData.minimumValuation ?? 500000)} &times; {(formData.vrRateFactor ?? 0.004).toFixed(3)} = {formatGMD(formData.residentialRate)}
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  CR Statutory Multiplier
                </label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={formData.crRateFactor ?? 0.01}
                  onChange={(e) => {
                    const factor = parseFloat(e.target.value) || 0;
                    const minVal = formData.minimumValuation ?? 500000;
                    setFormData({
                      ...formData,
                      crRateFactor: factor,
                      commercialRate: Math.round(minVal * factor)
                    });
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block font-mono tabular-nums">
                  {formatGMD(formData.minimumValuation ?? 500000)} &times; {(formData.crRateFactor ?? 0.01).toFixed(3)} = {formatGMD(formData.commercialRate)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Residential Rate (VR)
                </label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  required
                  value={formData.residentialRate}
                  onChange={(e) =>
                    setFormData({ ...formData, residentialRate: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block font-mono tabular-nums">
                  Current: {formatGMD(formData.residentialRate)} / VR unit
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Commercial Rate (CR)
                </label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  required
                  value={formData.commercialRate}
                  onChange={(e) =>
                    setFormData({ ...formData, commercialRate: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block font-mono tabular-nums">
                  Current: {formatGMD(formData.commercialRate)} / CR unit
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Estate / Lease Plot (E/L)
                </label>
                <input
                  type="number"
                  min="50"
                  step="50"
                  required
                  value={formData.estatePlotRate}
                  onChange={(e) =>
                    setFormData({ ...formData, estatePlotRate: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 bg-white border border-slate-300 rounded font-mono font-bold text-sm tabular-nums focus:ring-2 focus:ring-[#374151] outline-none"
                />
                <span className="text-[11px] text-slate-500 mt-1.5 block font-mono tabular-nums">
                  Fixed fee: {formatGMD(formData.estatePlotRate)} / E/L plot (no percentage)
                </span>
              </div>
            </div>
          </div>

          {/* 2. Assessment Year, Demand Note Regulation & GTR Sequencing */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Fiscal Year, Demand Notice Deadline &amp; Council Gazette Details
                </h2>
                <p className="text-xs text-slate-500">
                  Controls Demand Note statutory compliance dates, GTR serial numbering, and receipt headers
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fiscal Assessment Year</label>
                <input
                  type="text"
                  required
                  value={formData.fiscalYear}
                  onChange={(e) => setFormData({ ...formData, fiscalYear: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Demand Note Statutory Due Date</label>
                <input
                  type="text"
                  required
                  value={formData.demandNoteDueDate}
                  onChange={(e) => setFormData({ ...formData, demandNoteDueDate: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">GTR Sequence Prefix</label>
                <input
                  type="text"
                  value={formData.gtrSequencePrefix}
                  onChange={(e) => setFormData({ ...formData, gtrSequencePrefix: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Current GTR Receipt Counter</label>
                <input
                  type="number"
                  required
                  value={formData.currentGtrCounter}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      currentGtrCounter: parseInt(e.target.value, 10) || 0
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Council Authority Name</label>
                <input
                  type="text"
                  required
                  value={formData.councilName}
                  onChange={(e) => setFormData({ ...formData, councilName: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Administrative Region / Division</label>
                <input
                  type="text"
                  value={formData.councilDivision}
                  onChange={(e) => setFormData({ ...formData, councilDivision: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Council Address</label>
                <input
                  type="text"
                  value={formData.councilAddress}
                  onChange={(e) => setFormData({ ...formData, councilAddress: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Postal Box (P.O. Box)</label>
                <input
                  type="text"
                  value={formData.councilPoBox || 'P.O. BOX 5368'}
                  onChange={(e) => setFormData({ ...formData, councilPoBox: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Treasury Contact Phone</label>
                <input
                  type="text"
                  value={formData.councilPhone}
                  onChange={(e) => setFormData({ ...formData, councilPhone: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Official Revenue Email</label>
                <input
                  type="text"
                  value={formData.councilEmail}
                  onChange={(e) => setFormData({ ...formData, councilEmail: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>
            </div>
          </div>

          {/* 3. Approved Treasury Bank & Mobile Money Channels */}
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Approved Treasury Payment Channels
                  </h2>
                  <p className="text-xs text-slate-500">
                    Printed on official property rates Demand Notes for direct taxpayer settlement
                  </p>
                </div>
              </div>
            </div>

            {/* Bank Accounts */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Authorized Bank Accounts
                </span>
                <button
                  type="button"
                  onClick={handleAddBank}
                  className="text-xs font-semibold text-[#374151] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Bank
                </button>
              </div>

              {(formData.bankAccounts || []).map((acc, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs items-center"
                >
                  <input
                    type="text"
                    placeholder="Bank Name"
                    value={acc.bank}
                    onChange={(e) => handleBankChange(idx, 'bank', e.target.value)}
                    className="sm:col-span-4 p-1.5 bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    placeholder="Account Title"
                    value={acc.accountName}
                    onChange={(e) => handleBankChange(idx, 'accountName', e.target.value)}
                    className="sm:col-span-4 p-1.5 bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    placeholder="Account No"
                    value={acc.accountNo}
                    onChange={(e) => handleBankChange(idx, 'accountNo', e.target.value)}
                    className="sm:col-span-3 p-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveBank(idx)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      title="Remove bank account"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Mobile Money */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" />
                  Authorized Mobile Money Channels
                </span>
                <button
                  type="button"
                  onClick={handleAddMobileMoney}
                  className="text-xs font-semibold text-[#374151] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Provider
                </button>
              </div>

              {(formData.mobileMoney || []).map((mm, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs items-center"
                >
                  <input
                    type="text"
                    placeholder="Provider (e.g. Wave)"
                    value={mm.provider}
                    onChange={(e) => handleMobileMoneyChange(idx, 'provider', e.target.value)}
                    className="sm:col-span-4 p-1.5 bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    placeholder="Merchant Code"
                    value={mm.code}
                    onChange={(e) => handleMobileMoneyChange(idx, 'code', e.target.value)}
                    className="sm:col-span-4 p-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Reference instruction"
                    value={mm.ref}
                    onChange={(e) => handleMobileMoneyChange(idx, 'ref', e.target.value)}
                    className="sm:col-span-3 p-1.5 bg-white border border-slate-300 rounded"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveMobileMoney(idx)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      title="Remove mobile money channel"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 3: Statutory Policy Summary & Spreadsheet Bridge Tools */}
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Statutory Rating By-Laws</h3>
            <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong className="text-slate-800">1. Legal Mandate:</strong> Property rates are levied pursuant to the Local Government Act 2002 (Section 124) across all rated compounds in West Coast Region.
              </p>
              <p>
                <strong className="text-slate-800">2. Classification Basis:</strong> Each compound carries unit flags in columns E (VR Residential), F (CR Commercial), and G (E/L Leasehold Plot).
              </p>
              <p>
                <strong className="text-slate-800">3. GTR Accountability:</strong> Every payment recorded auto-increments the official General Tax Receipt sequence ({formData.gtrSequencePrefix}
                {formData.currentGtrCounter + 1}) and syncs back to the collection zone spreadsheet.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Spreadsheet &amp; Script Synchronization</h3>
            <p className="text-xs text-slate-500">
              {sheetConnected
                ? `Connected to live ledger: ${sheetName || 'BAC Value Property Ledger'}`
                : 'Manage Google Sheets API OAuth or Google Apps Script deployment links.'}
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onOpenGoogleSync}
                className="w-full px-3.5 py-2 text-xs font-semibold text-gray-900 bg-[#d4af37] hover:bg-[#b89628] rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Manage Google Sheets Sync</span>
              </button>

              <button
                type="button"
                onClick={onOpenGasModal}
                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileCode className="w-4 h-4" />
                <span>Google Apps Script Project</span>
              </button>

              <button
                type="button"
                onClick={onResetLocalData}
                className="w-full px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Local Browser Cache</span>
              </button>
            </div>
          </div>
        </div>
        </div>
      </form>
      )}
    </div>
  );
};
