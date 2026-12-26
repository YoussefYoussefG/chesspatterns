'use client';

import { useEffect, useState } from 'react';
import { Chess, validateFen } from 'chess.js';

export interface StockfishEval {
  cp: number | null; // centipawns from White's perspective
  mate: number | null; // mate in N from White's perspective (+White mates, -Black mates)
  isCheckmate?: 'w' | 'b'; // winning side if position is already checkmate
  depth: number;
  bestMove?: string; // UCI e.g. 'd4d5'
  pv?: string;
  loading: boolean;
}

const DEFAULT_TARGET_DEPTH = 14;
const INFO_DEPTH_RE = /\bdepth\s+(\d+)/;
const INFO_SCORE_RE = /\bscore\s+(cp|mate)\s+(-?\d+)/;
const INFO_PV_RE = /\bpv\s+(\S+)/;

function getCacheKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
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

interface PendingSearch {
  id: number;
  fen: string;
  key: string;
  sign: 1 | -1;
  targetDepth: number;
  lastEval: StockfishEval;
  onUpdate: (ev: StockfishEval) => void;
}

class StockfishEngine {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private waitingReadyOk = false;
  private activeSearch: PendingSearch | null = null;
  private queuedSearch: PendingSearch | null = null;
  private searchSeq = 0;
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
        this.ready = false;
        this.activeSearch = null;
        this.queuedSearch = null;
      };
      this.worker = worker;
      this.waitingReadyOk = true;
      worker.postMessage('uci');
      worker.postMessage('isready');
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  private handleLine(line: string) {
    if (line === 'readyok') {
      this.ready = true;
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

    if (line.startsWith('info ') && line.includes(' score ') && !line.includes('lowerbound') && !line.includes('upperbound')) {
      const depthMatch = INFO_DEPTH_RE.exec(line);
      const scoreMatch = INFO_SCORE_RE.exec(line);
      if (!depthMatch || !scoreMatch) return;

      const depth = Number(depthMatch[1]);
      if (depth < search.lastEval.depth) return;

      const kind = scoreMatch[1];
      const rawVal = Number(scoreMatch[2]) * search.sign;
      const pvMatch = INFO_PV_RE.exec(line);

      const nextEval: StockfishEval = {
        cp: kind === 'cp' ? rawVal : null,
        mate: kind === 'mate' ? rawVal : null,
        depth,
        bestMove: pvMatch?.[1] ?? search.lastEval.bestMove,
        pv: pvMatch?.[1] ?? search.lastEval.pv,
        loading: depth < search.targetDepth,
      };
      search.lastEval = nextEval;
      search.onUpdate(nextEval);
      return;
    }

    if (line.startsWith('bestmove ')) {
      const best = line.split(/\s+/)[1];
      const finalEval: StockfishEval = {
        ...search.lastEval,
        bestMove: best && best !== '(none)' ? best : search.lastEval.bestMove,
        loading: false,
      };
      this.cache.set(search.key, finalEval);
      search.onUpdate(finalEval);
      this.activeSearch = null;
    }
  }

  public isUnavailable(): boolean {
    return this.failed;
  }

  public getCached(fen: string): StockfishEval | null {
    return this.cache.get(getCacheKey(fen)) ?? null;
  }

  public evaluate(
    fen: string,
    onUpdate: (ev: StockfishEval) => void,
    targetDepth = DEFAULT_TARGET_DEPTH
  ): () => void {
    const check = validateFen(fen);
    if (!check.ok) {
      onUpdate({ cp: null, mate: null, depth: 0, loading: false });
      return () => {};
    }

    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      onUpdate({ cp: null, mate: null, depth: 0, loading: false });
      return () => {};
    }

    if (chess.isCheckmate()) {
      const winner: 'w' | 'b' = chess.turn() === 'w' ? 'b' : 'w';
      const ev: StockfishEval = {
        cp: null,
        mate: null,
        isCheckmate: winner,
        depth: 0,
        loading: false,
      };
      onUpdate(ev);
      return () => {};
    }

    if (chess.isDraw()) {
      const ev: StockfishEval = {
        cp: 0,
        mate: null,
        depth: 0,
        loading: false,
      };
      onUpdate(ev);
      return () => {};
    }

    const key = getCacheKey(fen);
    const cached = this.cache.get(key);
    if (cached && cached.depth >= targetDepth) {
      onUpdate(cached);
      return () => {};
    }

    if (!this.ensureWorker() || !this.worker) {
      onUpdate({ cp: null, mate: null, depth: 0, loading: false });
      return () => {};
    }

    const id = (this.searchSeq += 1);
    const sign: 1 | -1 = chess.turn() === 'b' ? -1 : 1;

    const initial: StockfishEval = cached
      ? { ...cached, loading: true }
      : { cp: null, mate: null, depth: 0, loading: true };
    onUpdate(initial);

    const search: PendingSearch = {
      id,
      fen,
      key,
      sign,
      targetDepth,
      lastEval: initial,
      onUpdate,
    };

    // Synchronize via stop -> isready -> readyok so stale info lines never leak
    this.activeSearch = null;
    this.queuedSearch = search;
    this.worker.postMessage('stop');
    this.waitingReadyOk = true;
    this.worker.postMessage('isready');

    return () => {
      if (this.queuedSearch?.id === id) {
        this.queuedSearch = null;
      }
      if (this.activeSearch?.id === id) {
        this.activeSearch = null;
        this.worker?.postMessage('stop');
      }
    };
  }

  public stop() {
    this.queuedSearch = null;
    this.activeSearch = null;
    this.worker?.postMessage('stop');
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

  useEffect(() => {
    const engine = getEngine();
    if (!enabled || !fen) {
      engine.stop();
      setEvaluation(null);
      return;
    }

    // Immediate hit from cache with zero debounce delay
    const cached = engine.getCached(fen);
    if (cached && cached.depth >= targetDepth) {
      setEvaluation(cached);
      return;
    }

    let cancel: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      cancel = engine.evaluate(
        fen,
        (ev) => {
          setEvaluation(ev);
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
