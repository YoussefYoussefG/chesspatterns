import type { Metadata } from 'next';
import { ChessPatternsApp } from '@/components/ChessPatternsApp';

export const metadata: Metadata = {
  title: 'Chess.com Game Scanner — Pawn Structure DNA & Endgame Extractor',
  description:
    'Scan any Chess.com player archive live to discover your Pawn Structure DNA, win/draw/loss rates, biggest positional leaks, and extract real ≤7-piece endgames to practice against the Lichess Tablebase.',
  openGraph: {
    type: 'website',
    title: 'Chess.com Game Scanner — Pawn Structure DNA | ChessPatterns',
    description:
      'Analyze real Chess.com games for pawn structures and launch extracted endgames straight into the Lichess Tablebase Lab.',
    url: '/scanner',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Chess.com Game Scanner — Pawn Structure DNA | ChessPatterns',
    description:
      'Scan real Chess.com games to uncover pawn structure leaks and practice your own endgames vs Tablebase.',
  },
};

export default function ScannerPage() {
  return <ChessPatternsApp initialModule="scanner" />;
}
