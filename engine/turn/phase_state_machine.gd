## Finite state machine for game phases.
## Manages phase transitions with guard functions and emits events via EventBus.
## Phases: SETUP, DARK_ARTS, VILLAIN_PHASE, HERO_ACTION, CLEANUP, GAME_OVER
class_name PhaseStateMachine
extends RefCounted

# --- Phase Constants ---
const SETUP: String = "SETUP"
const DARK_ARTS: String = "DARK_ARTS"
const VILLAIN_PHASE: String = "VILLAIN_PHASE"
const HERO_ACTION: String = "HERO_ACTION"
const CLEANUP: String = "CLEANUP"
const GAME_OVER: String = "GAME_OVER"

# --- Phase data structure ---
## Each phase entry: { on_enter: Callable, on_exit: Callable, can_transition_to: Dictionary, allowed_actions: Array }

## Current phase string.
var _current_phase: String = SETUP

## Transition table: from_phase -> Array of { to: String, guard: Callable }
var _transitions: Dictionary = {}

## Phase behaviors: phase -> { on_enter, on_exit, allowed_actions }
var _phase_behaviors: Dictionary = {}

## Reference to game state for guard evaluation.
var _game_state: GameState = null


func _init() -> void:
	_build_transition_table()
	_build_phase_behaviors()


## Initialize with a reference to the game state.
func initialize(game_state: GameState) -> void:
	_game_state = game_state


## Restore phase from saved state without running enter/exit handlers or events.
func sync_to_saved_phase(phase: String) -> void:
	if phase.is_empty():
		return
	_current_phase = phase
	if _game_state != null:
		_game_state.current_phase = phase


## Get the current phase string.
func get_current_phase() -> String:
	return _current_phase


## Check if a transition to the given phase is valid.
func can_transition(phase: String) -> bool:
	if _current_phase == phase:
		return true  # Self-transitions are allowed for re-entry
	if not _transitions.has(_current_phase):
		return false
	for transition in _transitions[_current_phase]:
		if transition.to == phase:
			return transition.guard.call()
	return false


## Transition to a new phase. Returns true if successful.
func transition_to(phase: String) -> bool:
	if not can_transition(phase):
		push_warning("PhaseStateMachine: Invalid transition %s -> %s" % [_current_phase, phase])
		return false

	# Exit current phase
	var old_phase: String = _current_phase
	if _phase_behaviors.has(old_phase):
		var behavior: Dictionary = _phase_behaviors[old_phase]
		if behavior.has("on_exit") and behavior.on_exit.is_valid():
			behavior.on_exit.call()

	EventBus.emit_event(EventBus.PHASE_EXITED, {"phase": old_phase})

	# Enter new phase
	_current_phase = phase
	if _game_state != null:
		_game_state.current_phase = phase

	if _phase_behaviors.has(phase):
		var behavior: Dictionary = _phase_behaviors[phase]
		if behavior.has("on_enter") and behavior.on_enter.is_valid():
			behavior.on_enter.call()

	EventBus.emit_event(EventBus.PHASE_ENTERED, {"phase": phase, "old_phase": old_phase})
	return true


## Get the list of allowed actions for the current phase.
func get_allowed_actions() -> Array:
	if _phase_behaviors.has(_current_phase):
		return _phase_behaviors[_current_phase].get("allowed_actions", [])
	return []


# --- Transition Table ---

func _build_transition_table() -> void:
	# SETUP -> DARK_ARTS
	_add_transition(SETUP, DARK_ARTS, _guard_always)

	# DARK_ARTS -> VILLAIN_PHASE
	_add_transition(DARK_ARTS, VILLAIN_PHASE, _guard_always)

	# VILLAIN_PHASE -> HERO_ACTION
	_add_transition(VILLAIN_PHASE, HERO_ACTION, _guard_always)

	# HERO_ACTION -> HERO_ACTION (self-loop for playing cards)
	_add_transition(HERO_ACTION, HERO_ACTION, _guard_always)

	# HERO_ACTION -> CLEANUP
	_add_transition(HERO_ACTION, CLEANUP, _guard_always)

	# CLEANUP -> DARK_ARTS (next player's turn)
	_add_transition(CLEANUP, DARK_ARTS, _guard_always)

	# Any -> GAME_OVER
	for phase in [SETUP, DARK_ARTS, VILLAIN_PHASE, HERO_ACTION, CLEANUP]:
		_add_transition(phase, GAME_OVER, _guard_game_over)


func _add_transition(from: String, to: String, guard: Callable) -> void:
	if not _transitions.has(from):
		_transitions[from] = []
	_transitions[from].append({"to": to, "guard": guard})


# --- Phase Behaviors ---

func _build_phase_behaviors() -> void:
	_phase_behaviors = {
		SETUP: {
			"on_enter": _on_setup_enter,
			"on_exit": _on_setup_exit,
			"allowed_actions": []
		},
		DARK_ARTS: {
			"on_enter": _on_dark_arts_enter,
			"on_exit": _on_dark_arts_exit,
			"allowed_actions": ["reveal_dark_arts"]
		},
		VILLAIN_PHASE: {
			"on_enter": _on_villain_phase_enter,
			"on_exit": _on_villain_phase_exit,
			"allowed_actions": ["activate_villain"]
		},
		HERO_ACTION: {
			"on_enter": _on_hero_action_enter,
			"on_exit": _on_hero_action_exit,
			"allowed_actions": ["play_card", "buy_card", "attack_villain", "use_proficiency", "use_ability", "end_turn"]
		},
		CLEANUP: {
			"on_enter": _on_cleanup_enter,
			"on_exit": _on_cleanup_exit,
			"allowed_actions": []
		},
		GAME_OVER: {
			"on_enter": _on_game_over_enter,
			"on_exit": _on_game_over_exit,
			"allowed_actions": []
		}
	}


# --- Guard Functions ---

func _guard_always() -> bool:
	return true


func _guard_game_over() -> bool:
	if _game_state == null:
		return false
	var all_locations_controlled := _game_state.current_location == null and _game_state.location_deck.is_empty() and not _game_state.location_discard.is_empty()
	return all_locations_controlled or _game_state.all_villains_defeated()


# --- Phase Enter/Exit Callbacks ---

func _on_setup_enter() -> void:
	pass


func _on_setup_exit() -> void:
	pass


func _on_dark_arts_enter() -> void:
	if _game_state != null:
		_game_state.dark_arts_played_this_turn.clear()


func _on_dark_arts_exit() -> void:
	pass


func _on_villain_phase_enter() -> void:
	pass


func _on_villain_phase_exit() -> void:
	pass


func _on_hero_action_enter() -> void:
	pass


func _on_hero_action_exit() -> void:
	pass


func _on_cleanup_enter() -> void:
	pass


func _on_cleanup_exit() -> void:
	pass


func _on_game_over_enter() -> void:
	if _game_state != null:
		_game_state.is_game_over = true
		# Determine victory condition
		_game_state.is_victory = _game_state.all_villains_defeated()
		EventBus.emit_event(EventBus.GAME_ENDED, {
			"victory": _game_state.is_victory,
			"game_number": _game_state.game_number
		})


func _on_game_over_exit() -> void:
	pass
