## Persists the active match across scene changes (new game, resume, save).
extends Node

const SAVE_SLOT: int = 1
const GAME_SCREEN_PATH: String = "res://ui/screens/game_screen.tscn"

var turn_controller: TurnController = null
## Pending choose_one UI payload: { options, context, choice_id }
var pending_choice: Dictionary = {}

var _serializer: StateSerializer = null


func _ready() -> void:
	_serializer = StateSerializer.new()


func has_save() -> bool:
	return _serializer.has_save(SAVE_SLOT)


func has_active_session() -> bool:
	return turn_controller != null and turn_controller.game_state != null


func start_new_game(config: Dictionary) -> void:
	var game_number: int = int(config.get("game_number", 1))
	var hero_ids: Array = config.get("hero_ids", [])
	turn_controller = TurnController.new()
	turn_controller.start_game(game_number, hero_ids)


func load_saved_game() -> bool:
	var game_state: GameState = _serializer.load_game(SAVE_SLOT)
	if game_state == null:
		return false
	_attach_controller_to_state(game_state)
	return true


func save_current_game() -> bool:
	if not has_active_session():
		return false
	return _serializer.save_game(turn_controller.game_state, SAVE_SLOT)


func enter_game_screen() -> void:
	get_tree().change_scene_to_file(GAME_SCREEN_PATH)


func clear_session() -> void:
	turn_controller = null
	pending_choice = {}


func _attach_controller_to_state(game_state: GameState) -> void:
	turn_controller = TurnController.new()
	turn_controller.game_state = game_state
	turn_controller.action_queue.game_state = game_state
	turn_controller.phase_machine.initialize(game_state)
	turn_controller.phase_machine.sync_to_saved_phase(game_state.current_phase)
	turn_controller.effect_resolver.set_action_queue(turn_controller.action_queue)

