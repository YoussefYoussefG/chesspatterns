'use client';

import { getGenerativeModel } from 'firebase/ai';
import { getFirebaseAi } from '@/lib/firebase';
import {
  buildDeterministicEngineExplanation,
  buildPositionBrief,
  type ChessCoachContext,
} from '@/lib/chessContext';
import type { EngineLine } from '@/lib/stockfish';

export type CoachProviderMode =
  | 'gemini-3.8-flash'
  | 'gemini-3.5-flash-lite'
  | 'user-gemini-key'
  | 'engine-fallback';

export interface CoachHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const USER_GEMINI_KEY_STORAGE = 'chesspatterns:user-gemini-key';

const COACH_SYSTEM_INSTRUCTION = `You are a concise, elite Grandmaster chess coach inside ChessPatterns.
You MUST ground every tactical claim and move evaluation strictly in the provided Stockfish MultiPV lines and board facts.
NEVER invent illegal moves, NEVER contradict the given Stockfish evaluation, and NEVER guess moves not supported by the position.

Structure your answers clearly so they work great both to read AND spoken aloud by text-to-speech:
- **Why this move works:** Explain the concrete positional or tactical idea in plain English.
- **What the opponent threatens:** Note the opponent's main plan or danger if ignored.
- **Winning idea / Opening target:** State the thematic pawn break, outpost, king safety goal, or endgame technique.
- **Bottom line:** One crisp takeaway sentence citing the Stockfish eval.

Formatting rules:
- Keep answers concise (roughly 100–170 words) unless the user explicitly asks for a deep dive.
- Use clean short paragraphs and **bold** only for move names and section labels (avoid tables or ASCII boards).
- Always reply in the SAME language the user writes in (e.g., Arabic if the user asks in Arabic, English if English).`;

export function getStoredUserGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(USER_GEMINI_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setStoredUserGeminiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = key.trim();
    if (!clean) window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
    else window.localStorage.setItem(USER_GEMINI_KEY_STORAGE, clean);
  } catch {
    // ignore storage errors
  }
}

export function getProviderDisplayLabel(mode: CoachProviderMode): string {
  switch (mode) {
    case 'gemini-3.8-flash':
      return 'Gemini 3.8 Flash';
    case 'gemini-3.5-flash-lite':
      return 'Gemini 3.5 Flash Lite';
    case 'user-gemini-key':
      return 'Gemini (Your Key)';
    default:
      return 'Engine Coach';
  }
}

async function streamWithUserGeminiKey(
  apiKey: string,
  prompt: string,
  signal: AbortSignal | undefined,
  onDelta: (delta: string) => void
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${encodeURIComponent(
    apiKey
  )}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      system_instruction: { parts: [{ text: COACH_SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 600 },
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const delta = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (delta) {
          fullText += delta;
          onDelta(delta);
        }
      } catch {
        // Ignore partial JSON lines
      }
    }
  }

  if (!fullText.trim()) throw new Error('Empty Gemini stream');
  return fullText;
}

async function streamWithFirebaseModel(
  modelName: 'gemini-3.8-flash' | 'gemini-3.5-flash-lite',
  prompt: string,
  signal: AbortSignal | undefined,
  onDelta: (delta: string) => void
): Promise<string> {
  const ai = getFirebaseAi();
  if (!ai) throw new Error('Firebase AI Logic unavailable');

  const model = getGenerativeModel(ai, {
    model: modelName,
    systemInstruction: COACH_SYSTEM_INSTRUCTION,
    generationConfig: {
      temperature: 0.45,
      maxOutputTokens: 650,
    },
  });

  const result = await model.generateContentStream(prompt);
  let fullText = '';
  for await (const chunk of result.stream) {
    if (signal?.aborted) break;
    const delta = chunk.text();
    if (delta) {
      fullText += delta;
      onDelta(delta);
    }
  }

  if (!fullText.trim() && !signal?.aborted) {
    throw new Error('Empty Firebase AI stream');
  }
  return fullText;
}

export async function streamChessCoachResponse(params: {
  context: ChessCoachContext;
  question: string;
  history: CoachHistoryMessage[];
  focusLine?: EngineLine;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
}): Promise<{ text: string; mode: CoachProviderMode; fallbackNote?: string }> {
  const { context, question, history, focusLine, signal, onDelta } = params;
  const brief = buildPositionBrief(context);

  const recentHistory = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Coach'}: ${m.text}`)
    .join('\n');

  const focusBlock = focusLine
    ? `\nFocused Candidate Move to Explain: ${focusLine.firstMoveSan} (Line #${focusLine.multipv}, Eval: ${focusLine.scoreLabel}, Continuation: ${focusLine.formattedPv || focusLine.firstMoveSan})`
    : '';

  const prompt = `${brief}${focusBlock}
${recentHistory ? `\nRecent Conversation:\n${recentHistory}\n` : ''}
Student Question: ${question}`;

  // 1. Optional user-supplied Gemini API key (BYOK)
  const userKey = getStoredUserGeminiKey();
  if (userKey) {
    try {
      const text = await streamWithUserGeminiKey(userKey, prompt, signal, onDelta);
      return { text, mode: 'user-gemini-key' };
    } catch {
      if (signal?.aborted) return { text: '', mode: 'user-gemini-key' };
      // Fall through cleanly to Firebase AI Logic
    }
  }

  // 2. Firebase AI Logic (free tier on Spark plan: gemini-3.8-flash -> gemini-3.5-flash-lite)
  const models: Array<'gemini-3.8-flash' | 'gemini-3.5-flash-lite'> = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
  ];
  let lastErrorMsg = '';
  for (const modelName of models) {
    if (signal?.aborted) return { text: '', mode: modelName };
    try {
      const text = await streamWithFirebaseModel(modelName, prompt, signal, onDelta);
      return { text, mode: modelName };
    } catch (err) {
      if (signal?.aborted) return { text: '', mode: modelName };
      lastErrorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  // 3. Deterministic Stockfish-grounded fallback (always works offline/before AI Logic enable)
  const fallbackText = buildDeterministicEngineExplanation(context, question, focusLine);
  const words = fallbackText.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 4) {
    if (signal?.aborted) break;
    const chunk = words.slice(i, i + 4).join('');
    onDelta(chunk);
    await new Promise((r) => setTimeout(r, 14));
  }

  const fallbackNote = lastErrorMsg.toLowerCase().includes('permission')
    ? 'Enable AI Logic in Firebase Console (free Spark plan) or add a Gemini key in ⚙ for live LLM answers.'
    : 'Using instant Stockfish Engine Coach fallback (add a Gemini key in ⚙ or enable Firebase AI Logic for free-form AI).';

  return {
    text: fallbackText,
    mode: 'engine-fallback',
    fallbackNote,
  };
}
