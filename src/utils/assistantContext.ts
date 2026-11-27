import { ActivityLogEntry, CompoundProperty, CouncilSettings, StaffAccount, ZoneLedger } from '../types';
import { normalizeCouncilSettings } from './valuation';

export interface ZoneSummaryContext {
  zone: string;
  totalProperties: number;
  totalBilledGMD: number;
  totalCollectedGMD: number;
  outstandingBalanceGMD: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  arrearsCount: number;
  collectionRatePercent: number;
}

export interface CompactCandidateRecord {
  zone: string;
  compoundId: string;
  particulars: string;
  careOf: string;
  tel: string;
  category: string;
  plusCode: string;
  arrearsDuration: string;
  arrearsAmount: number;
  currentYearRate: number;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  status: string;
  gtrNo: string;
}

function summarizeCategory(p: CompoundProperty): string {
  if (p.cr > 0) return `CR (${p.cr})`;
  if (p.vr > 0) return `VR (${p.vr})`;
  if (p.elPlot > 0) return `E/L (${p.elPlot})`;
  return 'Unclassified';
}

function scorePropertyRelevance(p: CompoundProperty, zoneName: string, queryTokens: string[], rawQuery: string): number {
  let score = 0;
  const idLower = (p.compoundId || '').toLowerCase();
  const ownerLower = (p.particulars || '').toLowerCase();
  const careOfLower = (p.careOf || '').toLowerCase();
  const telLower = (p.tel || '').toLowerCase();
  const plusLower = (p.plusCode || '').toLowerCase();
  const gtrLower = (p.gtrNo || '').toLowerCase();
  const statusLower = (p.status || '').toLowerCase();
  const zoneLower = zoneName.toLowerCase();

  if (rawQuery && idLower === rawQuery) score += 200;
  if (rawQuery && idLower && rawQuery.includes(idLower)) score += 160;
  if (rawQuery && ownerLower && rawQuery.includes(ownerLower)) score += 140;

  for (const tok of queryTokens) {
    if (tok.length < 2) continue;
    if (idLower.includes(tok)) score += 80;
    if (ownerLower.includes(tok)) score += 55;
    if (careOfLower.includes(tok)) score += 30;
    if (telLower.includes(tok)) score += 45;
    if (plusLower.includes(tok)) score += 35;
    if (gtrLower.includes(tok)) score += 45;
    if (zoneLower.includes(tok)) score += 20;
    if (tok === 'paid' && statusLower === 'paid') score += 25;
    if (tok === 'partial' && statusLower === 'partial') score += 25;
    if (tok === 'pending' && statusLower === 'pending') score += 25;
    if ((tok === 'arrears' || tok === 'owing' || tok === 'owe' || tok === 'debt' || tok === 'balance') && p.balance > 0) {
      score += 20;
    }
    if ((tok === 'commercial' || tok === 'cr') && p.cr > 0) score += 25;
    if ((tok === 'residential' || tok === 'vr') && p.vr > 0) score += 25;
    if ((tok === 'plot' || tok === 'estate' || tok === 'lease') && p.elPlot > 0) score += 25;
  }

  return score;
}

