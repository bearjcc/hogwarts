## Handler for the gain_health effect type.
## Heals a player, respecting their max health.
## This is an alias for the heal effect with target "self".
class_name GainHealthHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "self")

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null or player.is_stunned:
			continue
		var old_health: int = player.health
		player.health = mini(player.max_health, player.health + amount)
		var actual_heal: int = player.health - old_health
		if actual_heal > 0:
			player.has_healed_this_turn = true
			EventBus.emit_event(EventBus.HERO_HEALED, {
				"player_id": player_id,
				"amount": actual_heal,
				"source": context.get("source", "effect")
			})


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Gain %d Health" % amount
