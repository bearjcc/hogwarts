## Handler for the draw_cards effect type.
## Draws N cards from deck to hand. Handles empty deck by reshuffling discard.
class_name DrawCardsHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "self")

	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		for i in range(amount):
			var card_instance_id: String = game_state.draw_card_for_player(player_id)
			if card_instance_id != "":
				EventBus.emit_event(EventBus.CARD_DRAWN, {
					"player_id": player_id,
					"card_instance_id": card_instance_id
				})


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Draw %d card(s)" % amount
