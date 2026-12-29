import type { Metadata } from 'next';
import { ChessPatternsApp } from '@/components/ChessPatternsApp';

export const metadata: Metadata = {
  title: 'Daily Drills — Spaced-Repetition Training Arena',
  description:
    'Train pawn structure recognition, thematic pawn breaks, and theoretical endgames against the live Lichess Tablebase with spaced repetition, streaks, and mastery tracking.',
  openGraph: {
    type: 'website',
    title: 'Daily Drills — Spaced-Repetition Training Arena | ChessPatterns',
    description:
      'Build lasting chess pattern recognition with daily spaced-repetition drills across 15 pawn structures and 29 theoretical endgames.',
    url: '/drills',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Daily Drills — Spaced-Repetition Training Arena | ChessPatterns',
    description:
      'Interactive pawn skeleton quizzes, pawn break challenges, and Tablebase endgame drills with streaks and mastery badges.',
  },
};

export default function DrillsPage() {
  return <ChessPatternsApp initialModule="drills" />;
}
