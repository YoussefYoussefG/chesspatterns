# ChessPatterns

An interactive, dark-mode chess learning web app combining two visual training modules:

1. **Pawn Skeleton Explorer** — Explore classic middlegame pawn structures (Carlsbad, IQP, Maroczy Bind, French Chain, King's Indian Classical) with toggleable **Skeleton Mode** (pure pawns), pawn-break arrows, knight outposts, strategic plans, and a **FEN Structure Detector** weighted on center files (`c–f`).
2. **Endgame Mastery Lab** — Practice classic theoretical endgames (Lucena, Philidor, Opposition, Rule of the Square, R+P vs R 7th Rank Cutoff) with toggleable visual overlays, live **Lichess Tablebase** play with instant WDL blunder/accuracy feedback, hints, and **Flip Colors / Test Understanding** (mirrors position, active side, and overlays).

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + Lucide Icons
- **Chess Engine/UI:** `chess.js` + `@lichess-org/chessground`
- **Tablebase API:** `https://tablebase.lichess.ovh/standard` (≤ 7 pieces)

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Production Build

```bash
npx tsc --noEmit
npm run build
npm start
```

## Extending Content

Content is stored in strictly typed local data files — no UI changes needed to add new positions:

- **Pawn Structures:** append entries to `PAWN_STRUCTURES` in `src/data/pawnStructures.ts`
- **Endgames:** append entries to `ENDGAMES` in `src/data/endgames.ts`
