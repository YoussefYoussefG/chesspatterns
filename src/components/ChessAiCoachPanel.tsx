'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import {
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getProviderDisplayLabel,
  getStoredUserGeminiKey,
  setStoredUserGeminiKey,
  streamChessCoachResponse,
  type CoachProviderMode,
} from '@/lib/chessAi';
import type {
  ChessCoachContext,
  ChessCoachEndgameContext,
  ChessCoachStructureContext,
} from '@/lib/chessContext';
import {
  isSpeechSupported,
  speakText,
  stopAllSpeech,
  StreamingSpeechQueue,
  VOICE_PRESETS,
  type VoicePresetId,
} from '@/lib/chessSpeech';
import {
  formatEvalScore,
  useStockfishEval,
  type EngineLine,
} from '@/lib/stockfish';

const VOICE_ENABLED_KEY = 'chesspatterns:voice-coach';
const VOICE_RATE_KEY = 'chesspatterns:voice-rate';
const VOICE_PRESET_KEY = 'chesspatterns:voice-preset';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  mode?: CoachProviderMode;
  fallbackNote?: string;
}

interface ChessAiCoachPanelProps {
  fen: string;
  moduleLabel: string;
  title?: string;
  openingName?: string;
  lastMoveSan?: string;
  disabledReason?: string;
  structureContext?: ChessCoachStructureContext;
  endgameContext?: ChessCoachEndgameContext;
  onPreviewMoveArrow?: (move: [Key, Key] | null) => void;
}

const QUICK_PROMPTS = [
  { label: 'Why best move?', prompt: 'Why is Stockfish\'s top move best here, and what does it accomplish?' },
  { label: "What's the threat?", prompt: 'What is the opponent threatening in this position if I ignore them?' },
  { label: 'Winning plan', prompt: 'What is the concrete winning idea or key plan for the side to move?' },
  { label: 'Opening / target', prompt: 'What is the main target of this opening or pawn structure?' },
] as const;

function renderFormattedText(text: string): React.ReactNode {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;

    const lines = trimmed.split('\n');
    const isBulletList = lines.every((l) => /^[-•*]\s+/.test(l.trim()));

    const renderInline = (str: string) => {
      const parts = str.split(/(\*\*[^*]+\*\*)/g);
      return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      });
    };

    if (isBulletList) {
      return (
        <ul key={bIdx} className="list-disc pl-4 space-y-1">
          {lines.map((l, lIdx) => (
            <li key={lIdx} className="leading-relaxed">
              {renderInline(l.trim().replace(/^[-•*]\s+/, ''))}
            </li>
          ))}
        </ul>
      );
    }

    return (
      <p key={bIdx} className="leading-relaxed">
        {lines.map((l, lIdx) => (
          <React.Fragment key={lIdx}>
            {lIdx > 0 && <br />}
            {renderInline(l)}
          </React.Fragment>
        ))}
      </p>
    );
  });
}

