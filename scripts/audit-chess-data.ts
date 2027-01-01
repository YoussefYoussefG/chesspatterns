import { Chess, validateFen } from 'chess.js';
import { EXAMPLE_DETECTOR_FENS, PAWN_STRUCTURES } from '../src/data/pawnStructures';
import { GM_MODEL_GAMES, GM_MODEL_GAMES_LIST } from '../src/data/gmGames';
import { ENDGAMES } from '../src/data/endgames';
import { mirrorFen, mirrorOverlays, mirrorSquare, toPawnSkeletonFen } from '../src/lib/fenUtils';
import { detectPawnStructure } from '../src/lib/pawnDetector';
import { normalizeCategory } from '../src/lib/tablebase';
import {
  buildSmartDrillQueue,
  gradeAttempt,
  mergeProgressMaps,
  updateDailyStreak,
} from '../src/lib/spacedRepetition';

const CHECK_TABLEBASE = process.argv.includes('--tablebase');

const SQUARE_RE = /^[a-h][1-8]$/;
let failures = 0;

function assert(cond: boolean, message: string) {
  if (!cond) {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

async function main() {
  console.log('=== ChessPatterns Data & Logic Audit ===\n');

// 1. Audit Pawn Structures
console.log(`Checking ${PAWN_STRUCTURES.length} pawn structures...`);
for (const s of PAWN_STRUCTURES) {
  const valid = validateFen(s.fen);
  assert(valid.ok, `[${s.id}] Invalid FEN: ${valid.error ?? 'unknown'}`);

  const chess = new Chess(s.fen);
  assert(chess.moves().length > 0, `[${s.id}] Position has no legal moves`);

  for (const arrow of [...s.pawnBreaks.white, ...s.pawnBreaks.black]) {
    assert(SQUARE_RE.test(arrow.orig), `[${s.id}] Invalid arrow orig: ${arrow.orig}`);
    assert(SQUARE_RE.test(arrow.dest), `[${s.id}] Invalid arrow dest: ${arrow.dest}`);
    assert(arrow.orig !== arrow.dest, `[${s.id}] Zero-length arrow at ${arrow.orig}`);
  }

  for (const sq of [...s.outposts.white, ...s.outposts.black]) {
    assert(SQUARE_RE.test(sq), `[${s.id}] Invalid outpost square: ${sq}`);
  }

  // Normal detection
  const normalDet = detectPawnStructure(s.fen);
  assert(
    normalDet.valid &&
      normalDet.bestMatch?.structure.id === s.id &&
      normalDet.bestMatch.confidence === 100 &&
      normalDet.bestMatch.reversed === false,
    `[${s.id}] Normal detectPawnStructure failed (got ${normalDet.bestMatch?.displayName} @ ${normalDet.bestMatch?.confidence}%, reversed=${normalDet.bestMatch?.reversed})`
  );

  // Reversed detection (handle self-symmetric skeletons like Symmetrical English)
  const revFen = mirrorFen(s.fen);
  const revValid = validateFen(revFen);
  assert(revValid.ok, `[${s.id}] Mirrored FEN invalid: ${revValid.error ?? 'unknown'}`);

  const isSelfSymmetric = toPawnSkeletonFen(s.fen) === toPawnSkeletonFen(revFen);
  const revDet = detectPawnStructure(revFen);

  if (isSelfSymmetric) {
    assert(
      revDet.valid &&
        revDet.bestMatch?.structure.id === s.id &&
        revDet.bestMatch.confidence === 100 &&
        revDet.bestMatch.reversed === false,
      `[${s.id}] Self-symmetric detectPawnStructure failed (got ${revDet.bestMatch?.displayName} @ ${revDet.bestMatch?.confidence}%, reversed=${revDet.bestMatch?.reversed})`
    );
    console.log(
      `  OK  ${s.id.padEnd(20)} | FEN OK | Arrows/Outposts OK | Normal 100% | Self-symmetric 100%`
    );
  } else {
    assert(
      revDet.valid &&
        revDet.bestMatch?.structure.id === s.id &&
        revDet.bestMatch.confidence === 100 &&
        revDet.bestMatch.reversed === true &&
        revDet.bestMatch.displayName.startsWith('Reversed '),
      `[${s.id}] Reversed detectPawnStructure failed (got ${revDet.bestMatch?.displayName} @ ${revDet.bestMatch?.confidence}%, reversed=${revDet.bestMatch?.reversed})`
    );
    console.log(
      `  OK  ${s.id.padEnd(20)} | FEN OK | Arrows/Outposts OK | Normal 100% | Reversed "${revDet.bestMatch?.displayName}" 100%`
    );
  }
}

// 2. Audit Example Detector FENs
console.log(`\nChecking ${EXAMPLE_DETECTOR_FENS.length} example detector FENs...`);
for (const ex of EXAMPLE_DETECTOR_FENS) {
  const valid = validateFen(ex.fen);
  assert(valid.ok, `[example:${ex.label}] Invalid FEN: ${valid.error ?? 'unknown'}`);
  const det = detectPawnStructure(ex.fen);
  assert(det.valid && Boolean(det.bestMatch), `[example:${ex.label}] Detection failed`);
  console.log(
    `  OK  ${ex.label.padEnd(18)} -> ${det.bestMatch?.displayName} (${det.bestMatch?.confidence}%, reversed=${det.bestMatch?.reversed})`
  );
}

// 3. Audit Endgames & Flip Colors (mirrorFen / mirrorOverlays)
console.log(`\nChecking ${ENDGAMES.length} endgames & Flip Colors mirroring...`);
for (const e of ENDGAMES) {
  const valid = validateFen(e.fen);
  assert(valid.ok, `[${e.id}] Invalid FEN: ${valid.error ?? 'unknown'}`);
  const origChess = new Chess(e.fen);
  assert(origChess.moves().length > 0, `[${e.id}] Position has no legal moves`);

  // Validate overlays
  for (const ov of e.overlays) {
    for (const s of ov.squares ?? []) {
      assert(SQUARE_RE.test(s.square), `[${e.id}/${ov.id}] Invalid square: ${s.square}`);
    }
    for (const a of ov.arrows ?? []) {
      assert(SQUARE_RE.test(a.orig) && SQUARE_RE.test(a.dest), `[${e.id}/${ov.id}] Invalid arrow: ${a.orig}->${a.dest}`);
      assert(a.orig !== a.dest, `[${e.id}/${ov.id}] Zero-length arrow at ${a.orig}`);
    }
  }

  // Validate mirrorFen
  const mFen = mirrorFen(e.fen);
  const mValid = validateFen(mFen);
  assert(mValid.ok, `[${e.id}] Mirrored FEN invalid: ${mValid.error ?? 'unknown'}`);
  const mChess = new Chess(mFen);

  // Active turn flipped
  assert(
    origChess.turn() !== mChess.turn(),
    `[${e.id}] Active turn did not flip (${origChess.turn()} -> ${mChess.turn()})`
  );

  // Every square mirrored rank 1<->8 and swapped color
  const origBoard = origChess.board();
  const mBoard = mChess.board();
  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      const p1 = origBoard[r][f];
      const p2 = mBoard[7 - r][f];
      if (!p1 && !p2) continue;
      assert(
        Boolean(p1 && p2 && p1.type === p2.type && p1.color !== p2.color),
        `[${e.id}] Mirror mismatch at rankIdx=${r}, fileIdx=${f}: ${JSON.stringify(p1)} vs ${JSON.stringify(p2)}`
      );
      // Verify pawn marches in opposite direction
      if (p1 && p2 && p1.type === 'p') {
        const origMoves = origChess.moves({ square: p1.square, verbose: true });
        const mMoves = mChess.moves({ square: p2.square, verbose: true });
        const expectedDest = origMoves[0] ? mirrorSquare(origMoves[0].to) : null;
        if (expectedDest) {
          assert(
            mMoves.some((mv) => mv.to === expectedDest),
            `[${e.id}] Mirrored pawn at ${p2.square} missing expected move to ${expectedDest}`
          );
        }
      }
    }
  }

  // Validate mirrorOverlays
  const mOverlays = mirrorOverlays(e.overlays);
  for (const ov of mOverlays) {
    for (const s of ov.squares ?? []) {
      assert(SQUARE_RE.test(s.square), `[${e.id}/${ov.id}] Invalid mirrored square: ${s.square}`);
    }
    for (const a of ov.arrows ?? []) {
      assert(
        SQUARE_RE.test(a.orig) && SQUARE_RE.test(a.dest),
        `[${e.id}/${ov.id}] Invalid mirrored arrow: ${a.orig}->${a.dest}`
      );
    }
  }

  let tbNote = '';
  if (CHECK_TABLEBASE) {
    const res1 = await fetch(
      `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(e.fen)}`
    );
    assert(res1.ok, `[${e.id}] Tablebase HTTP ${res1.status} on original FEN`);
    const data1 = (await res1.json()) as { category: Parameters<typeof normalizeCategory>[0] };
    const wdl1 = normalizeCategory(data1.category);
    assert(
      wdl1 === e.expectedOutcome,
      `[${e.id}] Original Tablebase WDL=${wdl1} != expected ${e.expectedOutcome}`
    );

    await new Promise((r) => setTimeout(r, 120));

    const res2 = await fetch(
      `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(mFen)}`
    );
    assert(res2.ok, `[${e.id}] Tablebase HTTP ${res2.status} on mirrored FEN`);
    const data2 = (await res2.json()) as { category: Parameters<typeof normalizeCategory>[0] };
    const wdl2 = normalizeCategory(data2.category);
    assert(
      wdl2 === e.expectedOutcome,
      `[${e.id}] Mirrored Tablebase WDL=${wdl2} != expected ${e.expectedOutcome}`
    );

    tbNote = ` | TB orig=${wdl1}(200) mirror=${wdl2}(200)`;
    await new Promise((r) => setTimeout(r, 120));
  }

  console.log(
    `  OK  ${e.id.padEnd(30)} | turn ${origChess.turn()}→${mChess.turn()} | all 64 squares mirrored${tbNote}`
  );
}

// 4. Audit Spaced-Repetition Engine
console.log('\nChecking spaced-repetition engine...');
const baseTime = new Date(2026, 11, 29, 12, 0, 0).getTime();
const day1 = gradeAttempt(undefined, {
  module: 'pawns',
  itemId: 'iqp',
  quality: 3,
  now: baseTime,
});
assert(
  day1.box === 1 && day1.correctStreak === 1 && day1.masteryTier === 'practiced',
  `Expected first clean solve -> box=1, practiced (got box=${day1.box}, tier=${day1.masteryTier})`
);

const day2 = gradeAttempt(day1, {
  module: 'pawns',
  itemId: 'iqp',
  quality: 3,
  now: baseTime + 24 * 60 * 60 * 1000,
});
assert(
  day2.box === 2 && day2.correctStreak === 2 && day2.masteryTier === 'mastered',
  `Expected second clean solve -> box=2, mastered (got box=${day2.box}, tier=${day2.masteryTier})`
);

const resetAttempt = gradeAttempt(day2, {
  module: 'pawns',
  itemId: 'iqp',
  quality: 0,
  now: baseTime + 2 * 24 * 60 * 60 * 1000,
});
assert(
  resetAttempt.box === 0 && resetAttempt.correctStreak === 0 && resetAttempt.masteryTier === 'learning',
  `Expected blunder -> box=0, learning (got box=${resetAttempt.box}, tier=${resetAttempt.masteryTier})`
);

const s1 = updateDailyStreak(undefined, 'test-uid', 3, baseTime);
const s2 = updateDailyStreak(s1, 'test-uid', 2, baseTime + 24 * 60 * 60 * 1000);
assert(
  s1.currentStreak === 1 && s1.xp === 25 && s2.currentStreak === 2 && s2.bestStreak === 2 && s2.xp === 40,
  `Streak/XP calculation failed (s1=${JSON.stringify(s1)}, s2=${JSON.stringify(s2)})`
);

const qSmart = buildSmartDrillQueue({ [resetAttempt.itemKey]: resetAttempt }, 'smart', baseTime + 3 * 24 * 60 * 60 * 1000);
assert(
  qSmart.length === PAWN_STRUCTURES.length + ENDGAMES.length &&
    qSmart[0].itemKey === resetAttempt.itemKey &&
    qSmart[0].isDue,
  `Smart drill queue did not prioritize due item first (got ${qSmart[0]?.itemKey}, due=${qSmart[0]?.isDue})`
);

const merged = mergeProgressMaps({ [day2.itemKey]: day2 }, { [day1.itemKey]: day1 });
assert(
  merged[day2.itemKey].box === 2 && merged[day2.itemKey].masteryTier === 'mastered',
  'mergeProgressMaps failed to retain newer higher mastery record'
);
console.log('  OK  gradeAttempt (unseen -> practiced -> mastered -> learning reset)');
console.log('  OK  updateDailyStreak (consecutive day streak + XP)');
console.log('  OK  buildSmartDrillQueue (44 items, due pinned first)');
console.log('  OK  mergeProgressMaps (local-first cloud merge)');

// 5. Audit MCP-Curated GM Model Games
console.log(`\nChecking ${GM_MODEL_GAMES_LIST.length} GM model games...`);
for (const s of PAWN_STRUCTURES) {
  const gm = GM_MODEL_GAMES[s.id];
  assert(Boolean(gm), `[gm:${s.id}] Missing GM model game`);
  if (!gm) continue;
  const replay = new Chess();
  let ok = true;
  let fenAtPly = '';
  for (let i = 0; i < gm.moves.length; i += 1) {
    try {
      const m = replay.move(gm.moves[i]);
      if (!m) {
        ok = false;
        break;
      }
      if (i + 1 === gm.structurePly) {
        fenAtPly = replay.fen();
      }
    } catch {
      ok = false;
      break;
    }
  }
  assert(ok, `[gm:${s.id}] Illegal move while replaying ${gm.chessComUrl}`);
  assert(
    gm.structurePly >= 1 && gm.structurePly <= gm.moves.length,
    `[gm:${s.id}] Invalid structurePly=${gm.structurePly} for ${gm.moves.length} moves`
  );
  assert(
    fenAtPly === gm.structureFen,
    `[gm:${s.id}] structureFen mismatch at ply ${gm.structurePly}`
  );
  const det = detectPawnStructure(gm.structureFen);
  const matched = det.allMatches.find((m) => m.structure.id === s.id);
  assert(
    det.valid && Boolean(matched) && (matched?.confidence ?? 0) >= 75,
    `[gm:${s.id}] Expected match >= 75% (got ${matched?.confidence ?? 0}%)`
  );
  console.log(
    `  OK  ${s.id.padEnd(20)} | ${String(gm.confidence).padStart(3)}% | ${gm.moves.length} plies | ${gm.white} vs ${gm.black} (${gm.date})`
  );
}

console.log('');
if (failures > 0) {
  console.error(`AUDIT FAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log(
  `AUDIT PASSED: All ${PAWN_STRUCTURES.length} pawn structures, ${GM_MODEL_GAMES_LIST.length} GM model games, ${EXAMPLE_DETECTOR_FENS.length} examples, and ${ENDGAMES.length} endgames passed!`
);
}

void main();
