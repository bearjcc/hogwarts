## Handler for the conditional effect type.
## Evaluates a condition and resolves the true or false branch.
class_name ConditionalHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var condition: Dictionary = effect_data.get("condition", {})
	if _evaluate(condition, game_state, context):
		var then_effect: Dictionary = effect_data.get("then", {})
		if not then_effect.is_empty():
			var resolver: EffectResolver = EffectResolver.new()
			resolver.resolve(then_effect, context, game_state)
	else:
		var else_effect: Dictionary = effect_data.get("else", {})
		if not else_effect.is_empty():
			var resolver: EffectResolver = EffectResolver.new()
			resolver.resolve(else_effect, context, game_state)


## Evaluate a condition dictionary against the current game state.
func _evaluate(condition: Dictionary, game_state: GameState, context: Dictionary) -> bool:
	var condition_type: String = condition.get("type", "")
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null:
		return false

	match condition_type:
		"villain_killed_this_turn":
			return player.villains_killed_this_turn > 0
		"has_card_type_in_hand":
			var card_type: String = condition.get("card_type", "")
			return _has_card_type_in_hand(player, card_type, game_state)
		"villain_hp_below":
			var villain: GameState.VillainState = game_state.get_active_villain()
			return villain != null and villain.current_hp < condition.get("threshold", 999)
		"turn_number_gte":
			return game_state.turn_number >= condition.get("value", 999)
		"always":
			return true
		"attack_pool_gte":
			return player.attack_tokens >= condition.get("threshold", 0)
		"spells_played_gte":
			return player.spells_played_this_turn >= condition.get("threshold", 0)
		"ally_played_this_turn":
			return player.allies_played_this_turn > 0
		"card_type_played_this_turn":
			return _played_card_type_this_turn(player, condition.get("card_type", ""))
		"card_in_play":
			return _has_card_in_play(player, condition.get("card_id", ""), game_state)
		"at_max_health":
			return player.health >= player.max_health
		"active_player_stunned":
			return player.is_stunned
		"villain_in_play":
			return _villain_in_play(condition.get("villain_id", ""), game_state)
		"card_in_other_player_hand":
			return _other_player_has_card_in_hand(condition.get("card_id", ""), game_state, context)
		"other_player_has_keyword_in_play":
			return _other_player_has_keyword_in_play(condition.get("keyword", ""), game_state, context)
		"played_all_three_types":
			var types: Array = condition.get("types", [])
			var result: bool = true
			for t in types:
				match t:
					"spell":
						result = result and player.spells_played_this_turn > 0
					"item":
						result = result and player.items_played_this_turn > 0
					"ally":
						result = result and player.allies_played_this_turn > 0
			return result
		"heal_amount_gte":
			return condition.get("heal_amount", 0) >= condition.get("threshold", 3)
		_:
			push_warning("ConditionalHandler: Unknown condition type '%s'" % condition_type)
			return false


func _played_card_type_this_turn(player: GameState.PlayerState, card_type: String) -> bool:
	match card_type:
		"spell":
			return player.spells_played_this_turn > 0
		"item":
			return player.items_played_this_turn > 0
		"ally":
			return player.allies_played_this_turn > 0
	return false


func _has_card_in_play(player: GameState.PlayerState, card_id: String, game_state: GameState) -> bool:
	for card_instance_id in player.play_area:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null and ci.card_id == card_id:
			return true
	return false


func _villain_in_play(villain_id: String, game_state: GameState) -> bool:
	for villain in game_state.get_all_active_villains():
		if villain.villain_id == villain_id:
			return true
	return false


func _other_player_has_card_in_hand(card_id: String, game_state: GameState, context: Dictionary) -> bool:
	var source_player_id: String = context.get("source_player_id", game_state.current_player_id)
	for player_id in game_state.get_all_player_ids():
		if player_id == source_player_id:
			continue
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		for card_instance_id in player.hand:
			var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
			if ci != null and ci.card_id == card_id:
				return true
	return false


func _other_player_has_keyword_in_play(keyword: String, game_state: GameState, context: Dictionary) -> bool:
	var source_player_id: String = context.get("source_player_id", game_state.current_player_id)
	for player_id in game_state.get_all_player_ids():
		if player_id == source_player_id:
			continue
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		for card_instance_id in player.play_area:
			var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
			if ci == null:
				continue
			var card_data: Dictionary = DataManager.get_card(ci.card_id)
			if card_data.get("keywords", []).has(keyword):
				return true
	return false


func _has_card_type_in_hand(player: GameState.PlayerState, card_type: String, game_state: GameState) -> bool:
	for card_instance_id in player.hand:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		if card_data.get("type", "") == card_type:
			return true
	return false


func get_description(effect_data: Dictionary) -> String:
	var condition: Dictionary = effect_data.get("condition", {})
	return "If %s" % condition.get("type", "unknown")
