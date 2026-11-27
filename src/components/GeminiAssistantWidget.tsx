import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityLogEntry,
  AssistantChatResponse,
  AssistantQuickAction,
  AssistantReferencedRecord,
  CouncilSettings,
  StaffAccount,
  ZoneLedger
} from '../types';
import { buildAssistantLedgerContext } from '../utils/assistantContext';
import {
  Bot,
  X,
  Send,
  FileText,
  Eye,
  Loader2,
  AlertTriangle,
  RotateCcw,
  CreditCard,
  Edit3,
  Copy,
  Check,
  Sparkles,
  ArrowUpRight
} from 'lucide-react';

interface GeminiAssistantWidgetProps {
  currentUser: StaffAccount;
  activeZone: string;
  zones: ZoneLedger;
  settings: CouncilSettings;
  activityLogs: ActivityLogEntry[];
  onOpenInvoice: (zone: string, compoundId: string) => void;
  onOpenDetail: (zone: string, compoundId: string) => void;
  onExecuteAction: (action: AssistantQuickAction) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  draftMessage?: string;
  referencedRecords?: AssistantReferencedRecord[];
  suggestedActions?: AssistantQuickAction[];
  followUpSuggestions?: string[];
  isError?: boolean;
}

export const GeminiAssistantWidget: React.FC<GeminiAssistantWidgetProps> = ({
  currentUser,
  activeZone,
  zones,
  settings,
  activityLogs,
  onOpenInvoice,
  onOpenDetail,
  onExecuteAction
}) => {
  const isManager = currentUser.role === 'manager';
  const scopeLabel = isManager
    ? 'Manager · All Council Zones'
    : `Collector · ${activeZone} Zone`;

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  const handleCopyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const starterPrompts = isManager
    ? [
        `Filter pending accounts in ${activeZone} Zone`,
        'Draft an SMS payment reminder for the top unpaid compound',
        'Calculate annual rates for 2 VR and 1 CR properties',
        'Summarize collection totals & arrears across zones'
      ]
    : [
        `Filter pending accounts in ${activeZone} Zone`,
        `Draft an SMS reminder for top unpaid compound in ${activeZone}`,
        'Calculate annual rates for 2 VR and 1 CR properties',
        'How do I record a payment and issue a GTR receipt?'
      ];

  const quickToolbarActions: AssistantQuickAction[] = [
    { type: 'filter_ledger', label: 'Pending Bills', zone: activeZone, statusFilter: 'PENDING' },
    { type: 'open_add_property', label: '+ Register Compound', zone: activeZone },
    { type: 'navigate_tab', label: 'Analytics', tab: 'analytics' }
  ];

  const handleSend = async (promptText?: string) => {
    const question = (promptText ?? input).trim();
    if (!question || isLoading) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: question
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!promptText) setInput('');
    setIsLoading(true);

    try {
      const context = buildAssistantLedgerContext({
        question,
        currentUser,
        activeZone,
        zones,
        settings,
        activityLogs
      });

      const historyPayload = nextMessages
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history: historyPayload,
          context
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Assistant request failed (${res.status}).`);
      }

      const typed = data as AssistantChatResponse;
      const assistantMsg: ChatMessage = {
        id: `ast-${Date.now()}`,
        role: 'assistant',
        text: typed.answer || 'No answer returned.',
        draftMessage: typed.draftMessage || '',
        referencedRecords: Array.isArray(typed.referencedRecords) ? typed.referencedRecords : [],
        suggestedActions: Array.isArray(typed.suggestedActions) ? typed.suggestedActions : [],
        followUpSuggestions: Array.isArray(typed.followUpSuggestions) ? typed.followUpSuggestions : []
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        text: err?.message || 'Unable to contact BAC Revenue Assistant.',
        isError: true
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const runActionAndFeedback = (action: AssistantQuickAction) => {
    onExecuteAction(action);
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-40 flex flex-col items-end">
      {isOpen && (
        <div
          role="dialog"
          aria-label="BAC Interactive Assistant"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[430px] max-h-[78vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 bg-[#374151] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#d4af37] text-slate-950 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold tracking-wide uppercase truncate">
                  BAC Interactive Assistant
                </h3>
                <p className="text-[11px] text-slate-200 truncate">{scopeLabel}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  title="Clear conversation"
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close assistant"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Shortcut Strip */}
          <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {quickToolbarActions.map((act, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => runActionAndFeedback(act)}
                className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-[#374151] text-[11px] font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ArrowUpRight className="w-3 h-3 text-[#374151]" />
                <span>{act.label}</span>
              </button>
            ))}
          </div>

          {/* Messages Body */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 text-xs custom-scrollbar"
          >
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="bg-white border border-slate-200 rounded-lg p-3.5 text-slate-700 leading-relaxed">
                  <p className="font-semibold text-slate-900 mb-1">
                    Hello, {currentUser.name}
                  </p>
                  <p>
                    I can look up compounds, calculate property rates, draft SMS/WhatsApp notices,
                    filter your ledger, or jump straight into Payments, Invoices, and Registration —
                    all scoped to{' '}
                    <span className="font-semibold text-slate-900">
                      {isManager ? 'Manager (all zones)' : `${activeZone} Zone`}
                    </span>
                    .
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-0.5">
                    Try Asking or Doing
                  </p>
                  {starterPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-slate-400 hover:bg-slate-100/70 text-slate-700 font-medium transition-colors duration-150 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, msgIdx) => {
                const isLatestAssistant =
                  msg.role === 'assistant' && !msg.isError && msgIdx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[94%] rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#374151] text-white'
                          : msg.isError
                          ? 'bg-red-50 border border-red-200 text-red-900'
                          : 'bg-white border border-slate-200 text-slate-800'
                      }`}
                    >
                      {msg.isError && (
                        <div className="flex items-center gap-1.5 font-bold text-red-800 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Assistant Error</span>
                        </div>
                      )}
                      <div className="tabular-nums">{msg.text}</div>
                      {msg.role === 'assistant' && !msg.isError && (
                        <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Reply</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Draft Message Card (SMS / Notice) */}
                    {msg.role === 'assistant' && !msg.isError && msg.draftMessage && (
                      <div className="mt-2 w-full max-w-[95%] bg-amber-50/70 border border-amber-300 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                            Ready-to-Send Notice Draft
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(`${msg.id}-draft`, msg.draftMessage || '')}
                            className="px-2 py-1 rounded bg-white border border-amber-300 hover:bg-amber-100 text-[10px] font-semibold text-amber-950 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === `${msg.id}-draft` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Draft</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {msg.draftMessage}
                        </p>
                      </div>
                    )}

                    {/* Interactive Workspace Actions */}
                    {msg.role === 'assistant' &&
                      !msg.isError &&
                      msg.suggestedActions &&
                      msg.suggestedActions.length > 0 && (
                        <div className="mt-2 w-full max-w-[95%] flex flex-wrap gap-1.5">
                          {msg.suggestedActions.map((act, aIdx) => (
                            <button
                              key={`${msg.id}-act-${aIdx}`}
                              type="button"
                              onClick={() => runActionAndFeedback(act)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#374151] hover:bg-[#1f2937] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3 text-[#d4af37]" />
                              <span>{act.label}</span>
                            </button>
                          ))}
                        </div>
                      )}

                    {/* Referenced Compounds with Invoice, Details, Pay, Edit */}
                    {msg.role === 'assistant' &&
                      !msg.isError &&
                      msg.referencedRecords &&
                      msg.referencedRecords.length > 0 && (
                        <div className="mt-2 w-full max-w-[95%] space-y-1.5">
                          {msg.referencedRecords.map((refRec, idx) => (
                            <div
                              key={`${refRec.zone}-${refRec.compoundId}-${idx}`}
                              className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                                  <span className="font-mono text-[#374151] tabular-nums">
                                    {refRec.compoundId}
                                  </span>
                                  <span className="text-slate-400">&middot;</span>
                                  <span className="text-slate-600 font-medium truncate">
                                    {refRec.zone}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 truncate">
                                  {refRec.particulars}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenInvoice(refRec.zone, refRec.compoundId)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 bg-[#374151] text-white hover:bg-[#4b5563] transition-colors cursor-pointer"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>Invoice</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    runActionAndFeedback({
                                      type: 'open_payment',
                                      label: 'Pay',
                                      zone: refRec.zone,
                                      compoundId: refRec.compoundId
                                    })
                                  }
                                  className="px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 bg-[#d4af37] text-slate-950 hover:bg-[#b89628] transition-colors cursor-pointer"
                                >
                                  <CreditCard className="w-3 h-3" />
                                  <span>Pay</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail(refRec.zone, refRec.compoundId)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Details</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    runActionAndFeedback({
                                      type: 'open_edit',
                                      label: 'Edit',
                                      zone: refRec.zone,
                                      compoundId: refRec.compoundId
                                    })
                                  }
                                  className="px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                    {/* Follow-Up Suggestion Chips */}
                    {isLatestAssistant &&
                      msg.followUpSuggestions &&
                      msg.followUpSuggestions.length > 0 && (
                        <div className="mt-2 w-full max-w-[95%] flex flex-wrap gap-1.5">
                          {msg.followUpSuggestions.map((chip, cIdx) => (
                            <button
                              key={`${msg.id}-chip-${cIdx}`}
                              type="button"
                              onClick={() => handleSend(chip)}
                              className="px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:border-[#374151] hover:bg-slate-100 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer text-left"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })
            )}

            {isLoading && (
              <div className="flex items-center gap-2 text-slate-500 px-1 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#374151]" />
                <span>Thinking &amp; preparing actions...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask, calculate, draft notice, or run an action...`}
              disabled={isLoading}
              className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#374151] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="px-3 py-2 bg-[#374151] hover:bg-[#4b5563] disabled:opacity-50 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="px-4 py-2.5 rounded-xl bg-[#374151] hover:bg-[#1f2937] text-white shadow-lg border border-slate-600/60 flex items-center gap-2.5 text-xs font-bold transition-colors duration-150 cursor-pointer"
      >
        <span className="w-6 h-6 rounded-lg bg-[#d4af37] text-slate-950 flex items-center justify-center shrink-0">
          <Bot className="w-3.5 h-3.5" />
        </span>
        <span>BAC Assistant</span>
      </button>
    </div>
  );
};
