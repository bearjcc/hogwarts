## Handler for the choose_one effect type.
## Presents choices to the player and resolves the chosen effect.
## Emits CHOICE_REQUIRED event for UI interaction.
class_name ChooseOneHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var options: Array = params.get("options", [])
	if options.is_empty():
		return

	# For automated resolution (AI or testing), pick first option
	if context.get("auto_resolve", false):
		var chosen_effect: Dictionary = options[0].get("effect", {})
		if not chosen_effect.is_empty():
			var resolver: EffectResolver = EffectResolver.new()
			resolver.resolve(chosen_effect, context, game_state)
		return

	if _should_auto_resolve():
		_resolve_option(options[0], context, game_state)
		return

	var choice_id: String = _generate_choice_id()
	var session: Node = Engine.get_main_loop().root.get_node_or_null("/root/GameSession")
	if session != null:
		session.pending_choice = {
			"choice_id": choice_id,
			"options": options,
			"context": context,
		}
	EventBus.emit_event(EventBus.CHOICE_REQUIRED, {
		"choice_id": choice_id,
		"options": options,
		"context": context,
	})


func _should_auto_resolve() -> bool:
	return DisplayServer.get_name() == "headless"


func _resolve_option(option: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var chosen_effect: Dictionary = option.get("effect", {})
	if chosen_effect.is_empty():
		return
	var resolver: EffectResolver = EffectResolver.new()
	resolver.resolve(chosen_effect, context, game_state)


## Generate a unique choice ID for tracking.
func _generate_choice_id() -> String:
	return "choice_%d_%d" % [Time.get_ticks_msec(), randi() % 10000]


func get_description(effect_data: Dictionary) -> String:
	var options: Array = effect_data.get("params", {}).get("options", [])
	var labels: Array = []
	for option in options:
		labels.append(option.get("label", "?"))
	return "Choose one: " + " OR ".join(labels)
