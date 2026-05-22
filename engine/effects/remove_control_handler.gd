## Handler for the remove_location_control effect type.
## Removes control tokens from the current location.
## Triggers Harry's ability when control is removed.
class_name RemoveControlHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)

	if game_state.current_location == null:
		return

	var actual_removed: int = game_state.remove_location_control(amount)

	if actual_removed > 0:
		EventBus.emit_event(EventBus.LOCATION_CONTROL_CHANGED, {
			"current_control": game_state.current_location.current_control,
			"max_control": game_state.current_location.max_control,
			"delta": -actual_removed
		})

		# Check for Harry's ability trigger (on_location_control_removed)
		for player_id in game_state.get_all_player_ids():
			var player: GameState.PlayerState = game_state.get_player(player_id)
			if player != null and player.character_id == "harry":
				var hero_data: Dictionary = DataManager.get_hero("harry")
				var ability: Dictionary = hero_data.get("ability", {})
				if not ability.is_empty() and ability.get("trigger", "") == "on_location_control_removed":
					var ability_effects: Array = ability.get("effects", [])
					var ability_context: Dictionary = {
						"source_player_id": player_id,
						"source": "hero_ability",
						"control_removed": actual_removed
					}
					# Resolve Harry's heal effect for all players
					var resolver: EffectResolver = EffectResolver.new()
					for effect in ability_effects:
						# Replace {control_removed} placeholder in amount
						var effect_copy: Dictionary = effect.duplicate(true)
						var params_inner: Dictionary = effect_copy.get("params", {})
						if params_inner.has("amount") and str(params_inner["amount"]) == "{control_removed}":
							params_inner["amount"] = actual_removed
						resolver.resolve(effect_copy, ability_context, game_state)


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Remove %d control from location" % amount
