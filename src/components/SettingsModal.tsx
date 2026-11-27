import React, { useState } from 'react';
import { CouncilSettings } from '../types';
import { formatGMD } from '../utils/numberToWords';
import { X, Sliders, Save, Check } from 'lucide-react';

interface SettingsModalProps {
  settings: CouncilSettings;
  onSaveSettings: (settings: CouncilSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onSaveSettings,
  onClose
}) => {
  const [formData, setFormData] = useState<CouncilSettings>({ ...settings });
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden my-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gray-200 text-[#374151] flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Council Rates &amp; System Settings</h3>
              <p className="text-xs text-slate-500">Brikama Area Council Ledger Configuration</p>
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
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          
          <div className="space-y-3">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block">
              Official Property Rate Tariffs (Annual GMD)
            </span>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Residential Rate (VR)</label>
                <div className="relative">
                  <input
                    type="number"
                    min="100"
                    step="100"
                    required
                    value={formData.residentialRate}
                    onChange={(e) => setFormData({ ...formData, residentialRate: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 border border-slate-300 rounded font-mono font-bold focus:ring-2 focus:ring-[#374151] outline-none"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Default D2,000</span>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Commercial Rate (CR)</label>
                <div className="relative">
                  <input
                    type="number"
                    min="100"
                    step="100"
                    required
                    value={formData.commercialRate}
                    onChange={(e) => setFormData({ ...formData, commercialRate: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 border border-slate-300 rounded font-mono font-bold focus:ring-2 focus:ring-[#374151] outline-none"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Default D5,000</span>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Estate/Lease (E/L)</label>
                <div className="relative">
                  <input
                    type="number"
                    min="50"
                    step="50"
                    required
                    value={formData.estatePlotRate}
                    onChange={(e) => setFormData({ ...formData, estatePlotRate: parseFloat(e.target.value) || 0 })}
                    className="w-full p-2 border border-slate-300 rounded font-mono font-bold focus:ring-2 focus:ring-[#374151] outline-none"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Default D400</span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-3">
            <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block">
              Fiscal Administration &amp; Notices
            </span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Fiscal Assessment Year</label>
                <input
                  type="text"
                  required
                  value={formData.fiscalYear}
                  onChange={(e) => setFormData({ ...formData, fiscalYear: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Demand Note Due Date</label>
                <input
                  type="text"
                  required
                  value={formData.demandNoteDueDate}
                  onChange={(e) => setFormData({ ...formData, demandNoteDueDate: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Next GTR Receipt Counter</label>
                <input
                  type="number"
                  required
                  value={formData.currentGtrCounter}
                  onChange={(e) => setFormData({ ...formData, currentGtrCounter: parseInt(e.target.value) || 53265 })}
                  className="w-full p-2 border border-slate-300 rounded font-mono focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Council Contact Phone</label>
                <input
                  type="text"
                  value={formData.councilPhone}
                  onChange={(e) => setFormData({ ...formData, councilPhone: e.target.value })}
                  className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-[#374151] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {savedSuccess ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              <span>{savedSuccess ? 'Saved!' : 'Save Settings'}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
