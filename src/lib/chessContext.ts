import { Chess, validateFen } from 'chess.js';
import { detectPawnStructure } from '@/lib/pawnDetector';
import type { EngineLine } from '@/lib/stockfish';

export interface ChessCoachStructureContext {
  name: string;
  summary: string;
  whitePlans: string[];
  blackPlans: string[];
  breakNotes: string[];
}

export interface ChessCoachEndgameContext {
  name: string;
  goalText: string;
  principles: string[];
  tablebaseSummary?: string;
}

export interface ChessCoachContext {
  fen: string;
  moduleLabel: string;
  title?: string;
  openingName?: string;
  lastMoveSan?: string;
  lines: EngineLine[];
  evalLabel?: string;
  structureContext?: ChessCoachStructureContext;
  endgameContext?: ChessCoachEndgameContext;
}

function describePhase(pieceCount: number, fullMove: number): 'Opening' | 'Middlegame' | 'Endgame' {
  if (pieceCount <= 12) return 'Endgame';
  if (fullMove <= 12 && pieceCount >= 24) return 'Opening';
  return 'Middlegame';
}

function countMaterial(chess: Chess): {
  totalPieces: number;
  whiteSummary: string;
  blackSummary: string;
  balanceLabel: string;
} {
  const board = chess.board();
  const vals: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const w: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const b: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  let totalPieces = 0;
  let wScore = 0;
  let bScore = 0;

  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue;
      totalPieces += 1;
      if (sq.type === 'k') continue;
      if (sq.color === 'w') {
        w[sq.type] += 1;
        wScore += vals[sq.type];
      } else {
        b[sq.type] += 1;
        bScore += vals[sq.type];
      }
    }
  }

  const fmt = (counts: Record<string, number>) => {
    const parts: string[] = [];
    if (counts.q) parts.push(`${counts.q}Q`);
    if (counts.r) parts.push(`${counts.r}R`);
    if (counts.b) parts.push(`${counts.b}B`);
    if (counts.n) parts.push(`${counts.n}N`);
    if (counts.p) parts.push(`${counts.p}P`);
    return parts.length ? parts.join(' ') : 'bare King';
  };

  const diff = wScore - bScore;
  const balanceLabel =
    diff === 0
      ? 'Equal material'
      : diff > 0
        ? `White +${diff} material`
        : `Black +${Math.abs(diff)} material`;

  return {
    totalPieces,
    whiteSummary: fmt(w),
    blackSummary: fmt(b),
    balanceLabel,
  };
}

function getCastlingSummary(fen: string): string {
  const c = fen.trim().split(/\s+/)[2] ?? '-';
  if (c === '-') return 'none';
  const parts: string[] = [];
  if (c.includes('K')) parts.push('White O-O');
  if (c.includes('Q')) parts.push('White O-O-O');
  if (c.includes('k')) parts.push('Black O-O');
  if (c.includes('q')) parts.push('Black O-O-O');
  return parts.join(', ');
}

/**
 * Builds a grounded, engine-verified chess position brief for the LLM coach.
 */
