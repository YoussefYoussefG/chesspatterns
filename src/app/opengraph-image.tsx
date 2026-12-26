import { ImageResponse } from 'next/og';

export const alt = 'ChessPatterns — Pawn Skeleton Explorer & Endgame Mastery Lab';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0f1115',
          padding: '64px',
          color: '#e6edf3',
          fontFamily: 'system-ui, sans-serif',
          border: '2px solid rgba(255,255,255,0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(16,185,129,0.18)',
              border: '2px solid rgba(52,211,153,0.45)',
              color: '#6ee7b7',
              fontSize: '28px',
              fontWeight: 800,
            }}
          >
            CP
          </div>
          <div style={{ fontSize: '30px', fontWeight: 700, letterSpacing: '-0.02em' }}>
            ChessPatterns
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              fontSize: '58px',
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#ffffff',
            }}
          >
            Master Pawn Skeletons &amp; Theoretical Endgames
          </div>
          <div style={{ fontSize: '26px', color: '#94a3b8', lineHeight: 1.35 }}>
            Interactive Skeleton Mode, Reversed FEN Detector, visual overlays, and live Lichess Tablebase play.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: '9999px',
              backgroundColor: 'rgba(16,185,129,0.16)',
              border: '1px solid rgba(52,211,153,0.45)',
              color: '#6ee7b7',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            Pawn Skeleton Explorer
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              borderRadius: '9999px',
              backgroundColor: 'rgba(56,189,248,0.16)',
              border: '1px solid rgba(56,189,248,0.45)',
              color: '#7dd3fc',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            Endgame Mastery Lab
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
