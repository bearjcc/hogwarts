## Handler for the gain_attack effect type.
## Adds attack tokens to the current player or specified target(s).
class_name GainAttackHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "self")

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player != null:
			player.attack_tokens += amount
			EventBus.emit_event(EventBus.ATTACK_GAINED, {
				"player_id": player_id,
				"amount": amount,
				"source": context.get("source", "effect")
			})


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Gain %d Attack" % amount
