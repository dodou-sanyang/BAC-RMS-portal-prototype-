import React, { useState, useMemo } from 'react';
import { CompoundProperty, CouncilSettings, ZoneLedger } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { FinancialOverview } from './FinancialOverview';
import {
  Building2,
  Coins,
  AlertCircle,
  FileClock,
  Home,
  Store,
  Map,
  ArrowRight,
  TrendingUp
} from 'lucide-react';

interface AnalyticsViewProps {
  zones: ZoneLedger;
  activeZone: string;
  settings: CouncilSettings;
  lockedZone?: string;
  onNavigateToLedger: (zoneName: string, statusFilter?: 'ALL' | 'PENDING' | 'PARTIAL' | 'PAID' | 'ARREARS') => void;
}

interface ZoneMetrics {
  zoneName: string;
  totalProperties: number;
  expectedRevenue: number;
  ratesCollected: number;
  totalArrears: number;
  arrearsCount: number;
  outstandingBalance: number;
  pendingCount: number;
  partialCount: number;
  paidCount: number;
  pendingInvoicesCount: number;
  vrCount: number;
  vrUnits: number;
  vrExpected: number;
  crCount: number;
  crUnits: number;
  crExpected: number;
  elCount: number;
  elUnits: number;
  elExpected: number;
  unclassifiedCount: number;
  collectionPct: number;
}

