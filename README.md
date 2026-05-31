# Hogwarts Battle - Digital Adaptation

A personal-use, accessibility-focused digital adaptation of the **Harry Potter Hogwarts Battle** cooperative deck-building card game.

**Active client:** [boardgame.io](https://boardgame.io/) + React + TypeScript in [`web/`](web/README.md).

**Legacy:** Godot 4 sources remain at repo root for reference while logic is ported; do not treat Godot as the shipping runtime. See [`.cursor/rules/repo-knowledge.mdc`](.cursor/rules/repo-knowledge.mdc).

> **This is a non-commercial, personal project.** It is not affiliated with, endorsed by, or connected to USAopoly, Warner Bros., or J.K. Rowling. The physical board game is required to understand the rules being adapted.

---

## Quick Start

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

See [`web/README.md`](web/README.md) for full documentation including commands, project structure, and architecture.

---

## The Physical Game

**Harry Potter Hogwarts Battle** is a cooperative deck-building game for 1-4 players. Players take on the roles of Harry, Ron, Hermione, and Neville, defending Hogwarts against increasingly powerful villains across seven progressive games.

**Core mechanics:**

- **Deck building**: Start with a basic deck of 10 cards, acquire more powerful cards from the market during play
- **Resources**: Gain **Attack** (to fight villains) and **Influence** (to buy market cards) from playing cards
- **Turn structure**: Each turn has a Villain Phase (dark arts events + villain activation) and a Hero Phase (play cards, buy cards, attack villains)
- **Locations**: Players must gain control of locations by accumulating control tokens
- **Campaign**: Seven sequential games, each adding new cards, villains, and mechanics

---

## Current Status

### Implemented

| System | Status | Details |
|--------|--------|---------|
| Web engine | Complete | Full TypeScript rules engine in `web/src/engine/` |
| Game definition | Complete | boardgame.io integration in `web/src/game/` |
| UI board | Complete | React board with zones, cards, tokens in `web/src/ui/` |
| Base game | Complete | Games 1-7 with all villains, dark arts, locations |
| Charms & Potions | Complete | Expansion (Games 8-10) with charms and potions decks |
| Monster Box | Complete | Expansion (Games 11-15) with creature die and encounters |
| Heroes | Complete | 6 heroes with unique abilities (Harry, Ron, Hermione, Neville, Luna, Ginny) |
| Effects | Complete | All card, villain, dark arts, horcrux, and proficiency effects |
| Tests | 362 passing | Engine, effect coverage, expansion, and playthrough tests |
| Multiplayer | Working | Local and online multiplayer via boardgame.io |

### In Progress

- UI polish and animation
- Settings persistence
- Audio

---

## Project Structure

```
web/                    # Primary runtime (Vite + React + TypeScript)
├── src/
│   ├── engine/         # Pure TS game rules (no React deps)
│   ├── game/           # boardgame.io game definition
│   ├── ui/             # React board components
│   └── styles/         # CSS (game-board, tokens)
├── server/             # boardgame.io multiplayer server
├── tests/              # Vitest + Playwright
└── package.json

data/                   # Shared JSON game data (cards, villains, etc.)
images/                 # Card art (scanned from physical game)
docs/                   # Documentation and rules
engine/                 # Legacy Godot engine (reference only)
ui/                     # Legacy Godot UI (reference only)
```

---

## Campaign Progression

| Game | Title | Villains | New Mechanics |
|------|-------|----------|---------------|
| 1 | The Sorcerer's Stone | 1 slot | Base game |
| 2 | The Chamber of Secrets | 1 slot | New cards |
| 3 | The Prisoner of Azkaban | 2 slots | Multiple villains |
| 4 | The Goblet of Fire | 2 slots | House dice |
| 5 | The Order of the Phoenix | 3 slots | Proficiencies |
| 6 | The Half-Blood Prince | 3 slots | Advanced effects |
| 7 | The Deathly Hallows | 3 slots | Horcruxes |
| 8-10 | Charms & Potions | 3 slots | Charms deck, Potions deck |
| 11-15 | Monster Box | 3 slots | Creature die, Encounters |

Campaign configuration is in [`data/campaign/campaign.json`](data/campaign/campaign.json).

---

## Documentation

| Document | Description |
|----------|-------------|
| [`web/README.md`](web/README.md) | Web app documentation (commands, structure, architecture) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture design document (legacy Godot reference) |
| [`docs/DATA_GUIDE.md`](docs/DATA_GUIDE.md) | How to work with game data (cards, villains, effects) |
| [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) | Development guide (legacy Godot reference) |
| [`docs/KEYBOARD_SHORTCUTS.md`](docs/KEYBOARD_SHORTCUTS.md) | Controls reference |
| [`docs/TABLETOP_VISUAL_SYSTEM.md`](docs/TABLETOP_VISUAL_SYSTEM.md) | Visual design system |
| [`docs/UI_LAYOUT_REPORT.md`](docs/UI_LAYOUT_REPORT.md) | UI layout specification |
| [`docs/rules/`](docs/rules/) | Physical game rules transcription |

---

## Credits and License

This project is licensed under the **MIT License** - see [`LICENSE`](LICENSE) for details.

The physical **Harry Potter Hogwarts Battle** game is designed by Forrest-Pruzan Creative, published by USAopoly (now The OP Games).

This digital adaptation is a **personal, non-commercial project** for accessibility and educational purposes.
