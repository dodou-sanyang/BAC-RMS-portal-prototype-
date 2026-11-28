import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD } from './numberToWords';

export const DEFAULT_MINIMUM_VALUATION = 500000;
export const DEFAULT_VR_RATE_FACTOR = 0.004;
export const DEFAULT_CR_RATE_FACTOR = 0.01;
export const DEFAULT_EL_PLOT_RATE = 400;
export const DEFAULT_COUNCIL_PO_BOX = 'P.O. BOX 5368';
export const DEFAULT_COUNCIL_PHONE = '4484736 / 833112017 / 87736964';
export const DEFAULT_COUNCIL_EMAIL = 'info@bac.gm / brikamaareacouncil@gmail.com';
export const DEFAULT_COUNCIL_ADDRESS = 'Brikamatown, Kombo Central, The Gambia';
export const DEFAULT_PAYMENT_PORTAL_URL = 'https://pay.bac.gm';

export function normalizeCouncilSettings(raw?: Partial<CouncilSettings> | null): CouncilSettings {
  const s = (raw || {}) as Partial<CouncilSettings>;
  const minimumValuation =
    typeof s.minimumValuation === 'number' && Number.isFinite(s.minimumValuation) && s.minimumValuation > 0
      ? s.minimumValuation
      : DEFAULT_MINIMUM_VALUATION;
  const vrRateFactor =
    typeof s.vrRateFactor === 'number' && Number.isFinite(s.vrRateFactor) && s.vrRateFactor > 0
      ? s.vrRateFactor
      : DEFAULT_VR_RATE_FACTOR;
  const crRateFactor =
    typeof s.crRateFactor === 'number' && Number.isFinite(s.crRateFactor) && s.crRateFactor > 0
      ? s.crRateFactor
      : DEFAULT_CR_RATE_FACTOR;

  const residentialRate =
    typeof s.residentialRate === 'number' && Number.isFinite(s.residentialRate) && s.residentialRate > 0
      ? s.residentialRate
      : Math.round(minimumValuation * vrRateFactor);
  const commercialRate =
    typeof s.commercialRate === 'number' && Number.isFinite(s.commercialRate) && s.commercialRate > 0
      ? s.commercialRate
      : Math.round(minimumValuation * crRateFactor);
  const estatePlotRate =
    typeof s.estatePlotRate === 'number' && Number.isFinite(s.estatePlotRate) && s.estatePlotRate > 0
      ? s.estatePlotRate
      : DEFAULT_EL_PLOT_RATE;

  const rawPhone = String(s.councilPhone || '').trim();
  const councilPhone =
    !rawPhone || rawPhone === '+220 448 4801 / +220 448 4802'
      ? DEFAULT_COUNCIL_PHONE
      : rawPhone;

  const rawEmail = String(s.councilEmail || '').trim();
  const councilEmail =
    !rawEmail || rawEmail === 'rates-revenue@bac.gov.gm' || rawEmail === 'revenue@bac.gov.gm'
      ? DEFAULT_COUNCIL_EMAIL
      : rawEmail;

  const rawAddress = String(s.councilAddress || '').trim();
  const councilAddress =
    !rawAddress || rawAddress === 'Council Headquarters, Brikama Town, West Coast Region, The Gambia'
      ? DEFAULT_COUNCIL_ADDRESS
      : rawAddress;

  return {
    minimumValuation,
    vrRateFactor,
    crRateFactor,
    residentialRate,
    commercialRate,
    estatePlotRate,
    fiscalYear: String(s.fiscalYear || '2026'),
    councilName: String(s.councilName || 'Brikama Area Council'),
    councilDivision: String(s.councilDivision || 'West Coast Region, Republic of The Gambia'),
    councilAddress,
    councilPoBox: String(s.councilPoBox || DEFAULT_COUNCIL_PO_BOX),
    councilPhone,
    councilEmail,
    gtrSequencePrefix: String(s.gtrSequencePrefix || '0000'),
    currentGtrCounter: Number.isFinite(Number(s.currentGtrCounter)) ? Number(s.currentGtrCounter) : 53265,
    demandNoteDueDate: String(s.demandNoteDueDate || '30th June 2026'),
    paymentPortalUrl: String(s.paymentPortalUrl || DEFAULT_PAYMENT_PORTAL_URL).trim() || DEFAULT_PAYMENT_PORTAL_URL,
    bankAccounts: Array.isArray(s.bankAccounts) ? s.bankAccounts : [],
    mobileMoney: Array.isArray(s.mobileMoney) ? s.mobileMoney : []
  };
}

