## Base class for all effect handlers.
## Each handler type extends this and implements [method resolve].
class_name EffectHandler
extends RefCounted


## Resolve the effect given its data, a context dictionary, the game state, and action queue.
## [br]Override this in subclasses.
## [br][code]effect_data[/code]: The effect dictionary from JSON (has "type", "params", etc.)
## [br][code]context[/code]: Resolution context (source_player_id, source_card_instance_id, etc.)
## [br][code]game_state[/code]: The current game state to modify
## [br][code]action_queue[/code]: Queue for scheduling follow-up actions
func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	pass


## Return a human-readable description of the effect.
func get_description(effect_data: Dictionary) -> String:
	return effect_data.get("type", "unknown")


## Helper: resolve a target specification to a player state.
## Target specs: "self", "active_player", "all_players", "other_players", "choose", or a player ID.
func resolve_target(target_spec: String, game_state: GameState, context: Dictionary) -> GameState.PlayerState:
	match target_spec:
		"active_player", "self", "":
			return game_state.get_current_player()
		"all_players", "other_players":
			return null  # Caller must iterate all players
		"choose":
			# Signal UI to pick a target - return null for now
			return null
		_:
			# Try as a player ID
			return game_state.get_player(target_spec)


## Helper: get all player IDs that should be affected for a given target spec.
func get_target_player_ids(target_spec: String, game_state: GameState, context: Dictionary) -> Array:
	var source_player_id: String = context.get("source_player_id", game_state.current_player_id)
	match target_spec:
		"all_players":
			return game_state.get_all_player_ids()
		"other_players":
			var ids: Array = game_state.get_all_player_ids()
			ids.erase(source_player_id)
			return ids
		"active_player", "self", "":
			return [source_player_id]
		_:
			var player: GameState.PlayerState = game_state.get_player(target_spec)
			if player != null:
				return [target_spec]
			return [source_player_id]