export function ChessAiCoachPanel({
  fen,
  moduleLabel,
  title,
  openingName,
  lastMoveSan,
  disabledReason,
  structureContext,
  endgameContext,
  onPreviewMoveArrow,
}: ChessAiCoachPanelProps) {
  const isDisabled = Boolean(disabledReason);
  const { evaluation } = useStockfishEval(isDisabled ? null : fen, !isDisabled, 14);
  const engineLines = evaluation?.lines ?? [];

  // Voice Coach Switch (persisted)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1.0);
  const [voicePreset, setVoicePreset] = useState<VoicePresetId>('aoede');
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Settings popover (optional user Gemini key + voice speed)
  const [showSettings, setShowSettings] = useState(false);
  const [userKeyDraft, setUserKeyDraft] = useState('');
  const [keySavedFlash, setKeySavedFlash] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeMode, setActiveMode] = useState<CoachProviderMode>('gemini-3.8-flash');

  // Optional Voice Input (SpeechRecognition)
  const [micSupported, setMicSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const speechQueueRef = useRef<StreamingSpeechQueue | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const prevFenRef = useRef(fen);

  useEffect(() => {
    setSpeechSupported(isSpeechSupported());
    if (typeof window !== 'undefined') {
      const w = window as unknown as Record<string, unknown>;
      setMicSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
      try {
        if (window.localStorage.getItem(VOICE_ENABLED_KEY) === '1') setVoiceEnabled(true);
        const savedRate = Number(window.localStorage.getItem(VOICE_RATE_KEY));
        if (Number.isFinite(savedRate) && savedRate >= 0.8 && savedRate <= 1.5) {
          setVoiceRate(savedRate);
        }
        const savedPreset = window.localStorage.getItem(VOICE_PRESET_KEY) as VoicePresetId | null;
        if (savedPreset && VOICE_PRESETS.some((p) => p.id === savedPreset)) {
          setVoicePreset(savedPreset);
        }
      } catch {
        // ignore
      }
      setUserKeyDraft(getStoredUserGeminiKey());
    }

    return () => {
      abortRef.current?.abort();
      speechQueueRef.current?.cancel();
      stopAllSpeech();
      recognitionRef.current?.stop();
    };
  }, []);

  // Stop active speech / stream cleanly if the user navigates to a new position
  useEffect(() => {
    if (prevFenRef.current !== fen) {
      prevFenRef.current = fen;
      abortRef.current?.abort();
      speechQueueRef.current?.cancel();
      stopAllSpeech();
      setIsGenerating(false);
      setIsSpeaking(false);
      setSpeakingMessageId(null);
      onPreviewMoveArrow?.(null);
    }
  }, [fen, onPreviewMoveArrow]);

  // Auto-scroll chat feed
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(VOICE_ENABLED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (!next) {
        speechQueueRef.current?.cancel();
        stopAllSpeech();
        setIsSpeaking(false);
        setSpeakingMessageId(null);
      }
      return next;
    });
  }, []);

  const handleRateChange = useCallback((rate: number) => {
    setVoiceRate(rate);
    speechQueueRef.current?.setRate(rate);
    try {
      window.localStorage.setItem(VOICE_RATE_KEY, String(rate));
    } catch {
      // ignore
    }
  }, []);

  const handleVoicePresetChange = useCallback((preset: VoicePresetId) => {
    setVoicePreset(preset);
    speechQueueRef.current?.setVoice(preset);
    try {
      window.localStorage.setItem(VOICE_PRESET_KEY, preset);
    } catch {
      // ignore
    }
  }, []);

  const handleSaveKey = useCallback(() => {
    setStoredUserGeminiKey(userKeyDraft);
    setKeySavedFlash(true);
    window.setTimeout(() => setKeySavedFlash(false), 1500);
  }, [userKeyDraft]);

  const coachContext: ChessCoachContext = useMemo(
    () => ({
      fen,
      moduleLabel,
      title,
      openingName,
      lastMoveSan,
      lines: engineLines,
      evalLabel: evaluation ? formatEvalScore(evaluation) : undefined,
      structureContext,
      endgameContext,
    }),
    [
      fen,
      moduleLabel,
      title,
      openingName,
      lastMoveSan,
      engineLines,
      evaluation,
      structureContext,
      endgameContext,
    ]
  );

  const sendQuestion = useCallback(
    async (rawQuestion: string, focusLine?: EngineLine) => {
      const question = rawQuestion.trim();
      if (!question || isDisabled) return;

      // Cancel any previous in-flight response or speech
      abortRef.current?.abort();
      speechQueueRef.current?.cancel();
      stopAllSpeech();
      setIsSpeaking(false);
      setSpeakingMessageId(null);

      const controller = new AbortController();
      abortRef.current = controller;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const placeholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        text: '',
        streaming: true,
      };

      const historySnapshot = messages
        .filter((m) => !m.streaming && m.text.trim())
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMsg, placeholder]);
      setInput('');
      setIsGenerating(true);

      let queue: StreamingSpeechQueue | null = null;
      if (voiceEnabled && speechSupported) {
        queue = new StreamingSpeechQueue({
          voice: voicePreset,
          rate: voiceRate,
          onSpeakingChange: (speaking) => {
            setIsSpeaking(speaking);
            setSpeakingMessageId(speaking ? assistantId : null);
          },
        });
        speechQueueRef.current = queue;
      }

      try {
        const res = await streamChessCoachResponse({
          context: coachContext,
          question,
          history: historySnapshot,
          focusLine,
          signal: controller.signal,
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + delta } : m))
            );
            queue?.pushDelta(delta);
          },
        });

        if (!controller.signal.aborted) {
          queue?.flush();
          setActiveMode(res.mode);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: m.text || res.text,
                    streaming: false,
                    mode: res.mode,
                    fallbackNote: res.fallbackNote,
                  }
                : m
            )
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: m.text || 'Unable to generate explanation right now. Please try again.',
                    streaming: false,
                  }
                : m
            )
          );
        }
      } finally {
        if (abortRef.current === controller) {
          setIsGenerating(false);
        }
      }
    },
    [coachContext, isDisabled, messages, speechSupported, voiceEnabled, voicePreset, voiceRate]
  );

  const handleStopAll = useCallback(() => {
    abortRef.current?.abort();
    speechQueueRef.current?.cancel();
    stopAllSpeech();
    setIsGenerating(false);
    setIsSpeaking(false);
    setSpeakingMessageId(null);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  }, []);

  const handleReplayMessage = useCallback(
    (msg: ChatMessage) => {
      if (speakingMessageId === msg.id) {
        stopAllSpeech();
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        return;
      }
      speechQueueRef.current?.cancel();
      speakText(msg.text, {
        voice: voicePreset,
        rate: voiceRate,
        onStart: () => {
          setIsSpeaking(true);
          setSpeakingMessageId(msg.id);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        },
      });
    },
    [speakingMessageId, voicePreset, voiceRate]
  );

  const handleToggleMic = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return;

    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }, [isListening]);

  return (
    <div className="space-y-3">
      {/* 1. Stockfish Top 3 Lines Card */}
      <div className="rounded-xl border border-white/10 bg-[#151821] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <span
              className={`h-2 w-2 rounded-full ${
                isDisabled
                  ? 'bg-slate-600'
                  : evaluation?.loading
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-emerald-400'
              }`}
            />
            <span>Stockfish MultiPV</span>
            {!isDisabled && evaluation && evaluation.depth > 0 && (
              <span className="font-mono text-[10px] font-medium text-slate-400">
                D:{evaluation.depth}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Top 3 Lines
          </span>
        </div>

        {isDisabled ? (
          <div className="rounded-lg border border-white/5 bg-[#0f1115] px-3 py-2 text-[11px] text-slate-400">
            {disabledReason} — switch off Skeleton Mode to inspect top engine lines and ask the AI
            coach.
          </div>
        ) : engineLines.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-[#0f1115] px-3 py-2.5 text-[11px] text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            Calculating top 3 candidate moves...
          </div>
        ) : (
          <div className="space-y-1.5">
            {engineLines.slice(0, 3).map((ln) => {
              const badge = ln.multipv === 1 ? '★ BEST' : ln.multipv === 2 ? '2nd' : '3rd';
              const badgeColor =
                ln.multipv === 1
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-white/5 text-slate-400 border-white/10';
              const scoreColor =
                ln.mate !== null
                  ? ln.mate > 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                  : (ln.cp ?? 0) >= 50
                    ? 'text-emerald-300'
                    : (ln.cp ?? 0) <= -50
                      ? 'text-rose-300'
                      : 'text-slate-200';

              return (
                <div
                  key={ln.multipv}
                  onMouseEnter={() => {
                    if (ln.firstMoveUci.length >= 4) {
                      onPreviewMoveArrow?.([
                        ln.firstMoveUci.slice(0, 2) as Key,
                        ln.firstMoveUci.slice(2, 4) as Key,
                      ]);
                    }
                  }}
                  onMouseLeave={() => onPreviewMoveArrow?.(null)}
                  className="rounded-lg border border-white/8 bg-[#0f1115] px-2.5 py-2 hover:border-violet-400/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${badgeColor}`}
                      >
                        {badge}
                      </span>
                      <span className={`shrink-0 font-mono text-xs font-bold ${scoreColor}`}>
                        {ln.scoreLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void sendQuestion(
                          `Explain why ${ln.firstMoveSan} (${ln.scoreLabel}) is played here, what threat it answers or creates, and the winning idea behind ${ln.formattedPv || ln.firstMoveSan}.`,
                          ln
                        )
                      }
                      className="shrink-0 inline-flex items-center gap-1 rounded-md border border-violet-400/40 bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200 hover:bg-violet-500/35 transition-colors cursor-pointer"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      Explain
                    </button>
                  </div>
                  <div className="mt-1 truncate text-[11px] font-mono text-slate-300">
                    <span className="font-bold text-white mr-1.5">{ln.firstMoveSan}</span>
                    <span className="text-slate-400">{ln.formattedPv}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Ask Chess AI Chat + Voice Coach Switch */}
      <div className="rounded-xl border border-white/10 bg-[#151821] p-3.5 space-y-2.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="h-3.5 w-3.5 text-violet-400 shrink-0" />
            <span className="text-xs font-semibold text-white">Ask Chess AI</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Position attached
            </span>
          </div>

          <div className="flex items-center gap-1">
            {speechSupported && (
              <button
                type="button"
                role="switch"
                aria-checked={voiceEnabled}
                onClick={handleToggleVoice}
                title={voiceEnabled ? 'Voice Coach ON — replies will be spoken aloud' : 'Voice Coach OFF — click to speak replies aloud'}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  voiceEnabled
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                {voiceEnabled ? (
                  <Volume2 className={`h-3 w-3 ${isSpeaking ? 'animate-pulse text-emerald-300' : ''}`} />
                ) : (
                  <VolumeX className="h-3 w-3" />
                )}
                <span>
                  {voiceEnabled
                    ? isSpeaking
                      ? `${VOICE_PRESETS.find((p) => p.id === voicePreset)?.label ?? 'Aoede'} · Speaking`
                      : 'Speak ON'
                    : 'Speak'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-label="AI Coach settings"
              className="rounded-md border border-white/10 bg-white/5 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <Settings className="h-3 w-3" />
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  handleStopAll();
                  setMessages([]);
                }}
                aria-label="Clear chat"
                className="rounded-md border border-white/10 bg-white/5 p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Settings Popover (Optional BYOK Gemini key + Voice speed) */}
        {showSettings && (
          <div className="rounded-lg border border-white/10 bg-[#0f1115] p-2.5 space-y-2.5 text-[11px]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-medium">Coach Voice</span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                  Studio / Natural
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {VOICE_PRESETS.map((preset) => {
                  const active = voicePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleVoicePresetChange(preset.id)}
                      className={`rounded-md border px-2 py-1 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-violet-400/60 bg-violet-500/20 text-white'
                          : 'border-white/10 bg-[#151821] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-[10px] font-semibold leading-tight">{preset.label}</div>
                      <div className="text-[9px] text-slate-400 leading-tight truncate">
                        {preset.tag}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 font-medium">Voice Speed</span>
              <div className="inline-flex rounded border border-white/10 bg-[#151821] p-0.5">
                {[0.95, 1.0, 1.15].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRateChange(r)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                      Math.abs(voiceRate - r) < 0.01
                        ? 'bg-violet-500/25 text-violet-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {r.toFixed(r === 1 ? 1 : 2).replace(/0$/, '')}x
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-slate-400 font-medium">
                <KeyRound className="h-3 w-3 text-amber-400" />
                Optional Gemini API Key (local only)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  value={userKeyDraft}
                  onChange={(e) => setUserKeyDraft(e.target.value)}
                  placeholder="AIza... (optional)"
                  className="flex-1 min-w-0 rounded border border-white/10 bg-[#151821] px-2 py-1 font-mono text-[10px] text-slate-200 placeholder:text-slate-600 focus:border-violet-400/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveKey}
                  className="rounded bg-violet-500/80 px-2 py-1 text-[10px] font-semibold text-white hover:bg-violet-400 cursor-pointer"
                >
                  {keySavedFlash ? 'Saved' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q.label}
              type="button"
              disabled={isDisabled || isGenerating}
              onClick={() => void sendQuestion(q.prompt, engineLines[0])}
              className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-slate-300 hover:border-violet-400/40 hover:text-violet-200 disabled:opacity-40 transition-colors cursor-pointer"
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* Chat Feed */}
        <div
          ref={scrollRef}
          className="max-h-[300px] overflow-y-auto space-y-2 pr-0.5"
        >
          {messages.length === 0 ? (
            <div className="rounded-lg border border-white/5 bg-[#0f1115] p-3 text-[11px] leading-relaxed text-slate-400">
              Ask why any move is played, what the opponent threatens, or the target of this
              opening. Turn on <strong className="text-emerald-300">Speak</strong> to hear the
              coach talk aloud while writing!
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-lg border p-2.5 text-[11px] space-y-1.5 ${
                  msg.role === 'user'
                    ? 'border-violet-500/30 bg-violet-500/10 text-violet-100 ml-4'
                    : 'border-white/8 bg-[#0f1115] text-slate-200 mr-1'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <>
                    <div className="space-y-2">
                      {msg.text ? (
                        renderFormattedText(msg.text)
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-slate-400">
                          <Loader2 className="h-3 w-3 animate-spin text-violet-400" />
                          Analyzing position...
                        </span>
                      )}
                    </div>
                    {!msg.streaming && msg.text && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/5 text-[10px] text-slate-500">
                        <span>{msg.mode ? getProviderDisplayLabel(msg.mode) : getProviderDisplayLabel(activeMode)}</span>
                        {speechSupported && (
                          <button
                            type="button"
                            onClick={() => handleReplayMessage(msg)}
                            className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-300 cursor-pointer"
                          >
                            {speakingMessageId === msg.id ? (
                              <>
                                <Square className="h-2.5 w-2.5 fill-current" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3 w-3" />
                                Listen
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                    {msg.fallbackNote && !msg.streaming && (
                      <div className="text-[10px] text-amber-300/80 leading-snug">
                        {msg.fallbackNote}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="leading-relaxed">{msg.text}</p>
                )}
              </div>
            ))
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isDisabled}
            placeholder={
              isDisabled
                ? 'Exit Skeleton Mode to ask AI...'
                : 'Ask why a move works, threats, or plans...'
            }
            className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0f1115] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400/60 focus:outline-none disabled:opacity-50"
          />

          {micSupported && !isDisabled && (
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isListening ? 'Stop voice input' : 'Ask by voice'}
              className={`rounded-lg border p-2 transition-colors cursor-pointer ${
                isListening
                  ? 'border-rose-400/60 bg-rose-500/20 text-rose-300 animate-pulse'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          )}

          {isGenerating || isSpeaking ? (
            <button
              type="button"
              onClick={handleStopAll}
              aria-label="Stop response"
              className="rounded-lg border border-rose-400/50 bg-rose-500/20 p-2 text-rose-200 hover:bg-rose-500/30 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={isDisabled || !input.trim()}
              aria-label="Send question"
              className="rounded-lg bg-violet-500 p-2 text-white hover:bg-violet-400 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
