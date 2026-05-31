# Hogwarts Battle - Web Edition

A cooperative deck-building card game adaptation built with **Vite + React + TypeScript + boardgame.io**.

Covers the full campaign: **15 games** across the base game (Games 1-7), **Charms & Potions** expansion (Games 8-10), and **Monster Box** expansion (Games 11-15), with **6 heroes** (Harry, Ron, Hermione, Neville, Luna, Ginny).

> **Personal-use, non-commercial project.** Not affiliated with or endorsed by USAopoly, Warner Bros., or J.K. Rowling.

## Quick Start

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

## Commands

| Command              | Description                                                                   |
| -------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`        | Start Vite dev server (port 5173)                                             |
| `npm run dev:server` | Start boardgame.io multiplayer server (port 8000)                             |
| `npm run dev:all`    | Start both client and server concurrently                                     |
| `npm test`           | Run Vitest engine tests (591 tests)                                           |
| `npm run test:watch` | Run tests in watch mode                                                       |
| `npm run typecheck`  | TypeScript type checking (`tsc --noEmit`)                                     |
| `npm run build`      | Production build (`tsc` + `vite build`)                                       |
| `npm run preview`    | Preview production build                                                      |
| `npm run test:e2e`   | Playwright end-to-end tests                                                   |
| `npm run slop`       | [aislop](https://github.com/scanaislop/aislop) scan (AI slop / quality score) |
| `npm run slop:ci`    | aislop CI gate (JSON; see `web/.aislop/config.yml`)                           |
| `npm run slop:fix`   | aislop safe auto-fixes                                                        |
| `npm run verify`     | `test` + `typecheck` + `slop:ci`                                              |

## Git hygiene (agents + local hooks)

Repo root [`.husky/`](../../.husky/):

| Hook       | Gate                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| pre-commit | lint-staged, typecheck, `slop:staged`, branch + staged size guard                                               |
| commit-msg | [Conventional Commits](https://www.conventionalcommits.org/) via commitlint (`checkpoint:`, `feat:`, `fix:`, …) |
| pre-push   | `npm run verify`                                                                                                |

**Branch:** do not commit on `main` / `master`; use `feature/<slug>` (see [`AGENTS.md`](../AGENTS.md) and `.cursor/rules/git-change-management.mdc`).

**Worktree per task (PowerShell):**

```powershell
.\scripts\agent-task.ps1 -Name "market-layout"
```

Creates `../hogwarts-wt-<slug>`, branch `feature/<slug>`, and a `TASK.md` stub.

**Bulk commit override (humans):** `GIT_GUARD_SKIP=1` skips staged diff size limits (branch guard still applies).

## Project Structure

```
web/
├── src/
│   ├── engine/          # Pure TypeScript game rules
│   │   ├── types.ts         # Core type definitions
│   │   ├── gameState.ts     # Game state management
│   │   ├── turnLogic.ts     # Turn flow and phase management
│   │   ├── effectResolver.ts # Card effect resolution
│   │   ├── effectInventory.ts # Effect definitions
│   │   ├── dataManager.ts   # JSON data loading
│   │   ├── charms.ts        # Charms expansion logic
│   │   ├── potions.ts       # Potions expansion logic
│   │   ├── encounters.ts    # Monster Box encounters
│   │   ├── creatureDie.ts   # Creature die mechanics
│   │   ├── proficiencies.ts # Proficiency system
│   │   ├── heroAbilities.ts # Hero-specific abilities
│   │   ├── horcruxes.ts     # Horcrux mechanics
│   │   ├── patronus.ts      # Patronus system
│   │   ├── villainEffects.ts # Villain reward effects
│   │   └── Color/           # Color utilities
│   ├── game/
│   │   └── hogwartsBattle.ts  # boardgame.io game definition
│   ├── ui/
│   │   ├── GameBoard.tsx      # Main game board component
│   │   ├── gameSelectors.ts   # State selectors
│   │   ├── components/        # Reusable UI components
│   │   ├── zones/             # Board zones (Market, Threat, Player, etc.)
│   │   └── hooks/             # React hooks
│   ├── styles/
│   │   ├── game-board.css     # Board layout and zone styling
│   │   ├── game.css           # General game styles
│   │   └── tabletop-tokens.css # Token/medallion styles
│   ├── App.tsx               # App root with routing
│   └── main.tsx              # Entry point
├── server/
│   └── index.ts              # boardgame.io Koa multiplayer server
├── tests/
│   ├── engine.test.ts        # Core engine tests
│   ├── effectCoverage.test.ts # Effect coverage tests
│   ├── featureTests.test.ts  # Feature-level tests
│   ├── expansionEffects.test.ts # Expansion effect tests
│   ├── charmsAndPotions.test.ts # Charms & Potions tests
│   ├── fullGamePlaythrough.test.ts # Full game simulation tests
│   ├── gameSelectors.test.ts # Selector tests
│   └── e2e/                  # Playwright E2E tests
├── public/                   # Static assets
├── index.html                # HTML entry point
└── package.json
```

Data and images load from the repo root (`../data` and `../images`).

## Game Content

### Base Game (Games 1-7)

Progressive campaign adding mechanics across seven games:

- **Game 1**: Base mechanics (attack, influence, draw, control)
- **Game 2**: Additional market cards
- **Game 3**: Multiple villain slots
- **Game 4**: House dice
- **Game 5**: Proficiencies
- **Game 6**: Advanced effects
- **Game 7**: Horcruxes

### Charms & Potions Expansion (Games 8-10)

- Charms deck with spell effects
- Potions deck with brewing mechanics
- New villains and dark arts events

### Monster Box Expansion (Games 11-15)

- Creature die and monster encounters
- New encounter system
- Additional villains and locations

### Heroes

Six playable heroes, each with unique abilities:

- Harry Potter, Ron Weasley, Hermione Granger, Neville Longbottom, Luna Lovegood, Ginny Weasley

## Multiplayer

### Local Multiplayer

1. Start with **Local Game (Player 0)** - note the match ID in the URL
2. Open a second tab with the same match ID, select **Join Local (Player 1)**

Set `VITE_USE_LOCAL=true` for offline Local transport (default in e2e).

### Online Multiplayer

```bash
npm run dev:server   # Start server on port 8000
npm run dev          # Start client on port 5173
```

Use **Create Online Match** then share the match ID.

## Testing

The test suite covers 362 tests including:

- Core engine logic (game state, turn flow, phase transitions)
- Effect resolution for every card, villain, dark arts event, and horcrux
- Expansion mechanics (charms, potions, encounters, creature die)
- Full game playthrough simulations
- State selector correctness

```bash
npm test              # Run all tests
npm run typecheck     # Type checking
npm run test:e2e      # E2E tests (requires dev server running)
```

## Architecture

The app follows a **headless engine / passive UI** separation:

- **Engine layer** (`src/engine/`): Pure TypeScript with no React dependencies. All game rules, effect resolution, and state management. Testable in isolation.
- **Game definition** (`src/game/`): boardgame.io game definition that wires engine logic into the framework's move/turn system.
- **UI layer** (`src/ui/`): React components that read game state and dispatch moves. Never mutates state directly.

All state changes flow through boardgame.io `moves` which call into `turnLogic` and `effectResolver`.

## Code Search

Use [Semble](https://github.com/MinishLab/semble) for exploratory code discovery. See repo root `AGENTS.md` for details.
