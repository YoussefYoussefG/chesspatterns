import type { Key } from '@lichess-org/chessground/types';

export type SquareKey = Key;

export type PieceColor = 'w' | 'b';

export type BoardOrientation = 'white' | 'black';

export type ArrowBrush =
  | 'whiteBreak'
  | 'blackBreak'
  | 'keyLine'
  | 'cutoff'
  | 'hint'
  | 'green'
  | 'blue'
  | 'red'
  | 'yellow';

export interface BoardArrow {
  orig: SquareKey;
  dest: SquareKey;
  brush: ArrowBrush;
  label?: string;
}

export type HighlightTone =
  | 'outpost-white'
  | 'outpost-black'
  | 'key-square'
  | 'cutoff-square'
  | 'square-rule'
  | 'opposition';

export interface SquareHighlight {
  square: SquareKey;
  tone: HighlightTone;
  label?: string;
}

export interface PawnStructure {
  id: string;
  name: string;
  shortName: string;
  category: string;
  ecoHint: string;
  fen: string;
  summary: string;
  pawnBreaks: {
    white: BoardArrow[];
    black: BoardArrow[];
    notes: string[];
  };
  outposts: {
    white: SquareKey[];
    black: SquareKey[];
    notes: string[];
  };
  keyPlans: {
    white: string[];
    black: string[];
  };
  keyOpenings?: string[];
}

export interface EndgameOverlayLayer {
  id: string;
  label: string;
  description: string;
  defaultEnabled: boolean;
  colorClass: string;
  squares?: SquareHighlight[];
  arrows?: BoardArrow[];
}

export type EndgameCategory =
  | 'Basic Endings'
  | 'Knight vs. Pawn'
  | 'Queen vs. Pawn'
  | 'Rook vs. Pawn'
  | 'Rook vs. Two Pawns'
  | 'Same-Coloured Bishops'
  | 'Bishop vs. Knight'
  | 'Opposite-Coloured Bishops'
  | 'Rook + Pawn vs. Rook'
  | 'Rook + Two Pawns vs. Rook'
  | 'Pawn Endings'
  | 'Other Material Relations';

export interface EndgamePosition {
  id: string;
  name: string;
  category: EndgameCategory;
  difficulty: 'Fundamental' | 'Intermediate' | 'Essential Technique';
  fen: string;
  userColor: PieceColor;
  expectedOutcome: 'win' | 'draw';
  goalText: string;
  keyMove?: string;
  summary: string;
  keyPrinciples: string[];
  overlays: EndgameOverlayLayer[];
}

export interface GmModelGame {
  id: string;
  structureId: string;
  white: string;
  whiteRating: number;
  black: string;
  blackRating: number;
  result: '1-0' | '0-1' | '1/2-1/2';
  date: string; // YYYY-MM-DD
  eco: string;
  openingName: string;
  timeClass: 'blitz' | 'rapid' | 'bullet' | 'daily';
  chessComUrl: string;
  confidence: number;
  reversed: boolean;
  structurePly: number; // 1-based ply index where structure appears
  structureFen: string;
  moves: string[]; // Clean SAN moves from standard start
  accuracies?: { white: number; black: number };
}

export interface CustomEndgamePayload {
  fen: string;
  userColor: PieceColor;
  title: string;
  subtitle: string;
  gameUrl?: string;
}
