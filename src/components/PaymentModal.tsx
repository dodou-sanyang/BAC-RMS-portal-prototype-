import React, { useState } from 'react';
import { CompoundProperty, CouncilSettings } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { X, CreditCard, Banknote, ShieldAlert, Check } from 'lucide-react';

interface PaymentModalProps {
  property: CompoundProperty | null;
  zone: string;
  settings: CouncilSettings;
  defaultCollectorName?: string;
  onRecordPayment: (paymentData: {
    compoundId: string;
    rowNumber?: number;
    amountPaidNow: number;
    paymentMethod: string;
    collectorName: string;
    notes?: string;
  }) => void;
  onClose: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  property,
  zone,
  settings,
  defaultCollectorName,
  onRecordPayment,
  onClose
}) => {
  if (!property) return null;

  const defaultPayAmount = property.balance > 0 ? property.balance : property.totalAmount;
  const [amountPaidNow, setAmountPaidNow] = useState<number>(defaultPayAmount || 2000);
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash (Collector Desk)');
  const [collectorName, setCollectorName] = useState<string>(defaultCollectorName || 'BAC Revenue Officer');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amountPaidNow <= 0) {
      setValidationError('Payment amount must be greater than zero.');
      return;
    }
    setValidationError(null);

    setIsSubmitting(true);
    onRecordPayment({
      compoundId: property.compoundId,
      rowNumber: property.rowNumber,
      amountPaidNow,
      paymentMethod,
      collectorName,
      notes
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden my-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-200 text-[#374151] flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Record Rates Payment</h3>
              <p className="text-xs text-slate-500 font-mono">
                {property.compoundId || `Row ${property.rowNumber || 'New'}`} &middot; {zone} Zone
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {validationError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
          {/* Taxpayer Snapshot Card */}
          <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Property Owner:</span>
              <span className="font-bold text-slate-900">{property.particulars || 'Occupier'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Billed:</span>
              <span className="font-mono text-slate-800">{formatGMD(property.totalAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Already Paid:</span>
              <span className="font-mono text-gray-800 font-semibold">{formatGMD(property.amountPaid)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold">
              <span className="text-slate-800">Remaining Balance:</span>
              <span className="font-mono text-amber-900">{formatGMD(property.balance)}</span>
            </div>
          </div>

          {/* Amount Paid Now Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Payment Amount to Collect (GMD) *
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500 text-xs font-bold font-mono">
                GMD
              </span>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={amountPaidNow}
                onChange={(e) => setAmountPaidNow(parseFloat(e.target.value) || 0)}
                className="w-full pl-12 pr-4 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>

            {/* Quick Amount Preset Chips */}
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => setAmountPaidNow(property.balance)}
                className="text-[11px] font-medium px-2.5 py-1 rounded bg-gray-100 text-gray-800 border border-gray-300 hover:bg-gray-200 transition-colors"
              >
                Full Balance ({formatGMD(property.balance)})
              </button>
              <button
                type="button"
                onClick={() => setAmountPaidNow(2000)}
                className="text-[11px] font-medium px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"
              >
                GMD 2,000 (Residential)
              </button>
              <button
                type="button"
                onClick={() => setAmountPaidNow(5000)}
                className="text-[11px] font-medium px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"
              >
                GMD 5,000 (Commercial)
              </button>
            </div>
          </div>

          {/* Payment Method & Revenue Collector */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Payment Channel
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-[#374151] outline-none"
              >
                <option value="Cash (Collector Desk)">Cash (Revenue Desk)</option>
                <option value="Trust Bank Gambia Ltd">Trust Bank Deposit</option>
                <option value="EcoBank Gambia Ltd">EcoBank Gambia</option>
                <option value="QMoney Mobile">QMoney Mobile</option>
                <option value="Africell Money">Africell Money</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Revenue Collector Name
              </label>
              <input
                type="text"
                value={collectorName}
                onChange={(e) => setCollectorName(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#374151] outline-none"
              />
            </div>
          </div>

          {/* Receipt Notes / Reference */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bank Teller / Transaction Reference (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Deposit Slip #77291 / Cheque #0031"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-[#374151] outline-none"
            />
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSubmitting ? 'Recording...' : 'Confirm & Generate GTR'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
