## Handler for the discard_cards and discard_card_type effect types.
## Forces card discard from hand. Triggers on_discard effects.
class_name DiscardCardsHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "active_player")
	var card_type: String = params.get("card_type", "")

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue

		if card_type != "":
			# Discard cards of a specific type
			_discard_card_type(player, card_type, game_state, player_id)
		else:
			# Discard N cards (player chooses, or auto-discard from end)
			var cards_to_discard: int = mini(amount, player.hand.size())
			for i in range(cards_to_discard):
				if player.hand.is_empty():
					break
				# Discard last card in hand (auto for now; UI would let player choose)
				var card_instance_id: String = player.hand.pop_back()
				player.discard.append(card_instance_id)
				var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
				if ci != null:
					ci.zone = "discard"
				EventBus.emit_event(EventBus.CARD_DISCARDED, {
					"player_id": player_id,
					"card_instance_id": card_instance_id,
					"forced": true
				})


func _discard_card_type(player: GameState.PlayerState, card_type: String, game_state: GameState, player_id: String) -> void:
	# Find and discard the first card of the given type
	for i in range(player.hand.size()):
		var card_instance_id: String = player.hand[i]
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		if card_data.get("type", "") == card_type:
			player.hand.remove_at(i)
			player.discard.append(card_instance_id)
			ci.zone = "discard"
			EventBus.emit_event(EventBus.CARD_DISCARDED, {
				"player_id": player_id,
				"card_instance_id": card_instance_id,
				"forced": true
			})
			break


func get_description(effect_data: Dictionary) -> String:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var card_type: String = params.get("card_type", "")
	if card_type != "":
		return "Discard a %s" % card_type
	return "Discard %d card(s)" % amount
