'use client';

const PIECE_WORDS: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
};

/**
 * Converts chess notation and markdown into natural spoken English
 * so Web Speech TTS sounds like a real chess coach instead of reading punctuation.
 */
export function chessTextToSpeech(input: string): string {
  // If text contains Arabic, strip markdown/move numbers only and keep Arabic natural
  if (/[\u0600-\u06FF]/.test(input)) {
    return input
      .replace(/[*_`#>]+/g, ' ')
      .replace(/\b\d+\.\.\./g, ' ')
      .replace(/\b\d+\./g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  let s = input
    // Strip markdown formatting
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[-•]\s+/gm, '')
    // Mate scores like M3, -M2
    .replace(/(-?)M(\d+)\b/g, (_, sign, n) => `${sign ? 'Black ' : 'White '}mate in ${n}`)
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
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim();

  // Clean stray double commas/periods
  s = s.replace(/\s+([,.!?])/g, '$1').replace(/,{2,}/g, ',');
  return s;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopAllSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function pickVoice(text: string): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const isArabic = /[\u0600-\u06FF]/.test(text);
  if (isArabic) {
    return voices.find((v) => v.lang.toLowerCase().startsWith('ar')) ?? null;
  }

  return (
    voices.find((v) => /natural|neural|samantha|google us english/i.test(v.name) && v.lang.startsWith('en')) ??
    voices.find((v) => v.lang === 'en-US') ??
    voices.find((v) => v.lang.startsWith('en')) ??
    voices[0]
  );
}

export function speakText(
  rawText: string,
  options?: {
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
  }
): void {
  if (!isSpeechSupported()) return;
  const spoken = chessTextToSpeech(rawText);
  if (!spoken) return;

  stopAllSpeech();
  const utter = new SpeechSynthesisUtterance(spoken);
  utter.rate = options?.rate ?? 1.05;
  utter.pitch = 1.0;

  const voice = pickVoice(spoken);
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else {
    utter.lang = /[\u0600-\u06FF]/.test(spoken) ? 'ar-EG' : 'en-US';
  }

  if (options?.onStart) utter.onstart = options.onStart;
  if (options?.onEnd) {
    utter.onend = options.onEnd;
    utter.onerror = options.onEnd;
  }

  try {
    window.speechSynthesis.speak(utter);
  } catch {
    options?.onEnd?.();
  }
}

/**
 * Buffers streamed LLM text chunks and speaks each completed sentence
 * immediately so the coach talks in real time while writing.
 */
export class StreamingSpeechQueue {
  private buffer = '';
  private rate: number;
  private active = true;
  private pending = 0;
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(options?: { rate?: number; onSpeakingChange?: (speaking: boolean) => void }) {
    this.rate = options?.rate ?? 1.05;
    this.onSpeakingChange = options?.onSpeakingChange;
  }

  public setRate(rate: number) {
    this.rate = rate;
  }

  public pushDelta(delta: string) {
    if (!this.active || !isSpeechSupported()) return;
    this.buffer += delta;

    // Split on sentence boundaries (. ! ? or newline) when followed by whitespace/end
    const match = this.buffer.match(/^([\s\S]*?(?:[.!?]+(?=\s|\n)|[\n]{2,}))([\s\S]*)$/);
    if (match) {
      const sentence = match[1].trim();
      this.buffer = match[2];
      if (sentence.length >= 6) {
        this.enqueue(sentence);
      }
    }
  }

  public flush() {
    if (!this.active || !isSpeechSupported()) return;
    const tail = this.buffer.trim();
    this.buffer = '';
    if (tail.length > 0) {
      this.enqueue(tail);
    }
  }

  public cancel() {
    this.active = false;
    this.buffer = '';
    this.pending = 0;
    this.onSpeakingChange?.(false);
    stopAllSpeech();
  }

  private enqueue(rawSentence: string) {
    const spoken = chessTextToSpeech(rawSentence);
    if (!spoken || spoken.length < 2) return;

    const utter = new SpeechSynthesisUtterance(spoken);
    utter.rate = this.rate;
    const voice = pickVoice(spoken);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = /[\u0600-\u06FF]/.test(spoken) ? 'ar-EG' : 'en-US';
    }

    this.pending += 1;
    if (this.pending === 1) {
      this.onSpeakingChange?.(true);
    }

    const done = () => {
      this.pending = Math.max(0, this.pending - 1);
      if (this.pending === 0) {
        this.onSpeakingChange?.(false);
      }
    };

    utter.onend = done;
    utter.onerror = done;

    try {
      window.speechSynthesis.speak(utter);
    } catch {
      done();
    }
  }
}