export function buildPositionBrief(ctx: ChessCoachContext): string {
  const lines: string[] = [`Module: ${ctx.moduleLabel}`];
  if (ctx.title) lines.push(`Context: ${ctx.title}`);
  if (ctx.openingName) lines.push(`Opening: ${ctx.openingName}`);
  if (ctx.lastMoveSan) lines.push(`Last move played: ${ctx.lastMoveSan}`);

  lines.push(`FEN: ${ctx.fen}`);

  if (validateFen(ctx.fen).ok) {
    try {
      const chess = new Chess(ctx.fen);
      const side = chess.turn() === 'w' ? 'White' : 'Black';
      const moveNum = chess.moveNumber();
      const mat = countMaterial(chess);
      const phase = describePhase(mat.totalPieces, moveNum);

      lines.push(`Side to move: ${side} (Move ${moveNum})`);
      lines.push(`Phase: ${phase} (${mat.totalPieces} pieces on board)`);
      lines.push(`Material: White [${mat.whiteSummary}] vs Black [${mat.blackSummary}] — ${mat.balanceLabel}`);
      lines.push(`Castling rights: ${getCastlingSummary(ctx.fen)}`);
      if (chess.isCheckmate()) lines.push('Status: Checkmate');
      else if (chess.isDraw()) lines.push('Status: Draw');
      else if (chess.inCheck()) lines.push(`Status: ${side} is IN CHECK`);
    } catch {
      // ignore chess.js parse edge case
    }
  }

  if (ctx.lines.length > 0) {
    lines.push('Stockfish MultiPV Top Candidate Lines (exact engine truth):');
    for (const ln of ctx.lines) {
      const tag = ln.multipv === 1 ? 'BEST' : ln.multipv === 2 ? '2nd' : '3rd';
      lines.push(`- ${tag} (${ln.scoreLabel}, d${ln.depth}): ${ln.formattedPv || ln.firstMoveSan}`);
    }
  } else if (ctx.evalLabel) {
    lines.push(`Current Evaluation: ${ctx.evalLabel}`);
  }

  // Auto-detect pawn structure if not explicitly provided
  if (ctx.structureContext) {
    lines.push(`Pawn Structure: ${ctx.structureContext.name} — ${ctx.structureContext.summary}`);
    if (ctx.structureContext.whitePlans.length > 0) {
      lines.push(`White plans: ${ctx.structureContext.whitePlans.slice(0, 2).join(' | ')}`);
    }
    if (ctx.structureContext.blackPlans.length > 0) {
      lines.push(`Black plans: ${ctx.structureContext.blackPlans.slice(0, 2).join(' | ')}`);
    }
    if (ctx.structureContext.breakNotes.length > 0) {
      lines.push(`Pawn breaks: ${ctx.structureContext.breakNotes.slice(0, 2).join(' | ')}`);
    }
  } else if (validateFen(ctx.fen).ok) {
    const det = detectPawnStructure(ctx.fen);
    if (det.valid && det.bestMatch && det.bestMatch.confidence >= 68) {
      const s = det.bestMatch.structure;
      lines.push(
        `Detected Pawn Structure: ${det.bestMatch.displayName} (${det.bestMatch.confidence}% match) — ${s.summary}`
      );
    }
  }

  if (ctx.endgameContext) {
    lines.push(`Endgame Study: ${ctx.endgameContext.name}`);
    lines.push(`Goal: ${ctx.endgameContext.goalText}`);
    if (ctx.endgameContext.tablebaseSummary) {
      lines.push(`Lichess Tablebase: ${ctx.endgameContext.tablebaseSummary}`);
    }
    if (ctx.endgameContext.principles.length > 0) {
      lines.push(`Key Principles: ${ctx.endgameContext.principles.slice(0, 2).join(' | ')}`);
    }
  }

  return lines.join('\n');
}

