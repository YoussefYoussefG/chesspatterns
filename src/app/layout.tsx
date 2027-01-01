import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Newsreader } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { TrainingProvider } from '@/context/TrainingContext';
import './globals.css';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
});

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
    <html lang="en" className={`${newsreader.variable} ${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="font-sans antialiased bg-[#11100f] text-[#f2ece4] selection:bg-[#d96b38]/30 selection:text-[#f2ece4] overflow-x-hidden">
        <TrainingProvider>{children}</TrainingProvider>
        <Analytics />
      </body>
    </html>
  );
}
