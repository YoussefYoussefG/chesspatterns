import type { PawnStructure } from '@/types/chess';

export const PAWN_STRUCTURES: PawnStructure[] = [
  // ── Queen's Pawn ──────────────────────────────────────────────────────────
  {
    id: 'carlsbad',
    name: 'Carlsbad Structure',
    shortName: 'Carlsbad',
    category: "Queen's Pawn",
    ecoHint: 'D35–D36',
    fen: 'r1bq1rk1/pp1nbppp/2p2n2/3p2B1/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 2 10',
    summary:
      'Classic Queen’s Gambit Declined Exchange skeleton featuring an asymmetrical central tension: White enjoys the open e-file and queenside minority attack, while Black counters on the kingside and seeks the e4 outpost.',
    pawnBreaks: {
      white: [
        { orig: 'b2', dest: 'b4', brush: 'whiteBreak', label: 'b4' },
        { orig: 'b4', dest: 'b5', brush: 'whiteBreak', label: 'b5' },
        { orig: 'e3', dest: 'e4', brush: 'whiteBreak', label: 'e4' },
      ],
      black: [
        { orig: 'c6', dest: 'c5', brush: 'blackBreak', label: 'c5' },
        { orig: 'f7', dest: 'f5', brush: 'blackBreak', label: 'f5' },
      ],
      notes: [
        'White’s signature break is the minority attack (b4–b5) to create a backward c6-pawn or isolated d5-pawn.',
        'White can also switch to a central e3–e4 break when pieces are well placed behind the e-file.',
        'Black breaks with ...c5 (if allowed) or ...f5 to claim kingside space and anchor a knight on e4.',
      ],
    },
    outposts: {
      white: ['c5', 'e5'],
      black: ['e4', 'c4'],
      notes: [
        'c5 becomes a permanent hole for a White knight after b4–b5 and bxc6.',
        'e4 is Black’s dream outpost — plant a knight there supported by ...f5 or ...Ndf6.',
      ],
    },
    keyPlans: {
      white: [
        'Launch the minority attack with Rb1, b4, and b5 to weaken Black’s queenside pawn structure.',
        'Keep control over e4 and trade off Black’s light-squared bishop (often via Bg5–h4 or Bd3/Qc2).',
        'Alternative plan: prepare f3 and e4 to open the center and attack Black’s king.',
      ],
      black: [
        'Maneuver a knight to e4 (via ...Nf6–e4 or ...Re8–f8 / ...Ndf6) and back it up if needed.',
        'Generate kingside counterplay with ...f5, ...Nf6–e4, and ...g5 in sharp lines.',
        'Meet b4–b5 solidly with ...a6 or ...cxb5? (usually avoid conceding an isolated d5-pawn unless active).',
      ],
    },
    keyOpenings: ["Queen's Gambit Declined Exchange", 'Caro-Kann Exchange (reversed)', 'Nimzo-Indian'],
  },
  {
    id: 'iqp',
    name: "Isolated Queen's Pawn (IQP)",
    shortName: 'IQP',
    category: "Queen's Pawn",
    ecoHint: 'D32–D34 / B13 / E54',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/6B1/3P4/2NB1N2/PP3PPP/R2Q1RK1 w - - 2 11',
    summary:
      'One of the most instructive middlegame battles: White accepts a weak d4-pawn with no pawn neighbors in exchange for dynamic piece activity, control of e5/c5, and direct kingside attacking chances.',
    pawnBreaks: {
      white: [{ orig: 'd4', dest: 'd5', brush: 'whiteBreak', label: 'd5!' }],
      black: [
        { orig: 'e6', dest: 'e5', brush: 'blackBreak', label: 'e5' },
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
      ],
      notes: [
        'White’s liberating break is d4–d5, liquidating the isolated pawn while blasting open diagonals toward Black’s king.',
        'Black aims to blockade d5 firmly first, then counter with ...b5 or ...e5 when pieces are coordinated.',
      ],
    },
    outposts: {
      white: ['e5', 'c5'],
      black: ['d5', 'b4'],
      notes: [
        'The e5 square gives White a monster attacking knight and clears the path for rooks to swing to the kingside.',
        'd5 is the golden blockade square for Black — any minor piece planted there freezes the pawn and stays unattackable by pawns.',
      ],
    },
    keyPlans: {
      white: [
        'Avoid unnecessary minor-piece trades — the IQP is a middlegame asset and an endgame liability.',
        'Occupy the e5 outpost, lift a rook (Re1–e3 or Re1–d1), and build pressure against the kingside.',
        'Look constantly for a tactical d4–d5 break that frees your pieces and dissolves the weakness.',
      ],
      black: [
        'Firmly blockade d5 with a knight (or bishop/queen temporarily) so the pawn cannot advance.',
        'Trade pairs of minor pieces to reduce White’s attacking momentum and expose d4 in the endgame.',
        'Pile up heavy pieces along the d-file (Rd8) and pressure the isolated pawn.',
      ],
    },
    keyOpenings: ['Tarrasch Defense', 'Panov-Botvinnik Attack', 'Nimzo-Indian Rubinstein'],
  },
  {
    id: 'hanging-pawns',
    name: 'Hanging Pawns',
    shortName: 'Hanging Pawns',
    category: "Queen's Pawn",
    ecoHint: 'E12–E19 / D58',
    fen: 'r2q1rk1/pb1nbppp/1p2pn2/8/2PP4/2N1BN2/P2QBPPP/R4RK1 w - - 0 12',
    summary:
      "White's c4 and d4 pawns control vital central squares and fuel kingside attacks, but without neighboring b- or e-pawns they can become static targets if blockaded.",
    pawnBreaks: {
      white: [
        { orig: 'd4', dest: 'd5', brush: 'whiteBreak', label: 'd5' },
        { orig: 'c4', dest: 'c5', brush: 'whiteBreak', label: 'c5' },
      ],
      black: [
        { orig: 'e6', dest: 'e5', brush: 'blackBreak', label: 'e5' },
        { orig: 'b6', dest: 'b5', brush: 'blackBreak', label: 'b5' },
      ],
      notes: [
        'd4→d5: Central thrust to open diagonals',
        'c4→c5: Gains space or creates a passed pawn',
        'e6→e5: Undermines the d4 pawn',
        'b6→b5: Splits and isolates the c4/d4 duo',
      ],
    },
    outposts: {
      white: [],
      black: ['e4', 'c5', 'd5'],
      notes: [
        'e4 (Black): Prime square once White pushes d4-d5',
        'c5 (Black): Blockading square if White avoids c4-c5',
        'd5 (Black): Blockading square if White pushes c4-c5',
      ],
    },
    keyPlans: {
      white: [
        'Keep pieces on the board and play dynamically before the pawns become endgame liabilities.',
        "Prepare the d4-d5 breakthrough to open the center while Black's pieces are passive.",
        "Use the extra central space to swing rooks and bishops toward Black's kingside.",
      ],
      black: [
        'Force one of the two pawns to advance, permanently weakening the square left behind.',
        "Trade minor pieces to strip away White's attacking potential and reach a favorable endgame.",
        'Pressure c4 and d4 with rooks on the c- and d-files, backed by ...e5 or ...b5.',
      ],
    },
    keyOpenings: ["Queen's Indian Defense", "Queen's Gambit Declined (Tartakower)", 'Nimzo-Indian'],
  },
  {
    id: 'modern-benoni',
    name: 'Modern Benoni',
    shortName: 'Modern Benoni',
    category: "Queen's Pawn",
    ecoHint: 'A60–A79',
    fen: 'r1bq1rk1/pp1n1pbp/3p1np1/2pP4/4P3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9',
    summary:
      'An ultra-sharp asymmetrical structure: White owns a central pawn majority (e4/d5) while Black holds a queenside majority (a7/b7/c5) supercharged by the g7 dragon bishop.',
    pawnBreaks: {
      white: [
        { orig: 'e4', dest: 'e5', brush: 'whiteBreak', label: 'e5' },
        { orig: 'a2', dest: 'a4', brush: 'whiteBreak', label: 'a4' },
      ],
      black: [
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
        { orig: 'c5', dest: 'c4', brush: 'blackBreak', label: 'c4' },
      ],
      notes: [
        'e4→e5: Signature central breakthrough',
        'a2→a4: Prophylactic clamp against ...b5',
        'b7→b5: Launches the queenside majority (usually after ...a6)',
        "c5→c4: Vacates the c5 outpost and cramps White's queenside",
      ],
    },
    outposts: {
      white: ['c4'],
      black: ['e5', 'c5'],
      notes: [
        'c4 (White): Dream square for a White knight targeting d6',
        'e5 (Black): Dark-square outpost controlling the center',
        'c5 (Black): Ideal knight square after ...c5-c4',
      ],
    },
    keyPlans: {
      white: [
        'Prevent ...b7-b5 with a2-a4 and route a knight to c4 to hammer the backward d6 pawn.',
        "Prepare the e4-e5 push to open lines against Black's king and create a passed d-pawn.",
        "Keep the e-file under control so Black's rooks cannot counterattack e4.",
      ],
      black: [
        'Prepare ...a6 and ...b5 to roll the 3-vs-2 queenside pawn majority.',
        'Maximize the dark-squared bishop on the h8-a1 diagonal and contest the e-file with ...Re8.',
        "Use knights on e5 and c5 to blockade White's central break.",
      ],
    },
    keyOpenings: ['Modern Benoni', 'Benko Gambit (declined lines)', "King's Indian (c5 lines)"],
  },
  {
    id: 'slav-structure',
    name: 'Slav Formation',
    shortName: 'Slav Formation',
    category: "Queen's Pawn",
    ecoHint: 'D10–D19',
    fen: 'rn1q1rk1/pp3ppp/2p1pn2/5b2/PbBP4/2N1PN2/1P3PPP/R1BQ1RK1 w - - 2 9',
    summary:
      'A solid, classical structure where Black has surrendered the d5 square for active piece development—especially freeing the c8 bishop—while preparing the ...c5 or ...e5 break.',
    pawnBreaks: {
      white: [
        { orig: 'e3', dest: 'e4', brush: 'whiteBreak', label: 'e4' },
        { orig: 'd4', dest: 'd5', brush: 'whiteBreak', label: 'd5' },
      ],
      black: [
        { orig: 'c6', dest: 'c5', brush: 'blackBreak', label: 'c5' },
        { orig: 'e6', dest: 'e5', brush: 'blackBreak', label: 'e5' },
      ],
      notes: [
        'e3→e4: Seizes full central space',
        'd4→d5: Opens the center when Black lags in development',
        'c6→c5: Primary liberating break against d4',
        'e6→e5: Secondary central counterstrike',
      ],
    },
    outposts: {
      white: ['e5'],
      black: ['d5'],
      notes: [
        'e5 (White): Strong central outpost supported by d4',
        'd5 (Black): Key blockading square along the semi-open d-file',
      ],
    },
    keyPlans: {
      white: [
        "Build up for e3-e4 to claim a strong central pawn duo and restrict Black's pieces.",
        'Use the semi-open c-file and the e5 square to maintain nagging positional pressure.',
        'Prevent a comfortable ...c6-c5 break, or meet it with favorable central tension.',
      ],
      black: [
        'Complete development smoothly with the light-squared bishop active outside the pawn chain.',
        'Time the ...c6-c5 break to equalize the center and activate the queenside.',
        'Control the d5 and e4 squares so White cannot expand without concessions.',
      ],
    },
    keyOpenings: ['Mainline Slav Defense', 'Semi-Slav (dxc4 lines)', "Queen's Gambit Accepted (c6 lines)"],
  },
  {
    id: 'stonewall',
    name: 'Dutch Stonewall',
    shortName: 'Dutch Stonewall',
    category: "Queen's Pawn",
    ecoHint: 'A90–A95',
    fen: 'r1bq1rk1/pp1n2pp/2pbpn2/3p1p2/2PP4/1P3NP1/P3PPBP/RNBQ1RK1 w - - 1 8',
    summary:
      'Black builds a rigid dark-square fortress (c6/d5/e6/f5) that locks down e4 and fuels a kingside attack, at the cost of a permanent light-square hole on e5 and a hemmed-in c8 bishop.',
    pawnBreaks: {
      white: [
        { orig: 'c4', dest: 'd5', brush: 'whiteBreak', label: 'cxd5' },
        { orig: 'b3', dest: 'b4', brush: 'whiteBreak', label: 'b4' },
      ],
      black: [
        { orig: 'g7', dest: 'g5', brush: 'blackBreak', label: 'g5' },
        { orig: 'c6', dest: 'c5', brush: 'blackBreak', label: 'c5' },
      ],
      notes: [
        "c4→d5: Fixes Black's structure and opens the c-file",
        'b3→b4: Starts queenside expansion and targets c6',
        'g7→g5: Aggressive kingside pawn storm',
        'c6→c5: Frees the queenside when White is overextended',
      ],
    },
    outposts: {
      white: ['e5'],
      black: ['e4'],
      notes: [
        "e5 (White): Permanent hole in Black's camp—White's #1 strategic prize",
        'e4 (Black): Fortified outpost backed by both d5 and f5 pawns',
      ],
    },
    keyPlans: {
      white: [
        "Trade off Black's good dark-squared bishop (often via Ba3) to leave Black with the bad c8 bishop.",
        'Plant a knight permanently on e5 and pressure the c-file.',
        'Keep the kingside closed while slowly outplaying Black on the queenside and light squares.',
      ],
      black: [
        'Route the c8 bishop into the game via ...Bd7-e8-h5 or ...b6/...Ba6.',
        'Occupy e4 with a knight and transfer heavy pieces to the kingside (...Qe8-h5, ...Rf6-h6).',
        "Use the ...g5 break or a kingside piece sacrifice to overwhelm White's castled king.",
      ],
    },
    keyOpenings: ['Stonewall Dutch Defense', 'Stonewall Attack (colors reversed)', 'Semi-Slav Stonewall'],
  },

  // ── Sicilian ──────────────────────────────────────────────────────────────
  {
    id: 'maroczy-bind',
    name: 'Maroczy Bind',
    shortName: 'Maroczy',
    category: 'Sicilian',
    ecoHint: 'B36–B39 / E15',
    fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/2P1P3/2N1BN2/PP2BPPP/R2Q1RK1 w - - 0 9',
    summary:
      'A classic spatial bind arising from the Accelerated Dragon Sicilian. White’s c4 and e4 pawns clamp down mercilessly on the d5-square, depriving Black of counterplay unless Black times ...b5 or ...f5 precisely.',
    pawnBreaks: {
      white: [
        { orig: 'c4', dest: 'c5', brush: 'whiteBreak', label: 'c5' },
        { orig: 'f2', dest: 'f4', brush: 'whiteBreak', label: 'f4' },
      ],
      black: [
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
        { orig: 'f7', dest: 'f5', brush: 'blackBreak', label: 'f5' },
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
      ],
      notes: [
        'White rarely rushes to break — slowly tightening the grip before pushing f4 or c5.',
        'Black fights for freedom with ...b5 (queenside liberation), ...f5 (kingside challenge), or a tactical ...d5.',
      ],
    },
    outposts: {
      white: ['d5', 'b5'],
      black: ['c5', 'e5'],
      notes: [
        'd5 is locked down by both c4 and e4 — ideal for a White knight after Black’s c-pawn disappears.',
        'If White advances e4–e5 or f2–f4, c5 and e5 can become juicy counter-outposts for Black’s knights.',
      ],
    },
    keyPlans: {
      white: [
        'Maintain the c4+e4 vise over d5; centralize with Qd2, Rac1, and Rfd1.',
        'Neutralize Black’s ...b5 and ...f5 breaks patiently — trades that keep the space advantage usually favor White.',
        'Consider maneuvers like f3, Nc2, and b3 to solidify against tactical counterplay before expanding.',
      ],
      black: [
        'Seek piece trades (especially dark-squared bishops or one pair of knights) to relieve the cramp.',
        'Prepare a well-timed ...b5 break (with ...a6, ...Rb8, ...Qa5) or kingside ...f5 push.',
        'Watch for tactical ...d5 central breakthroughs whenever White overextends.',
      ],
    },
    keyOpenings: ['Sicilian Accelerated Dragon', "Queen's Indian (Maroczy)", 'English Hedgehog'],
  },
  {
    id: 'boleslavsky-hole',
    name: 'Boleslavsky Hole',
    shortName: 'Boleslavsky Hole',
    category: 'Sicilian',
    ecoHint: 'B58 / B33 / B90',
    fen: 'r2q1rk1/pp2bppp/2npbn2/4p3/4P3/1NN1B3/PPP1BPPP/R2Q1RK1 w - - 6 10',
    summary:
      'By pushing ...e5, Black accepts a backward d6 pawn and a glaring hole on d5 in exchange for strong central presence, easy piece development, and dynamic counterplay.',
    pawnBreaks: {
      white: [{ orig: 'f2', dest: 'f4', brush: 'whiteBreak', label: 'f4' }],
      black: [
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
      ],
      notes: [
        'f2→f4: Attacks the e5 stronghold and opens the f-file',
        'd6→d5: Thematic liberating break that solves the d6 weakness',
        'b7→b5: Queenside expansion to drive away the c3 knight',
      ],
    },
    outposts: {
      white: ['d5', 'f5'],
      black: ['c4'],
      notes: [
        'd5 (White): The Boleslavsky Hole—ideal home for a White knight',
        'c4 (Black): Counter-outpost on the queenside c-file',
        'f5 (White): Secondary attacking square if Black plays ...exf4',
      ],
    },
    keyPlans: {
      white: [
        "Establish firm control over d5 and trade Black's dark-squared bishop or knights defending it.",
        'Fix the backward d6 pawn along the d-file and prevent the ...d6-d5 break.',
        'Play f2-f4 at the right moment to open kingside lines without handing Black the e5 square.',
      ],
      black: [
        'Fight fiercely for the d5 square—never let White park an unchallenged knight there.',
        'Prepare the ...d6-d5 break, which typically equalizes or gives Black the initiative.',
        'Generate active counterplay on the queenside with ...a5/...b5 and ...Nc4.',
      ],
    },
    keyOpenings: ['Sicilian Najdorf (6...e5)', 'Sicilian Sveshnikov', 'Boleslavsky Sicilian'],
  },
  {
    id: 'scheveningen',
    name: 'Scheveningen (Small Center)',
    shortName: 'Scheveningen',
    category: 'Sicilian',
    ecoHint: 'B80–B89',
    fen: 'r1bq1rk1/1p2bppp/p1nppn2/8/3NPP2/2N1B3/PPP1B1PP/R2Q1RK1 w - - 0 10',
    summary:
      "Black's compact d6/e6 pawn shield avoids permanent holes and keeps both ...d5 and ...e5 breaks in reserve, inviting White to launch an ambitious kingside attack.",
    pawnBreaks: {
      white: [
        { orig: 'e4', dest: 'e5', brush: 'whiteBreak', label: 'e5' },
        { orig: 'f4', dest: 'f5', brush: 'whiteBreak', label: 'f5' },
        { orig: 'g2', dest: 'g4', brush: 'whiteBreak', label: 'g4' },
      ],
      black: [
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
      ],
      notes: [
        'e4→e5: Central breakthrough targeting f6 and d6',
        "f4→f5: Pries open the e6 base of Black's small center",
        'g2→g4: Launches a direct kingside pawn storm',
        "d6→d5: Counter-strikes White's expanded center",
        'b7→b5: Expands on the queenside and pressures e4',
      ],
    },
    outposts: {
      white: ['d5'],
      black: ['c4'],
      notes: [
        'c4 (Black): Signature queenside outpost along the semi-open c-file',
        'd5 (White): Tactical sacrifice square to shatter e6',
      ],
    },
    keyPlans: {
      white: [
        "Expand aggressively with f4-f5 or g2-g4-g5 before Black's queenside counterplay arrives.",
        "Watch for thematic piece sacrifices on e6 or d5 to rip open Black's king shelter.",
        "Use the e4-e5 push when Black's pieces are uncoordinated on the back ranks.",
      ],
      black: [
        'Generate queenside counterplay along the c-file with ...Rc8, ...b5, and ...Nc4.',
        'Counter a premature flank attack with a timely central break (...d5 or ...e5).',
        "Keep the flexible small center intact—every trade favors Black's superior endgame structure.",
      ],
    },
    keyOpenings: ['Sicilian Scheveningen', 'Sicilian Najdorf (e6 lines)', 'Sicilian Kan / Taimanov'],
  },
  {
    id: 'sicilian-dragon',
    name: 'Sicilian Dragon',
    shortName: 'Sicilian Dragon',
    category: 'Sicilian',
    ecoHint: 'B70–B79',
    fen: '2rq1rk1/pp1bppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/2KR3R w - - 5 11',
    summary:
      "The archetypal opposite-side castling race: White uses a kingside pawn storm (h4-h5, g4) to crack Black's fianchetto, while Black weaponizes the g7 bishop and c-file against White's king.",
    pawnBreaks: {
      white: [
        { orig: 'h2', dest: 'h4', brush: 'whiteBreak', label: 'h4' },
        { orig: 'g2', dest: 'g4', brush: 'whiteBreak', label: 'g4' },
      ],
      black: [
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
      ],
      notes: [
        'h2→h4: Opens the h-file with h4-h5 against the g6 hook',
        'g2→g4: Supports the kingside storm and kicks Nf6',
        "d6→d5: Classic central counter-blow that disrupts White's attack",
        "b7→b5: Drives open queenside lines toward White's c1 king",
      ],
    },
    outposts: {
      white: ['d5'],
      black: ['c4'],
      notes: [
        'c4 (Black): Target outpost on the c-file via ...Nc6-e5-c4',
        "d5 (White): Dominant central outpost restricting Black's counterplay",
      ],
    },
    keyPlans: {
      white: [
        "Push h2-h4-h5 to pry open the h-file and trade off Black's prized g7 dragon bishop via Bh6.",
        'Keep the queenside tightly defended (Bb3, Kb1) while delivering mate on the h-file.',
        "Use the d5 square to shut down Black's ...d5 break and dominate the center.",
      ],
      black: [
        'Attack relentlessly on the c-file—even with the signature ...Rxc3 exchange sacrifice.',
        "Plant a knight on c4 via ...Ne5-c4 to eliminate White's dangerous dark-squared bishop.",
        'Strike in the center with ...d6-d5 whenever White’s pieces leave the center unguarded.',
      ],
    },
    keyOpenings: ['Sicilian Dragon (Yugoslav Attack)', 'Accelerated Dragon (Maroczy avoided)'],
  },

  // ── Open & Semi-Open ──────────────────────────────────────────────────────
  {
    id: 'caro-kann-structure',
    name: 'Caro-Kann Formation',
    shortName: 'Caro-Kann',
    category: 'Open & Semi-Open',
    ecoHint: 'B12–B19',
    fen: 'r2q1rk1/pp1nbppp/2p1pn2/8/3P4/3Q1NN1/PPP2PPP/R1B2RK1 w - - 2 11',
    summary:
      'White holds a central d4-pawn space advantage and kingside attacking prospects, while Black relies on an ultra-solid pawn skeleton (c6/e6) and a favorable endgame structure.',
    pawnBreaks: {
      white: [
        { orig: 'c2', dest: 'c4', brush: 'whiteBreak', label: 'c4' },
        { orig: 'd4', dest: 'd5', brush: 'whiteBreak', label: 'd5' },
      ],
      black: [
        { orig: 'c6', dest: 'c5', brush: 'blackBreak', label: 'c5' },
        { orig: 'e6', dest: 'e5', brush: 'blackBreak', label: 'e5' },
      ],
      notes: [
        'c2→c4: Claims queenside space and supports d4-d5',
        "d4→d5: Shatters Black's compact shell",
        "c6→c5: Thematic break to dissolve White's d4 pawn",
        'e6→e5: Alternative central strike when c5 is covered',
      ],
    },
    outposts: {
      white: ['e5'],
      black: ['d5'],
      notes: [
        "e5 (White): Dominant central outpost for White's knight",
        'd5 (Black): Rock-solid blockading square in front of d4',
      ],
    },
    keyPlans: {
      white: [
        'Exploit the e5 outpost and kingside piece majority to mount a middlegame attack.',
        'Expand with c2-c4 and prepare d4-d5 before Black finishes untangling.',
        "Avoid mindless piece trades that lead to a sterile endgame where Black's structure shines.",
      ],
      black: [
        'Trade off light-squared bishops and aim for a safe middlegame-to-endgame transition.',
        "Neutralize White's center with a well-prepared ...c6-c5 break.",
        'Occupy the d5 square and use the semi-open d-file for counterplay.',
      ],
    },
    keyOpenings: ['Classical Caro-Kann', 'Scandinavian Defense (c6/e6 lines)', 'Caro-Kann Karpov Variation'],
  },
  {
    id: 'closed-ruy-lopez',
    name: 'Closed Ruy Lopez',
    shortName: 'Closed Ruy Lopez',
    category: 'Open & Semi-Open',
    ecoHint: 'C90–C99',
    fen: 'r1b2rk1/2q1bppp/p2p1n2/npp1p3/3PP3/2P2N1P/PPBN1PP1/R1BQR1K1 b - - 1 12',
    summary:
      'The classic strategic battleground of chess: all pawns remain on the board, with White maneuvering for a kingside offensive while Black battles for queenside space and the c-file.',
    pawnBreaks: {
      white: [
        { orig: 'd4', dest: 'd5', brush: 'whiteBreak', label: 'd5' },
        { orig: 'a2', dest: 'a4', brush: 'whiteBreak', label: 'a4' },
      ],
      black: [
        { orig: 'c5', dest: 'd4', brush: 'blackBreak', label: 'cxd4' },
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
      ],
      notes: [
        'd4→d5: Closes the center to free hands for a kingside attack',
        "a2→a4: Challenges Black's queenside pawn chain",
        "c5→d4: Opens the c-file for Black's rooks and queen",
        'd6→d5: Central counterstrike if White is too slow',
      ],
    },
    outposts: {
      white: ['f5'],
      black: ['c4'],
      notes: [
        'f5 (White): Iconic destination for the Nd2-f1-g3-f5 maneuver',
        'c4 (Black): Key queenside outpost once the c-file opens',
      ],
    },
    keyPlans: {
      white: [
        'Execute the classic knight tour (Nd2-f1-g3-f5 or e3-f5) to build kingside pressure.',
        'Decide whether to lock the center with d4-d5 (kingside attack) or maintain tension for piece play.',
        "Challenge Black's queenside expansion with a2-a4 so Black cannot overrun the b- and c-files.",
      ],
      black: [
        'Contest the c-file with ...cxd4 and ...Rc8, aiming to sink a knight into c4.',
        'Reroute passive queenside pieces (like ...Na5-c6 or the Breyer ...Nb8-d7) to defend e5.',
        'Look for counterplay in the center with ...d5 or on the kingside with ...f5 if White overcommits.',
      ],
    },
    keyOpenings: ['Ruy Lopez Chigorin', 'Ruy Lopez Breyer', 'Ruy Lopez Zaitsev'],
  },

  // ── Locked Center ─────────────────────────────────────────────────────────
  {
    id: 'french-chain',
    name: 'French Pawn Chain',
    shortName: 'French Chain',
    category: 'Locked Center',
    ecoHint: 'C02 / C11–C19',
    fen: 'r1bqk2r/pp2bppp/2n1pn2/2ppP3/3P4/2P2N2/PP2BPPP/RNBQ1RK1 b kq - 2 7',
    summary:
      'The textbook locked pawn chain (d4–e5 vs d5–e6). White’s chain points toward the kingside, signaling attack on that wing; Black’s chain points queenside, calling for relentless pressure against the d4 base.',
    pawnBreaks: {
      white: [
        { orig: 'f2', dest: 'f4', brush: 'whiteBreak', label: 'f4' },
        { orig: 'c3', dest: 'c4', brush: 'whiteBreak', label: 'c4' },
      ],
      black: [
        { orig: 'c5', dest: 'd4', brush: 'blackBreak', label: 'cxd4' },
        { orig: 'f7', dest: 'f6', brush: 'blackBreak', label: 'f6!' },
      ],
      notes: [
        'White reinforces the e5 spearhead with f4–f5 in kingside storms, or undermines Black’s center with c4.',
        'Black attacks the base (d4) via ...c5, ...Nc6, and ...Qb6, and chips at the head (e5) with ...f6.',
      ],
    },
    outposts: {
      white: ['d4', 'f4'],
      black: ['f5', 'c4'],
      notes: [
        'd4 becomes a prime outpost for a White knight if Black trades ...cxd4 cxd4 without undermining further.',
        'f5 is a natural blockade and pressure square for Black’s knights against d4.',
      ],
    },
    keyPlans: {
      white: [
        'Protect the d4 base solidly (c3, Nf3, Be3) and keep the e5 wedge clamping Black’s kingside.',
        'Build a kingside initiative using the extra space on the f-, g-, and h-files (f4, Bd3, Ng5).',
        'Avoid letting Black trade off their cramped light-squared bishop easily.',
      ],
      black: [
        'Attack the base of White’s chain immediately with ...c5, ...Nc6, and ...Qb6.',
        'Challenge the head of the chain with ...f6 once the king is safe or the center is tense.',
        'Trade off the “bad” light-squared bishop (e.g., via ...Bd7–b5 or ...b6/...Ba6) whenever possible.',
      ],
    },
    keyOpenings: ['French Advance', 'French Winawer', 'French Classical'],
  },
  {
    id: 'kings-indian',
    name: "King's Indian Classical",
    shortName: 'KID Classical',
    category: 'Locked Center',
    ecoHint: 'E90–E99',
    fen: 'r1bq1rk1/ppp2pbp/2np1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 b - - 0 8',
    summary:
      'The ultimate opposite-wing pawn race. With the center closed by d5/e4 vs d6/e5, White barrels down the queenside with c5 and b4 while Black unleashes a ferocious mating attack on the kingside with ...f5–f4.',
    pawnBreaks: {
      white: [
        { orig: 'c4', dest: 'c5', brush: 'whiteBreak', label: 'c5!' },
        { orig: 'b2', dest: 'b4', brush: 'whiteBreak', label: 'b4' },
      ],
      black: [
        { orig: 'f7', dest: 'f5', brush: 'blackBreak', label: 'f5!' },
        { orig: 'f5', dest: 'f4', brush: 'blackBreak', label: 'f4' },
      ],
      notes: [
        'Classic speed race: White breaks through on the c-file with b4 and c5–cxd6.',
        'Black plays ...f5 (often meeting exf5 with ...gxf5), then closes with ...f4 to launch ...g5–g4.',
      ],
    },
    outposts: {
      white: ['c5', 'e6'],
      black: ['f4', 'g4'],
      notes: [
        'c5 and c6 are White’s invasion targets along the c-file (Nb5, Nd3–c4–a5, or Rc1).',
        'f4 is Black’s crown jewel attacking square once White’s f2-pawn is blocked or Black plays ...f4.',
      ],
    },
    keyPlans: {
      white: [
        'Storm the queenside relentlessly with c5, b4, a4, and Rc1 to break open the c-file.',
        'Keep the kingside closed or defended efficiently (often f3, Be3, Bf2, Qd2, and Nc1–d3).',
        'Do not waste tempi — every move on the queenside must arrive before Black’s mate hits home.',
      ],
      black: [
        'Prepare ...f5 by moving the f6-knight (usually ...Nd7 or ...Ne8 or ...Nh5).',
        'After ...f5 and ...f4, roll the kingside pawns with ...g5, ...h5, ...g4, and bring the Rf7/Rg7/Bf8 over.',
        'Be willing to sacrifice pawns or even an exchange on the queenside to accelerate the kingside attack.',
      ],
    },
    keyOpenings: ["King's Indian Classical", 'KID Mar del Plata', 'Benoni / Old Indian'],
  },

  // ── Flank & Symmetrical ───────────────────────────────────────────────────
  {
    id: 'symmetrical-english',
    name: 'Symmetrical English',
    shortName: 'Sym. English',
    category: 'Flank & Symmetrical',
    ecoHint: 'A30–A39',
    fen: 'r1bq1rk1/pp2ppbp/2np1np1/2p5/2P5/2NP1NP1/PP2PPBP/R1BQ1RK1 w - - 2 8',
    summary:
      'A subtle positional fight where both sides fianchetto and guard the central light/dark squares—the side that times the ...b4/b5 or ...d4/d5 break first seizes the initiative.',
    pawnBreaks: {
      white: [
        { orig: 'b2', dest: 'b4', brush: 'whiteBreak', label: 'b4' },
        { orig: 'd3', dest: 'd4', brush: 'whiteBreak', label: 'd4' },
      ],
      black: [
        { orig: 'b7', dest: 'b5', brush: 'blackBreak', label: 'b5' },
        { orig: 'd6', dest: 'd5', brush: 'blackBreak', label: 'd5' },
      ],
      notes: [
        'b2→b4: Queenside expansion (often prepared with a3 and Rb1)',
        'd3→d4: Breaks symmetry and opens the center',
        'b7→b5: Mirrored queenside counter-expansion',
        'd6→d5: Central symmetry break to challenge c4',
      ],
    },
    outposts: {
      white: ['d5'],
      black: ['d4'],
      notes: [
        'd5 (White): Prime central square backed by the g2 bishop and c3 knight',
        'd4 (Black): Mirror central outpost if White plays e4',
      ],
    },
    keyPlans: {
      white: [
        "Prepare b2-b4 with a3 and Rb1 to create a queenside bind and open the g2 bishop's diagonal.",
        'Use the first-move tempo to break symmetry with d3-d4 or clamp down on the d5 square.',
        'Keep the c1 bishop flexible (d2, e3, or f4) to support both central and queenside breaks.',
      ],
      black: [
        'Avoid copying White blindly once White commits to an asymmetric plan.',
        'Prepare ...d6-d5 or ...a6/...Rb8/...b5 to seize active counterplay.',
        'Contest the d4 square and keep the g7 bishop unblocked along the long diagonal.',
      ],
    },
    keyOpenings: ['Symmetrical English (Four Knights / Rubinstein)', 'Double Fianchetto English'],
  },
];

export interface ExampleDetectorFen {
  label: string;
  fen: string;
}

export const EXAMPLE_DETECTOR_FENS: ExampleDetectorFen[] = [
  {
    label: 'QGD Exchange',
    fen: 'r2q1rk1/pp1nbppp/2p2n2/3p1bB1/3P4/2N1PN2/PP2BPPP/R2Q1RK1 w - - 4 11',
  },
  {
    label: 'Panov IQP',
    fen: 'r1bq1rk1/pp3ppp/2n1pn2/3b4/3P4/2NB1N2/PP3PPP/R2QR1K1 w - - 0 12',
  },
  {
    label: 'KID Mar del Plata',
    fen: 'r1bq1rk1/ppp3bp/2np2pn/3Pp3/2P1Pp2/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 10',
  },
  {
    label: 'Reversed IQP',
    fen: 'r2q1rk1/pp3ppp/2nb1n2/3p4/6b1/2N1PN2/PP2BPPP/R1BQ1RK1 b - - 2 11',
  },
];
