import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { TrainingProvider } from '@/context/TrainingContext';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://chesspatterns.vercel.app'),
  title: {
    default: 'ChessPatterns — Pawn Skeleton Explorer & Endgame Mastery Lab',
    template: '%s | ChessPatterns',
  },
  description:
    'Interactive dark-mode chess trainer featuring pawn structure skeletons, strategic plans, FEN detection, theoretical endgame overlays, and live Lichess Tablebase play.',
  openGraph: {
    type: 'website',
    siteName: 'ChessPatterns',
    title: 'ChessPatterns — Pawn Skeleton Explorer & Endgame Mastery Lab',
    description:
      'Explore classic pawn skeletons interactively and practice theoretical endgames against the live Lichess Tablebase.',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ChessPatterns — Pawn Skeleton Explorer & Endgame Mastery Lab',
    description:
      'Interactive pawn skeletons, FEN structure detection, visual endgame overlays, and Lichess Tablebase play.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="font-sans antialiased bg-[#0f1115] text-[#e6edf3] selection:bg-emerald-500/30 selection:text-emerald-200 overflow-x-hidden">
        <TrainingProvider>{children}</TrainingProvider>
        <Analytics />
      </body>
    </html>
  );
}
