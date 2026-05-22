# Hogwarts Battle – Implementation Checklist

Derived from [`hogwarts_battle_rules_reference_markdown.md`](hogwarts_battle_rules_reference_markdown.md).

**Legend:** `[x]` done in code · `[~]` partial / wrong vs rules · `[ ]` missing · **Verified** = automated or manual proof (none yet unless noted)

**Run tests:** `godot --headless --path . res://tests/run_tests.tscn`

**UI parity plan:** [`IMPLEMENTATION_BLUEPRINT.md`](IMPLEMENTATION_BLUEPRINT.md) §2–§3

---

## UI parity (mockup)

Target: `docs/mockups/hogwarts-game-screen-mockup.html` + `AGENTS.md` (AGENTS wins on villain layout: vertical stack).

### P0 — layout blockers

- [ ] **Hand row:** edge-to-edge, no gap, no overlap, flush bottom (`hand_panel.gd` — remove `OVERLAP_RATIO` fan; flex-fill like mockup `.hand-row`)
- [ ] **PLAY ALL / END TURN:** floating absolute top-left / top-right over hand zone, not `ActionRow` above hand (`player_zone_panel.tscn`)
- [ ] **Villains:** vertical stack full threat-column width, not 4-column `GridContainer` (`villain_panel.gd`)
- [ ] **Villain attack UI:** +/- and assigned count overlaid bottom-right on card art; hide separate HP bars / redundant names (`villain_panel.gd`)

### P1 — zone parity

- [ ] **Location:** control tokens overlaid on bottom of location card in compact mode (`location_panel.gd`)
- [ ] **Dark Arts:** reveal-only strip; confirm no facedown deck chrome (`dark_arts_panel.gd`)
- [ ] **Market:** hide `DeckCountLabel` / market deck pile — six face-ups only (`market_panel.tscn`)
- [ ] **Help modal:** `?` button in top bar before Log; shortcuts (Space/E/+/−/Esc); Esc closes (`game_screen.gd`, new dialog scene)
- [ ] **Keyboard:** consolidate `game_screen._input` into `input_router.gd` + document in `docs/KEYBOARD_SHORTCUTS.md`

### P2 — polish

- [ ] **Theme:** extract inline `game_screen` styles to `ui/theme/hogwarts_theme.tres`
- [ ] **Focus modes:** optional click threat/market/hand zones to set `UiFocusMode` (partial — selection only today)
- [ ] **Animations:** wire `AnimationCoordinator` on draw/play/buy (respect `GameSettings` speed)
- [ ] **Remove legacy:** delete hidden `LeftColumn` / `CenterColumn` / `RightColumn` from `game_screen.tscn` after parity
- [ ] **Debug:** optional mockup overlay for alignment QA (`ui/debug/`)

### Done (Level 2 baseline)

- [x] Board bands: threat stack + market + player band (`game_screen.gd`)
- [x] Market 2×3 capped grid (`market_panel.gd`)
- [x] Draw/discard piles with `CardBack.png` (`player_zone_panel`)
- [x] Zone focus dimming (`set_ui_focus_mode`)
- [x] Card inspector double-click (`card_inspector.gd`)
- [x] Collapsible event log (Log button)
- [x] Space / E / +/- shortcuts (hero phase)

---

## Card visuals (consolidated)

- [x] Single card scene: `preload("res://game/card_scene.tscn")` in all panels
- [x] All panels + legacy `game_board` use scanned `res://images/` art
- [~] `ui/components/card_display.tscn` deprecated (kept for old refs)

## Architecture

- [x] Rules engine in `engine/` (no UI imports)
- [x] `GameState`, `ActionQueue`, `EffectResolver`, `EventBus`
- [x] `PhaseStateMachine` + `TurnController`
- [x] `GameSession` autoload for scene flow
- [ ] `TriggerSystem` / deterministic trigger queue (§20)
- [~] UI never mutates state (debug cheats bypass)

---

## Victory and loss (§2)

- [x] Win: all villains defeated, deck empty (`all_villains_defeated`)
- [~] Loss: all locations controlled — only current location at max control; no location deck advance
- [~] Loss uses `any_player_dead()` (HP≤0) — board game uses stun, not instant team loss
- [x] Game over dialog on `GAME_ENDED` (`ui/dialogs/game_over_dialog.gd`)
- [ ] Loss when location deck exhausted

