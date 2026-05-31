## Agent workflow

When a user request **contradicts** this file or `.cursor/rules/`, ask **one** clarifying question before acting: (1) follow the user for this task, (2) one-time exception for this message/slice only, or (3) update `AGENTS.md` / cursor rules to match the new intent. Do not silently override or ignore the user. See `.cursor/rules/instruction-conflict-clarify.mdc`.

## Git workflow

Full rules: `.cursor/rules/git-change-management.mdc`.

- Create `feature/*` (or `fix/`, `chore/`) **before** first edit; never commit on `main` / `master`.
- One objective per branch; parallel work → `scripts/agent-task.ps1 -Name "<slug>"` (worktree).
- **Checkpoint commits:** after `cd web && npm run verify` passes, agent may commit `checkpoint: <objective> — <what passed>` without user asking; **no push** unless user asks.
- Finished slices / user-requested commits: Conventional Commits (`feat:`, `fix:`, …); one logical change per commit.
- Hooks: pre-commit (lint-staged, typecheck, slop:staged, size guard), commit-msg (commitlint), pre-push (`npm run verify`).

## Learned User Preferences

- Prefer tabletop/game HUD density over SaaS/web-card defaults: no corner or pile zone labels (layout + art + `aria-label` only); strip tutorial/instructional copy and decorative panel chrome; Level 2 weight on villains/threat over market (market is a capped rack, not a full-stage buy lane).
- Zone card heights derive from one `board_card_h` token (mockup `:root` / CSS `--board-card-h` in `web/src/styles/game-board.css`); keep cross-zone height spread within about ±10% (market ~0.7×, in-play ~0.94×, hand/location/villain/DA at board height).
- Hand row flush to the screen bottom; hand cards edge-to-edge (no overlap, no gap); in-play cards slight overlap; native aspects via CSS / `CardFrame` kinds (portrait 10:7, villain 870:1170, location 300:409).
- Play area: Play All top-left and End Turn top-right of the hand/in-play zone (floating absolute, not a reserved row); draw pile bottom-left, hand center, discard bottom-right; Play All resolves no-decision cards first, then decision cards in order.
- Player-mat attack and coin counters: `.token-medallion` icons with **X/Y** (`unassigned/total` for attack, `unspent/total this turn` for influence), top-right of player band — not header plaque chips.
- Hogwarts market: 2×3 grid of six face-ups only; hide the facedown market deck pile; rack must not collapse into a crushed column—size from `--board-card-h`, not SaaS card tiles.
- Hide the facedown Dark Arts deck pile; show this-turn revealed Dark Arts only (max 4 visible) in a **far-left vertical stack** that peeks the effect band (art hidden under overlap). Location control in the left threat column (`LocationControlOverlay` on the location card: name, discrete skull tokens, Control N/M)—not in the header.
- Keyboard shortcuts in a header help modal (help icon before Log), not overlaid on the hand; Space plays all, Enter/P plays selected hand card, E ends turn, +/- assigns attack to focused villain; click selects hand card, double-click inspects.
- Villains: up to four in a **2×2 grid** beside the Dark Arts column; focused villain same footprint as others (highlight/overlay only, no scale-up); overlay current/max HP and pending attack assignment bottom-right on card art.
- Do not draw redundant cost badges on market cards or name labels on villains (card art already includes them).
- UI mockups and layout tuning should use real card art from `images/` with native aspect ratios via `CardFrame` kinds (no clipping); compare the web board to `docs/mockups/hogwarts-game-screen-mockup.html` at 1280×720 and 1920×1080, verifying in-browser with screenshots before claiming done.
- Launch to main menu (local / online match flows), not straight into a game without user action; persist save/settings when implemented (Godot used single slot 1 — port to web when adding saves).
- Settings should persist and apply graphics: resolution presets, fullscreen, and animation speed (when implemented on web).

## Learned Workspace Facts

- **Primary runtime:** `web/` — Vite + React + TypeScript + boardgame.io. Engine in `web/src/engine/`, game definition in `web/src/game/hogwartsBattle.ts`, board in `web/src/ui/GameBoard.tsx`.
- **Legacy (do not extend for new features):** Godot 4 tree at repo root (`engine/`, `ui/`, `game/`, `project.godot`). Delete individual Godot files after porting to web; see `.cursor/rules/repo-knowledge.mdc`.
- Shared content: `data/*.json`, `images/`, `docs/rules/` (HTML rulebook via `scripts/build_rulebook_html.py`).
- Layout truth: `docs/UI_LAYOUT_REPORT.md`, mockup `docs/mockups/hogwarts-game-screen-mockup.html`, CSS `web/src/styles/game-board.css`.
- Presentation must not mutate game state directly; route play/end-turn/buy/attack through boardgame.io `moves` → `turnLogic` / `effectResolver`.
- Verify: `cd web && npm run verify` (`test` + `typecheck` + `slop:ci` via [aislop](https://github.com/scanaislop/aislop)); e2e: `npm run test:e2e`. Config: `web/.aislop/config.yml`. Repo knowledge bank: `.cursor/rules/repo-knowledge.mdc`.
- Tabletop visual system: `docs/TABLETOP_VISUAL_SYSTEM.md`, shared tokens `docs/mockups/tabletop-tokens.css`. Reject dashboard smell: black void + multiple tinted panel columns, `.hud-stat` pills, stroke-only HUD icons, routine tutorial strips, empty grid holes without ghost slots. Compare board to mockup and physical mat at 1280×720 and 1920×1080 before claiming UI done.
- Root `README.md` and `docs/ARCHITECTURE.md` are largely Godot-era; prefer `web/README.md` and cursor rules for current paths.
- Effect test coverage goal: every card, character, villain, villain reward, Dark Arts event, horcrux, horcrux award, and proficiency effect should have an engine test in `web/tests/`.

## Code search (Semble)

Use [Semble](https://github.com/MinishLab/semble) for exploratory code discovery (natural language or symbol queries). Main agent: MCP `search` / `find_related` (user `~/.cursor/mcp.json`, `--content all`). Sub-agents: `.cursor/agents/semble-search.md` via shell only.

**Default root:** `.` (repo root). **Fallback if not on PATH:** `uvx --from "semble[mcp]" semble ...`

**CLI / sub-agents** (from repo root; include docs/json/mdc):

```powershell
uvx --from "semble[mcp]" semble search "<query>" . --include-text-files
```

MCP indexes on demand and watches local files. If your semble version ships `semble index`, you may cache under `.semble/index` (gitignored) and pass `--index .semble/index` on later searches. Use grep for exact literals or exhaustive string matches.

| Topic | Prefer |
|-------|--------|
| Rules / moves | `web/src/engine/`, `web/src/game/hogwartsBattle.ts` |
| Board UI | `web/src/ui/`, `web/src/styles/game-board.css` |
| Layout spec | `docs/mockups/hogwarts-game-screen-mockup.html`, `docs/UI_LAYOUT_REPORT.md` |
| Card data | `data/` |
| Legacy reference | `engine/`, `ui/` (do not extend for new features) |
| Agent rules | `.cursor/rules/` |
