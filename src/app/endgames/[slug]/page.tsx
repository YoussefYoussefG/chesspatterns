import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChessPatternsApp } from '@/components/ChessPatternsApp';
import { ENDGAMES } from '@/data/endgames';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return ENDGAMES.map((e) => ({ slug: e.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const endgame = ENDGAMES.find((e) => e.id === slug);
  if (!endgame) {
    return { title: 'Endgame Not Found' };
  }
  const title = `${endgame.name} — Endgame Mastery Lab`;
  return {
    title,
    description: endgame.summary,
    openGraph: {
      type: 'article',
      title: `${title} | ChessPatterns`,
      description: endgame.summary,
      url: `/endgames/${endgame.id}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ChessPatterns`,
      description: endgame.summary,
    },
  };
}

export default async function EndgamePage({ params }: PageProps) {
  const { slug } = await params;
  const endgame = ENDGAMES.find((e) => e.id === slug);
  if (!endgame) {
    notFound();
  }
  return <ChessPatternsApp initialModule="endgames" initialSlug={endgame.id} />;
}