export function buildInvoicePaymentUrl(params: {
  baseUrl?: string;
  invoiceRef: string;
  compoundId: string;
  zone: string;
  amount: number;
  fiscalYear?: string;
}): { fullUrl: string; shortUrl: string } {
  const cleanBase = (params.baseUrl || DEFAULT_PAYMENT_PORTAL_URL).trim().replace(/\/+$/, '') || DEFAULT_PAYMENT_PORTAL_URL;
  const safeId = encodeURIComponent(params.compoundId || 'UNASSIGNED');
  const shortUrl = `${cleanBase}/${safeId}`;
  const query = `ref=${encodeURIComponent(params.invoiceRef)}&zone=${encodeURIComponent(params.zone)}&amount=${Math.round(Number(params.amount) || 0)}&year=${encodeURIComponent(params.fiscalYear || '2026')}`;
  return {
    fullUrl: `${shortUrl}?${query}`,
    shortUrl
  };
}

export interface PropertyStatutoryValuation {
  categoryCode: 'VR' | 'CR' | 'EL' | 'UNCLASSIFIED';
  categoryName: string;
  units: number;
  hasMinimumValuation: boolean;
  minimumValuationDisplay: string;
  rateChargedDisplay: string;
  formulaDisplay: string;
  annualCharge: number;
  annualChargeDisplay: string;
}