---

## Setup (§4)

- [x] Campaign pools: villains, DA, market, locations (`data/campaign/campaign.json`)
- [x] Per-hero 10-card starter deck
- [x] Shuffle deck, draw initial hand
- [~] Initial hand size **6** (rules: 5 at cleanup; setup doc says 5)
- [x] Active villain slots per game number
- [x] Market 6 face-up slots
- [x] Main menu → setup → game (`GameSession`)
- [~] Proficiency / house dice at setup (UI stub only)

---

## Turn structure (§5)

- [x] Phases: Dark Arts → Villain → Hero → Cleanup
- [x] Clockwise `turn_order`
- [x] DA + Villain auto on `start_turn`
- [~] Hero actions — engine methods exist; UI wired in `game_screen.gd`
- [x] End turn → `TurnController.end_turn()` (wired)
- [x] Phase indicator

---

## Dark Arts (§6)

- [x] Reveal count from location
- [x] Resolve effects in order
- [x] Discard pile + reshuffle when deck empty
- [~] DA panel (display; verify in play)

---

## Villain phase (§7)

- [~] `ongoing_effect` per active villain each turn
- [~] Triggered/passive abilities via `villain_handler` only
- [ ] Formal trigger ordering (§20, §25)

---

## Hero action (§8)

- [x] `play_card` → play area + effects
- [x] `buy_card` / `attack_villain`
- [~] Attack: spends all tokens on one villain (not incremental assignment)
- [~] Market refill on cleanup only (not on acquire)
- [ ] Cross-hero resource persistence until owner's turn
- [ ] Hero abilities / proficiency (`use_proficiency` stub)
- [x] UI: double-click hand → play; market Buy; click villain → attack

---

## Cleanup (§9)

- [x] Discard hand + play area, clear tokens, draw 6, refill market
- [~] Location control check (loss only; no grace period to remove control)
- [~] Villain replacement on defeat is **immediate**, not cleanup-only

---

## Combat (§10)

- [x] Damage on `current_hp`, defeat at ≤0
- [x] Death effect on defeat
- [x] No spillover to other villains

---

## Market (§11, §19)

- [x] Buy from face-up slots with influence (`money_tokens`)
- [x] Acquired card to discard
- [ ] Acquire to top of deck effects fully wired
- [ ] Empty Hogwarts deck: no discard reshuffle

---

## Location control (§12)

- [x] Add / remove control handlers
- [ ] Cap overflow (ignore excess above max)
- [ ] End-of-turn grace: remove 1 control or lose location at cleanup
- [ ] Discard location, reveal next from deck
- [x] UI control display

---

## Health and stun (§13)

- [x] Damage / heal
- [~] Stun at 0 HP — flag set; full sequence incomplete from `deal_damage`
- [~] `StunHeroAction`: half hand + control; missing token discard
- [~] Revive to **1 HP** (rules: max health at end of turn)

---

## Draw / discard / decks (§16–§17)

- [x] Draw + reshuffle when deck empty
- [x] Empty deck + empty discard → draw nothing
- [~] Player-chosen discard (auto from end of hand)
- [~] `on_discard` triggers
- [x] `choose_one` — `ChoiceDialog` on `CHOICE_REQUIRED`; headless auto-picks first option

---

## Campaign and save (§21)

- [x] Content per game number in JSON
- [x] `StateSerializer` save/load
- [ ] Unlock progression enforced in setup

---

## Edge cases (§25)

- [x] Overkill discarded
- [ ] Simultaneous trigger order
- [~] Multiple stuns

---

## Automated tests

- [x] Headless runner: `tests/run_tests.tscn` **Verified** (16 assertions, 0 failures)
- [x] GameState serialization round-trip **Verified**
- [x] Phase FSM transitions **Verified**
- [x] `start_game` smoke **Verified**
- [ ] Effect handler matrix (all JSON effect types)
- [ ] Integration: full turn + end_turn
- [ ] GUT/GDUnit (optional upgrade)

---

## Suggested next work (priority)

1. Play Game 1 manually; fix wiring bugs
2. Location loss chain + correct loss condition
3. Full stun + revive to max HP
4. `choose_one` UI + `CHOICE_MADE`
5. Expand `run_tests.gd` integration coverage
