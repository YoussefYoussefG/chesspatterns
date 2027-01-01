'use client';

import { useEffect, useRef, useState } from 'react';
import { Chess, validateFen } from 'chess.js';

export interface EngineLine {
  multipv: number; // 1 | 2 | 3
  cp: number | null; // centipawns from White's perspective
  mate: number | null; // mate in N from White's perspective (+White mates, -Black mates)
  scoreLabel: string;
  uciMoves: string[];
  sanMoves: string[];
  firstMoveSan: string;
  firstMoveUci: string;
  formattedPv: string; // e.g. "2...Nf6 3. Nf3 d5 4. Bd3 c5"
  depth: number;
}

export interface StockfishEval {
  cp: number | null; // centipawns from White's perspective
  mate: number | null; // mate in N from White's perspective (+White mates, -Black mates)
  isCheckmate?: 'w' | 'b'; // winning side if position is already checkmate
  depth: number;
  bestMove?: string; // UCI e.g. 'd4d5'
  pv?: string;
  lines?: EngineLine[];
  loading: boolean;
}

const DEFAULT_TARGET_DEPTH = 14;
const DEFAULT_MULTIPV = 3;
const MAX_PV_PLIES = 8;

const INFO_DEPTH_RE = /\bdepth\s+(\d+)/;
const INFO_MULTIPV_RE = /\bmultipv\s+(\d+)/;
const INFO_SCORE_RE = /\bscore\s+(cp|mate)\s+(-?\d+)/;
const INFO_PV_RE = /\bpv\s+(.+)$/;

function getCacheKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function formatLineScore(cp: number | null, mate: number | null): string {
  if (mate !== null) {
    if (mate === 0) return '#';
    return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  }
  if (cp !== null) {
    const pawns = cp / 100;
    if (Math.abs(pawns) < 0.05) return '0.00';
    return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
  }
  return '0.00';
}

function uciListToSanPv(
  fen: string,
  uciMoves: string[]
): { sanMoves: string[]; formattedPv: string } {
  const sanMoves: string[] = [];
  const parts: string[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { sanMoves: [], formattedPv: '' };
  }

  const limit = Math.min(MAX_PV_PLIES, uciMoves.length);
  for (let i = 0; i < limit; i += 1) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length === 5 ? uci[4] : undefined;
    const turnBefore = chess.turn();
    const moveNumber = chess.moveNumber();
    try {
      const m = chess.move({
        from,
        to,
        ...(promotion ? { promotion } : {}),
      });
      if (!m) break;
      sanMoves.push(m.san);
      if (turnBefore === 'w') {
        parts.push(`${moveNumber}. ${m.san}`);
      } else if (i === 0) {
        parts.push(`${moveNumber}...${m.san}`);
      } else {
        parts.push(m.san);
      }
    } catch {
      break;
    }
  }

  return { sanMoves, formattedPv: parts.join(' ') };
}

/**
 * Flips the active side to move (clearing en-passant) when not in check
 * so callers can probe what the opponent threatens if given a free tempo.
 */
export function computeNullMoveThreatFen(fen: string): string | null {
  if (!validateFen(fen).ok) return null;
  try {
    const c = new Chess(fen);
    if (c.inCheck() || c.isGameOver()) return null;
    const fields = fen.trim().split(/\s+/);
    if (fields.length < 4) return null;
    fields[1] = fields[1] === 'w' ? 'b' : 'w';
    fields[3] = '-';
    const next = fields.join(' ');
    return validateFen(next).ok ? next : null;
  } catch {
    return null;
  }
}

/**
 * Lichess-style sigmoid converting centipawns (White's perspective) into a
 * visual white bar fill percentage clamped to [4, 96].
 */
export function evalToWhitePercent(ev: StockfishEval | null): number {
  if (!ev) return 50;
  if (ev.isCheckmate === 'w') return 100;
  if (ev.isCheckmate === 'b') return 0;
  if (ev.mate !== null) {
    return ev.mate > 0 ? 100 : 0;
  }
  if (ev.cp !== null) {
    const winProb = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * ev.cp)) - 1);
    return Math.max(4, Math.min(96, winProb));
  }
  return 50;
}

export function formatEvalScore(ev: StockfishEval | null): string {
  if (!ev) return '0.0';
  if (ev.isCheckmate) return '#';
  if (ev.mate !== null) {
    if (ev.mate === 0) return '#';
    return ev.mate > 0 ? `M${ev.mate}` : `-M${Math.abs(ev.mate)}`;
  }
  if (ev.cp !== null) {
    const pawns = ev.cp / 100;
    if (Math.abs(pawns) < 0.05) return '0.0';
    return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
  }
  return '0.0';
}

interface Subscriber {
  id: number;
  fen: string;
  key: string;
  targetDepth: number;
  onUpdate: (ev: StockfishEval) => void;
}

