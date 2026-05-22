## Handler for the search_deck and search_discard_for_type effect types.
## Searches a player's deck or discard pile for cards matching criteria.
class_name SearchDeckHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var effect_type: String = effect_data.get("type", "")
	var params: Dictionary = effect_data.get("params", {})
	var target_spec: String = params.get("target", "self")
	var card_type: String = params.get("card_type", "")
	var max_cost: int = params.get("max_cost", 999)

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue

		match effect_type:
			"search_discard_for_type":
				_search_discard_for_type(player, card_type, game_state, player_id)
			"search_deck":
				_search_deck(player, max_cost, game_state, player_id)


## Search discard pile for a card of the given type and add it to hand.
func _search_discard_for_type(player: GameState.PlayerState, card_type: String, game_state: GameState, player_id: String) -> void:
	for i in range(player.discard.size()):
		var card_instance_id: String = player.discard[i]
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		if card_data.get("type", "") == card_type:
			# Move from discard to hand
			player.discard.remove_at(i)
			player.hand.append(card_instance_id)
			ci.zone = "hand"
			EventBus.emit_event(EventBus.CARD_DRAWN, {
				"player_id": player_id,
				"card_instance_id": card_instance_id,
				"source": "search_discard"
			})
			break  # Only find one card


## Search deck for a card costing <= max_cost and add it to hand.
func _search_deck(player: GameState.PlayerState, max_cost: int, game_state: GameState, player_id: String) -> void:
	for i in range(player.deck.size()):
		var card_instance_id: String = player.deck[i]
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		var cost: int = card_data.get("cost", 0)
		if cost <= max_cost:
			# Move from deck to hand
			player.deck.remove_at(i)
			player.hand.append(card_instance_id)
			ci.zone = "hand"
			EventBus.emit_event(EventBus.CARD_DRAWN, {
				"player_id": player_id,
				"card_instance_id": card_instance_id,
				"source": "search_deck"
			})
			break  # Only find one card


func get_description(effect_data: Dictionary) -> String:
	var effect_type: String = effect_data.get("type", "")
	var params: Dictionary = effect_data.get("params", {})
	match effect_type:
		"search_discard_for_type":
			return "Search discard for a %s" % params.get("card_type", "card")
		"search_deck":
			return "Search deck for card costing <= %d" % params.get("max_cost", 999)
		_:
			return "Search for a card"
