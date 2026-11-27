import React, { useState } from 'react';
import { gasFiles } from '../data/gasFiles';
import { fetchAllZonesFromSheet } from '../services/sheetsBridge';
import { CouncilSettings, ZoneLedger } from '../types';
import { X, Copy, Check, Download, FileCode, ExternalLink, BookOpen, CheckCircle2 } from 'lucide-react';

interface GasCodeModalProps {
  onClose: () => void;
  deployedUrl: string;
  onUpdateDeployedUrl: (url: string) => void;
  onSheetSynced?: (payload: { spreadsheetName: string; zones: ZoneLedger; settings?: Partial<CouncilSettings> }) => void;
}

export const GasCodeModal: React.FC<GasCodeModalProps> = ({
  onClose,
  deployedUrl,
  onUpdateDeployedUrl,
  onSheetSynced
}) => {
  const fileKeys = Object.keys(gasFiles);
  const [activeFile, setActiveFile] = useState<string>('Code.gs');
  const [copied, setCopied] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string>('');
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState<string>('');
  const [inputUrl, setInputUrl] = useState<string>(deployedUrl);

  const currentContent = gasFiles[activeFile] || '';
  const currentLineCount = currentContent ? currentContent.split('\n').length : 0;

  const fallbackCopyText = (text: string): boolean => {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    setCopyError('');
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentContent);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      ok = fallbackCopyText(currentContent);
    }
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
      setCopyError('Browser blocked clipboard copy. Use "Download ' + activeFile + '" instead.');
      setTimeout(() => setCopyError(''), 5000);
    }
  };

  const handleDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadAll = () => {
    fileKeys.forEach(fn => {
      handleDownload(fn, gasFiles[fn]);
    });
  };

  const testConnection = async () => {
    if (!inputUrl.trim()) {
      setTestStatus('error');
      setTestMessage('Please enter your Google Apps Script Web App URL first.');
      return;
    }

    setTestStatus('testing');
    setTestMessage('Connecting to Google Apps Script & reading spreadsheet tabs...');
    onUpdateDeployedUrl(inputUrl.trim());

    const result = await fetchAllZonesFromSheet(inputUrl.trim());
    if (result.ok && result.data && result.data.zones) {
      const tabNames = Object.keys(result.data.zones);
      setTestStatus('success');
      setTestMessage(
        `Connected to "${result.data.spreadsheetName}" (${tabNames.length} collection zone tab(s): ${tabNames.join(', ')}). Live read & write enabled!`
      );
      if (onSheetSynced) {
        onSheetSynced(result.data);
      }
    } else {
      setTestStatus('error');
      setTestMessage(result.error || 'Could not reach spreadsheet endpoint.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gray-700 text-gray-200 border border-gray-600 flex items-center justify-center">
              <FileCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm sm:text-base text-white flex items-center gap-2">
                Google Apps Script &amp; RBAC Deployment Suite
                <span className="text-[10px] bg-gray-700 text-gray-200 font-mono font-bold px-2 py-0.5 rounded border border-gray-600">
                  Ready to Deploy
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Complete Code.gs, HTML templates, Manager/Collector RBAC &amp; Google Sheet sync for Brikama Area Council
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadAll}
              className="px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download All Files</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800 transition-colors"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live URL Connector Banner */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <span className="font-semibold text-slate-700 shrink-0">Deployed Web App URL:</span>
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono focus:ring-1 focus:ring-[#374151] outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={testConnection}
              disabled={testStatus === 'testing'}
              className="px-3 py-1.5 bg-[#374151] hover:bg-[#4b5563] text-white rounded font-medium text-xs flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
            >
              {testStatus === 'testing' ? 'Testing...' : 'Save & Test'}
            </button>
            {deployedUrl && (
              <a
                href={deployedUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-medium text-xs flex items-center gap-1 transition-colors"
              >
                <span>Open Live</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {testMessage && (
          <div className={`px-6 py-1.5 text-[11px] border-b ${testStatus === 'success' ? 'bg-gray-100 text-gray-800 border-gray-300' : 'bg-red-50 text-red-800 border-red-200'}`}>
            {testMessage}
          </div>
        )}

        {/* Tab navigation for files */}
        <div className="flex items-center justify-between px-6 pt-3 bg-slate-100 border-b border-slate-200 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1">
            {fileKeys.map((fn) => {
              const isActive = activeFile === fn;
              return (
                <button
                  key={fn}
                  onClick={() => { setActiveFile(fn); setCopied(false); setCopyError(''); }}
                  className={`px-3.5 py-2 text-xs font-mono font-medium rounded-t-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white font-bold'
                      : 'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5 opacity-70" />
                  <span>{fn}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pb-1.5">
            <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
              {currentLineCount.toLocaleString()} lines
            </span>
            <button
              onClick={() => handleDownload(activeFile, currentContent)}
              className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Download {activeFile}</span>
            </button>
            <button
              onClick={handleCopy}
              className={`px-3 py-1 text-xs rounded transition-colors flex items-center gap-1 font-medium cursor-pointer ${
                copied
                  ? 'bg-[#374151] text-white font-bold'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>
        </div>

        {copyError && (
          <div className="px-6 py-1.5 text-[11px] bg-red-50 text-red-800 border-b border-red-200">
            {copyError}
          </div>
        )}

        {/* Code Content Viewport */}
        <div className="flex-1 overflow-auto bg-slate-950 p-4 font-mono text-xs text-slate-200 selection:bg-gray-600 selection:text-white">
          <pre className="whitespace-pre overflow-x-auto leading-relaxed">
            <code>{currentContent}</code>
          </pre>
        </div>

        {/* Deployment Checklist Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-slate-900">Setup Checklist:</span>
            <span className="flex items-center gap-1 text-slate-700">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#374151]" />
              1. Open Apps Script
            </span>
            <span className="flex items-center gap-1 text-slate-700">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#374151]" />
              2. Paste Code.gs, Index, Styles &amp; JavaScript
            </span>
            <span className="flex items-center gap-1 text-slate-700">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#374151]" />
              3. Run authorizeAllServices &amp; Deploy New Version
            </span>
          </div>

          <button
            onClick={() => setActiveFile('README.md')}
            className="text-xs text-[#374151] font-bold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>View Full Deployment Guide</span>
          </button>
        </div>

      </div>
    </div>
  );
};
