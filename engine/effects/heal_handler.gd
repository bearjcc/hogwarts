## Handler for the heal effect type.
## Heals any player by amount, respecting max health.
## Supports targets: self, all_players, choose, or a specific player ID.
class_name HealHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "self")

	# Handle dynamic amount from context (e.g., {control_removed})
	if str(amount).begins_with("{"):
		var context_key: String = str(amount).replace("{", "").replace("}", "")
		amount = context.get(context_key, 0)

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		if player.is_stunned:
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
	var target: String = effect_data.get("params", {}).get("target", "self")
	return "Heal %s for %d" % [target, amount]
