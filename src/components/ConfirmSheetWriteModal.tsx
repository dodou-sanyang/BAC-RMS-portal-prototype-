import React from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, X } from 'lucide-react';

export interface SheetWriteChangeItem {
  label: string;
  value: string;
}

export interface PendingSheetWrite {
  title: string;
  description: string;
  spreadsheetTitle?: string;
  tabName?: string;
  changes: SheetWriteChangeItem[];
  confirmButtonLabel?: string;
  onConfirm: () => Promise<void>;
}

interface ConfirmSheetWriteModalProps {
  pendingWrite: PendingSheetWrite | null;
  isExecuting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmSheetWriteModal: React.FC<ConfirmSheetWriteModalProps> = ({
  pendingWrite,
  isExecuting,
  onConfirm,
  onCancel
}) => {
  if (!pendingWrite) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 bg-[#374151] text-white flex items-center justify-between border-b-2 border-[#d4af37]">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#d4af37]" />
            <h3 className="font-bold text-sm">{pendingWrite.title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            className="text-gray-300 hover:text-white p-1 rounded-lg hover:bg-gray-600/50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{pendingWrite.description}</p>
          </div>

          {(pendingWrite.spreadsheetTitle || pendingWrite.tabName) && (
            <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              {pendingWrite.spreadsheetTitle && (
                <div>
                  <span className="text-[11px] text-slate-500 block">Target Spreadsheet</span>
                  <span className="font-bold text-slate-900">{pendingWrite.spreadsheetTitle}</span>
                </div>
              )}
              {pendingWrite.tabName && (
                <div>
                  <span className="text-[11px] text-slate-500 block">Sheet Tab</span>
                  <span className="font-bold text-slate-900">{pendingWrite.tabName}</span>
                </div>
              )}
            </div>
          )}

          {pendingWrite.changes.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="bg-slate-100 px-3 py-2 font-bold text-slate-700 border-b border-slate-200">
                Summary of Changes to Write
              </div>
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {pendingWrite.changes.map((item, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3">
                    <span className="text-slate-600 font-medium">{item.label}</span>
                    <span className="font-mono font-semibold text-slate-900 text-right">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isExecuting}
            className="px-4 py-2 text-xs font-bold text-white bg-[#374151] hover:bg-[#4b5563] rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4 text-[#d4af37]" />
            <span>
              {isExecuting
                ? 'Writing to Google Sheet...'
                : pendingWrite.confirmButtonLabel || 'Confirm & Update Google Sheet'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
