import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface AssistantHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantRequestBody {
  question?: string;
  history?: AssistantHistoryItem[];
  context?: {
    userRole?: string;
    userName?: string;
    staffId?: string;
    assignedZone?: string;
    activeZone?: string;
    permittedZonesSummary?: unknown[];
    candidateRecords?: unknown[];
    activityHighlights?: unknown[];
    rateSettings?: Record<string, unknown>;
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'bac-revenue-portal' });
  });

  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as AssistantRequestBody;
      const question = String(body.question || '').trim();
      if (!question) {
        res.status(400).json({ error: 'Please enter a question for the BAC Revenue Assistant.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured yet. Please add your key in Settings > Secrets and reload the workspace.',
        });
        return;
      }

      const ctx = body.context || {};
      const userRole = ctx.userRole === 'manager' ? 'manager' : 'collector';
      const assignedZone = String(ctx.assignedZone || ctx.activeZone || 'Jabang');
      const permittedSummaries = Array.isArray(ctx.permittedZonesSummary)
        ? ctx.permittedZonesSummary
        : [];
      const candidateRecords = Array.isArray(ctx.candidateRecords)
        ? ctx.candidateRecords.slice(0, 45)
        : [];
      const activityHighlights = Array.isArray(ctx.activityHighlights)
        ? ctx.activityHighlights.slice(0, 15)
        : [];
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

      const systemInstruction = [
        'You are the interactive Brikama Area Council (BAC) Revenue & Operations Assistant for council officers in West Coast Region, The Gambia.',
        `Active Officer: ${ctx.userName || 'Council Officer'} (${ctx.staffId || 'STAFF'}), Role: ${userRole}.`,
        userRole === 'manager'
          ? 'Access Scope: MANAGER — authorized to inspect all collection zones, switch zones, view Analytics/Settings, and manage staff/rates.'
          : `Access Scope: COLLECTOR — strictly locked to "${assignedZone}" zone. NEVER switch zones, NEVER open Settings, and NEVER speculate about or invent records from other zones.`,
        'Statutory Valuation Rules (always quote figures in "GMD XXX", never "D XXX"):',
        '- Residential (VR): 0.004 of GMD 500,000 minimum valuation = GMD 2,000 per VR unit (unless modified in settings).',
        '- Commercial (CR): 0.010 of GMD 500,000 minimum valuation = GMD 5,000 per CR unit.',
        '- Estate / Leasehold Plot (E/L): Fixed fee of GMD 400 per plot (no minimum valuation, no percentage calculation).',
        'Interactive Capabilities (do more than just analyze the ledger):',
        '- You can guide officers conversationally (how to record payments, issue GTR receipts, register properties, decode Plus Codes, or collect arrears).',
        '- You can calculate property rate estimates for any combination of VR, CR, and E/L Plot units.',
        '- You can draft polite SMS / WhatsApp payment reminders or formal Demand Note notices in `draftMessage` (including Compound ID, GMD balance, due date, Trust Bank / EcoBank / Agib Bank / QMoney *323# / Africell Money *777# channels).',
        '- Whenever the user wants to perform a task or inspect something, populate `suggestedActions` (up to 4) using valid types:',
        '  * "filter_ledger": open Ledger tab filtered by statusFilter ("ALL" | "PENDING" | "PARTIAL" | "PAID" | "ARREARS") and/or search string.',
        '  * "switch_zone": switch active zone (MANAGER ONLY!).',
        '  * "navigate_tab": open "analytics", "ledger", or (MANAGER ONLY) "settings".',
        '  * "open_add_property": open the New Compound Registration modal.',
        '  * "open_payment": open Record Payment / GTR modal for a specific compoundId in candidateRecords.',
        '  * "open_edit": open Edit Compound modal for a specific compoundId.',
        '  * "open_invoice": open Official BAC Invoice for a specific compoundId.',
        '  * "open_detail": open Property Details for a specific compoundId.',
        '  * "open_receipt": open GTR Receipt for a paid/partial compoundId.',
        '- Whenever you cite specific compounds from candidateRecords, include them in `referencedRecords`.',
        '- Always provide 2-3 short conversational `followUpSuggestions` so the officer can click to continue.',
        '- Never fabricate compound IDs, amounts, or phone numbers not present in the context.'
      ].join('\n');

      const promptPayload = {
        officerQuestion: question,
        recentConversation: history,
        rateSettings: ctx.rateSettings || {},
        permittedZonesSummary: permittedSummaries,
        candidateRecords,
        activityHighlights,
      };

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify(promptPayload),
        config: {
          abortSignal: AbortSignal.timeout(25000),
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description:
                  'Helpful, interactive response in plain text using GMD currency formatting.',
              },
              draftMessage: {
                type: Type.STRING,
                description:
                  'Optional ready-to-copy SMS, WhatsApp reminder, or formal notice text when requested or helpful for collecting an unpaid balance.',
              },
              referencedRecords: {
                type: Type.ARRAY,
                description:
                  'Up to 6 matching properties cited in the answer.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    zone: { type: Type.STRING },
                    compoundId: { type: Type.STRING },
                    particulars: { type: Type.STRING },
                    suggestedAction: {
                      type: Type.STRING,
                      enum: ['invoice', 'detail'],
                    },
                  },
                  required: ['zone', 'compoundId', 'particulars', 'suggestedAction'],
                },
              },
              suggestedActions: {
                type: Type.ARRAY,
                description:
                  'Up to 4 interactive UI action buttons the officer can click directly.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      enum: [
                        'navigate_tab',
                        'switch_zone',
                        'filter_ledger',
                        'open_add_property',
                        'open_payment',
                        'open_edit',
                        'open_invoice',
                        'open_detail',
                        'open_receipt',
                      ],
                    },
                    label: { type: Type.STRING },
                    tab: { type: Type.STRING },
                    zone: { type: Type.STRING },
                    statusFilter: { type: Type.STRING },
                    search: { type: Type.STRING },
                    compoundId: { type: Type.STRING },
                  },
                  required: ['type', 'label'],
                },
              },
              followUpSuggestions: {
                type: Type.ARRAY,
                description: '2-3 short next-step prompts the user can tap.',
                items: { type: Type.STRING },
              },
            },
            required: ['answer', 'referencedRecords', 'suggestedActions', 'followUpSuggestions'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: {
        answer?: string;
        draftMessage?: string;
        referencedRecords?: Array<{
          zone: string;
          compoundId: string;
          particulars: string;
          suggestedAction: 'invoice' | 'detail';
        }>;
        suggestedActions?: Array<Record<string, unknown>>;
        followUpSuggestions?: string[];
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { answer: rawText, referencedRecords: [], suggestedActions: [], followUpSuggestions: [] };
      }

      const rawRefs = Array.isArray(parsed.referencedRecords) ? parsed.referencedRecords.slice(0, 6) : [];
      const safeRefs = userRole === 'collector'
        ? rawRefs.filter((r) => !r.zone || r.zone.trim().toLowerCase() === assignedZone.trim().toLowerCase())
        : rawRefs;

      const rawActions = Array.isArray(parsed.suggestedActions) ? parsed.suggestedActions.slice(0, 4) : [];
      const safeActions = rawActions.filter((a: any) => {
        if (!a || !a.type || !a.label) return false;
        if (userRole === 'collector') {
          if (a.type === 'switch_zone') return false;
          if (a.type === 'navigate_tab' && a.tab === 'settings') return false;
          if (a.zone && String(a.zone).trim().toLowerCase() !== assignedZone.trim().toLowerCase()) return false;
        }
        return true;
      });

      res.json({
        answer: String(parsed.answer || 'No response generated from ledger context.'),
        draftMessage: parsed.draftMessage ? String(parsed.draftMessage).trim() : '',
        referencedRecords: safeRefs,
        suggestedActions: safeActions,
        followUpSuggestions: Array.isArray(parsed.followUpSuggestions)
          ? parsed.followUpSuggestions.slice(0, 3).map((s) => String(s))
          : [],
      });
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsedErr = JSON.parse(msg);
        if (parsedErr?.error?.message) msg = String(parsedErr.error.message);
      } catch {
        // leave plain error message as-is
      }
      const status = Number(err?.status) || 500;
      console.error('[assistant] error:', err?.name || 'Error', status, msg);
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError' || msg.includes('timed out')) {
        res.status(504).json({
          error: 'The Gemini assistant request timed out. Please try a shorter question.',
        });
        return;
      }
      if (
        status === 400 ||
        status === 403 ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED')
      ) {
        res.status(status === 400 ? 400 : 403).json({
          error:
            'Gemini API key error. Please check GEMINI_API_KEY in Settings > Secrets and try again.',
        });
        return;
      }
      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Gemini quota limit reached (429). Please retry in a few moments.',
        });
        return;
      }
      if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
        res.status(503).json({
          error: 'The Gemini assistant is temporarily busy due to high demand. Please retry in a few seconds.',
        });
        return;
      }
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: msg || 'Failed to reach Gemini assistant service.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BAC Property Rates server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BAC server:', err);
  process.exit(1);
});
