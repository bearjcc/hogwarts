## Handler for the add_location_control effect type.
## Adds control tokens to the current location.
class_name AddControlHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)

	if game_state.current_location == null:
		return

	var actual_added: int = game_state.add_location_control(amount)
	if actual_added <= 0:
		return
	EventBus.emit_event(EventBus.LOCATION_CONTROL_CHANGED, {
		"current_control": game_state.current_location.current_control,
		"max_control": game_state.current_location.max_control,
		"delta": actual_added
	})

	# Check if location is lost
	if game_state.current_location.current_control >= game_state.current_location.max_control:
		EventBus.emit_event(EventBus.LOCATION_LOST, {
			"location_id": game_state.current_location.location_id
		})


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	return "Add %d control to location" % amount
