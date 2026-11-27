import React from 'react';
import { CompoundProperty } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { TrendingUp, Banknote, AlertCircle, CheckCircle, Home, Building } from 'lucide-react';

interface StatsCardsProps {
  properties: CompoundProperty[];
  zone: string;
}

export const StatsCards: React.FC<StatsCardsProps> = ({ properties, zone }) => {
  const safeProperties = Array.isArray(properties) ? properties : [];
  const totalCount = safeProperties.length;
  
  let totalBilled = 0;
  let totalCollected = 0;
  let totalBalance = 0;
  let paidCount = 0;
  let partialCount = 0;
  let pendingCount = 0;
  let commercialCount = 0;
  let residentialCount = 0;
  let estateCount = 0;

  safeProperties.forEach((p) => {
    if (!p || typeof p !== 'object') return;
    totalBilled += Number(p.totalAmount) || 0;
    totalCollected += Number(p.amountPaid) || 0;
    totalBalance += Number(p.balance) || 0;
    
    const s = String(p.status ?? 'Pending').trim().toLowerCase();
    if (s === 'paid') paidCount++;
    else if (s === 'partial') partialCount++;
    else pendingCount++;

    if ((Number(p.cr) || 0) > 0) commercialCount++;
    else if ((Number(p.elPlot) || 0) > 0) estateCount++;
    else residentialCount++;
  });

  const complianceRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
      
      {/* 1. Total Billed */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Rates Billed
            </span>
            <div className="p-1 rounded-md bg-slate-100 text-slate-600">
              <Banknote className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1.5 font-mono tracking-tight tabular-nums">
            {formatGMD(totalBilled)}
          </div>
        </div>
        <div className="text-[11px] text-slate-500 mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
          <span>{totalCount} Properties in {zone}</span>
          <span className="font-mono text-slate-700">{commercialCount} Comm &middot; {residentialCount} Res</span>
        </div>
      </div>

      {/* 2. Total Collected */}
      <div className="bg-white p-4 rounded-xl border border-gray-300 shadow-xs bg-gray-100/60 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
              Revenue Collected
            </span>
            <div className="p-1 rounded-md bg-gray-200 text-gray-800">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-gray-900 mt-1.5 font-mono tracking-tight tabular-nums">
            {formatGMD(totalCollected)}
          </div>
        </div>
        <div className="text-[11px] text-gray-700 mt-2 flex items-center justify-between border-t border-gray-200 pt-2">
          <span className="font-semibold">{complianceRate}% Collection Rate</span>
          <span className="font-mono">{paidCount} Paid in Full</span>
        </div>
      </div>

      {/* 3. Outstanding Balance */}
      <div className="bg-white p-4 rounded-xl border border-amber-200/90 shadow-xs bg-amber-50/20 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">
              Outstanding Balance
            </span>
            <div className="p-1 rounded-md bg-amber-100 text-amber-800">
              <AlertCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-900 mt-1.5 font-mono tracking-tight tabular-nums">
            {formatGMD(totalBalance)}
          </div>
        </div>
        <div className="text-[11px] text-amber-800 mt-2 flex items-center justify-between border-t border-amber-100 pt-2">
          <span>Arrears + Unpaid 2026</span>
          <span className="font-mono">{pendingCount + partialCount} Unsettled</span>
        </div>
      </div>

      {/* 4. Payment Settlement Compliance */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Settlement Progress
            </span>
            <div className="p-1 rounded-md bg-slate-100 text-slate-600">
              <CheckCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tracking-tight tabular-nums">
              {paidCount}
            </span>
            <span className="text-xs text-slate-500">/ {totalCount} Properties Settled</span>
          </div>
        </div>
        <div className="mt-2 border-t border-slate-100 pt-2">
          <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
            <div 
              className="bg-[#374151] h-1.5 rounded-full transition-all duration-500" 
              style={{ width: `${complianceRate}%` }} 
            />
          </div>
        </div>
      </div>

    </div>
  );
};