function computeZoneMetrics(zoneName: string, records: CompoundProperty[]): ZoneMetrics {
  const safeList = Array.isArray(records) ? records : [];
  let expectedRevenue = 0;
  let ratesCollected = 0;
  let totalArrears = 0;
  let arrearsCount = 0;
  let outstandingBalance = 0;
  let pendingCount = 0;
  let partialCount = 0;
  let paidCount = 0;
  let vrCount = 0;
  let vrUnits = 0;
  let vrExpected = 0;
  let crCount = 0;
  let crUnits = 0;
  let crExpected = 0;
  let elCount = 0;
  let elUnits = 0;
  let elExpected = 0;
  let unclassifiedCount = 0;

  for (const p of safeList) {
    if (!p || typeof p !== 'object') continue;
    const total = Number(p.totalAmount) || 0;
    const paid = Number(p.amountPaid) || 0;
    const arrears = Number(p.arrearsAmount) || 0;
    const bal = Number(p.balance) || 0;
    const vr = Number(p.vr) || 0;
    const cr = Number(p.cr) || 0;
    const el = Number(p.elPlot) || 0;

    expectedRevenue += total;
    ratesCollected += paid;
    totalArrears += arrears;
    if (arrears > 0) arrearsCount += 1;
    outstandingBalance += bal;

    const statusLower = String(p.status ?? 'Pending').trim().toLowerCase();
    if (statusLower === 'paid' || (bal <= 0 && total > 0)) {
      paidCount += 1;
    } else if (statusLower === 'partial' || (paid > 0 && bal > 0)) {
      partialCount += 1;
    } else {
      pendingCount += 1;
    }

    if (vr > 0) {
      vrCount += 1;
      vrUnits += vr;
      vrExpected += total;
    }
    if (cr > 0) {
      crCount += 1;
      crUnits += cr;
      crExpected += total;
    }
    if (el > 0) {
      elCount += 1;
      elUnits += el;
      elExpected += total;
    }
    if (vr <= 0 && cr <= 0 && el <= 0) {
      unclassifiedCount += 1;
    }
  }

  const totalProperties = safeList.length;
  const pendingInvoicesCount = pendingCount + partialCount;
  const collectionPct = expectedRevenue > 0 ? Math.min(100, (ratesCollected / expectedRevenue) * 100) : 0;

  return {
    zoneName,
    totalProperties,
    expectedRevenue,
    ratesCollected,
    totalArrears,
    arrearsCount,
    outstandingBalance,
    pendingCount,
    partialCount,
    paidCount,
    pendingInvoicesCount,
    vrCount,
    vrUnits,
    vrExpected,
    crCount,
    crUnits,
    crExpected,
    elCount,
    elUnits,
    elExpected,
    unclassifiedCount,
    collectionPct
  };
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  zones,
  activeZone,
  settings,
  lockedZone,
  onNavigateToLedger
}) => {
  const zoneNames = useMemo(() => Object.keys(zones || {}), [zones]);
  const [scope, setScope] = useState<'ALL' | string>(lockedZone || 'ALL');
  const effectiveScope = lockedZone || scope;

  const zoneBreakdown = useMemo(() => {
    return zoneNames.map((name) => computeZoneMetrics(name, zones[name] || []));
  }, [zoneNames, zones]);

  const activeMetrics = useMemo(() => {
    if (effectiveScope !== 'ALL') {
      return computeZoneMetrics(effectiveScope, zones[effectiveScope] || []);
    }
    const allRecords: CompoundProperty[] = [];
    zoneNames.forEach((name) => {
      if (Array.isArray(zones[name])) {
        allRecords.push(...zones[name]);
      }
    });
    return computeZoneMetrics('All Zones', allRecords);
  }, [effectiveScope, zones, zoneNames]);

  const totalClassifiedInstances =
    activeMetrics.vrCount + activeMetrics.crCount + activeMetrics.elCount;

  const vrSharePct =
    activeMetrics.totalProperties > 0
      ? ((activeMetrics.vrCount / activeMetrics.totalProperties) * 100).toFixed(1)
      : '0.0';
  const crSharePct =
    activeMetrics.totalProperties > 0
      ? ((activeMetrics.crCount / activeMetrics.totalProperties) * 100).toFixed(1)
      : '0.0';
  const elSharePct =
    activeMetrics.totalProperties > 0
      ? ((activeMetrics.elCount / activeMetrics.totalProperties) * 100).toFixed(1)
      : '0.0';

  const vrBarPct =
    totalClassifiedInstances > 0 ? (activeMetrics.vrCount / totalClassifiedInstances) * 100 : 0;
  const crBarPct =
    totalClassifiedInstances > 0 ? (activeMetrics.crCount / totalClassifiedInstances) * 100 : 0;
  const elBarPct =
    totalClassifiedInstances > 0 ? (activeMetrics.elCount / totalClassifiedInstances) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Section Header & Collection Zone Scope Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Revenue &amp; Property Rates Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Assessment Year {settings.fiscalYear} &middot;{' '}
            {effectiveScope === 'ALL'
              ? `Council-wide summary across ${zoneNames.length} collection zone${zoneNames.length === 1 ? '' : 's'}`
              : `${effectiveScope} Collection Zone performance & classification breakdown`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lockedZone ? (
            <span className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 border border-slate-200 text-slate-800">
              Assigned Jurisdiction: {lockedZone} Zone
            </span>
          ) : (
            <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-lg overflow-x-auto">
              <button
                onClick={() => setScope('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveScope === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Zones
              </button>
              {zoneNames.map((z) => (
                <button
                  key={z}
                  onClick={() => setScope(z)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    effectiveScope === z
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() => onNavigateToLedger(effectiveScope === 'ALL' ? activeZone : effectiveScope, 'ALL')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Open {effectiveScope === 'ALL' ? activeZone : effectiveScope} Ledger</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary KPI Grid: Expected Total Revenue & Total Properties, Total Rates Collected, Total Arrears, Pending Invoices */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Expected Total Revenue & Total Properties */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Expected Total Revenue
            </span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {formatGMD(activeMetrics.expectedRevenue)}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Total Properties</span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {activeMetrics.totalProperties.toLocaleString()} compounds
              </span>
            </div>
          </div>
        </div>

        {/* 2. Total Rates Collected */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Rates Collected
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/70 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
              {formatGMD(activeMetrics.ratesCollected)}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Collection Rate</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {activeMetrics.collectionPct.toFixed(1)}% &middot; {activeMetrics.paidCount} settled
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#374151] transition-all duration-500"
                  style={{ width: `${activeMetrics.collectionPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Total Arrears */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Arrears
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/70 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-900 tracking-tight">
              {formatGMD(activeMetrics.totalArrears)}
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Compounds in Arrears</span>
              <button
                onClick={() => onNavigateToLedger(effectiveScope === 'ALL' ? activeZone : effectiveScope, 'ARREARS')}
                className="font-mono font-bold tabular-nums text-amber-900 hover:underline cursor-pointer"
              >
                {activeMetrics.arrearsCount.toLocaleString()} accounts
              </button>
            </div>
          </div>
        </div>

        {/* 4. Pending Invoices */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Pending Invoices
            </span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#374151] flex items-center justify-center shrink-0">
              <FileClock className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
                {activeMetrics.pendingInvoicesCount.toLocaleString()}
              </span>
              <span className="text-xs text-slate-500 font-medium">
                ({activeMetrics.pendingCount} unpaid &middot; {activeMetrics.partialCount} partial)
              </span>
            </div>
            <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Outstanding Balance</span>
              <button
                onClick={() => onNavigateToLedger(effectiveScope === 'ALL' ? activeZone : effectiveScope, 'PENDING')}
                className="font-mono font-bold tabular-nums text-slate-900 hover:underline cursor-pointer"
              >
                {formatGMD(activeMetrics.outstandingBalance)}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Manager Financial Overview Chart: Total Collected vs. Expected Payments per Zone */}
      {!lockedZone && (
        <FinancialOverview
          zones={zones}
          fiscalYear={settings.fiscalYear}
          selectedZone={effectiveScope}
          onSelectZone={setScope}
          onNavigateToLedger={onNavigateToLedger}
        />
      )}

      {/* Properties Classification Section: VR, CR, E/L Plots */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Properties Classification</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribution across Value Property Residential (VR), Value Property Commercial (CR), and Estate / Leasehold Plots (E/L)
            </p>
          </div>
          {activeMetrics.unclassifiedCount > 0 && (
            <span className="text-xs font-mono text-slate-500">
              {activeMetrics.unclassifiedCount} unclassified record{activeMetrics.unclassifiedCount === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {/* Proportional Horizontal Mix Bar */}
        <div className="space-y-2">
          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex">
            {vrBarPct > 0 && (
              <div
                className="h-full bg-[#374151] transition-all duration-500"
                style={{ width: `${vrBarPct}%` }}
                title={`VR Residential: ${activeMetrics.vrCount}`}
              />
            )}
            {crBarPct > 0 && (
              <div
                className="h-full bg-[#d4af37] transition-all duration-500"
                style={{ width: `${crBarPct}%` }}
                title={`CR Commercial: ${activeMetrics.crCount}`}
              />
            )}
            {elBarPct > 0 && (
              <div
                className="h-full bg-slate-400 transition-all duration-500"
                style={{ width: `${elBarPct}%` }}
                title={`E/L Plots: ${activeMetrics.elCount}`}
              />
            )}
          </div>
        </div>

        {/* 3 Classification Metric Tiles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* VR */}
          <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#374151]" />
                <span className="text-xs font-bold text-slate-900">Properties in VR</span>
              </div>
              <Home className="w-4 h-4 text-slate-500" />
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {activeMetrics.vrCount.toLocaleString()}
              </span>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {vrSharePct}% of properties
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200/80 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Value Residential Units</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {activeMetrics.vrUnits.toLocaleString()} units
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assessed Total</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {formatGMD(activeMetrics.vrExpected)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Statutory Tariff</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {formatGMD(settings.residentialRate)} / unit
                </span>
              </div>
            </div>
          </div>

          {/* CR */}
          <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#d4af37]" />
                <span className="text-xs font-bold text-slate-900">Properties in CR</span>
              </div>
              <Store className="w-4 h-4 text-amber-700" />
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {activeMetrics.crCount.toLocaleString()}
              </span>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {crSharePct}% of properties
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200/80 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Value Commercial Units</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {activeMetrics.crUnits.toLocaleString()} units
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assessed Total</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {formatGMD(activeMetrics.crExpected)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Statutory Tariff</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {formatGMD(settings.commercialRate)} / unit
                </span>
              </div>
            </div>
          </div>

          {/* E/L Plots */}
          <div className="rounded-lg border border-slate-200 p-4 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" />
                <span className="text-xs font-bold text-slate-900">Properties in E/L Plots</span>
              </div>
              <Map className="w-4 h-4 text-slate-500" />
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {activeMetrics.elCount.toLocaleString()}
              </span>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                {elSharePct}% of properties
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200/80 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Estate / Lease Plots</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {activeMetrics.elUnits.toLocaleString()} plots
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assessed Total</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {formatGMD(activeMetrics.elExpected)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Statutory Tariff</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {formatGMD(settings.estatePlotRate)} / plot
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Zone-by-Zone Performance Comparison Table (Manager / Multi-Zone Only) */}
      {!lockedZone && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#374151]" />
              <h2 className="text-sm font-bold text-slate-900">Zone-by-Zone Revenue &amp; Arrears Ledger Summary</h2>
            </div>
            <span className="text-xs text-slate-500">{zoneBreakdown.length} Collection Zones</span>
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">
                  <th className="py-3 px-4">Collection Zone</th>
                  <th className="py-3 px-3 text-right">Properties</th>
                  <th className="py-3 px-3 text-right">VR</th>
                  <th className="py-3 px-3 text-right">CR</th>
                  <th className="py-3 px-3 text-right">E/L</th>
                  <th className="py-3 px-3 text-right">Expected Revenue</th>
                  <th className="py-3 px-3 text-right">Total Arrears</th>
                  <th className="py-3 px-3 text-right">Rates Collected</th>
                  <th className="py-3 px-3 text-right">Pending Invoices</th>
                  <th className="py-3 px-3 text-right">Progress</th>
                  <th className="py-3 px-4 text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150">
                {zoneBreakdown.map((zItem) => (
                  <tr key={zItem.zoneName} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {zItem.zoneName} Zone
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {zItem.totalProperties.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {zItem.vrCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {zItem.crCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {zItem.elCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatGMD(zItem.expectedRevenue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-900 whitespace-nowrap">
                      {formatGMD(zItem.totalArrears)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                      {formatGMD(zItem.ratesCollected)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {zItem.pendingInvoicesCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {zItem.collectionPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => onNavigateToLedger(zItem.zoneName, 'ALL')}
                        className="px-2.5 py-1 text-xs font-semibold text-[#374151] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded transition-colors cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