export function getPropertyStatutoryValuation(
  property: CompoundProperty,
  settings: CouncilSettings
): PropertyStatutoryValuation {
  const norm = normalizeCouncilSettings(settings);
  const minVal = norm.minimumValuation || DEFAULT_MINIMUM_VALUATION;
  const vrFactor = norm.vrRateFactor || DEFAULT_VR_RATE_FACTOR;
  const crFactor = norm.crRateFactor || DEFAULT_CR_RATE_FACTOR;

  const vrUnits = Number(property.vr) || 0;
  const crUnits = Number(property.cr) || 0;
  const elUnits = Number(property.elPlot) || 0;

  if (crUnits > 0) {
    const unitCharge = Math.round(minVal * crFactor);
    const totalCharge = unitCharge * crUnits;
    const factorStr = crFactor.toFixed(3);
    const formula =
      crUnits > 1
        ? `${formatGMD(minVal)} × ${factorStr} × ${crUnits} = ${formatGMD(totalCharge)}`
        : `${formatGMD(minVal)} × ${factorStr} = ${formatGMD(totalCharge)}`;
    return {
      categoryCode: 'CR',
      categoryName: `Commercial (CR) · ${crUnits} ${crUnits === 1 ? 'Unit' : 'Units'}`,
      units: crUnits,
      hasMinimumValuation: true,
      minimumValuationDisplay: formatGMD(minVal),
      rateChargedDisplay: factorStr,
      formulaDisplay: formula,
      annualCharge: totalCharge,
      annualChargeDisplay: formatGMD(totalCharge)
    };
  }

  if (vrUnits > 0) {
    const unitCharge = Math.round(minVal * vrFactor);
    const totalCharge = unitCharge * vrUnits;
    const factorStr = vrFactor.toFixed(3);
    const formula =
      vrUnits > 1
        ? `${formatGMD(minVal)} × ${factorStr} × ${vrUnits} = ${formatGMD(totalCharge)}`
        : `${formatGMD(minVal)} × ${factorStr} = ${formatGMD(totalCharge)}`;
    return {
      categoryCode: 'VR',
      categoryName: `Residential (VR) · ${vrUnits} ${vrUnits === 1 ? 'Unit' : 'Units'}`,
      units: vrUnits,
      hasMinimumValuation: true,
      minimumValuationDisplay: formatGMD(minVal),
      rateChargedDisplay: factorStr,
      formulaDisplay: formula,
      annualCharge: totalCharge,
      annualChargeDisplay: formatGMD(totalCharge)
    };
  }

  if (elUnits > 0) {
    const unitCharge = norm.estatePlotRate || DEFAULT_EL_PLOT_RATE;
    const totalCharge = unitCharge * elUnits;
    const formula =
      elUnits > 1
        ? `${formatGMD(unitCharge)} × ${elUnits} plots = ${formatGMD(totalCharge)}`
        : `${formatGMD(totalCharge)} (Fixed Plot Tariff)`;
    return {
      categoryCode: 'EL',
      categoryName: `Estate / Leasehold Plot (E/L) · ${elUnits} ${elUnits === 1 ? 'Plot' : 'Plots'}`,
      units: elUnits,
      hasMinimumValuation: false,
      minimumValuationDisplay: 'Not Applicable (Fixed Plot Tariff)',
      rateChargedDisplay: 'Flat Fee (No Percentage)',
      formulaDisplay: formula,
      annualCharge: totalCharge,
      annualChargeDisplay: formatGMD(totalCharge)
    };
  }

  const fallbackAmt = Number(property.amount2026) || 0;
  return {
    categoryCode: 'UNCLASSIFIED',
    categoryName: 'Standard Property Assessment',
    units: 1,
    hasMinimumValuation: false,
    minimumValuationDisplay: 'Not Specified',
    rateChargedDisplay: 'Standard Tariff',
    formulaDisplay: formatGMD(fallbackAmt),
    annualCharge: fallbackAmt,
    annualChargeDisplay: formatGMD(fallbackAmt)
  };
}

export const DEFAULT_VERIFICATION_PORTAL_URL = 'https://verify.bac.gm';

export function computeReceiptVerificationToken(params: {
  gtrNumber: string;
  compoundId: string;
  zone: string;
  amountPaid: number;
  paidDate: string;
}): string {
  const seed = `${params.gtrNumber}|${params.compoundId}|${params.zone}|${Math.round(Number(params.amountPaid) || 0)}|${params.paidDate}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `BAC-${hex}`;
}

export function buildReceiptVerificationUrl(params: {
  baseUrl?: string;
  gtrNumber: string;
  compoundId: string;
  zone: string;
  amountPaid: number;
  paidDate: string;
}): { fullUrl: string; shortUrl: string; displayShort: string; token: string } {
  const cleanBase =
    (params.baseUrl || DEFAULT_VERIFICATION_PORTAL_URL).trim().replace(/\/+$/, '') ||
    DEFAULT_VERIFICATION_PORTAL_URL;
  const safeGtr = encodeURIComponent(params.gtrNumber || '000053265');
  const token = computeReceiptVerificationToken(params);
  const shortUrl = `${cleanBase}/receipt/${safeGtr}`;
  const displayShort = shortUrl.replace(/^https?:\/\//i, '');
  const query =
    `compound=${encodeURIComponent(params.compoundId || 'UNASSIGNED')}` +
    `&zone=${encodeURIComponent(params.zone || '')}` +
    `&amount=${Math.round(Number(params.amountPaid) || 0)}` +
    `&date=${encodeURIComponent(params.paidDate || '')}` +
    `&token=${encodeURIComponent(token)}`;
  return {
    fullUrl: `${shortUrl}?${query}`,
    shortUrl,
    displayShort,
    token
  };
}

