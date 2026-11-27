import React, { useState } from 'react';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { X, Building2, Save, Calculator, AlertCircle } from 'lucide-react';

interface PropertyModalProps {
  zone: string;
  settings: CouncilSettings;
  existingProperty?: CompoundProperty | null;
  onSave: (property: CompoundProperty) => void;
  onClose: () => void;
  nextSuggestedId: string;
}

export const PropertyModal: React.FC<PropertyModalProps> = ({
  zone,
  settings,
  existingProperty,
  onSave,
  onClose,
  nextSuggestedId
}) => {
  const isEditing = !!existingProperty;

  const computeRate = (v: number, c: number, e: number) => {
    let total = 0;
    if (c > 0) total += c * settings.commercialRate;
    if (v > 0) total += v * settings.residentialRate;
    if (e > 0) total += e * settings.estatePlotRate;
    return total;
  };

  const [compoundId, setCompoundId] = useState(
    isEditing ? (existingProperty?.compoundId || '') : nextSuggestedId
  );
  const [particulars, setParticulars] = useState(existingProperty?.particulars || '');
  const [careOf, setCareOf] = useState(existingProperty?.careOf || '');
  const [tel, setTel] = useState(existingProperty?.tel || '');
  const [vr, setVr] = useState<number>(isEditing ? (existingProperty?.vr ?? 0) : 0);
  const [cr, setCr] = useState<number>(isEditing ? (existingProperty?.cr ?? 0) : 0);
  const [elPlot, setElPlot] = useState<number>(isEditing ? (existingProperty?.elPlot ?? 0) : 0);
  const [plusCode, setPlusCode] = useState(existingProperty?.plusCode || '');
  const [invoiceDate, setInvoiceDate] = useState(
    existingProperty?.invoiceDate ||
      new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' })
  );
  const [arrearsDuration, setArrearsDuration] = useState(
    isEditing ? (existingProperty?.arrearsDuration || '') : ''
  );
  const [arrearsAmount, setArrearsAmount] = useState<number>(
    isEditing ? (existingProperty?.arrearsAmount || 0) : 0
  );
  const [amount2026, setAmount2026] = useState<number>(
    existingProperty ? existingProperty.amount2026 : 0
  );
  const [amountPaid, setAmountPaid] = useState<number>(
    isEditing ? (existingProperty?.amountPaid || 0) : 0
  );
  const [statusOverride, setStatusOverride] = useState<string>('AUTO');
  const [formError, setFormError] = useState<string | null>(null);

  // Mutual exclusion: selecting 1-5 in one category locks the other two to '-' (0)
  const isVrLocked = (cr > 0 || elPlot > 0) && vr === 0;
  const isCrLocked = (vr > 0 || elPlot > 0) && cr === 0;
  const isElLocked = (vr > 0 || cr > 0) && elPlot === 0;

  const handleSelectSingleCategory = (category: 'vr' | 'cr' | 'el', value: number) => {
    const nextVr = category === 'vr' ? value : value > 0 ? 0 : vr;
    const nextCr = category === 'cr' ? value : value > 0 ? 0 : cr;
    const nextEl = category === 'el' ? value : value > 0 ? 0 : elPlot;

    setVr(nextVr);
    setCr(nextCr);
    setElPlot(nextEl);

    const calc = computeRate(nextVr, nextCr, nextEl);
    setAmount2026(calc);
    if (formError) setFormError(null);
  };

  const handleRecalculateRate = () => {
    const calc = computeRate(vr, cr, elPlot);
    setAmount2026(calc);
  };

  const totalAmount = (isEditing ? arrearsAmount : 0) + amount2026;
  const effectiveAmountPaid = isEditing ? amountPaid : 0;
  const balance = Math.max(0, totalAmount - effectiveAmountPaid);

  let autoStatus = 'Pending';
  if (effectiveAmountPaid >= totalAmount && totalAmount > 0) {
    autoStatus = 'Paid';
  } else if (effectiveAmountPaid > 0) {
    autoStatus = 'Partial';
  }
  const finalStatus = statusOverride === 'AUTO' ? autoStatus : statusOverride;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!particulars.trim() && !careOf.trim()) {
      setFormError('Property owner name (Particulars) or Care Of representative is required.');
      return;
    }
    if (vr <= 0 && cr <= 0 && elPlot <= 0) {
      setFormError('Please select 1–5 units for one property category (VR, CR, or E/L Plot).');
      return;
    }
    setFormError(null);

    const updated: CompoundProperty = {
      rowNumber: existingProperty?.rowNumber,
      compoundId: (isEditing ? (existingProperty?.compoundId || compoundId) : nextSuggestedId).trim(),
      particulars: particulars.trim(),
      careOf: careOf.trim(),
      tel: tel.trim(),
      vr,
      cr,
      elPlot,
      plusCode: plusCode.trim(),
      invoiceDate: invoiceDate.trim(),
      arrearsDuration: isEditing ? arrearsDuration.trim() : '',
      arrearsAmount: isEditing ? arrearsAmount : 0,
      amount2026,
      totalAmount,
      amountPaid: effectiveAmountPaid,
      // Preserve existing backend receipt/payment metadata not edited on this form
      paidDate: existingProperty?.paidDate || '',
      gtrNo: existingProperty?.gtrNo || '',
      receiptNo: existingProperty?.receiptNo || '',
      balance,
      status: finalStatus,
      notes: existingProperty?.notes || ''
    };

    onSave(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-200 text-[#374151] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {isEditing
                  ? `Update Compound Record (${compoundId || `Row ${existingProperty?.rowNumber}`})`
                  : 'Register New Compound'}
              </h3>
              <p className="text-xs text-slate-500">
                {zone} Zone Ledger &middot; Direct Frontend Update
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto custom-scrollbar">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {isEditing ? 'Compound ID (Locked)' : 'Compound ID (Auto-Assigned)'}
              </label>
              <input
                type="text"
                readOnly
                value={isEditing ? compoundId : nextSuggestedId}
                className="w-full p-2 border border-slate-300 rounded font-mono font-bold outline-none bg-slate-100 text-slate-700 cursor-not-allowed"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                {isEditing
                  ? 'Compound ID is locked and cannot be modified'
                  : `Automatically incremented from the last compound in ${zone} Zone`}
              </span>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Invoice Date</label>
              <input
                type="text"
                placeholder="DD/MM/YY"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Property Owner Name (Particulars) *
            </label>
            <input
              type="text"
              placeholder="e.g. Modou Lamin Jallow"
              value={particulars}
              onChange={(e) => {
                setParticulars(e.target.value);
                if (formError) setFormError(null);
              }}
              className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Care Of / Representative</label>
              <input
                type="text"
                placeholder="e.g. Fatou Sowe"
                value={careOf}
                onChange={(e) => {
                  setCareOf(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tel NO</label>
              <input
                type="text"
                placeholder="e.g. 7891234 / 3123456"
                value={tel}
                onChange={(e) => setTel(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>
          </div>

          {/* Assessment Classification Selection (1-5 and '-' with Mutual Exclusion) */}
          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] block">
                  Compound Category Selection (VR, CR, or E/L Plot)
                </span>
                <span className="text-[10px] text-slate-500">
                  Select 1–5 units in one category; unavailable categories automatically record &ldquo;-&rdquo; in the spreadsheet
                </span>
              </div>
              {isEditing && (
                <button
                  type="button"
                  onClick={handleRecalculateRate}
                  className="text-[11px] font-semibold text-[#374151] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Calculator className="w-3 h-3" />
                  <span>Recalculate {settings.fiscalYear} Rate</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-slate-600 text-[11px] mb-1 font-medium">
                  VR Residential (GMD {settings.residentialRate.toLocaleString()})
                </label>
                <select
                  value={isVrLocked ? 0 : vr}
                  disabled={isVrLocked}
                  onChange={(e) => handleSelectSingleCategory('vr', parseInt(e.target.value, 10) || 0)}
                  className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  <option value={0}>-</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} (GMD {(n * settings.residentialRate).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 text-[11px] mb-1 font-medium">
                  CR Commercial (GMD {settings.commercialRate.toLocaleString()})
                </label>
                <select
                  value={isCrLocked ? 0 : cr}
                  disabled={isCrLocked}
                  onChange={(e) => handleSelectSingleCategory('cr', parseInt(e.target.value, 10) || 0)}
                  className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  <option value={0}>-</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} (GMD {(n * settings.commercialRate).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 text-[11px] mb-1 font-medium">
                  E/L Plot (GMD {settings.estatePlotRate.toLocaleString()})
                </label>
                <select
                  value={isElLocked ? 0 : elPlot}
                  disabled={isElLocked}
                  onChange={(e) => handleSelectSingleCategory('el', parseInt(e.target.value, 10) || 0)}
                  className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-mono disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  <option value={0}>-</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} (GMD {(n * settings.estatePlotRate).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={isEditing ? '' : 'sm:col-span-2'}>
              <label className="block font-semibold text-slate-700 mb-1">Google Plus Code</label>
              <input
                type="text"
                placeholder="e.g. 973W+JH3"
                value={plusCode}
                onChange={(e) => setPlusCode(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>

            {isEditing && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Arrears Duration</label>
                <input
                  type="text"
                  placeholder="e.g. 2020-2026"
                  value={arrearsDuration}
                  onChange={(e) => setArrearsDuration(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>
            )}
          </div>

          {/* Financial Fields & Assessment Summary (Update Form Only) */}
          {isEditing && (
            <>
              <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 space-y-3">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">
                  Assessment &amp; Payment Breakdown (GMD)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Arrears Amount (GMD)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      placeholder="0"
                      value={arrearsAmount}
                      onChange={(e) => setArrearsAmount(parseFloat(e.target.value) || 0)}
                      className="w-full p-2 bg-white border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {settings.fiscalYear} Amount (GMD)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={amount2026}
                      onChange={(e) => setAmount2026(parseFloat(e.target.value) || 0)}
                      className="w-full p-2 bg-white border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Total Amount (GMD)
                    </label>
                    <input
                      type="number"
                      readOnly
                      value={totalAmount}
                      className="w-full p-2 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-slate-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Amount Paid (GMD)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(parseFloat(e.target.value) || 0)}
                      className="w-full p-2 bg-white border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-slate-600 text-[11px] mb-1">Status</label>
                    <select
                      value={statusOverride}
                      onChange={(e) => setStatusOverride(e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="AUTO">Auto ({autoStatus})</option>
                      <option value="Pending">Pending</option>
                      <option value="Partial">Partial</option>
                      <option value="Paid">Paid</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-gray-100 rounded-lg border border-gray-300 flex flex-wrap items-center justify-between gap-2 font-bold text-xs">
                <div className="flex items-center gap-4">
                  <div>
                    <span className="text-gray-600 font-medium">Total Amount (GMD): </span>
                    <span className="font-mono text-[#374151] tabular-nums">{formatGMD(totalAmount)}</span>
                  </div>
                  <div>
                    <span className="text-gray-600 font-medium">Balance: </span>
                    <span className="font-mono text-amber-900 tabular-nums">{formatGMD(balance)}</span>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-700">Status: {finalStatus}</span>
              </div>
            </>
          )}

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isEditing ? 'Update Record' : 'Register Compound'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
