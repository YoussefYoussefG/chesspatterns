import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChessPatternsApp } from '@/components/ChessPatternsApp';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return PAWN_STRUCTURES.map((s) => ({ slug: s.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const structure = PAWN_STRUCTURES.find((s) => s.id === slug);
  if (!structure) {
    return { title: 'Structure Not Found' };
  }
  const title = `${structure.name} — Pawn Skeleton Explorer`;
  return {
    title,
    description: structure.summary,
    openGraph: {
      type: 'article',
      title: `${title} | ChessPatterns`,
      description: structure.summary,
      url: `/structures/${structure.id}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | ChessPatterns`,
      description: structure.summary,
    },
  };
}

export default async function StructurePage({ params }: PageProps) {
  const { slug } = await params;
  const structure = PAWN_STRUCTURES.find((s) => s.id === slug);
  if (!structure) {
    notFound();
  }
  return <ChessPatternsApp initialModule="pawns" initialSlug={structure.id} />;
}