export function buildAssistantLedgerContext(params: {
  question: string;
  currentUser: StaffAccount;
  activeZone: string;
  zones: ZoneLedger;
  settings: CouncilSettings;
  activityLogs: ActivityLogEntry[];
}) {
  const { question, currentUser, activeZone, zones, settings, activityLogs } = params;
  const isManager = currentUser.role === 'manager';

  const allZoneNames = Object.keys(zones);
  const permittedZoneNames = isManager
    ? allZoneNames
    : allZoneNames.filter(
        (z) => z.trim().toLowerCase() === String(currentUser.assignedZone || '').trim().toLowerCase()
      );

  const effectiveZones =
    permittedZoneNames.length > 0
      ? permittedZoneNames
      : [currentUser.assignedZone || activeZone || allZoneNames[0] || 'Jabang'];

  const permittedZonesSummary: ZoneSummaryContext[] = [];
  const scoredCandidates: Array<{ score: number; balance: number; record: CompactCandidateRecord }> = [];

  const rawQuery = question.trim().toLowerCase();
  const queryTokens = rawQuery
    .replace(/[^a-z0-9+/\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const zName of effectiveZones) {
    const records = Array.isArray(zones[zName]) ? zones[zName] : [];
    let totalBilled = 0;
    let totalCollected = 0;
    let totalBalance = 0;
    let paidCount = 0;
    let partialCount = 0;
    let pendingCount = 0;
    let arrearsCount = 0;

    for (const r of records) {
      totalBilled += Number(r.totalAmount) || 0;
      totalCollected += Number(r.amountPaid) || 0;
      totalBalance += Number(r.balance) || 0;
      const st = String(r.status || 'Pending').trim().toLowerCase();
      if (st === 'paid') paidCount++;
      else if (st === 'partial') partialCount++;
      else pendingCount++;
      if ((Number(r.arrearsAmount) || 0) > 0) arrearsCount++;

      const score = scorePropertyRelevance(r, zName, queryTokens, rawQuery) + (zName === activeZone ? 5 : 0);
      scoredCandidates.push({
        score,
        balance: Number(r.balance) || 0,
        record: {
          zone: zName,
          compoundId: r.compoundId || `Row-${r.rowNumber || ''}`,
          particulars: r.particulars || 'Property Owner',
          careOf: r.careOf || '',
          tel: r.tel || '',
          category: summarizeCategory(r),
          plusCode: r.plusCode || '',
          arrearsDuration: r.arrearsDuration || '',
          arrearsAmount: Number(r.arrearsAmount) || 0,
          currentYearRate: Number(r.amount2026) || 0,
          totalAmount: Number(r.totalAmount) || 0,
          amountPaid: Number(r.amountPaid) || 0,
          balance: Number(r.balance) || 0,
          status: r.status || 'Pending',
          gtrNo: r.gtrNo || ''
        }
      });
    }

    permittedZonesSummary.push({
      zone: zName,
      totalProperties: records.length,
      totalBilledGMD: totalBilled,
      totalCollectedGMD: totalCollected,
      outstandingBalanceGMD: totalBalance,
      paidCount,
      partialCount,
      pendingCount,
      arrearsCount,
      collectionRatePercent: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0
    });
  }

  scoredCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.balance - a.balance;
  });

  const candidateRecords = scoredCandidates.slice(0, 40).map((item) => item.record);

  const permittedSet = new Set(effectiveZones.map((z) => z.toLowerCase()));
  const activityHighlights = (activityLogs || [])
    .filter((log) => permittedSet.has(String(log.zone || '').toLowerCase()))
    .slice(0, 12)
    .map((log) => ({
      timestamp: log.timestamp,
      actionType: log.actionType,
      zone: log.zone,
      compoundId: log.compoundId,
      ownerName: log.ownerName,
      amount: log.amount || 0,
      summary: log.summary
    }));

  const normSettings = normalizeCouncilSettings(settings);

  return {
    userRole: currentUser.role,
    userName: currentUser.name,
    staffId: currentUser.staffId,
    assignedZone: isManager ? 'ALL' : effectiveZones[0],
    activeZone,
    permittedZonesSummary,
    candidateRecords,
    activityHighlights,
    rateSettings: {
      minimumValuationGMD: normSettings.minimumValuation,
      vrRateFactor: normSettings.vrRateFactor,
      vrAnnualChargeGMD: normSettings.residentialRate,
      crRateFactor: normSettings.crRateFactor,
      crAnnualChargeGMD: normSettings.commercialRate,
      estatePlotFixedChargeGMD: normSettings.estatePlotRate,
      fiscalYear: normSettings.fiscalYear,
      demandNoteDueDate: normSettings.demandNoteDueDate
    }
  };
}
