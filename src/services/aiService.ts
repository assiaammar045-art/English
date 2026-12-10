import type { LevelId } from '../types/curriculum';

export interface TutorChatRequest {
  levelId: LevelId;
  message: string;
  allowedWords?: string[];
  arabicSupportLevel?: 'always' | 'when_needed' | 'minimal';
  history?: Array<{ role: 'user' | 'model'; text: string }>;
}

export interface TutorChatResponse {
  reply: string;
  model: string;
}

export interface VisionAnalyzeResponse {
  identifiedWord: string;
  simpleSentence: string;
  encouragement: string;
  arabicHint?: string;
}

export interface ServerHealthStatus {
  ok: boolean;
  model: string;
  aiConfigured: boolean;
}

export class OfflineOrAiError extends Error {
  code: 'OFFLINE' | 'AI_UNAVAILABLE' | 'REQUEST_FAILED';

  constructor(code: 'OFFLINE' | 'AI_UNAVAILABLE' | 'REQUEST_FAILED', message: string) {
    super(message);
    this.code = code;
  }
}

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? '';
const NORMALIZED_API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export function buildApiUrl(route: string): string {
  const normalizedRoute = route.startsWith('/') ? route : `/${route}`;
  return NORMALIZED_API_BASE ? `${NORMALIZED_API_BASE}${normalizedRoute}` : normalizedRoute;
}

export const aiService = {
  async checkHealth(): Promise<ServerHealthStatus> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { ok: false, model: 'offline', aiConfigured: false };
    }
    try {
      const res = await fetch(buildApiUrl('/api/health'));
      if (!res.ok) {
        return { ok: false, model: 'unavailable', aiConfigured: false };
      }
      return (await res.json()) as ServerHealthStatus;
    } catch {
      return { ok: false, model: 'offline', aiConfigured: false };
    }
  },

  async sendTutorMessage(payload: TutorChatRequest): Promise<TutorChatResponse> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new OfflineOrAiError(
        'OFFLINE',
        'You are currently offline. AI tutor chat resumes automatically when you reconnect.'
      );
    }

    const res = await fetch(buildApiUrl('/api/tutor/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.error === 'AI_UNAVAILABLE' ? 'AI_UNAVAILABLE' : 'REQUEST_FAILED';
      throw new OfflineOrAiError(
        code,
        typeof data?.message === 'string' ? data.message : 'Unable to reach AI tutor right now.'
      );
    }

    return data as TutorChatResponse;
  },

  async analyzeDrawing(params: {
    levelId: LevelId;
    imageBase64: string;
    mimeType?: 'image/png' | 'image/jpeg';
    userDescription?: string;
  }): Promise<VisionAnalyzeResponse> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new OfflineOrAiError(
        'OFFLINE',
        'You are offline. Drawing canvas still works locally, and AI recognition needs an internet connection.'
      );
    }

    const res = await fetch(buildApiUrl('/api/vision/analyze'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.error === 'AI_UNAVAILABLE' ? 'AI_UNAVAILABLE' : 'REQUEST_FAILED';
      throw new OfflineOrAiError(
        code,
        typeof data?.message === 'string' ? data.message : 'Unable to analyze image right now.'
      );
    }

    return data as VisionAnalyzeResponse;
  },
};
