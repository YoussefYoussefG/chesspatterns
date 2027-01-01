import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface VoiceMapping {
  geminiVoice: string;
  googleLocale: string;
}

const VOICE_MAP: Record<string, VoiceMapping> = {
  aoede: { geminiVoice: 'Aoede', googleLocale: 'en-US' },
  kore: { geminiVoice: 'Kore', googleLocale: 'en-GB' },
  puck: { geminiVoice: 'Puck', googleLocale: 'en-AU' },
  fenrir: { geminiVoice: 'Fenrir', googleLocale: 'en-US' },
  arabic: { geminiVoice: 'Aoede', googleLocale: 'ar' },
};

const MAX_TEXT_LENGTH = 2200;
const MAX_CACHE_ENTRIES = 40;

interface CachedAudio {
  buf: Buffer;
  contentType: string;
  engine: string;
}

const audioCache = new Map<string, CachedAudio>();

function getCachedAudio(key: string): CachedAudio | null {
  const hit = audioCache.get(key);
  if (!hit) return null;
  audioCache.delete(key);
  audioCache.set(key, hit);
  return hit;
}

function setCachedAudio(key: string, entry: CachedAudio) {
  audioCache.set(key, entry);
  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldest = audioCache.keys().next().value;
    if (oldest) audioCache.delete(oldest);
  }
}

function splitIntoTtsChunks(text: string, maxLen = 175): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen);
    // Prefer sentence boundary, then comma/semicolon, then space
    let splitIdx = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? '),
      slice.lastIndexOf('؟ ')
    );
    if (splitIdx < Math.floor(maxLen * 0.4)) {
      splitIdx = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '), slice.lastIndexOf('، '));
    }
    if (splitIdx < Math.floor(maxLen * 0.35)) {
      splitIdx = slice.lastIndexOf(' ');
    }
    if (splitIdx <= 0) {
      splitIdx = maxLen;
    } else {
      splitIdx += 1;
    }
    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

async function synthesizeWithGemini(
  text: string,
  geminiVoice: string,
  apiKey: string
): Promise<Buffer> {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'warm, natural, conversational chess coach',
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ voice: geminiVoice }],
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini TTS HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    output_audio?: { data?: string };
  };
  const b64 = json.output_audio?.data;
  if (!b64) {
    throw new Error('Gemini TTS returned no audio data.');
  }
  return Buffer.from(b64, 'base64');
}

async function synthesizeWithGoogleNatural(text: string, locale: string): Promise<Buffer> {
  const chunks = splitIntoTtsChunks(text, 175);
  if (chunks.length === 0) {
    throw new Error('No speakable text.');
  }

  const buffers: Buffer[] = [];
  const WAVE_SIZE = 3;

  for (let i = 0; i < chunks.length; i += WAVE_SIZE) {
    const wave = chunks.slice(i, i + WAVE_SIZE);
    const waveBuffers = await Promise.all(
      wave.map(async (chunk) => {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
          locale
        )}&q=${encodeURIComponent(chunk)}`;
        const res = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
          },
        });
        if (!res.ok) {
          throw new Error(`Google TTS HTTP ${res.status}`);
        }
        const ab = await res.arrayBuffer();
        return Buffer.from(ab);
      })
    );
    buffers.push(...waveBuffers);
  }

  const combined = Buffer.concat(buffers);
  if (combined.byteLength === 0) {
    throw new Error('Empty audio payload.');
  }
  return combined;
}

export async function POST(request: Request) {
  let body: { text?: unknown; voice?: unknown };
  try {
    body = (await request.json()) as { text?: unknown; voice?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return NextResponse.json({ error: 'Text is required.' }, { status: 400 });
  }
  const text = rawText.slice(0, MAX_TEXT_LENGTH);

  const requestedVoice =
    typeof body.voice === 'string' && body.voice in VOICE_MAP ? body.voice : 'aoede';
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  const voiceKey = hasArabic ? 'arabic' : requestedVoice;
  const mapping = VOICE_MAP[voiceKey];

  const geminiKey = (
    request.headers.get('x-gemini-api-key') ||
    process.env.GEMINI_API_KEY ||
    ''
  ).trim();

  const cacheTier = geminiKey ? 'gemini' : 'google';
  const cacheKey = `${cacheTier}|${voiceKey}|${text}`;
  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return new NextResponse(new Uint8Array(cached.buf), {
      status: 200,
      headers: {
        'Content-Type': cached.contentType,
        'Cache-Control': 'public, max-age=3600',
        'X-TTS-Engine': cached.engine,
        'X-TTS-Cache': 'HIT',
      },
    });
  }

  // Tier 1: Gemini 3.8 Flash-Lite Studio TTS when a Gemini key is provided
  if (geminiKey) {
    try {
      const wavBuf = await synthesizeWithGemini(text, mapping.geminiVoice, geminiKey);
      const entry: CachedAudio = {
        buf: wavBuf,
        contentType: 'audio/wav',
        engine: 'gemini-3.8-flash-lite-tts',
      };
      setCachedAudio(cacheKey, entry);
      return new NextResponse(new Uint8Array(wavBuf), {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=3600',
          'X-TTS-Engine': entry.engine,
          'X-TTS-Cache': 'MISS',
        },
      });
    } catch {
      // Smoothly fall through to zero-config natural Google TTS
    }
  }

  // Tier 2: Zero-config natural Google TTS MP3
  try {
    const mp3Buf = await synthesizeWithGoogleNatural(text, mapping.googleLocale);
    const entry: CachedAudio = {
      buf: mp3Buf,
      contentType: 'audio/mpeg',
      engine: 'google-natural',
    };
    setCachedAudio(`google|${voiceKey}|${text}`, entry);
    return new NextResponse(new Uint8Array(mp3Buf), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=3600',
        'X-TTS-Engine': entry.engine,
        'X-TTS-Cache': 'MISS',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TTS synthesis failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
