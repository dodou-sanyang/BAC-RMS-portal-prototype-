import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell
} from 'recharts';
import { CompoundProperty, ZoneLedger } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { ArrowRight, BarChart3, Layers, TrendingUp, AlertTriangle } from 'lucide-react';

export interface ZoneFinancialDatum {
  zoneName: string;
  totalProperties: number;
  expectedRevenue: number;
  ratesCollected: number;
  outstandingGap: number;
  totalArrears: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  collectionPct: number;
}

interface FinancialOverviewProps {
  zones: ZoneLedger;
  fiscalYear: string;
  selectedZone?: string;
  onSelectZone?: (zoneName: string) => void;
  onNavigateToLedger: (
    zoneName: string,
    statusFilter?: 'ALL' | 'PENDING' | 'PARTIAL' | 'PAID' | 'ARREARS'
  ) => void;
}

type ChartMode = 'grouped' | 'gap';
type SortMetric = 'expected' | 'collected' | 'rate';

function formatCompactGmdAxis(value: number): string {
  const num = Number(value) || 0;
  if (num === 0) return 'GMD 0';
  if (Math.abs(num) >= 1_000_000) {
    const m = num / 1_000_000;
    return `GMD ${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (Math.abs(num) >= 1_000) {
    const k = num / 1_000;
    return `GMD ${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(0)}K`;
  }
  return `GMD ${num.toLocaleString('en-US')}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    name?: string;
    value?: number;
    color?: string;
    payload?: ZoneFinancialDatum;
  }>;
  label?: string | number;
}

const FinancialOverviewTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg p-3.5 text-xs min-w-[240px]">
      <div className="flex items-baseline justify-between gap-4 pb-2 border-b border-slate-100">
        <span className="font-bold text-slate-900">{row.zoneName} Zone</span>
        <span className="font-mono tabular-nums text-slate-500">
          {row.totalProperties.toLocaleString()} compounds
        </span>
      </div>

      <div className="py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-xs bg-[#059669] inline-block" />
            Total Collected
          </span>
          <span className="font-mono font-bold tabular-nums text-emerald-800">
            {formatGMD(row.ratesCollected)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-xs bg-[#475569] inline-block" />
            Expected Payments
          </span>
          <span className="font-mono font-semibold tabular-nums text-slate-900">
            {formatGMD(row.expectedRevenue)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2 h-2 rounded-xs bg-[#d97706] inline-block" />
            Uncollected Gap
          </span>
          <span className="font-mono font-semibold tabular-nums text-amber-800">
            {formatGMD(row.outstandingGap)}
          </span>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4 text-[11px]">
        <span className="text-slate-500">
          {row.paidCount} paid &middot; {row.partialCount} partial &middot; {row.pendingCount} unpaid
        </span>
        <span className="font-mono font-bold tabular-nums text-slate-900">
          {row.collectionPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};

export const FinancialOverview: React.FC<FinancialOverviewProps> = ({
  zones,
  fiscalYear,
  selectedZone = 'ALL',
  onSelectZone,
  onNavigateToLedger
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('grouped');
  const [sortMetric, setSortMetric] = useState<SortMetric>('expected');

  const zoneData = useMemo<ZoneFinancialDatum[]>(() => {
    const names = Object.keys(zones || {});
    return names.map((zoneName) => {
      const records: CompoundProperty[] = Array.isArray(zones[zoneName]) ? zones[zoneName] : [];
      let expectedRevenue = 0;
      let ratesCollected = 0;
      let totalArrears = 0;
      let paidCount = 0;
      let partialCount = 0;
      let pendingCount = 0;

      for (const p of records) {
        if (!p || typeof p !== 'object') continue;
        const total = Number(p.totalAmount) || 0;
        const paid = Number(p.amountPaid) || 0;
        const arrears = Number(p.arrearsAmount) || 0;
        const bal = Number(p.balance) || Math.max(0, total - paid);

        expectedRevenue += total;
        ratesCollected += paid;
        totalArrears += arrears;

        const statusLower = String(p.status ?? 'Pending').trim().toLowerCase();
        if (statusLower === 'paid' || (bal <= 0 && total > 0)) {
          paidCount += 1;
        } else if (statusLower === 'partial' || (paid > 0 && bal > 0)) {
          partialCount += 1;
        } else {
          pendingCount += 1;
        }
      }

      const outstandingGap = Math.max(0, expectedRevenue - ratesCollected);
      const collectionPct =
        expectedRevenue > 0 ? Math.min(100, (ratesCollected / expectedRevenue) * 100) : 0;

      return {
        zoneName,
        totalProperties: records.length,
        expectedRevenue,
        ratesCollected,
        outstandingGap,
        totalArrears,
        paidCount,
        partialCount,
        pendingCount,
        collectionPct
      };
    });
  }, [zones]);

  const sortedData = useMemo(() => {
    const copy = [...zoneData];
    copy.sort((a, b) => {
      if (sortMetric === 'collected') return b.ratesCollected - a.ratesCollected;
      if (sortMetric === 'rate') return b.collectionPct - a.collectionPct;
      return b.expectedRevenue - a.expectedRevenue;
    });
    return copy;
  }, [zoneData, sortMetric]);

  const summary = useMemo(() => {
    let totalExpected = 0;
    let totalCollected = 0;
    let totalProperties = 0;
    let topZone: ZoneFinancialDatum | null = null;
    let highestGapZone: ZoneFinancialDatum | null = null;

    for (const z of zoneData) {
      totalExpected += z.expectedRevenue;
      totalCollected += z.ratesCollected;
      totalProperties += z.totalProperties;

      if (z.expectedRevenue > 0 && (!topZone || z.collectionPct > topZone.collectionPct)) {
        topZone = z;
      }
      if (!highestGapZone || z.outstandingGap > highestGapZone.outstandingGap) {
        highestGapZone = z;
      }
    }

    const totalGap = Math.max(0, totalExpected - totalCollected);
    const overallPct = totalExpected > 0 ? (totalCollected / totalExpected) * 100 : 0;

    return {
      totalExpected,
      totalCollected,
      totalGap,
      totalProperties,
      overallPct,
      topZone,
      highestGapZone
    };
  }, [zoneData]);

  const focusedZoneDatum = useMemo(() => {
    if (!selectedZone || selectedZone === 'ALL') return null;
    return zoneData.find((z) => z.zoneName === selectedZone) || null;
  }, [zoneData, selectedZone]);

  const handleZoneClick = (zoneName?: string) => {
    if (!zoneName || !onSelectZone) return;
    onSelectZone(selectedZone === zoneName ? 'ALL' : zoneName);
  };

  const hasChartData = zoneData.length > 0 && (summary.totalExpected > 0 || summary.totalCollected > 0);

  return (
    <section
      aria-label="Financial Overview"
      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
    >
      {/* Header & Interactive Controls */}
      <div className="px-6 py-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Financial Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Total Collected vs. Expected payments per collection zone &middot; Fiscal Year{' '}
            {fiscalYear} &middot; {zoneData.length} zones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chart Mode Switcher */}
          <div
            role="group"
            aria-label="Chart comparison mode"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setChartMode('grouped')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'grouped'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Collected vs. Expected</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('gap')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'gap'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Collection Gap</span>
            </button>
          </div>

          {/* Sort Order Control */}
          <div
            role="group"
            aria-label="Sort zones by"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setSortMetric('expected')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortMetric === 'expected'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Expected
            </button>
            <button
              type="button"
              onClick={() => setSortMetric('collected')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortMetric === 'collected'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Collected
            </button>
            <button
              type="button"
              onClick={() => setSortMetric('rate')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sortMetric === 'rate'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Rate %
            </button>
          </div>
        </div>
      </div>

      {/* Aggregate Realization Summary Strip (Hairline-divided metrics, zero nested cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/50">
        <div className="px-6 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Collected (All Zones)
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold font-mono tabular-nums text-emerald-800">
              {formatGMD(summary.totalCollected)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {summary.overallPct.toFixed(1)}% realized
            </span>
          </div>
        </div>

        <div className="px-6 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Expected Payments
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
              {formatGMD(summary.totalExpected)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {summary.totalProperties.toLocaleString()} compounds
            </span>
          </div>
        </div>

        <div className="px-6 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Remaining Collection Gap
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold font-mono tabular-nums text-amber-800">
              {formatGMD(summary.totalGap)}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {(100 - summary.overallPct).toFixed(1)}% uncollected
            </span>
          </div>
        </div>
      </div>

      {/* Main Recharts Visualization */}
      <div className="px-4 sm:px-6 pt-6 pb-4">
        {!hasChartData ? (
          <div className="h-[320px] flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-200 rounded-lg bg-slate-50/40">
            <p className="text-sm font-semibold text-slate-800">
              No property rate assessments recorded yet
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md">
              Add properties or sync your zone ledgers from Google Sheets to compare total collected vs. expected payments across zones.
            </p>
            {zoneData[0] && (
              <button
                type="button"
                onClick={() => onNavigateToLedger(zoneData[0].zoneName, 'ALL')}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg transition-colors cursor-pointer"
              >
                Open {zoneData[0].zoneName} Ledger
              </button>
            )}
          </div>
        ) : (
          <div className="w-full h-[340px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={sortedData}
                margin={{ top: 8, right: 16, left: 10, bottom: 8 }}
                barGap={6}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="zoneName"
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
                  dy={6}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={84}
                  tickFormatter={formatCompactGmdAxis}
                  tick={{
                    fill: '#64748b',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono, ui-monospace, monospace'
                  }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                  content={<FinancialOverviewTooltip />}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={34}
                  iconType="square"
                  iconSize={10}
                  wrapperStyle={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}
                />

                {chartMode === 'grouped' ? (
                  <>
                    <Bar
                      dataKey="ratesCollected"
                      name="Total Collected"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                      cursor={onSelectZone ? 'pointer' : 'default'}
                      onClick={(barDatum) =>
                        handleZoneClick((barDatum as unknown as { zoneName?: string })?.zoneName)
                      }
                    >
                      {sortedData.map((entry) => {
                        const dimmed =
                          selectedZone !== 'ALL' && selectedZone !== entry.zoneName;
                        return (
                          <Cell
                            key={`collected-${entry.zoneName}`}
                            fill="#059669"
                            fillOpacity={dimmed ? 0.3 : 1}
                          />
                        );
                      })}
                    </Bar>
                    <Bar
                      dataKey="expectedRevenue"
                      name="Expected Payments"
                      fill="#475569"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                      cursor={onSelectZone ? 'pointer' : 'default'}
                      onClick={(barDatum) =>
                        handleZoneClick((barDatum as unknown as { zoneName?: string })?.zoneName)
                      }
                    >
                      {sortedData.map((entry) => {
                        const dimmed =
                          selectedZone !== 'ALL' && selectedZone !== entry.zoneName;
                        return (
                          <Cell
                            key={`expected-${entry.zoneName}`}
                            fill="#475569"
                            fillOpacity={dimmed ? 0.3 : 1}
                          />
                        );
                      })}
                    </Bar>
                  </>
                ) : (
                  <>
                    <Bar
                      dataKey="ratesCollected"
                      stackId="revenue"
                      name="Total Collected"
                      fill="#059669"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={52}
                      cursor={onSelectZone ? 'pointer' : 'default'}
                      onClick={(barDatum) =>
                        handleZoneClick((barDatum as unknown as { zoneName?: string })?.zoneName)
                      }
                    >
                      {sortedData.map((entry) => {
                        const dimmed =
                          selectedZone !== 'ALL' && selectedZone !== entry.zoneName;
                        return (
                          <Cell
                            key={`gap-collected-${entry.zoneName}`}
                            fill="#059669"
                            fillOpacity={dimmed ? 0.3 : 1}
                          />
                        );
                      })}
                    </Bar>
                    <Bar
                      dataKey="outstandingGap"
                      stackId="revenue"
                      name="Uncollected Gap"
                      fill="#d97706"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={52}
                      cursor={onSelectZone ? 'pointer' : 'default'}
                      onClick={(barDatum) =>
                        handleZoneClick((barDatum as unknown as { zoneName?: string })?.zoneName)
                      }
                    >
                      {sortedData.map((entry) => {
                        const dimmed =
                          selectedZone !== 'ALL' && selectedZone !== entry.zoneName;
                        return (
                          <Cell
                            key={`gap-pending-${entry.zoneName}`}
                            fill="#d97706"
                            fillOpacity={dimmed ? 0.3 : 0.9}
                          />
                        );
                      })}
                    </Bar>
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Actionable Managerial Insights Footer */}
      {hasChartData && (
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-slate-600">
            {summary.topZone && (
              <div className="flex items-center gap-2">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  Top Performing:{' '}
                  <button
                    type="button"
                    onClick={() => handleZoneClick(summary.topZone?.zoneName)}
                    className="font-bold text-slate-900 hover:underline cursor-pointer"
                  >
                    {summary.topZone.zoneName} Zone
                  </button>{' '}
                  <span className="font-mono tabular-nums text-emerald-800 font-semibold">
                    ({summary.topZone.collectionPct.toFixed(1)}%)
                  </span>
                </span>
              </div>
            )}

            {summary.highestGapZone && summary.highestGapZone.outstandingGap > 0 && (
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>
                  Highest Outstanding:{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateToLedger(summary.highestGapZone!.zoneName, 'PENDING')}
                    className="font-bold text-slate-900 hover:underline cursor-pointer"
                  >
                    {summary.highestGapZone.zoneName} Zone
                  </button>{' '}
                  <span className="font-mono tabular-nums text-amber-800 font-semibold">
                    ({formatGMD(summary.highestGapZone.outstandingGap)} pending)
                  </span>
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {focusedZoneDatum ? (
              <>
                <span className="text-slate-600 font-mono tabular-nums">
                  {focusedZoneDatum.zoneName}: {formatGMD(focusedZoneDatum.ratesCollected)} /{' '}
                  {formatGMD(focusedZoneDatum.expectedRevenue)} (
                  {focusedZoneDatum.collectionPct.toFixed(1)}%)
                </span>
                {onSelectZone && (
                  <button
                    type="button"
                    onClick={() => onSelectZone('ALL')}
                    className="text-slate-600 hover:text-slate-900 underline whitespace-nowrap cursor-pointer"
                  >
                    Reset Focus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigateToLedger(focusedZoneDatum.zoneName, 'ALL')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#374151] hover:bg-[#4b5563] rounded-md transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Inspect {focusedZoneDatum.zoneName}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <span className="text-slate-500">
                Click any zone bar to focus comparison or drill into pending accounts.
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
