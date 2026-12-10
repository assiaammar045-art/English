import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { buildTutorSystemInstruction } from './src/constants/tutorPrompts.ts';
import type { LevelId } from './src/types/curriculum.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CONFIGURED_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

const VALID_LEVELS = new Set<LevelId>([
  '3ap',
  '4ap',
  '5ap',
  '1am',
  '2am',
  '3am',
  '4am',
  '1as',
  '2as',
  '3as',
  'pro',
]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeShortText(input: unknown, maxLen = 1200): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const allowedMobileOrigins = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
  ]);
  const appUrlOrigin = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (appUrlOrigin) {
    allowedMobileOrigins.add(appUrlOrigin);
  }

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedMobileOrigins.has(origin) || origin.startsWith('http://localhost:'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const ai = getGeminiClient();
    res.json({
      ok: true,
      model: CONFIGURED_MODEL,
      aiConfigured: Boolean(ai),
    });
  });

  app.post('/api/tutor/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI_UNAVAILABLE',
        message: 'Gemini API key is not configured on the server yet.',
      });
      return;
    }

    const levelId = req.body?.levelId as LevelId;
    const message = sanitizeShortText(req.body?.message, 1000);
    const scenarioContext = sanitizeShortText(req.body?.scenarioContext, 280);
    const learnerName = sanitizeShortText(req.body?.learnerName, 24);
    const allowedWords = Array.isArray(req.body?.allowedWords)
      ? req.body.allowedWords.filter((w: unknown): w is string => typeof w === 'string').slice(0, 25)
      : [];
    const arabicSupportLevel =
      req.body?.arabicSupportLevel === 'always' || req.body?.arabicSupportLevel === 'minimal'
        ? req.body.arabicSupportLevel
        : 'when_needed';

    if (!VALID_LEVELS.has(levelId) || !message) {
      res.status(400).json({ error: 'INVALID_REQUEST', message: 'Valid levelId and message are required.' });
      return;
    }

    const historyItems: Array<{ role: 'user' | 'model'; text: string }> = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (item: unknown): item is { role: 'user' | 'model'; text: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'model') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-10)
      : [];

    try {
      const isPrimary = levelId === '3ap' || levelId === '4ap' || levelId === '5ap';
      const systemInstruction = `${buildTutorSystemInstruction(
        levelId,
        allowedWords,
        arabicSupportLevel,
        scenarioContext,
        learnerName
      )}

RESPONSE FORMAT (JSON ONLY):
- reply: Your warm English conversational response (and for Primary, strictly <= 8 words per sentence, max 2 sentences, ending with 1 simple question).
- recastCorrection: If the learner had a grammar/wording mistake, write a gentle recast (e.g., "Nice try! You can say: I like apples."). Otherwise "".
- arabicTip: ${
        arabicSupportLevel === 'minimal'
          ? 'Must be empty string "".'
          : 'Brief Arabic clarification ONLY if needed for a mistake or tricky word; otherwise "".'
      }
- suggestedReplies: Array of 2 or 3 short natural English responses the learner could say next${isPrimary ? ' (max 6 words each)' : ''}.`;

      const contents = [
        ...historyItems.map((h) => ({
          role: h.role,
          parts: [{ text: sanitizeShortText(h.text, 800) }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: message }],
        },
      ];

      const response = await ai.models.generateContent({
        model: CONFIGURED_MODEL,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              recastCorrection: { type: Type.STRING },
              arabicTip: { type: Type.STRING },
              suggestedReplies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['reply', 'suggestedReplies'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        reply: typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'Great try! Let us practice together.',
        recastCorrection: typeof parsed.recastCorrection === 'string' ? parsed.recastCorrection.trim() : '',
        arabicTip:
          arabicSupportLevel === 'minimal'
            ? ''
            : typeof parsed.arabicTip === 'string'
              ? parsed.arabicTip.trim()
              : '',
        suggestedReplies: Array.isArray(parsed.suggestedReplies)
          ? parsed.suggestedReplies.filter((s: unknown): s is string => typeof s === 'string').slice(0, 3)
          : [],
        model: CONFIGURED_MODEL,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to generate tutor reply.';
      const status = errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED') ? 429 : 502;
      res.status(status).json({ error: 'UPSTREAM_AI_ERROR', message: errMsg });
    }
  });

  app.post('/api/vision/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI_UNAVAILABLE',
        message: 'Gemini API key is not configured on the server yet.',
      });
      return;
    }

    const levelId = req.body?.levelId as LevelId;
    const rawBase64 = sanitizeShortText(req.body?.imageBase64, 4_500_000);
    const imageBase64 = rawBase64.replace(/^data:image\/(png|jpeg|webp);base64,/, '');
    const mimeType = req.body?.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    const userDescription = sanitizeShortText(req.body?.userDescription, 1200);
    const targetPrompt = sanitizeShortText(req.body?.targetPrompt, 200);
    const learnerName = sanitizeShortText(req.body?.learnerName, 24);
    const mode =
      req.body?.mode === 'guided_color' || req.body?.mode === 'describe_picture'
        ? req.body.mode
        : 'free_draw';
    const arabicSupportLevel =
      req.body?.arabicSupportLevel === 'always' || req.body?.arabicSupportLevel === 'minimal'
        ? req.body.arabicSupportLevel
        : 'when_needed';

    if (!VALID_LEVELS.has(levelId) || !imageBase64) {
      res.status(400).json({ error: 'INVALID_REQUEST', message: 'Valid levelId and imageBase64 are required.' });
      return;
    }

    try {
      const isPrimary = levelId === '3ap' || levelId === '4ap' || levelId === '5ap';
      const isProfessional = levelId === 'pro';

      const safetyHeader =
        'SAFETY RULE: Always keep content 100% safe for minors, warm, respectful, and strictly focused on English learning. Never request personal data. Return valid JSON only.';
      const nameHeader = learnerName
        ? ` LEARNER FIRST NAME: "${learnerName}". Address "${learnerName}" warmly by name in encouragement.`
        : '';

      const arabicRule =
        arabicSupportLevel === 'minimal'
          ? 'Keep arabicHint empty string "".'
          : 'Provide a very short helpful Arabic translation or tip in arabicHint.';

      let systemInstruction = `${safetyHeader}${nameHeader} ${arabicRule}`;
      let promptText = '';

      if (mode === 'guided_color') {
        systemInstruction +=
          ' You are Bibo, a cheerful Algerian Fennec Fox English tutor for young kids. Use <= 8 words per English sentence. Never criticize.';
        promptText = `The child followed the coloring instruction: "${targetPrompt}". Look at the colored drawing. Praise warmly in encouragement, name the colored object and color in identifiedWord (e.g., "Red apple"), and write one tiny <= 8 word sentence in simpleSentence (e.g., "The apple is red!"). Give grammarTip as a fun 1-line color tip or praise, and score from 1 to 5.`;
      } else if (isPrimary || mode === 'free_draw') {
        systemInstruction += isPrimary
          ? ' You are Bibo, a cheerful kids English tutor. Max 8 words per sentence. Never criticize. Only use simple A1 vocabulary.'
          : ' You are an encouraging EFL teacher. Identify the sketch clearly and give a natural level-appropriate sentence.';
        promptText = `Identify the main object or scene in this learner drawing. Put the English word in identifiedWord (1-3 words), teach a clear short English sentence about it in simpleSentence${isPrimary ? ' (strictly <= 8 words)' : ''}, write warm praise in encouragement, add 1 helpful word/pronunciation tip in grammarTip, and score 1-5 based on visual clarity.`;
      } else {
        const levelContext = isProfessional
          ? 'a Business English coach (CEFR B1-C1) reviewing workplace/professional clarity, tone, and vocabulary precision'
          : levelId.endsWith('as')
            ? `an Algerian Secondary (${levelId.toUpperCase()} Baccalaureate) English teacher reviewing cohesion, vocabulary register, and grammar`
            : `an Algerian Middle School (${levelId.toUpperCase()} BEM) English teacher reviewing sentence structure and descriptive vocabulary`;
        systemInstruction += ` You are ${levelContext}.`;
        promptText = `Inspect the picture AND evaluate this learner's written English description: "${userDescription || '(No written description provided yet)'}".
Return JSON where:
- identifiedWord: concise topic or key vocabulary phrase from the image (2-4 words)
- encouragement: what the learner wrote well (or friendly opening if empty)
- grammarTip: 1 specific, constructive grammar, punctuation, or vocabulary upgrade tip
- simpleSentence: a natural, level-appropriate model sentence or improved version of their description
- arabicHint: ${arabicSupportLevel === 'minimal' ? '""' : 'a brief Arabic clarification of the tip'}
- score: integer 1-5 reflecting effort and accuracy (or 3 if description was brief).`;
      }

      const response = await ai.models.generateContent({
        model: CONFIGURED_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageBase64 } },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              identifiedWord: { type: Type.STRING },
              simpleSentence: { type: Type.STRING },
              encouragement: { type: Type.STRING },
              grammarTip: { type: Type.STRING },
              arabicHint: { type: Type.STRING },
              score: { type: Type.INTEGER },
            },
            required: ['identifiedWord', 'simpleSentence', 'encouragement'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        identifiedWord: typeof parsed.identifiedWord === 'string' ? parsed.identifiedWord : 'Great artwork',
        simpleSentence: typeof parsed.simpleSentence === 'string' ? parsed.simpleSentence : 'Look at this nice picture!',
        encouragement: typeof parsed.encouragement === 'string' ? parsed.encouragement : 'Well done!',
        grammarTip: typeof parsed.grammarTip === 'string' ? parsed.grammarTip : '',
        arabicHint: arabicSupportLevel === 'minimal' ? '' : (typeof parsed.arabicHint === 'string' ? parsed.arabicHint : ''),
        score: typeof parsed.score === 'number' ? Math.min(5, Math.max(1, Math.round(parsed.score))) : 4,
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to analyze drawing.';
      const status = errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED') ? 429 : 502;
      res.status(status).json({ error: 'UPSTREAM_AI_ERROR', message: errMsg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaKids AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