function describeMoveAction(fen: string, san?: string): string {
  if (!san) return 'improves coordination and contests the center';
  if (san === 'O-O') return 'castles kingside to tuck the king away and connect the rooks';
  if (san === 'O-O-O') return 'castles queenside, activating the rook directly onto the d-file';
  const pieceNames: Record<string, string> = {
    N: 'knight',
    B: 'bishop',
    R: 'rook',
    Q: 'queen',
    K: 'king',
  };
  const clean = san.replace(/[+#!?]+/g, '');
  const first = clean[0];
  const isCapture = clean.includes('x');
  const isCheck = san.includes('+');
  const isMate = san.includes('#');
  const isPromo = clean.includes('=');

  if (isMate) return `delivers immediate checkmate (${san})`;
  if (isPromo) return `promotes a pawn for a decisive material advantage`;
  if (pieceNames[first]) {
    const sq = clean.slice(-2);
    const verb = isCapture ? `captures on ${sq}` : `develops/repositions to ${sq}`;
    return `${pieceNames[first]} ${verb}${isCheck ? ' with check' : ''}`;
  }
  const sq = clean.slice(-2);
  if (validateFen(fen).ok) {
    if (isCapture) return `pawn capture on ${sq}, reshaping the central tension`;
  }
  return `advances the pawn to ${sq} to gain space and challenge key squares`;
}

/**
 * Zero-hallucination deterministic chess explanation used when no cloud LLM
 * is configured yet or while offline.
 */
export function buildDeterministicEngineExplanation(
  ctx: ChessCoachContext,
  question: string,
  focusLine?: EngineLine
): string {
  const isArabic = /[\u0600-\u06FF]/.test(question);
  const top = focusLine ?? ctx.lines[0];
  const best = ctx.lines[0];
  const altLines = ctx.lines.filter((l) => l.multipv !== top?.multipv);

  let side = 'White';
  if (validateFen(ctx.fen).ok) {
    try {
      side = new Chess(ctx.fen).turn() === 'w' ? 'White' : 'Black';
    } catch {
      // ignore
    }
  }
  const opponent = side === 'White' ? 'Black' : 'White';

  const detected =
    !ctx.structureContext && validateFen(ctx.fen).ok ? detectPawnStructure(ctx.fen) : null;
  const structName =
    ctx.structureContext?.name ??
    (detected?.valid && detected.bestMatch && detected.bestMatch.confidence >= 68
      ? detected.bestMatch.displayName
      : null);

  if (isArabic) {
    const evalTxt = top?.scoreLabel ?? ctx.evalLabel ?? '0.0';
    const moveTxt = top?.firstMoveSan ?? 'النقلة المقترحة';
    const pvTxt = top?.formattedPv ? ` والتكملة: **${top.formattedPv}**.` : '.';
    const planTxt = ctx.endgameContext
      ? ctx.endgameContext.principles[0] ?? ctx.endgameContext.goalText
      : side === 'White'
        ? ctx.structureContext?.whitePlans[0] ?? 'ركّز على السيطرة على الوسط وتطوير القطع بانسجام.'
        : ctx.structureContext?.blackPlans[0] ?? 'واجه الوسط بنشاط وافتح خطوط لعب مضادة.';

    return [
      `**أفضل نقلة (${moveTxt} · ${evalTxt}):**`,
      `الآن دور **${side === 'White' ? 'الأبيض' : 'الأسود'}**. محرك Stockfish يرشّح **${moveTxt}** لأنها تحسّن تنسيق القطع وتضغط على المربعات الحرجة${pvTxt}`,
      structName ? `**الهيكل / الافتتاح:** هذا الموقف يشبه **${structName}**.` : '',
      `**فكرة الفوز / الخطة:** ${planTxt}`,
      `**الخلاصة:** التقييم الحالي **${evalTxt}** — حافظ على نشاط القطع وتابع خطة الـ breakout المناسبة قبل أي تضحيات متسرّعة.`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const lines: string[] = [];

  if (top) {
    const action = describeMoveAction(ctx.fen, top.firstMoveSan);
    const label =
      top.multipv === 1 ? 'Best move' : top.multipv === 2 ? '2nd best' : '3rd option';
    lines.push(
      `**${label}: ${top.firstMoveSan} (${top.scoreLabel}, depth ${top.depth})** — This ${action}. The engine follows with **${top.formattedPv || top.firstMoveSan}**.`
    );
  } else {
    lines.push(
      `**Position overview (${side} to move)** — Stockfish is ready to calculate legal candidate lines once a full position with both Kings is on the board.`
    );
  }

  if (altLines.length > 0 && best) {
    const compare = altLines
      .slice(0, 2)
      .map((l) => `**${l.firstMoveSan}** (${l.scoreLabel})`)
      .join(' and ');
    lines.push(
      `**Alternatives:** ${compare} keep play flexible, though Stockfish prefers **${best.firstMoveSan}** (${best.scoreLabel}).`
    );
  }

  if (ctx.endgameContext) {
    const tbNote = ctx.endgameContext.tablebaseSummary
      ? ` Tablebase status: **${ctx.endgameContext.tablebaseSummary}**.`
      : '';
    lines.push(
      `**Endgame Target (${ctx.endgameContext.name}):** ${ctx.endgameContext.goalText}.${tbNote} ${ctx.endgameContext.principles[0] ?? ''}`
    );
  } else if (structName) {
    const plan =
      side === 'White'
        ? ctx.structureContext?.whitePlans[0] ?? detected?.bestMatch?.structure.keyPlans.white[0]
        : ctx.structureContext?.blackPlans[0] ?? detected?.bestMatch?.structure.keyPlans.black[0];
    const threat =
      opponent === 'White'
        ? ctx.structureContext?.whitePlans[0] ?? detected?.bestMatch?.structure.keyPlans.white[0]
        : ctx.structureContext?.blackPlans[0] ?? detected?.bestMatch?.structure.keyPlans.black[0];
    if (threat) lines.push(`**What ${opponent} threatens:** ${threat}`);
    if (plan) lines.push(`**${side}'s winning plan (${structName}):** ${plan}`);
  } else if (ctx.openingName) {
    lines.push(
      `**Opening Target (${ctx.openingName}):** Complete development smoothly, secure king safety, and challenge the center before starting flank attacks.`
    );
  }

  const bottomEval = top?.scoreLabel ?? ctx.evalLabel ?? '0.0';
  lines.push(
    `**Bottom line:** Play **${top?.firstMoveSan ?? 'actively'}** to stay aligned with Stockfish (**${bottomEval}**). Enable Gemini AI Logic in Firebase Console or add a personal Gemini key in Settings (⚙) for rich free-form coaching.`
  );

  return lines.join('\n\n');
}
