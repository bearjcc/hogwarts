## Centralized effect interpreter for the Hogwarts Battle game.
## Reads effect data from JSON dictionaries and dispatches to registered handlers.
## Handles nested effects (choose_one, conditional, multi_effect).
class_name EffectResolver
extends RefCounted

## Map of effect type string -> EffectHandler instance.
var _handlers: Dictionary = {}

## Reference to the action queue for scheduling follow-up actions.
var _action_queue: ActionQueue = null


func _init() -> void:
	_register_default_handlers()


## Set the action queue reference for handlers that need it.
func set_action_queue(action_queue: ActionQueue) -> void:
	_action_queue = action_queue


## Register a handler for an effect type string.
func register_handler(type: String, handler: EffectHandler) -> void:
	_handlers[type] = handler


## Resolve an effect dictionary against the current game state.
## [br]context contains: source_player_id, source_card_instance_id, target_player_id, etc.
func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState) -> void:
	if effect_data.is_empty():
		return
	var effect_type: String = effect_data.get("type", "")
	if effect_type == "":
		return

	# Handle multi_effect inline (contains sub-effects in params)
	if effect_type == "multi_effect":
		var effects: Array = effect_data.get("params", {}).get("effects", [])
		for sub_effect in effects:
			resolve(sub_effect, context, game_state)
		EventBus.emit_event(EventBus.EFFECT_RESOLVED, effect_data)
		return

	if not _handlers.has(effect_type):
		push_warning("EffectResolver: Unknown effect type '%s'" % effect_type)
		return

	var handler: EffectHandler = _handlers[effect_type]
	handler.resolve(effect_data, context, game_state, _action_queue)
	EventBus.emit_event(EventBus.EFFECT_RESOLVED, effect_data)


## Resolve an array of effects sequentially.
func resolve_effects(effects: Array, context: Dictionary, game_state: GameState) -> void:
	for effect_data in effects:
		resolve(effect_data, context, game_state)


## Get a human-readable description for an effect.
func get_effect_description(effect_data: Dictionary) -> String:
	var effect_type: String = effect_data.get("type", "")
	if _handlers.has(effect_type):
		return _handlers[effect_type].get_description(effect_data)
	return effect_type


# --- Handler Registration ---

func _register_default_handlers() -> void:
	# Core resource handlers
	_handlers["gain_attack"] = GainAttackHandler.new()
	_handlers["gain_influence"] = GainMoneyHandler.new()
	_handlers["draw_cards"] = DrawCardsHandler.new()
	_handlers["heal"] = HealHandler.new()

	# Damage handlers
	_handlers["deal_damage"] = DamageHeroHandler.new()

	# Location control handlers
	_handlers["add_location_control"] = AddControlHandler.new()
	_handlers["remove_location_control"] = RemoveControlHandler.new()

	# Card manipulation handlers
	_handlers["discard_cards"] = DiscardCardsHandler.new()
	_handlers["discard_card_type"] = DiscardCardsHandler.new()  # Same handler, different params

	# Choice and conditional handlers
	_handlers["choose_one"] = ChooseOneHandler.new()
	_handlers["conditional"] = ConditionalHandler.new()

	# Search handlers
	_handlers["search_deck"] = SearchDeckHandler.new()
	_handlers["search_discard_for_type"] = SearchDeckHandler.new()

	# Villain-specific handlers
	_handlers["villain_effect"] = VillainHandler.new()
	_handlers["deal_damage_on_location_control_added"] = VillainHandler.new()
	_handlers["deal_damage_on_discard"] = VillainHandler.new()
	_handlers["prevent_extra_draw"] = VillainHandler.new()
	_handlers["per_ally_choose_penalty"] = VillainHandler.new()
	_handlers["heal_villains_on_location_removed"] = VillainHandler.new()
	_handlers["discard_top_deck_if_cost_gte"] = VillainHandler.new()
	_handlers["reveal_and_penalty_if_cost"] = VillainHandler.new()
	_handlers["discard_revealed_card"] = VillainHandler.new()
	_handlers["choose_one_per_player"] = VillainHandler.new()
	_handlers["choose_one_all_players"] = VillainHandler.new()
	_handlers["choose_players_gain_attack"] = VillainHandler.new()
	_handlers["prevent_healing"] = VillainHandler.new()
	_handlers["prevent_draw"] = VillainHandler.new()
	_handlers["block_villain"] = VillainHandler.new()
	_handlers["banish_card"] = VillainHandler.new()
	_handlers["copy_ally"] = VillainHandler.new()
	_handlers["peek_and_replace_or_discard"] = VillainHandler.new()
	_handlers["gain_attack_per_card_type_played"] = VillainHandler.new()
	_handlers["reroll_house_dice"] = VillainHandler.new()
	_handlers["discount_for_keyword"] = VillainHandler.new()
	_handlers["on_discard_trigger"] = VillainHandler.new()
	_handlers["purchased_spells_to_deck"] = VillainHandler.new()
	_handlers["purchased_items_to_deck"] = VillainHandler.new()
	_handlers["purchased_allies_to_deck"] = VillainHandler.new()
	_handlers["reduce_attack"] = VillainHandler.new()
	_handlers["house_dice_roll"] = VillainHandler.new()
