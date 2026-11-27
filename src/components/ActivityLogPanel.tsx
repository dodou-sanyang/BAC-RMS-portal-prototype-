import React, { useMemo, useState } from 'react';
import { ActivityActionType, ActivityLogEntry } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { History, Search, CreditCard, Edit3, PlusCircle, Clock, User } from 'lucide-react';

interface ActivityLogPanelProps {
  logs: ActivityLogEntry[];
  zoneNames: string[];
}

function formatLogTimestamp(isoOrStr: string): string {
  if (!isoOrStr) return '—';
  const dt = new Date(isoOrStr);
  if (Number.isNaN(dt.getTime())) return isoOrStr;
  return dt.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const ActivityLogPanel: React.FC<ActivityLogPanelProps> = ({ logs, zoneNames }) => {
  const [actionFilter, setActionFilter] = useState<'ALL' | ActivityActionType>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

  const safeLogs = useMemo(() => (Array.isArray(logs) ? logs : []), [logs]);

  const paymentCount = useMemo(
    () => safeLogs.filter((l) => l.actionType === 'PAYMENT_RECORDED').length,
    [safeLogs]
  );
  const updateCount = useMemo(
    () => safeLogs.filter((l) => l.actionType === 'PROPERTY_UPDATED' || l.actionType === 'PROPERTY_CREATED').length,
    [safeLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeLogs.filter((entry) => {
      if (actionFilter !== 'ALL' && entry.actionType !== actionFilter) return false;
      if (zoneFilter !== 'ALL' && entry.zone.toLowerCase() !== zoneFilter.toLowerCase()) return false;
      if (q) {
        return (
          entry.compoundId.toLowerCase().includes(q) ||
          entry.ownerName.toLowerCase().includes(q) ||
          entry.staffName.toLowerCase().includes(q) ||
          entry.staffId.toLowerCase().includes(q) ||
          entry.zone.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [safeLogs, actionFilter, zoneFilter, search]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#374151] text-[#d4af37] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Collection Zone Activity &amp; Audit Log
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chronological audit trail of payments recorded, compound updates, and new registrations with timestamps and responsible officers
              </p>
            </div>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Total Logged Events</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {safeLogs.length.toLocaleString()}
            </span>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Payments Recorded</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {paymentCount.toLocaleString()}
            </span>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">Property Updates &amp; Additions</span>
            <span className="font-mono font-bold text-base text-slate-900 tabular-nums">
              {updateCount.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex-1 relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              placeholder="Search by Compound ID, Owner, Staff Officer, ID, or Details..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#374151] outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(
                [
                  { id: 'ALL', label: 'All Activity' },
                  { id: 'PAYMENT_RECORDED', label: 'Payments' },
                  { id: 'PROPERTY_UPDATED', label: 'Updates' },
                  { id: 'PROPERTY_CREATED', label: 'New Compounds' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActionFilter(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    actionFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label="Filter by collection zone"
              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-[#374151] outline-none cursor-pointer"
            >
              <option value="ALL">All Zones</option>
              {zoneNames.map((z) => (
                <option key={z} value={z}>
                  {z} Zone
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Activity Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Activity Type</th>
                <th className="py-3 px-4">Collection Zone</th>
                <th className="py-3 px-4">Compound / Owner</th>
                <th className="py-3 px-4">Responsible Staff</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-slate-500">
                    {safeLogs.length === 0
                      ? 'No activity recorded yet. Payments recorded and compound updates made in the Ledger will appear here with timestamps and staff attribution.'
                      : 'No activity entries match your current filter criteria.'}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((entry) => {
                  const isPayment = entry.actionType === 'PAYMENT_RECORDED';
                  const isCreate = entry.actionType === 'PROPERTY_CREATED';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{formatLogTimestamp(entry.timestamp)}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {isPayment ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 border border-gray-300 text-gray-900 font-semibold text-[11px]">
                            <CreditCard className="w-3 h-3 text-[#374151]" />
                            Payment Recorded
                          </span>
                        ) : isCreate ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]">
                            <PlusCircle className="w-3 h-3 text-amber-700" />
                            Compound Added
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 font-semibold text-[11px]">
                            <Edit3 className="w-3 h-3 text-slate-600" />
                            Property Updated
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {entry.zone} Zone
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-[#374151]">
                          {entry.compoundId || '—'}
                        </span>
                        <span className="block text-[11px] text-slate-600 truncate max-w-[190px]" title={entry.ownerName}>
                          {entry.ownerName || 'Unspecified'}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-900 block">
                              {entry.staffName || 'Council Officer'}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 block">
                              {entry.staffId || '—'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap text-slate-900">
                        {entry.amount !== undefined && entry.amount > 0
                          ? formatGMD(entry.amount)
                          : <span className="text-slate-300 font-normal">—</span>}
                      </td>

                      <td className="py-3 px-4 text-slate-600 max-w-[260px]">
                        <span className="line-clamp-2">{entry.summary}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