interface ActiveSearch {
  fen: string;
  key: string;
  sign: 1 | -1;
  targetDepth: number;
  linesByPv: Map<number, EngineLine>;
  lastEval: StockfishEval;
}

class StockfishEngine {
  private worker: Worker | null = null;
  private failed = false;
  private waitingReadyOk = false;
  private activeSearch: ActiveSearch | null = null;
  private queuedSearch: ActiveSearch | null = null;
  private subSeq = 0;
  private subscribers = new Map<number, Subscriber>();
  private cache = new Map<string, StockfishEval>();

  private ensureWorker(): boolean {
    if (typeof window === 'undefined' || this.failed) return false;
    if (this.worker) return true;

    try {
      const worker = new Worker('/stockfish/stockfish.wasm.js');
      worker.onmessage = (e: MessageEvent<string>) => {
        this.handleLine(typeof e.data === 'string' ? e.data : String(e.data ?? ''));
      };
      worker.onerror = () => {
        this.failed = true;
        this.worker = null;
        this.activeSearch = null;
        this.queuedSearch = null;
      };
      this.worker = worker;
      this.waitingReadyOk = true;
      worker.postMessage('uci');
      worker.postMessage(`setoption name MultiPV value ${DEFAULT_MULTIPV}`);
      worker.postMessage('isready');
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  private emitToSubscribers(key: string, ev: StockfishEval) {
    for (const sub of this.subscribers.values()) {
      if (sub.key === key) {
        sub.onUpdate(ev);
      }
    }
  }

  private buildEvalFromLines(search: ActiveSearch, loading: boolean, fallbackBest?: string): StockfishEval {
    const sortedLines = Array.from(search.linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
    const top = sortedLines[0];
    const maxDepth = sortedLines.reduce((acc, l) => Math.max(acc, l.depth), search.lastEval.depth);
    return {
      cp: top ? top.cp : search.lastEval.cp,
      mate: top ? top.mate : search.lastEval.mate,
      depth: maxDepth,
      bestMove: top?.firstMoveUci ?? fallbackBest ?? search.lastEval.bestMove,
      pv: top?.firstMoveUci ?? search.lastEval.pv,
      lines: sortedLines,
      loading,
    };
  }

  private handleLine(line: string) {
    if (line === 'readyok') {
      this.waitingReadyOk = false;
      if (this.queuedSearch && this.worker) {
        this.activeSearch = this.queuedSearch;
        this.queuedSearch = null;
        this.worker.postMessage(`position fen ${this.activeSearch.fen}`);
        this.worker.postMessage(`go depth ${this.activeSearch.targetDepth}`);
      }
      return;
    }

    const search = this.activeSearch;
    if (!search || this.waitingReadyOk) return;

    if (
      line.startsWith('info ') &&
      line.includes(' score ') &&
      !line.includes('lowerbound') &&
      !line.includes('upperbound')
    ) {
      const depthMatch = INFO_DEPTH_RE.exec(line);
      const scoreMatch = INFO_SCORE_RE.exec(line);
      if (!depthMatch || !scoreMatch) return;

      const depth = Number(depthMatch[1]);
      const multipvMatch = INFO_MULTIPV_RE.exec(line);
      const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
      if (multipv < 1 || multipv > DEFAULT_MULTIPV) return;

      const prevLine = search.linesByPv.get(multipv);
      if (prevLine && depth < prevLine.depth) return;

      const kind = scoreMatch[1];
      const rawVal = Number(scoreMatch[2]) * search.sign;
      const cp = kind === 'cp' ? rawVal : null;
      const mate = kind === 'mate' ? rawVal : null;

      const pvMatch = INFO_PV_RE.exec(line);
      const uciMoves = pvMatch ? pvMatch[1].trim().split(/\s+/).filter(Boolean) : [];
      const { sanMoves, formattedPv } = uciListToSanPv(search.fen, uciMoves);

      const engineLine: EngineLine = {
        multipv,
        cp,
        mate,
        scoreLabel: formatLineScore(cp, mate),
        uciMoves,
        sanMoves,
        firstMoveSan: sanMoves[0] ?? uciMoves[0] ?? '',
        firstMoveUci: uciMoves[0] ?? '',
        formattedPv,
        depth,
      };
      search.linesByPv.set(multipv, engineLine);

      // Emit on PV1 updates or when new deeper multipv lines fill in
      const nextEval = this.buildEvalFromLines(search, depth < search.targetDepth);
      search.lastEval = nextEval;
      if (multipv === 1 || nextEval.lines?.length) {
        this.emitToSubscribers(search.key, nextEval);
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const best = line.split(/\s+/)[1];
      const finalEval = this.buildEvalFromLines(
        search,
        false,
        best && best !== '(none)' ? best : undefined
      );
      this.cache.set(search.key, finalEval);
      this.emitToSubscribers(search.key, finalEval);
      this.activeSearch = null;
    }
  }

  public isUnavailable(): boolean {
    return this.failed;
  }

  public getCached(fen: string): StockfishEval | null {
    return this.cache.get(getCacheKey(fen)) ?? null;
  }

  private startSearch(fen: string, key: string, targetDepth: number, sign: 1 | -1) {
    if (!this.ensureWorker() || !this.worker) {
      this.emitToSubscribers(key, { cp: null, mate: null, depth: 0, lines: [], loading: false });
      return;
    }

    const cached = this.cache.get(key);
    const initial: StockfishEval = cached
      ? { ...cached, loading: true }
      : { cp: null, mate: null, depth: 0, lines: [], loading: true };
    this.emitToSubscribers(key, initial);

    const search: ActiveSearch = {
      fen,
      key,
      sign,
      targetDepth,
      linesByPv: new Map(),
      lastEval: initial,
    };

    // Synchronize via stop -> isready -> readyok so stale info lines never leak
    this.activeSearch = null;
    this.queuedSearch = search;
    this.worker.postMessage('stop');
    this.waitingReadyOk = true;
    this.worker.postMessage('isready');
  }

  public subscribe(
    fen: string,
    onUpdate: (ev: StockfishEval) => void,
    targetDepth = DEFAULT_TARGET_DEPTH
  ): () => void {
    const check = validateFen(fen);
    if (!check.ok) {
      onUpdate({ cp: null, mate: null, depth: 0, lines: [], loading: false });
      return () => {};
    }

    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      onUpdate({ cp: null, mate: null, depth: 0, lines: [], loading: false });
      return () => {};
    }

    if (chess.isCheckmate()) {
      const winner: 'w' | 'b' = chess.turn() === 'w' ? 'b' : 'w';
      onUpdate({ cp: null, mate: null, isCheckmate: winner, depth: 0, lines: [], loading: false });
      return () => {};
    }

    if (chess.isDraw()) {
      onUpdate({ cp: 0, mate: null, depth: 0, lines: [], loading: false });
      return () => {};
    }

    const key = getCacheKey(fen);
    const id = (this.subSeq += 1);
    const sub: Subscriber = { id, fen, key, targetDepth, onUpdate };
    this.subscribers.set(id, sub);

    const cached = this.cache.get(key);
    if (cached && cached.depth >= targetDepth) {
      onUpdate(cached);
    } else if (this.activeSearch?.key === key) {
      // Join the running search for this exact position without interrupting it
      onUpdate(this.activeSearch.lastEval);
    } else if (this.queuedSearch?.key === key) {
      onUpdate(this.queuedSearch.lastEval);
    } else {
      const sign: 1 | -1 = chess.turn() === 'b' ? -1 : 1;
      this.startSearch(fen, key, targetDepth, sign);
    }

    return () => {
      this.subscribers.delete(id);
      const stillNeeded = Array.from(this.subscribers.values()).some((s) => s.key === key);
      if (!stillNeeded) {
        if (this.queuedSearch?.key === key) {
          this.queuedSearch = null;
        }
        if (this.activeSearch?.key === key) {
          this.activeSearch = null;
          this.worker?.postMessage('stop');
        }
      }
    };
  }

  public stopIfIdle() {
    if (this.subscribers.size === 0) {
      this.queuedSearch = null;
      this.activeSearch = null;
      this.worker?.postMessage('stop');
    }
  }
}

let singletonEngine: StockfishEngine | null = null;
function getEngine(): StockfishEngine {
  if (!singletonEngine) {
    singletonEngine = new StockfishEngine();
  }
  return singletonEngine;
}

export function useStockfishEval(
  fen: string | null,
  enabled: boolean,
  targetDepth = DEFAULT_TARGET_DEPTH
): { evaluation: StockfishEval | null; unavailable: boolean } {
  const [evaluation, setEvaluation] = useState<StockfishEval | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const engine = getEngine();
    if (!enabled || !fen) {
      lastKeyRef.current = null;
      setEvaluation(null);
      engine.stopIfIdle();
      return;
    }

    const key = getCacheKey(fen);
    lastKeyRef.current = key;

    // Immediate hit from cache with zero debounce delay
    const cached = engine.getCached(fen);
    if (cached && cached.depth >= targetDepth) {
      setEvaluation(cached);
      return;
    }

    let cancel: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      cancel = engine.subscribe(
        fen,
        (ev) => {
          if (lastKeyRef.current === key) {
            setEvaluation(ev);
          }
          if (engine.isUnavailable()) {
            setUnavailable(true);
          }
        },
        targetDepth
      );
    }, 80);

    return () => {
      window.clearTimeout(timer);
      cancel?.();
    };
  }, [fen, enabled, targetDepth]);

  return { evaluation, unavailable };
}
