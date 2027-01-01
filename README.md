# ChessPatterns

An interactive, zero-backend chess learning web application built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **`chess.js`**, **`@lichess-org/chessground`**, **Stockfish WASM**, and the **Lichess Syzygy Tablebase API**.

**Live Demo:** [https://chesspatterns.vercel.app](https://chesspatterns.vercel.app)

---

## Key Features

- **Pawn Skeleton Explorer (15 Structures across 5 Categories)**
  - Interactive **Skeleton Mode** strips non-pawn pieces so you can study pure pawn chains and **push/capture any White or Black pawn** directly.
  - **MCP-Curated Grandmaster Model Games (`src/data/gmGames.ts`):** All 15 pawn structures ship with a real, verified Grandmaster game (Hikaru, Magnus Carlsen, Firouzja, etc.) curated from Chess.com via the `chess` MCP server (`pab1it0/chess-mcp`) with 93%–100% match confidence. Click **Replay GM Game on Board** to jump straight to the structure move and step through the game with `←` / `→`.
  - **Free Try** (move either side consecutively) and **Turns** modes with live move-trail chips, keyboard **`←` / `→` / `Home` / `End`** stepping, and `|< < > >|` controls.
  - Toggleable **Pawn Breaks** arrows, **Outposts** highlights, **Key Plans**, and opening tags (`keyOpenings`).
  - **Color-Invariant FEN Structure Detector** strips pieces, weights center files (`c–f`) 3× higher than wings, and checks both normal and reversed-color skeletons (`"Reversed IQP"`, `"Reversed Carlsbad"`, etc.).
- **Chess.com Game Scanner (`/scanner`)**
  - Client-side live analyzer for any public Chess.com account (with 1-click featured GM buttons, two-tier caching, and HTTP `429` cooldown safety).
  - Computes **Pawn Structure DNA** (W/D/L bars, win/score %, strongest formation, and biggest leak with 1-click **Study in Explorer** / **Drill Now**).
  - Automatically extracts critical `≤ 7`-piece endgames from real games and launches them directly into **Endgame Mastery Lab** against the live Lichess Tablebase.
- **Endgame Mastery Lab (29 Theoretical Endgames across 8 Workbook Chapters)**
  - Live **Lichess Syzygy Tablebase** play for positions with `≤ 7` pieces, giving instant WDL feedback (e.g., *"Blunder: Turned a Win into a Draw!"*), automatic optimal defensive replies, DTZ/DTM readouts, and **Hint** arrows.
  - **Flip Colors / Test Understanding** mirrors ranks (`1↔8`), swaps piece colors, flips active side (`w↔b`), and mirrors every visual overlay coordinate.
  - Spoiler-safe **Reveal Key Move** pill and clickable move history timeline.
- **Toggleable In-Browser Stockfish WASM Eval Bar**
  - Client-side single-threaded WASM engine (`~644 KB`, zero `SharedArrayBuffer` / COOP/COEP headers) with smooth vertical Lichess-style fill, depth tooltip, best move, and persistent ON/OFF toggle.
- **Daily Drills — Spaced-Repetition Training Arena (`/drills`)**
  - Leitner/SM-2 spaced-repetition engine across all **44 items** (15 pawn structures + 29 theoretical endgames) with `New`, `Review`, `Practiced`, and `Mastered` badges synced across sidebars.
  - Three interactive drill types: **Pawn Skeleton Identification** (4 choices, color-mirrored once practiced), **Thematic Pawn Break** board challenges, and **Endgame Tablebase Drills** (3 consecutive accurate moves or mate/draw with overlays hidden until completion).
  - **Local-First + Firebase Cloud Sync:** Works immediately via `localStorage` with zero sign-in friction; optional **Firebase Auth** (Google, Email/Password, or 1-Click Cloud Guest) merges guest progress cleanly into **Cloud Firestore** under strict owner-only Security Rules (`firestore.rules`).
- **Production-Grade Polish**
  - **49 statically prerendered routes** (deep links at `/structures/[slug]`, `/endgames/[slug]`, and `/drills`) with dynamic OpenGraph/Twitter metadata and a static `1200×630` OG image.
  - Zero-cookie `@vercel/analytics`, pre-filled GitHub Issue **Report chess/UI error** link carrying the active module and slug, and responsive `375px` mobile support (`touch-action: none`).

---

## System Design & Architecture

```mermaid
flowchart TB
  subgraph Build["Build & Verification Layer"]
    Data["Typed Local Datasets\nsrc/data/pawnStructures.ts (15)\nsrc/data/endgames.ts (29)"]
    Audit["Integrity Audit Script\nscripts/audit-chess-data.ts\n(chess.js + Mirror + Live Tablebase)"]
    SSG["Next.js 16 App Router (SSG)\n48 Static Routes + Dynamic OG/Metadata"]
    Data --> Audit
    Data --> SSG
  end

  subgraph Client["Browser Runtime (Zero Backend DB)"]
    Shell["ChessPatternsApp\nURL Sync (replaceState) + Analytics"]
    PawnUI["PawnExplorer\nTimeline (frames + cursor)\nSkeleton Mode + Free Try"]
    EndgameUI["EndgameLab\nTimeline (frames + cursor)\nFlip Colors + Overlays"]
    Board["ChessBoard (React.memo)\n@lichess-org/chessground + chess.js"]
    Eval["EvalBar (Isolated Hook)\n0px Reserved Toggle Slot"]
    Detector["pawnDetector.ts\nWeighted Center-File Dice/F1\n(Normal & Reversed)"]

    Shell --> PawnUI
    Shell --> EndgameUI
    PawnUI --> Board
    EndgameUI --> Board
    PawnUI --> Eval
    EndgameUI --> Eval
    PawnUI --> Detector
  end

  subgraph Engines["Local Worker & External API"]
    SF["Stockfish WASM Web Worker\npublic/stockfish/ (~644 KB)\nstop → isready → readyok Barrier\n4-Field FEN In-Memory Cache"]
    TB["tablebase.lichess.ovh/standard\nStrict Client-Side Fetch\nMemory LRU + localStorage (200 cap)\nIn-Flight Dedupe + 429 Cooldown"]
  end

  SSG --> Shell
  Eval --> SF
  EndgameUI --> TB
```

### Key Engineering Decisions

#### 1. Static Generation & Shareable Deep Links
- All 15 `/structures/[slug]` and 29 `/endgames/[slug]` routes are generated at build time via `generateStaticParams()`, giving instant CDN loads and rich Discord/X previews through `generateMetadata()` and [src/app/opengraph-image.tsx](src/app/opengraph-image.tsx) (**48/48 static routes**).
- Switching items or tabs updates the browser URL via `window.history.replaceState` without triggering a Next.js route transition or unmounting the Web Worker / board state.

#### 2. Imperative Chessground Integration & Zero-CLS UX
- **Why `@lichess-org/chessground`:** Zero React 19 peer-dependency conflicts, native SVG custom arrows (`drawable.autoShapes` + custom brushes), custom square highlight classes, and native rendering of King-less pawn-only FENs for **Skeleton Mode**.
- **Permanent `viewOnly: false`:** Chessground's `viewOnly` is never toggled after mount so DOM drag/click listeners are never dropped across mode switches; interactivity is controlled strictly through `movable.color` and `movable.dests`.
- **Zero Layout Shift (`0px` Delta):**
  - Global `scrollbar-gutter: stable;` prevents horizontal page jumps when right-panel cards expand.
  - Fixed-height slots above the board (`h-[40px]` move trail with `.no-scrollbar`, `h-[56px]` WDL feedback banner, `h-[20px]` subtitle row holding the `Mirrored` pill) prevent vertical jumping during moves, Tablebase replies, and `←`/`→` stepping.
  - `<EvalBar />` reserves its exact `w-6 sm:w-7` column as an invisible spacer (`opacity-0 pointer-events-none`) when toggled OFF, stopping the Stockfish worker while keeping the board's `x`, `y`, `width`, and `height` **100% stationary** on both desktop and mobile.
  - `ChessBoard` is wrapped in `React.memo` and diffs `prevFenRef` so `api.set({ fen })` is skipped when only overlays change.
  - `touch-action: none` on `.cg-host` and `cg-board` prevents mobile page scrolling while dragging pieces.

#### 3. In-Browser Stockfish WASM Engine
- Uses the single-threaded `stockfish.js` WASM build (`public/stockfish/stockfish.wasm` + `stockfish.wasm.js`), avoiding `SharedArrayBuffer` and restrictive COOP/COEP headers on static hosts.
- **UCI Race Safety:** Every new search executes `stop → isready → wait for readyok → position fen → go depth 14`, guaranteeing stale `info` lines from an aborted position never contaminate the new evaluation.
- **Render Isolation:** `useStockfishEval` lives exclusively inside `<EvalBar />`, so streaming depth updates (`depth 1 → 14`) never re-render `PawnExplorer`, `EndgameLab`, or `ChessBoard`.
- **Side-to-Move Normalization:** Scores are always converted to White's perspective and mapped to bar height with Lichess's win-probability sigmoid: `50 + 50 × (2 / (1 + e^(-0.00368208 × cp)) - 1)`.

#### 4. Client-Side Lichess Syzygy Tablebase Resilience
- Requests go **directly from the user's browser** to `https://tablebase.lichess.ovh/standard` (never proxied through a Next.js API route), avoiding shared serverless IP rate limits.
- **Two-Tier Cache:** In-memory LRU `Map` backed by `localStorage` (`chesspatterns:tb-cache:v1`, capped at 200 entries) keyed by the first 4 FEN fields (`placement turn castling ep`).
- **Concurrency & Rate Limits:** Deduplicates in-flight requests for the same FEN, debounces uncached lookups by `150ms`, inverts post-move opponent WDL to detect blunders accurately, and handles HTTP `429` responses with a `Retry-After` cooldown countdown (`5–60s`, default `15s`) while cached positions continue serving instantly.

#### 5. Color-Invariant FEN Structure Detector
- Extracts White and Black pawns from any valid FEN (or pawn-only placement string) and scores similarity using a weighted Dice/F1 coefficient:
  - Center files (`c–f`): weight **`3.0`**
  - Wing files (`a, b, g, h`): weight **`1.0`**
  - Exact square match: **`100%`** weight; same-file adjacent rank (unmatched): **`40%`** weight
- Evaluates **both** the pasted FEN and its vertically mirrored, color-swapped equivalent (`mirrorPawnSet`), labeling better mirrored matches as **`Reversed [Structure Name]`**.

#### 6. Geometric Mirroring (`Flip Colors / Test Understanding`)
- `mirrorFen()` reverses rank order (`1↔8`), swaps piece case (`P↔p`, `K↔k`, etc.), flips active color (`w↔b`), updates castling rights case, and mirrors en-passant squares.
- `mirrorOverlays()` mirrors every highlight square and arrow `orig`/`dest` so all visual aids stay exact in reversed orientation.

#### 7. Automated Integrity Audit (`npm run audit` / `npm run audit:tablebase`)
- Validates every pawn structure FEN, arrow coordinate, outpost square, canonical `100%` match, reversed `100%` match (and self-symmetry for `symmetrical-english`).
- Validates every endgame FEN, 64-square `mirrorFen` parity, opposite pawn marching direction, and `mirrorOverlays`.
- With `--tablebase`, executes live Lichess Tablebase checks on **both** original and mirrored FENs (**58/58 HTTP `200` checks** with exact expected `win`/`draw` WDL parity).

---

## Repository Structure

```text
├── public/stockfish/
│   ├── stockfish.wasm          # Single-threaded WASM engine (~546 KB)
│   └── stockfish.wasm.js       # Web Worker JS loader (~95 KB)
├── scripts/
│   └── audit-chess-data.ts     # Automated FEN, mirror & Tablebase audit
└── src/
    ├── app/
    │   ├── endgames/[slug]/page.tsx    # SSG endgame deep links + metadata
    │   ├── structures/[slug]/page.tsx  # SSG structure deep links + metadata
    │   ├── globals.css                 # Dark theme, Chessground theme, zero-CLS utils
    │   ├── layout.tsx                  # Fonts, default OG metadata, @vercel/analytics
    │   ├── opengraph-image.tsx         # 1200×630 dynamic OG preview card
    │   └── page.tsx                    # Entry route
    ├── components/
    │   ├── AuthModal.tsx               # Firebase Auth + Cloud Sync modal
    │   ├── ChessBoard.tsx              # Memoized Chessground wrapper
    │   ├── ChessPatternsApp.tsx        # App shell, URL sync, streak/sync header
    │   ├── EndgameLab.tsx              # Module 2: overlays, Tablebase, timeline
    │   ├── EvalBar.tsx                 # Isolated Stockfish bar w/ 0px reserved slot
    │   ├── PawnExplorer.tsx            # Module 1: Skeleton Mode, detector, timeline
    │   └── TrainingArena.tsx           # Module 3: Spaced-repetition Daily Drills
    ├── context/
    │   └── TrainingContext.tsx         # Local-first + Firestore real-time sync
    ├── data/
    │   ├── endgames.ts                 # 29 verified theoretical endgames
    │   └── pawnStructures.ts           # 15 verified middlegame pawn structures
    ├── lib/
    │   ├── fenUtils.ts                 # Skeleton moves, Free Try, mirrorFen/Overlays
    │   ├── firebase.ts                 # Guarded Firebase v9+ modular client init
    │   ├── pawnDetector.ts             # Color-invariant structure similarity engine
    │   ├── spacedRepetition.ts         # Leitner/SM-2 grading, streaks, drill queue
    │   ├── stockfish.ts                # UCI Web Worker singleton & React hook
    │   └── tablebase.ts                # 2-tier cached Tablebase client + 429 cooldown
    └── types/
        ├── chess.ts                    # Shared strict chess TypeScript interfaces
        └── training.ts                 # Training stats, mastery & Firestore schemas
```

---

## Local Development & Verification

```bash
npm install
npm run dev              # Start dev server at http://localhost:3000

# Verification
npm run audit            # Offline FEN, arrow, mirror & detector audit
npm run audit:tablebase  # Full audit + live Tablebase checks (orig & mirrored)
npx tsc --noEmit         # Strict TypeScript check
npm run build            # Static build (48/48 routes)
```

## Extending Content

All training content lives in strictly typed local data files—no UI changes are needed to add new positions:

- **Pawn Structures:** append entries to `PAWN_STRUCTURES` in `src/data/pawnStructures.ts`.
- **Endgames:** append entries to `ENDGAMES` in `src/data/endgames.ts` using any `EndgameCategory` chapter.
- Run `npm run audit:tablebase` after adding positions to guarantee legal FENs, accurate mirroring, and verified Tablebase outcomes before pushing to `main` (which auto-deploys on Vercel).
