import type { PawnStructure } from '@/types/chess';

export const PAWN_STRUCTURES: PawnStructure[] = [
  {
    id: 'carlsbad',
    name: 'Carlsbad Structure',
    shortName: 'Carlsbad',
    category: "Queen's Gambit / d4",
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
  },
  {
    id: 'iqp',
    name: "Isolated Queen's Pawn (IQP)",
    shortName: 'IQP',
    category: 'Central Tension',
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
  },
  {
    id: 'maroczy-bind',
    name: 'Maroczy Bind',
    shortName: 'Maroczy',
    category: 'Semi-Open / Sicilian',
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
  },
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
