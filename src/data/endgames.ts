import type { EndgamePosition } from '@/types/chess';

export const ENDGAMES: EndgamePosition[] = [
  // ==========================================
  // BASIC ENDINGS (3)
  // ==========================================
  {
    id: 'two-bishops-mate',
    name: 'Two Bishops Checkmate (Parallel Barrier)',
    category: 'Basic Endings',
    difficulty: 'Essential Technique',
    fen: '8/8/3k4/8/3BB3/4K3/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kf4',
    summary:
      'Place your two Bishops side-by-side to slice the board with parallel diagonals, then use your King to drive the enemy King step-by-step into any corner for checkmate.',
    keyPrinciples: [
      "Keep the Bishops paired on adjacent diagonals (like d4 and e4) so Black's King can never cross the barrier.",
      "Advance your King first (1. Kf4 / Kf5) to take away space before shrinking the Bishops' diagonal box.",
      "Once Black's King is trapped on the edge, herd it into a corner and watch out for accidental stalemate before delivering mate.",
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Parallel Diagonal Wall',
        description: 'Diagonal wall (c5–f5) cutting off Black’s King toward the a8/h8 target corners.',
        defaultEnabled: true,
        colorClass: 'sky',
        squares: [
          { square: 'c5', tone: 'square-rule' },
          { square: 'd5', tone: 'square-rule' },
          { square: 'e5', tone: 'square-rule' },
          { square: 'f5', tone: 'square-rule' },
          { square: 'a8', tone: 'key-square' },
          { square: 'h8', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Parallel diagonal walls paired with King advance (1. Kf4).',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'd4', dest: 'a7', brush: 'keyLine', label: 'Dark' },
          { orig: 'e4', dest: 'b7', brush: 'keyLine', label: 'Light' },
          { orig: 'e3', dest: 'f4', brush: 'green', label: 'Kf4' },
        ],
      },
    ],
  },
  {
    id: 'wrong-colored-bishop',
    name: 'Wrong-Colored Bishop & Rook Pawn',
    category: 'Basic Endings',
    difficulty: 'Fundamental',
    fen: '5k2/8/8/6KP/2B5/8/8/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Kg7!',
    summary:
      'A Bishop and rook pawn cannot win if the Bishop does not control the promotion square—provided the defending King reaches that corner first.',
    keyPrinciples: [
      "Verify the corner color: h8 is a dark square, while White's Bishop on c4 is light-squared—it can never drive Black off h8.",
      'Immediately play 1...Kg7! to guarantee entry into h8 (1...Ke7? loses to 2. Kg6! and 3. Kh7!).',
      'Once in the corner, bounce between g8 and h8; White can only create stalemate.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Dark Promotion Corner vs. Light Bishop',
        description: 'Dark corner (h8), entry square (g7), and White’s light-squared bishop (c4).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'h8', tone: 'key-square' },
          { square: 'g7', tone: 'key-square' },
          { square: 'c4', tone: 'outpost-black' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Kg7! secures permanent shelter in the h8 corner.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'f8', dest: 'g7', brush: 'green', label: 'Kg7!' },
          { orig: 'g7', dest: 'h8', brush: 'keyLine', label: 'Corner' },
        ],
      },
    ],
  },
  {
    id: 'rook-vs-bishop-corner',
    name: 'Rook vs. Bishop (Avoid Zugzwang)',
    category: 'Basic Endings',
    difficulty: 'Intermediate',
    fen: '6k1/2R5/7K/8/2b5/8/8/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Bf1!',
    summary:
      'In Rook vs. Bishop defenses against the back-rank corner, keep the Bishop flexible along long diagonals. Stepping carelessly to a square adjacent to the King allows a fatal zugzwang.',
    keyPrinciples: [
      'Avoid placing the Bishop on e6 where 2. Kg6! puts Black in deadly zugzwang with no safe diagonal left.',
      'Stay active on a distant square like f1 or a2 so your Bishop can always give interposing checks or retreat.',
      'Keep your King tucked near the safe corner of the opposite color from your Bishop.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe Corner & Danger Square',
        description: 'Safe corner (g8), White’s invasion square (g6), and the e6 zugzwang trap.',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'g8', tone: 'key-square' },
          { square: 'g6', tone: 'cutoff-square' },
          { square: 'e6', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Keep distance with 1...Bf1! (avoid 1...Be6?? running into 2. Kg6!).',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'c4', dest: 'f1', brush: 'green', label: 'Bf1!' },
          { orig: 'c4', dest: 'e6', brush: 'red', label: 'Be6??' },
        ],
      },
    ],
  },

  // ==========================================
  // KNIGHT VS. PAWN (7)
  // ==========================================
  {
    id: 'knight-stops-pawn',
    name: 'Knight vs. Pawn (The Fork & Sacrifice)',
    category: 'Knight vs. Pawn',
    difficulty: 'Fundamental',
    fen: '8/8/8/6K1/8/1pkN4/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'draw',
    goalText: 'White to Draw',
    keyMove: '1. Nc5!',
    summary:
      'A lone Knight can almost always stop a non-rook pawn by threatening a royal fork on the promotion path—even if it means sacrificing the Knight for the pawn to reach a dead draw.',
    keyPrinciples: [
      'Avoid passive retreats like 1. Nc1? (1...b2 2. Ne2+ Kd2 promotes) or 1. Nf2? (1...b2 promotes).',
      'Play 1. Nc5! immediately: if 1...b2, then 2. Na4+! forks the King and pawn and sacrifices the Knight on b2 for an instant draw.',
      'Against any Black King move (1...Kc4), play 2. Na4! to stay right in front of the pawn.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Royal Fork Defense',
        description: 'Key jump (c5), fork square (a4), and target pawn square (b2).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'c5', tone: 'key-square' },
          { square: 'a4', tone: 'square-rule' },
          { square: 'b2', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Nc5! threatens 2. Na4+! forking King and pawn if ...b2.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'd3', dest: 'c5', brush: 'green', label: 'Nc5!' },
          { orig: 'c5', dest: 'a4', brush: 'keyLine', label: 'Na4+' },
        ],
      },
    ],
  },
  {
    id: 'pawn-outruns-knight',
    name: 'Pawn Outruns Knight (Rook Decoy)',
    category: 'Knight vs. Pawn',
    difficulty: 'Fundamental',
    fen: '4K3/8/8/5Pk1/7R/8/5n2/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. f6!',
    summary:
      'Knights struggle to stop advanced passed pawns when their own path is awkward. Leave the Rook hanging as a decoy and sprint the f-pawn forward—Black cannot catch it in time.',
    keyPrinciples: [
      'Push 1. f6! immediately—after 1...Kxh4 2. f7, the Knight has no square that halts f8=Q.',
      'Saving the Rook instead throws away the win into a drawn endgame.',
      'Count Knight jumps carefully: even two squares away, a Knight often needs an extra move to switch color complexes.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Promotion Runway & Decoy',
        description: 'Passed f-pawn promotion path (f6–f8) enabled by sacrificing the h4 Rook.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'f6', tone: 'key-square' },
          { square: 'f7', tone: 'key-square' },
          { square: 'f8', tone: 'key-square' },
          { square: 'h4', tone: 'square-rule' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. f6! sprints straight to promotion even after ...Kxh4.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'f5', dest: 'f6', brush: 'green', label: 'f6!' },
          { orig: 'f6', dest: 'f8', brush: 'keyLine', label: 'Run' },
        ],
      },
    ],
  },
  {
    id: 'knight-magic-square-gpawn',
    name: "Knight's Unique Stopping Square (g-Pawn)",
    category: 'Knight vs. Pawn',
    difficulty: 'Intermediate',
    fen: '8/7N/1K6/8/8/6p1/7k/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'draw',
    goalText: 'White to Draw',
    keyMove: '1. Ng5!',
    summary:
      'When your King is far from the promotion race, your Knight must find the single hub square that covers the enemy pawn regardless of who moves next. Here, g5 is the only drawing square.',
    keyPrinciples: [
      'Play 1. Ng5! immediately—it threatens both Nf3+ and Nh3+, covering the g1 promotion square from either side.',
      'After 1...g2 2. Nf3+! forces the Knight straight onto g1 (2...Kg3 3. Ng1) for a dead draw.',
      'Moving your King closer instead wastes the crucial tempo and lets Black queen.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Knight Hub & Checking Squares',
        description: 'Unique stopping square (g5), checking squares (f3, h3), and g1 blockade.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'g5', tone: 'key-square' },
          { square: 'f3', tone: 'square-rule' },
          { square: 'h3', tone: 'square-rule' },
          { square: 'g1', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Ng5! reaches both f3 and h3 to halt the g-pawn.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'h7', dest: 'g5', brush: 'green', label: 'Ng5!' },
          { orig: 'g5', dest: 'f3', brush: 'keyLine', label: 'Nf3+' },
          { orig: 'g5', dest: 'h3', brush: 'keyLine', label: 'Nh3+' },
        ],
      },
    ],
  },
  {
    id: 'knight-circuit-rook-pawn',
    name: 'Rook Pawn vs. Knight (Correct Circuit)',
    category: 'Knight vs. Pawn',
    difficulty: 'Intermediate',
    fen: '8/8/3K4/8/8/p2N4/k7/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'draw',
    goalText: 'White to Draw',
    keyMove: '1. Nb4+!',
    summary:
      'Against a rook pawn near promotion, even knowing the right Knight circuit is not enough—picking the wrong checking square lets the enemy King shoulder your Knight out of the way.',
    keyPrinciples: [
      'Choose 1. Nb4+! (heading toward c2/d3/c5) so your King can step to c5 and support the blockade.',
      'Avoid 1. Nc1+??—after 1...Kb1!, the Knight has no safe circuit left and Black forces the pawn through.',
      'Always evaluate how the enemy King reacts to your check before jumping in.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe Circuit vs. Corner Trap',
        description: 'Winning check (b4) and King support (c5) vs. the losing c1/b1 trap.',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'b4', tone: 'key-square' },
          { square: 'c5', tone: 'square-rule' },
          { square: 'c1', tone: 'cutoff-square' },
          { square: 'b1', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Nb4+! holds the draw; 1. Nc1+?? loses to ...Kb1!.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'd3', dest: 'b4', brush: 'green', label: 'Nb4+' },
          { orig: 'd3', dest: 'c1', brush: 'red', label: 'Nc1?' },
        ],
      },
    ],
  },
  {
    id: 'lone-knight-corner-mate',
    name: 'Lone Knight Corner Checkmate Trap',
    category: 'Knight vs. Pawn',
    difficulty: 'Fundamental',
    fen: '8/8/8/8/p6N/8/k1K5/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Ka3!',
    summary:
      'A lone Knight cannot force checkmate on an open board, yet pushing your own rook pawn carelessly can entomb your King in the corner and allow a humiliating forced mate.',
    keyPrinciples: [
      'Keep your King active with 1...Ka3! (or 1...Ka1) so White can never seal you inside the a1 box.',
      'Never play 1...a3?? here—it cuts off your own escape square and allows White’s Knight to march over for Nb3#.',
      'In Rook-pawn endgames against a Knight, stalemate freedom is always more valuable than advancing the pawn one extra rank.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Escape Square vs. Corner Mate Box',
        description: 'Safe square (a3) vs. the corner prison (a1) and mating square (b3).',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'a3', tone: 'key-square' },
          { square: 'a1', tone: 'cutoff-square' },
          { square: 'b3', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Ka3! escapes easily; 1...a3?? walks into forced mate.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'a2', dest: 'a3', brush: 'green', label: 'Ka3!' },
          { orig: 'a4', dest: 'a3', brush: 'red', label: 'a3??' },
        ],
      },
    ],
  },
  {
    id: 'king-fends-off-knight',
    name: 'King Fends Off Knight (3-Square Diagonal)',
    category: 'Knight vs. Pawn',
    difficulty: 'Intermediate',
    fen: '8/8/6K1/1k6/3n3P/8/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kf6!',
    summary:
      'Standing diagonally two squares from an enemy Knight—the 3-square diagonal—is the most efficient shield in chess. It forces the Knight to spend three whole moves just to deliver a check.',
    keyPrinciples: [
      'Play 1. Kf6! immediately (the only winning move) to shoulder Black’s Knight away from the h-pawn.',
      'Pushing 1. h5? prematurely lets the Knight jump into the race with ...Ne6–f8 or ...Nf3–g5 to draw.',
      'Keep your King diagonally offset from the Knight as your passed pawn marches to h8.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Optimal Knight-Shouldering Diagonal',
        description: 'Standing on f6 forces the d4 Knight three jumps away from checking.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'f6', tone: 'key-square' },
          { square: 'd4', tone: 'cutoff-square' },
          { square: 'h8', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Kf6! shoulders the Knight off; 1. h5? throws away the win.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'g6', dest: 'f6', brush: 'green', label: 'Kf6!' },
          { orig: 'f6', dest: 'd4', brush: 'keyLine', label: 'Shield' },
          { orig: 'h4', dest: 'h5', brush: 'red', label: 'h5?' },
        ],
      },
    ],
  },
  {
    id: 'knight-barrier-circumvention',
    name: "Bypassing the Knight's Barrier",
    category: 'Knight vs. Pawn',
    difficulty: 'Essential Technique',
    fen: '8/8/8/4k3/8/7p/p1N2K2/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'win',
    goalText: 'Black to Win',
    keyMove: '1...Kd6!',
    summary:
      'A Knight posted near the corner erects an invisible 4-square no-go barrier against an approaching King. Take the cleanest detour around it to dislodge the Knight before the enemy King arrives.',
    keyPrinciples: [
      'A Knight on c2 creates a friction barrier along d3, d4, d5, and e3—charging straight through wastes winning tempi.',
      'Play 1...Kd6! to swing swiftly around the outside toward c5 and bully the Knight off the a2 pawn.',
      'With White’s King tied down to stopping the h-pawn, dismantling the Knight’s barrier wins effortlessly.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Knight Barrier & Detour Path',
        description: 'Avoid the Knight’s no-go squares (d3–d5, e3) via the d6–c5 detour.',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'd3', tone: 'cutoff-square' },
          { square: 'd4', tone: 'cutoff-square' },
          { square: 'd5', tone: 'cutoff-square' },
          { square: 'e3', tone: 'cutoff-square' },
          { square: 'd6', tone: 'key-square' },
          { square: 'c5', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Detour cleanly via Kd6–c5 to chase the Knight off a2.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'e5', dest: 'd6', brush: 'green', label: 'Kd6!' },
          { orig: 'd6', dest: 'c5', brush: 'keyLine', label: 'Route' },
          { orig: 'e5', dest: 'e4', brush: 'red', label: 'Ke4?' },
        ],
      },
    ],
  },

  // ==========================================
  // QUEEN VS. PAWN (5)
  // ==========================================
  {
    id: 'queen-vs-pawn-staircase',
    name: 'Queen vs. 7th-Rank Pawn (Winning Staircase)',
    category: 'Queen vs. Pawn',
    difficulty: 'Essential Technique',
    fen: '8/8/5Kp1/6Rp/7P/6r1/6k1/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'win',
    goalText: 'Black to Win',
    keyMove: '1...Rxg5!',
    summary:
      'Liquidate confidently into a Queen vs. 7th-rank center/knight pawn endgame when your King can be brought closer during the checks. Only 1...Rxg5! wins here.',
    keyPrinciples: [
      'Take with 1...Rxg5!—after 2. hxg5 h4 3. Kxg6 h3 4. Kf7 h2 5. g6 h1=Q 6. g7, the Queen staircase wins cleanly.',
      'Approach step-by-step with checks until the enemy King is forced in front of its pawn, then advance your own King each time.',
      'This exact liquidation technique turns a messy rook ending into a textbook win.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Liquidation & Promotion Squares',
        description: 'Capture on g5 to race the h-pawn home and win via the Queen staircase.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'g5', tone: 'key-square' },
          { square: 'h1', tone: 'key-square' },
          { square: 'g7', tone: 'cutoff-square' },
          { square: 'g8', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Rxg5! is the only winning move, starting the decisive h-pawn race.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'g3', dest: 'g5', brush: 'green', label: 'Rxg5!' },
          { orig: 'h5', dest: 'h1', brush: 'keyLine', label: 'Run' },
        ],
      },
    ],
  },
  {
    id: 'queen-vs-rook-pawn-corner',
    name: 'Queen vs. Rook Pawn (Right Corner Escape)',
    category: 'Queen vs. Pawn',
    difficulty: 'Fundamental',
    fen: '6K1/7P/8/8/8/8/5kq1/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'draw',
    goalText: 'White to Draw',
    keyMove: '1. Kf8!',
    summary:
      'When escaping check with a 7th-rank rook pawn, stepping into the corner lets the enemy King gain decisive tempi. Always step toward the center/open side to keep stalemate intact.',
    keyPrinciples: [
      'Play 1. Kf8! (or 1. Kf7!) to hold the effortless draw—threatening to promote on h8 if Black grabs the move.',
      'Avoid 1. Kh8??—Black plays 1...Kg3! and brings the King into the winning zone with lethal mating threats.',
      'When defending with a rook pawn on the 7th, every free tempo decides between draw and forced mate.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe Escape vs. Corner Trap',
        description: 'Step to f8/f7 to draw; h8 walks into ...Kg3!! mating threats.',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'f8', tone: 'key-square' },
          { square: 'f7', tone: 'key-square' },
          { square: 'h8', tone: 'cutoff-square' },
          { square: 'g3', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Kf8! draws easily; 1. Kh8?? loses to 1...Kg3!!.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'g8', dest: 'f8', brush: 'green', label: 'Kf8!' },
          { orig: 'g8', dest: 'h8', brush: 'red', label: 'Kh8?' },
        ],
      },
    ],
  },
  {
    id: 'queen-vs-pawn-winning-zone',
    name: 'Queen vs. Pawn (Stay in the Winning Zone)',
    category: 'Queen vs. Pawn',
    difficulty: 'Intermediate',
    fen: '8/8/8/4K3/8/4k3/5p1p/3Q4 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Qh1!',
    summary:
      'Against bishop or rook pawns on the 7th rank, your King must remain inside the winning zone close enough to assist checkmate. Capture the weaker threat without drifting away.',
    keyPrinciples: [
      'Play 1. Qh1! (or 1. Kf5!) to freeze both pawns while keeping your King close to the mating net.',
      'Never wander away with 1. Kd5?—giving Black time to advance or maneuver lets the position slip.',
      'Once your Queen picks up the h2 pawn, your King is already poised to deliver checkmate.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Winning Zone & Targets',
        description: 'Keep White’s King inside the zone near e5/f4 while picking up h2.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'h1', tone: 'key-square' },
          { square: 'e5', tone: 'square-rule' },
          { square: 'f4', tone: 'square-rule' },
          { square: 'f2', tone: 'cutoff-square' },
          { square: 'h2', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Qh1! wins cleanly; drifting with 1. Kd5? leaves the winning zone.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'd1', dest: 'h1', brush: 'green', label: 'Qh1!' },
          { orig: 'e5', dest: 'd5', brush: 'red', label: 'Kd5?' },
        ],
      },
    ],
  },
  {
    id: 'queen-vs-bishop-pawn-stalemate',
    name: 'Queen vs. Bishop Pawn (Corner Stalemate)',
    category: 'Queen vs. Pawn',
    difficulty: 'Essential Technique',
    fen: '8/8/8/8/3K4/8/1kp1Q3/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Ka1!',
    summary:
      'A bishop pawn (c- or f-file) on the 7th draws against a Queen whenever the enemy King is too far away, because stepping into the corner creates an immediate stalemate sanctuary.',
    keyPrinciples: [
      'Play 1...Ka1! (the ONLY drawing move)—if White plays 2. Qxc2, it is instant stalemate!',
      'Stepping to 1...Kb1?? blunders straight into 2. Kc3! c1=Q+ 3. Kb3 with unstoppable mate.',
      'This corner-stalemate motif is the #1 reason bishop pawns draw when center/knight pawns lose.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Stalemate Sanctuary vs. Losing Trap',
        description: 'a1 holds the draw by stalemate; b1 walks into Kc3 mating threats.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'a1', tone: 'key-square' },
          { square: 'c2', tone: 'square-rule' },
          { square: 'b1', tone: 'cutoff-square' },
          { square: 'c3', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Ka1! threatens stalemate; 1...Kb1?? loses to 2. Kc3!.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'b2', dest: 'a1', brush: 'green', label: 'Ka1!' },
          { orig: 'b2', dest: 'b1', brush: 'red', label: 'Kb1??' },
        ],
      },
    ],
  },
  {
    id: 'queen-vs-queen-second-rank',
    name: 'Queen vs. Queen (Avoid 2nd-Rank Check)',
    category: 'Queen vs. Pawn',
    difficulty: 'Intermediate',
    fen: '8/8/8/8/2Q2K2/8/8/5k1q b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Kg1!',
    summary:
      'In cornered Queen vs. Queen endings, one golden guideline saves games at every level: never allow the attacker to deliver a horizontal check along the 2nd rank.',
    keyPrinciples: [
      'Play 1...Kg1! (the ONLY drawing move) so that a check on the 1st rank runs into an interposition on g2.',
      'Avoid 1...Kf2?—it allows 2. Qc2+! on the 2nd rank, letting White’s Queen step closer with decisive mating threats.',
      'When defending under heavy checks, keep your Queen ready to block along the corner diagonal.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe Shelter vs. 2nd-Rank Check',
        description: 'g1/h2 stay safe with g2 ready to block; f2 allows the winning 2nd-rank check Qc2+!.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'g1', tone: 'key-square' },
          { square: 'h2', tone: 'key-square' },
          { square: 'g2', tone: 'square-rule' },
          { square: 'f2', tone: 'cutoff-square' },
          { square: 'c2', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Kg1! avoids horizontal checks; 1...Kf2? falls to 2. Qc2+!.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'f1', dest: 'g1', brush: 'green', label: 'Kg1!' },
          { orig: 'f1', dest: 'f2', brush: 'red', label: 'Kf2?' },
        ],
      },
    ],
  },

  // ==========================================
  // ROOK VS. PAWN (2)
  // ==========================================
  {
    id: 'rook-vs-pawn-march',
    name: 'Rook vs. Pawn (March the King)',
    category: 'Rook vs. Pawn',
    difficulty: 'Fundamental',
    fen: '8/8/7K/8/3k4/4p3/8/4R3 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kg5!',
    summary:
      'Against an advanced passed pawn, aimless Rook checks often push the enemy King closer to its pawn. Keep your Rook behind the pawn and sprint your own King in immediately.',
    keyPrinciples: [
      "Resist 1. Rd1+?—it helps Black's King advance to e4 and f3, turning a clean win into a draw.",
      'March your King straight toward the pawn with 1. Kg5! followed by Kf4 and Kf3.',
      'Your Rook on e1 already pins the pawn down; bringing your King in is all you need to win it cleanly.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Direct King Approach',
        description: 'Rook blockades on e1; target pawn on e3; winning arrival square on f3.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'e1', tone: 'square-rule' },
          { square: 'e3', tone: 'cutoff-square' },
          { square: 'f3', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'March immediately (Kg5–f4–f3); avoid Rd1+? which helps Black’s King.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'h6', dest: 'g5', brush: 'green', label: 'Kg5!' },
          { orig: 'g5', dest: 'f4', brush: 'green' },
          { orig: 'f4', dest: 'f3', brush: 'green' },
          { orig: 'e1', dest: 'd1', brush: 'red', label: 'Rd1?' },
        ],
      },
    ],
  },
  {
    id: 'rook-vs-h-pawn-6th',
    name: 'Rook vs. h-Pawn on 6th (King Before Pawn)',
    category: 'Rook vs. Pawn',
    difficulty: 'Fundamental',
    fen: '8/8/4k1KP/8/8/8/8/r7 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'draw',
    goalText: 'White to Draw',
    keyMove: '1. Kg7!',
    summary:
      'One of the most famous blunders in rook vs. pawn endings: pushing the h-pawn forward prematurely traps your own King on the edge and lets Black force checkmate or win the pawn.',
    keyPrinciples: [
      'Play 1. Kg7! (the ONLY drawing move) to keep your King ahead of the pawn and shoulder Black away.',
      'Rushing 1. h7? loses immediately to 1...Rg1+ 2. Kh6 Kf7! followed by ...Rh1 or ...Rg3 traps.',
      'Always safeguard your King’s escape route on the g-file before advancing a rook pawn to the 7th rank.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe g7 Square vs. Edge Trap',
        description: 'g7 is the sole drawing move; h7 allows ...Rg1+ and ...Kf7 trapping the King.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'g7', tone: 'key-square' },
          { square: 'h7', tone: 'cutoff-square' },
          { square: 'f7', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Kg7! draws; 1. h7? loses to 1...Rg1+! and ...Kf7.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'g6', dest: 'g7', brush: 'green', label: 'Kg7!' },
          { orig: 'h6', dest: 'h7', brush: 'red', label: 'h7?' },
        ],
      },
    ],
  },

  // ==========================================
  // BISHOP VS. KNIGHT (1)
  // ==========================================
  {
    id: 'bishop-dominates-knight',
    name: 'Bishop Dominates Knight on the Rim',
    category: 'Bishop vs. Knight',
    difficulty: 'Intermediate',
    fen: '8/7k/8/7n/2P5/2B2K2/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Be5!',
    summary:
      "A Bishop placed exactly three squares away from a rim Knight along the same rank or file takes away all four of the Knight's escape squares at once.",
    keyPrinciples: [
      'Play 1. Be5!—from e5, the Bishop controls g7, f6, f4, and g3 simultaneously, paralyzing the Knight on h5.',
      'With the Knight completely trapped, either march your King in (Kg4) to win it or push your c-pawn unopposed.',
      'Remember this 3-square geometry whenever you have a Bishop vs. Knight endgame—it regularly wins pieces out of nowhere.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'The 3-Square Knight Domination Barrier',
        description: 'From e5, the Bishop controls all four knight escape squares (g7, f6, f4, g3).',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'e5', tone: 'key-square' },
          { square: 'g7', tone: 'cutoff-square' },
          { square: 'f6', tone: 'cutoff-square' },
          { square: 'f4', tone: 'cutoff-square' },
          { square: 'g3', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Be5! traps Black’s rim Knight completely.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [{ orig: 'c3', dest: 'e5', brush: 'green', label: 'Be5!' }],
      },
    ],
  },

  // ==========================================
  // OPPOSITE-COLOURED BISHOPS (1)
  // ==========================================
  {
    id: 'opposite-colored-bishops-draw',
    name: 'Opposite-Colored Bishops Fortress',
    category: 'Opposite-Coloured Bishops',
    difficulty: 'Essential Technique',
    fen: '8/3k4/3P1K2/1b2P3/8/6B1/8/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Bc4!',
    summary:
      "Opposite-colored bishop endgames are famously drawish—even two pawns down—if the defender sets up a blockade exclusively on squares of their own Bishop's color.",
    keyPrinciples: [
      "White's Bishop is dark-squared (g3), so every piece you place on a light square is completely untouchable by it.",
      '1...Bc4! is the ONLY drawing move—it keeps the diagonal controlled and prepares to blockade the pawns on light squares (Kd7 + Be6).',
      'If White tries to drive your bishop away, stay anchored on the light squares so both passed pawns remain permanently frozen.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Light-Square Blockade Fortress',
        description: 'Light-square immune King (d7), blockade square (e6), and active defense (c4).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'd7', tone: 'key-square' },
          { square: 'e6', tone: 'key-square' },
          { square: 'c4', tone: 'square-rule' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Bc4! is the sole drawing move, preparing the e6 light-square blockade.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'b5', dest: 'c4', brush: 'green', label: 'Bc4!' },
          { orig: 'c4', dest: 'e6', brush: 'keyLine', label: 'Block' },
        ],
      },
    ],
  },

  // ==========================================
  // ROOK + PAWN VS. ROOK (5)
  // ==========================================
  {
    id: 'lucena-position',
    name: 'Lucena Position (Building the Bridge)',
    category: 'Rook + Pawn vs. Rook',
    difficulty: 'Essential Technique',
    fen: '4K3/4P1k1/8/8/8/8/3r4/5R2 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Rg1+!',
    summary:
      'The most important winning technique in all of rook endgames. White pushes the enemy King one file further away, places the Rook on the 4th rank, and marches the King out to shelter behind it.',
    keyPrinciples: [
      "Step 1: Play 1. Rg1+! to shove Black's King to the h-file so it cannot interfere with your King on f7/f6.",
      "Step 2: Move your Rook to the 4th rank (2. Rg4!) to prepare the 'Bridge' on e4.",
      "Step 3: Step out via Kf7-e6-f6-e5 against Black's checks, then block the final check with Re4! and promote.",
    ],
    overlays: [
      {
        id: 'zones',
        label: 'The 4th-Rank Bridge',
        description: 'Bridge setup (g4), shield square (e4), King exit (f7), and Black King target (h7).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'g4', tone: 'key-square' },
          { square: 'e4', tone: 'key-square' },
          { square: 'f7', tone: 'square-rule' },
          { square: 'h7', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Rg1+ pushes Black aside, 2. Rg4! sets up the 4th-rank bridge to e4.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'f1', dest: 'g1', brush: 'green', label: 'Rg1+' },
          { orig: 'g1', dest: 'g4', brush: 'keyLine', label: 'Rg4!' },
          { orig: 'g4', dest: 'e4', brush: 'green', label: 'Re4' },
        ],
      },
    ],
  },
  {
    id: 'philidor-position',
    name: 'Philidor Position (3rd/6th Rank Defense)',
    category: 'Rook + Pawn vs. Rook',
    difficulty: 'Essential Technique',
    fen: '4k3/7R/8/4K3/4P3/8/8/r7 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Ra6!',
    summary:
      'The #1 drawing technique in rook endgames. Keep your Rook on your 3rd rank (the 6th rank for Black) to stop the enemy King from advancing, then switch behind the pawn the instant it pushes.',
    keyPrinciples: [
      "Phase 1: Immediately claim the 6th rank with 1...Ra6! so White's King can never step in front of its pawn.",
      'Phase 2: Wait passively along the 6th rank until White is forced to push e4-e5.',
      "Phase 3: The moment e5 is played, drop your Rook to the 1st rank (...Ra1!)—White's King has no shelter from endless checks from behind.",
    ],
    overlays: [
      {
        id: 'zones',
        label: 'The 6th-Rank Barrier',
        description: 'Claim the 6th rank (a6–f6) to block White’s King from advancing ahead of e4.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'a6', tone: 'key-square' },
          { square: 'd6', tone: 'square-rule' },
          { square: 'e6', tone: 'square-rule' },
          { square: 'f6', tone: 'square-rule' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Ra6! holds the barrier; drop back to a1 once White pushes e5.',
        defaultEnabled: true,
        colorClass: 'amber',
        arrows: [
          { orig: 'a1', dest: 'a6', brush: 'green', label: 'Ra6!' },
          { orig: 'a6', dest: 'a1', brush: 'yellow', label: 'After e5' },
        ],
      },
    ],
  },
  {
    id: 'vancura-position',
    name: 'Vancura Defense (Rook vs. a-Pawn)',
    category: 'Rook + Pawn vs. Rook',
    difficulty: 'Intermediate',
    fen: 'R7/6k1/P7/8/1K6/8/8/5r2 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Rf6!',
    summary:
      'When an enemy rook pawn reaches the 6th rank with its own Rook stuck in front on a8, checking from behind fails. Instead, attack the pawn laterally from the 6th rank (1...Rf6!).',
    keyPrinciples: [
      "Avoid pointless rear checks like 1...Rb1+? or 1...Ra1? which let White's King march to a7/b7 and free the Rook.",
      "Play 1...Rf6! to tie White's King to the a6 pawn—whenever the King steps away, you check laterally or win the pawn.",
      'Keep your King safely on g7/h7 (away from skewering checks) while maintaining lateral pressure on a6.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Lateral Pressure on the a6 Pawn',
        description: 'Ideal Vancura square (f6), pinned target pawn (a6), and safe shelter (g7).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'f6', tone: 'key-square' },
          { square: 'a6', tone: 'cutoff-square' },
          { square: 'g7', tone: 'square-rule' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Rf6! attacks a6 laterally, tying down White’s King.',
        defaultEnabled: true,
        colorClass: 'sky',
        arrows: [
          { orig: 'f1', dest: 'f6', brush: 'green', label: 'Rf6!' },
          { orig: 'f6', dest: 'a6', brush: 'keyLine', label: 'Pin a6' },
        ],
      },
    ],
  },
  {
    id: 'short-side-defense',
    name: 'Short-Side King, Long-Side Checks',
    category: 'Rook + Pawn vs. Rook',
    difficulty: 'Essential Technique',
    fen: '6k1/1R6/4KP2/8/8/8/8/r7 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Re1+!',
    summary:
      "When the opponent's pawn reaches the 6th rank before you can set up the Philidor, survive by placing your King on the short side of the pawn (g8/h8) and checking with your Rook from the long side (a–e files).",
    keyPrinciples: [
      "Keep your King on the short side (g8) so it stays out of your own Rook's way and stops back-rank mates.",
      'Check from the long side (1...Re1+! followed by ...Rd1+/...Rf1+)—you need at least 3 files of checking distance.',
      "If White's King hides on d7/e7, attack the f6 pawn with ...Kf7 or switch behind it once it abandons defense.",
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Short Side Shelter vs. Long Side Checks',
        description: 'Short side shelter (g8, h8) and long-side checking square (e1).',
        defaultEnabled: true,
        colorClass: 'sky',
        squares: [
          { square: 'g8', tone: 'square-rule' },
          { square: 'h8', tone: 'square-rule' },
          { square: 'e1', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1...Re1+! initiates continuous checks from the long side.',
        defaultEnabled: true,
        colorClass: 'amber',
        arrows: [
          { orig: 'a1', dest: 'e1', brush: 'green', label: 'Re1+' },
          { orig: 'e1', dest: 'e6', brush: 'yellow', label: 'Check' },
        ],
      },
    ],
  },
  {
    id: 'rook-pawn-7th',
    name: 'R+P vs R (7th Rank Cutoff)',
    category: 'Rook + Pawn vs. Rook',
    difficulty: 'Intermediate',
    fen: '5k2/1P6/1K6/8/8/8/3R4/1r6 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kc7!',
    summary:
      'Cutting off the enemy king vertically by two files wins effortlessly. With Black’s king stranded past the d-file, escort your king forward (Kc7! or Ka6) to shield from checks and push through promotion.',
    keyPrinciples: [
      'A rook cutting off the defending king along a file keeps Black completely sidelined.',
      'Step toward the pawn (Kc7!) rather than retreating — if Black plays ...Ke7, White promotes cleanly or bridges.',
      'Notice the threat: with the rook shielding from d-file invasion, Black’s horizontal checks run out of space.',
    ],
    overlays: [
      {
        id: 'cutoff-file',
        label: 'Cutting-Off File (d-file)',
        description: 'White’s rook locks Black’s king out of the queenside defense.',
        defaultEnabled: true,
        colorClass: 'rose',
        squares: [
          { square: 'd1', tone: 'cutoff-square' },
          { square: 'd2', tone: 'cutoff-square' },
          { square: 'd3', tone: 'cutoff-square' },
          { square: 'd4', tone: 'cutoff-square' },
          { square: 'd5', tone: 'cutoff-square' },
          { square: 'd6', tone: 'cutoff-square' },
          { square: 'd7', tone: 'cutoff-square' },
          { square: 'd8', tone: 'cutoff-square' },
        ],
        arrows: [{ orig: 'd2', dest: 'd8', brush: 'cutoff', label: 'Cutoff' }],
      },
      {
        id: 'shelter-squares',
        label: 'Key Shelter Squares',
        description: 'White’s winning king path to c7 (or a6) toward the b8 promotion square.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'c7', tone: 'key-square' },
          { square: 'a6', tone: 'key-square' },
          { square: 'b8', tone: 'key-square' },
        ],
        arrows: [{ orig: 'b6', dest: 'c7', brush: 'keyLine', label: 'Kc7!' }],
      },
    ],
  },

  // ==========================================
  // PAWN ENDINGS (5)
  // ==========================================
  {
    id: 'key-squares-opposition',
    name: 'Key Squares (King Before Pawn)',
    category: 'Pawn Endings',
    difficulty: 'Fundamental',
    fen: '8/5k2/8/3K4/4P3/8/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kd6!',
    summary:
      'For a pawn on the 4th rank, the three squares two ranks ahead (d6, e6, f6) are the Key Squares. Reaching any one of them with your King guarantees promotion regardless of who has the opposition.',
    keyPrinciples: [
      'Always lead with your King—pushing 1. e5? immediately throws away the win to 1...Ke7!.',
      'Once your King occupies a key square (1. Kd6!), escort the pawn forward without allowing stalemate.',
      'If your King reaches the 6th rank in front of the pawn, the game is always won regardless of the move.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Key Squares for the e4 Pawn',
        description: 'Key Squares: d6, e6, f6 — landing White’s King on any of these secures the win.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'd6', tone: 'key-square' },
          { square: 'e6', tone: 'key-square' },
          { square: 'f6', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Kd6! seizes the key square; e5? is a blunder allowing ...Ke7 draw.',
        defaultEnabled: true,
        colorClass: 'amber',
        arrows: [
          { orig: 'd5', dest: 'd6', brush: 'green', label: 'Kd6!' },
          { orig: 'e4', dest: 'e5', brush: 'red', label: 'e5?' },
        ],
      },
    ],
  },
  {
    id: 'rule-of-the-square',
    name: 'Rule of the Square',
    category: 'Pawn Endings',
    difficulty: 'Fundamental',
    fen: '8/8/8/5k2/P7/8/8/7K w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. a5!',
    summary:
      'Draw an imaginary square from the pawn to its promotion square and sideways toward the enemy King. If the defending King cannot step inside that square on its turn, the pawn promotes unaided.',
    keyPrinciples: [
      'Count the steps to promotion (after 1. a5, three steps: a6, a7, a8) and measure the same number of files sideways (a5 to d5).',
      "After 1. a5!, the square is a5-d5-d8-a8; Black's King on f5 can only reach the e-file and fails to catch it.",
      'Wasting a single move (like 1. Kg2?) lets Black play 1...Ke5! and step inside the square.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Square of the Pawn After 1. a5',
        description: 'Outline of the a5–d5–d8–a8 square and the a8 promotion target.',
        defaultEnabled: true,
        colorClass: 'sky',
        squares: [
          { square: 'a5', tone: 'square-rule' },
          { square: 'b5', tone: 'square-rule' },
          { square: 'c5', tone: 'square-rule' },
          { square: 'd5', tone: 'square-rule' },
          { square: 'a6', tone: 'square-rule' },
          { square: 'd6', tone: 'square-rule' },
          { square: 'a7', tone: 'square-rule' },
          { square: 'd7', tone: 'square-rule' },
          { square: 'a8', tone: 'key-square' },
          { square: 'd8', tone: 'square-rule' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'a5! shrinks the square; Black’s King falls one file short via ...Ke6.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'a4', dest: 'a5', brush: 'green', label: 'a5!' },
          { orig: 'f5', dest: 'e6', brush: 'red', label: 'Short' },
        ],
      },
    ],
  },
  {
    id: 'rook-pawn-draw',
    name: 'Rook-Pawn Corner Stalemate',
    category: 'Pawn Endings',
    difficulty: 'Fundamental',
    fen: '4k3/8/5K2/8/7P/8/8/8 b - - 0 1',
    userColor: 'b',
    expectedOutcome: 'draw',
    goalText: 'Black to Draw',
    keyMove: '1...Kf8!',
    summary:
      'A rook pawn (a- or h-file) is the easiest pawn to draw against: if the defending King reaches the promotion corner (g8/h8), the attacking King can never evict it without causing stalemate.',
    keyPrinciples: [
      'Sprint straight toward the corner (1...Kf8!)—hesitating with 1...Kd7? lets White play 2. Kg7! and cut you off.',
      'Once you reach g8 or h8, simply shuffle between those two squares until White either drops the pawn or stalemates you.',
      'This exact drawing mechanism also applies whenever you have a lone King against a rook pawn and a wrong-colored bishop.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Safe Corner Drawing Zone',
        description: 'Entry square (f8), safe zone (g8), stalemate corner (h8), and White’s g7 cutoff.',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'f8', tone: 'key-square' },
          { square: 'g8', tone: 'key-square' },
          { square: 'h8', tone: 'key-square' },
          { square: 'g7', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Kf8! beats White to the corner before Kg7 cuts Black off.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'e8', dest: 'f8', brush: 'green', label: 'Kf8!' },
          { orig: 'f6', dest: 'g7', brush: 'red', label: 'Kg7' },
        ],
      },
    ],
  },
  {
    id: 'outside-passed-pawn',
    name: 'Outside Passed Pawn Decoy',
    category: 'Pawn Endings',
    difficulty: 'Fundamental',
    fen: '8/8/4k3/5p2/1P3P2/4K3/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kd4!',
    summary:
      'An outside passed pawn acts like a magnet: it forces the enemy King away from the main battleground, allowing your own King to invade and capture the remaining pawns.',
    keyPrinciples: [
      'Activate your King first (1. Kd4!) before pushing the outside pawn so you control key central squares.',
      "Use the b-pawn as a decoy to drag Black's King to the b-file, then abandon it to invade via e5 and capture f5.",
      'Even if Black wins your b-pawn, your King ends up miles ahead on the kingside to escort the f-pawn home.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Decoy & Invasion Plan',
        description: 'Decoy pawn (b4), invasion square (e5), and main target pawn (f5).',
        defaultEnabled: true,
        colorClass: 'sky',
        squares: [
          { square: 'b4', tone: 'square-rule' },
          { square: 'f5', tone: 'cutoff-square' },
          { square: 'e5', tone: 'key-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: 'Centralize via Kd4!, lure Black’s King with b5, and invade via e5.',
        defaultEnabled: true,
        colorClass: 'emerald',
        arrows: [
          { orig: 'e3', dest: 'd4', brush: 'green', label: 'Kd4!' },
          { orig: 'd4', dest: 'e5', brush: 'green', label: 'Invade' },
          { orig: 'b4', dest: 'b5', brush: 'keyLine', label: 'Decoy' },
        ],
      },
    ],
  },
  {
    id: 'trebuchet-triangulation',
    name: 'Trebuchet & Triangulation',
    category: 'Pawn Endings',
    difficulty: 'Intermediate',
    fen: '8/8/8/2K1p3/4P1k1/8/8/8 w - - 0 1',
    userColor: 'w',
    expectedOutcome: 'win',
    goalText: 'White to Win',
    keyMove: '1. Kd6!',
    summary:
      'A Trebuchet is a mutual Zugzwang where the side to move loses their pawn immediately. Playing 1. Kd5? walks straight into 1...Kf4! (White loses), so White triangulates via d6 to hand Black the move.',
    keyPrinciples: [
      'Never play 1. Kd5?—after 1...Kf4!, every White King move abandons the e4 pawn.',
      "Play 1. Kd6! first: this attacks e5 and forces Black's only defense, 1...Kf4.",
      'Now play 2. Kd5!, reaching the exact same Trebuchet with Black to move—forcing Black to abandon e5.',
    ],
    overlays: [
      {
        id: 'zones',
        label: 'Triangulation Into Mutual Zugzwang',
        description: 'Waiting triangle (d6), trebuchet square (d5), and Black’s forced reply (f4).',
        defaultEnabled: true,
        colorClass: 'emerald',
        squares: [
          { square: 'd6', tone: 'key-square' },
          { square: 'd5', tone: 'square-rule' },
          { square: 'f4', tone: 'cutoff-square' },
        ],
      },
      {
        id: 'arrows',
        label: 'Tactical Arrows',
        description: '1. Kd6! forces ...Kf4, then 2. Kd5! puts Black in mutual Zugzwang.',
        defaultEnabled: true,
        colorClass: 'rose',
        arrows: [
          { orig: 'c5', dest: 'd6', brush: 'green', label: 'Kd6!' },
          { orig: 'd6', dest: 'd5', brush: 'green', label: 'Kd5!' },
          { orig: 'c5', dest: 'd5', brush: 'red', label: 'Kd5?' },
        ],
      },
    ],
  },
];
