'use client';

import { getStoredUserGeminiKey } from '@/lib/chessAi';

export type VoicePresetId = 'aoede' | 'kore' | 'puck' | 'fenrir' | 'arabic';

export interface VoicePreset {
  id: VoicePresetId;
  label: string;
  tag: string;
}

export const VOICE_PRESETS: VoicePreset[] = [
  { id: 'aoede', label: 'Aoede', tag: 'Warm AI' },
  { id: 'kore', label: 'Kore', tag: 'British' },
  { id: 'puck', label: 'Puck', tag: 'Upbeat' },
  { id: 'fenrir', label: 'Fenrir', tag: 'Calm GM' },
  { id: 'arabic', label: 'Arabic', tag: 'العربية' },
];

const PIECE_WORDS: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
};

const MAX_CLIENT_CACHE = 30;
const blobUrlCache = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;
let activeFetchCtrl: AbortController | null = null;

/**
 * Converts chess notation and markdown into natural spoken English/Arabic
 * so neural voices sound like a human chess coach instead of reading symbols.
 */
export function chessTextToSpeech(input: string): string {
  // Strip internal fallback setup hints so the coach only speaks chess advice
  let cleaned = input
    .replace(/Enable Gemini AI Logic[^.]*\.?/gi, '')
    .replace(/Using instant Stockfish Engine Coach fallback[^.]*\.?/gi, '')
    .trim();

  if (/[\u0600-\u06FF]/.test(cleaned)) {
    return cleaned
      .replace(/[*_`#>]+/g, ' ')
      .replace(/\b\d+\.\.\./g, ' ')
      .replace(/\b\d+\./g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  cleaned = cleaned
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[-•]\s+/gm, '')
    // Mate scores like M3, -M2
    .replace(/(-?)M(\d+)\b/g, (_, sign, n) => `${sign ? 'Black ' : 'White '}mate in ${n}`)
    // Numeric evaluations like +1.11 or -0.85
    .replace(/\+(\d+)\.(\d+)/g, (_, a, b) => `plus ${a}.${b.slice(0, 1)}`)
    .replace(/(?<![a-zA-Z0-9])-(\d+)\.(\d+)/g, (_, a, b) => `minus ${a}.${b.slice(0, 1)}`)
    // Castling
    .replace(/\bO-O-O\b|\b0-0-0\b/g, 'castles queenside')
    .replace(/\bO-O\b|\b0-0\b/g, 'castles kingside')
    // Leading move numbers like "2..." or "14."
    .replace(/\b\d+\.\.\.\s*/g, '')
    .replace(/\b\d+\.\s*/g, '')
    // Promotions like e8=Q or exd8=Q+
    .replace(/\b([a-h])x([a-h][1-8])=([QRBN])([+#]?)\b/g, (_, f, sq, p, ch) => {
      const end = ch === '#' ? ', checkmate' : ch === '+' ? ', check' : '';
      return `${f} takes ${sq} promotes to ${PIECE_WORDS[p]}${end}`;
    })
    .replace(/\b([a-h][1-8])=([QRBN])([+#]?)\b/g, (_, sq, p, ch) => {
      const end = ch === '#' ? ', checkmate' : ch === '+' ? ', check' : '';
      return `${sq} promotes to ${PIECE_WORDS[p]}${end}`;
    })
    // Piece moves with optional disambiguation and capture
    .replace(/\b([KQRBN])([a-h1-8]?)(x?)([a-h][1-8])([+#]?)\b/g, (_, p, dis, cap, sq, ch) => {
      const word = PIECE_WORDS[p] ?? p;
      const disStr = dis ? ` ${dis}` : '';
      const verb = cap ? 'takes' : 'to';
      const end = ch === '#' ? ', checkmate' : ch === '+' ? ', check' : '';
      return `${word}${disStr} ${verb} ${sq}${end}`;
    })
    // Pawn captures like exd5+
    .replace(/\b([a-h])x([a-h][1-8])([+#]?)\b/g, (_, f, sq, ch) => {
      const end = ch === '#' ? ', checkmate' : ch === '+' ? ', check' : '';
      return `${f} takes ${sq}${end}`;
    })
    // Em dashes -> natural pause
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.replace(/\s+([,.!?])/g, '$1').replace(/,{2,}/g, ',');
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && typeof Audio !== 'undefined';
}

export function stopAllSpeech(): void {
  if (activeFetchCtrl) {
    try {
      activeFetchCtrl.abort();
    } catch {
      // ignore
    }
    activeFetchCtrl = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function getClientCacheKey(spoken: string, voice: VoicePresetId, rate: number): string {
  return `${voice}|${rate.toFixed(2)}|${spoken}`;
}

async function fetchNeuralAudioUrl(
  spoken: string,
  voice: VoicePresetId,
  rate: number,
  signal?: AbortSignal
): Promise<string> {
  const key = getClientCacheKey(spoken, voice, rate);
  const hit = blobUrlCache.get(key);
  if (hit) {
    blobUrlCache.delete(key);
    blobUrlCache.set(key, hit);
    return hit;
  }

  const userGeminiKey = getStoredUserGeminiKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userGeminiKey) {
    headers['x-gemini-api-key'] = userGeminiKey;
  }

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({ text: spoken, voice }),
  });

  if (!res.ok) {
    throw new Error(`TTS HTTP ${res.status}`);
  }

  const blob = await res.blob();
  if (blob.size === 0) {
    throw new Error('Empty audio blob');
  }

  const objectUrl = URL.createObjectURL(blob);
  blobUrlCache.set(key, objectUrl);
  if (blobUrlCache.size > MAX_CLIENT_CACHE) {
    const oldestKey = blobUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = blobUrlCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      blobUrlCache.delete(oldestKey);
    }
  }
  return objectUrl;
}

function fallbackBrowserSpeak(
  spoken: string,
  rate: number,
  onStart?: () => void,
  onEnd?: () => void
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  const utter = new SpeechSynthesisUtterance(spoken);
  utter.rate = rate;
  const isArabic = /[\u0600-\u06FF]/.test(spoken);
  const voices = window.speechSynthesis.getVoices();
  const pick = isArabic
    ? voices.find((v) => v.lang.toLowerCase().startsWith('ar'))
    : voices.find((v) => v.lang === 'en-US') ?? voices.find((v) => v.lang.startsWith('en'));
  if (pick) {
    utter.voice = pick;
    utter.lang = pick.lang;
  }
  if (onStart) utter.onstart = onStart;
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  try {
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

export function speakText(
  rawText: string,
  options?: {
    voice?: VoicePresetId;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  if (!isSpeechSupported()) return;
  const spoken = chessTextToSpeech(rawText);
  if (!spoken) return;

  const voice = options?.voice ?? 'aoede';
  const rate = options?.rate ?? 1.0;

  stopAllSpeech();
  const ctrl = new AbortController();
  activeFetchCtrl = ctrl;

  void (async () => {
    try {
      options?.onStart?.();
      const url = await fetchNeuralAudioUrl(spoken, voice, rate, ctrl.signal);
      if (ctrl.signal.aborted) return;

      const audio = new Audio(url);
      audio.playbackRate = rate;
      activeAudio = audio;
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        options?.onEnd?.();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        options?.onEnd?.();
      };
      await audio.play();
    } catch {
      if (ctrl.signal.aborted) return;
      fallbackBrowserSpeak(spoken, rate, undefined, options?.onEnd);
    } finally {
      if (activeFetchCtrl === ctrl) activeFetchCtrl = null;
    }
  })();
}

interface QueuedChunk {
  spoken: string;
  urlPromise: Promise<string>;
}

/**
 * Buffers streamed LLM text into natural sentence chunks and pipelines
 * neural MP3 prefetching so chunk N+1 is ready before chunk N finishes.
 */
export class StreamingSpeechQueue {
  private buffer = '';
  private voice: VoicePresetId;
  private rate: number;
  private active = true;
  private playing = false;
  private firstChunkSent = false;
  private queue: QueuedChunk[] = [];
  private currentAudio: HTMLAudioElement | null = null;
  private abortCtrl = new AbortController();
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(options?: {
    voice?: VoicePresetId;
    rate?: number;
    onSpeakingChange?: (speaking: boolean) => void;
  }) {
    this.voice = options?.voice ?? 'aoede';
    this.rate = options?.rate ?? 1.0;
    this.onSpeakingChange = options?.onSpeakingChange;
  }

  public setVoice(voice: VoicePresetId) {
    this.voice = voice;
  }

  public setRate(rate: number) {
    this.rate = rate;
  }

  public pushDelta(delta: string) {
    if (!this.active || !isSpeechSupported()) return;
    this.buffer += delta;

    // Emit the first chunk eagerly on the first sentence boundary for snappy start;
    // subsequent chunks group ~130-220 chars for smooth conversational prosody.
    const minLen = this.firstChunkSent ? 120 : 40;
    const match = this.buffer.match(/^([\s\S]*?(?:[.!?]+(?=\s|\n)|\n{2,}))([\s\S]*)$/);
    if (match && match[1].trim().length >= minLen) {
      const chunk = match[1].trim();
      this.buffer = match[2];
      this.enqueueChunk(chunk);
    }
  }

  public flush() {
    if (!this.active || !isSpeechSupported()) return;
    const tail = this.buffer.trim();
    this.buffer = '';
    if (tail.length > 0) {
      this.enqueueChunk(tail);
    }
  }

  public cancel() {
    this.active = false;
    this.buffer = '';
    this.queue = [];
    this.abortCtrl.abort();
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    this.playing = false;
    this.onSpeakingChange?.(false);
    stopAllSpeech();
  }

  private enqueueChunk(rawChunk: string) {
    const spoken = chessTextToSpeech(rawChunk);
    if (!spoken || spoken.length < 3) return;
    this.firstChunkSent = true;

    const urlPromise = fetchNeuralAudioUrl(
      spoken,
      this.voice,
      this.rate,
      this.abortCtrl.signal
    );
    this.queue.push({ spoken, urlPromise });

    if (!this.playing) {
      void this.drain();
    }
  }

  private async drain() {
    if (this.playing) return;
    this.playing = true;
    this.onSpeakingChange?.(true);

    try {
      while (this.active && this.queue.length > 0) {
        const item = this.queue.shift()!;
        try {
          const url = await item.urlPromise;
          if (!this.active) break;
          await new Promise<void>((resolve) => {
            const audio = new Audio(url);
            audio.playbackRate = this.rate;
            this.currentAudio = audio;
            activeAudio = audio;
            audio.onended = () => {
              if (this.currentAudio === audio) this.currentAudio = null;
              if (activeAudio === audio) activeAudio = null;
              resolve();
            };
            audio.onerror = () => {
              if (this.currentAudio === audio) this.currentAudio = null;
              if (activeAudio === audio) activeAudio = null;
              resolve();
            };
            void audio.play().catch(() => {
              if (this.currentAudio === audio) this.currentAudio = null;
              if (activeAudio === audio) activeAudio = null;
              resolve();
            });
          });
        } catch {
          if (!this.active) break;
          await new Promise<void>((resolve) => {
            fallbackBrowserSpeak(item.spoken, this.rate, undefined, resolve);
          });
        }
      }
    } finally {
      this.playing = false;
      this.onSpeakingChange?.(false);
    }
  }
}
