## Handler for dealing damage to all heroes simultaneously.
## Used when target is "all_players" in a deal_damage effect.
class_name DamageAllHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)

	for player_id in game_state.get_all_player_ids():
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		player.health = maxi(0, player.health - amount)
		EventBus.emit_event(EventBus.HERO_DAMAGED, {
			"player_id": player_id,
			"amount": amount,
			"source": context.get("source", "effect")
		})
		if player.health <= 0:
			player.is_stunned = true
			EventBus.emit_event(EventBus.HERO_STUNNED, {"player_id": player_id})


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Deal %d damage to all heroes" % amount
