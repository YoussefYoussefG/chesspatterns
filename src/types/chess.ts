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
