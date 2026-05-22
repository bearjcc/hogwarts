## Handler for villain-specific effects and complex effect types.
## Covers ongoing villain effects, death effects, and various special mechanics.
class_name VillainHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var effect_type: String = effect_data.get("type", "")
	var params: Dictionary = effect_data.get("params", {})

	match effect_type:
		"deal_damage_on_location_control_added":
			# Triggered effect: when control is added, damage active player
			var amount: int = params.get("amount", 0)
			var target_spec: String = params.get("target", "active_player")
			_deal_damage_to_target(amount, target_spec, context, game_state)

		"deal_damage_on_discard":
			# Triggered effect: when a player discards, damage that player
			var amount: int = params.get("amount", 0)
			var target_spec: String = params.get("target", "active_player")
			_deal_damage_to_target(amount, target_spec, context, game_state)

		"prevent_extra_draw":
			# Ongoing effect: prevents extra card draws
			# This is a passive effect tracked elsewhere
			pass

		"per_ally_choose_penalty":
			# For each ally in hand, choose a penalty
			_per_ally_penalty(params, context, game_state)

		"heal_villains_on_location_removed":
			# When location control is removed, heal all villains
			var amount: int = params.get("amount", 0)
			_heal_all_villains(amount, game_state)

		"discard_top_deck_if_cost_gte":
			# Discard top card of deck; if cost >= threshold, add control
			_discard_top_deck_penalty(params, context, game_state)

		"reveal_and_penalty_if_cost":
			# Reveal top card; if cost >= threshold, apply penalty
			_reveal_and_penalty(params, context, game_state)

		"discard_revealed_card":
			# Discard the previously revealed card
			_discard_revealed_card(context, game_state)

		"choose_one_per_player":
			# Each player makes a choice
			_choose_one_per_player(params, context, game_state)

		"choose_one_all_players":
			# All players make the same choice
			_choose_one_all_players(params, context, game_state)

		"choose_players_gain_attack":
			# Choose N players to gain attack
			_choose_players_gain_attack(params, context, game_state)

		"prevent_healing":
			pass  # Passive effect

		"prevent_draw":
			pass  # Passive effect

		"block_villain":
			pass  # Villain blocking mechanic

		"banish_card":
			_banish_card(params, context, game_state)

		"copy_ally":
			pass  # Copy ally effect

		"peek_and_replace_or_discard":
			_peek_and_replace_or_discard(params, context, game_state)

		"gain_attack_per_card_type_played":
			_gain_attack_per_card_type(params, context, game_state)

		"reroll_house_dice":
			pass  # House dice reroll

		"discount_for_keyword":
			pass  # Passive discount

		"on_discard_trigger":
			pass  # Trigger on discard

		"purchased_spells_to_deck":
			pass  # Passive: purchased spells go to deck

		"purchased_items_to_deck":
			pass  # Passive: purchased items go to deck

		"purchased_allies_to_deck":
			pass  # Passive: purchased allies go to deck

		"reduce_attack":
			# Reduce player's attack tokens
			var amount: int = params.get("amount", 0)
			var player: GameState.PlayerState = game_state.get_current_player()
			if player != null:
				player.attack_tokens = maxi(0, player.attack_tokens - amount)

		"house_dice_roll":
			_house_dice_roll(params, context, game_state)

		"villain_effect":
			# Generic villain effect - resolve sub-effects if present
			var effects: Array = params.get("effects", [])
			if not effects.is_empty():
				var resolver: EffectResolver = EffectResolver.new()
				for sub_effect in effects:
					resolver.resolve(sub_effect, context, game_state)

		_:
			push_warning("VillainHandler: Unhandled effect type '%s'" % effect_type)


# --- Helper Methods ---

func _deal_damage_to_target(amount: int, target_spec: String, context: Dictionary, game_state: GameState) -> void:
	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		player.health = maxi(0, player.health - amount)
		EventBus.emit_event(EventBus.HERO_DAMAGED, {
			"player_id": player_id,
			"amount": amount,
			"source": context.get("source", "villain")
		})
		if player.health <= 0:
			player.is_stunned = true
			EventBus.emit_event(EventBus.HERO_STUNNED, {"player_id": player_id})


func _heal_all_villains(amount: int, game_state: GameState) -> void:
	for villain in game_state.active_villains:
		if villain.is_active:
			villain.current_hp = mini(villain.max_hp, villain.current_hp + amount)


func _per_ally_penalty(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null:
		return
	# Count allies in hand
	var ally_count: int = 0
	for card_instance_id in player.hand:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			var card_data: Dictionary = DataManager.get_card(ci.card_id)
			if card_data.get("type", "") == "ally":
				ally_count += 1
	# For each ally, auto-apply first penalty option
	var options: Array = params.get("options", [])
	if options.is_empty():
		return
	for i in range(ally_count):
		# Auto-pick first option for headless mode
		var chosen: Dictionary = options[0].get("effect", {})
		if not chosen.is_empty():
			var resolver: EffectResolver = EffectResolver.new()
			resolver.resolve(chosen, context, game_state)


func _discard_top_deck_penalty(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null or player.deck.is_empty():
		return
	var top_card_id: String = player.deck[0]
	var ci: GameState.CardInstance = game_state.get_card_instance(top_card_id)
	if ci == null:
		return
	var card_data: Dictionary = DataManager.get_card(ci.card_id)
	var min_cost: int = params.get("min_cost", 1)
	var control_added: int = params.get("control_added", 0)
	# Discard top card
	player.deck.pop_front()
	player.discard.append(top_card_id)
	ci.zone = "discard"
	EventBus.emit_event(EventBus.CARD_DISCARDED, {
		"player_id": game_state.current_player_id,
		"card_instance_id": top_card_id,
		"forced": true
	})
	# If cost >= threshold, add control
	if card_data.get("cost", 0) >= min_cost and control_added > 0:
		if game_state.current_location != null:
			var actual_added: int = game_state.add_location_control(control_added)
			if actual_added > 0:
				EventBus.emit_event(EventBus.LOCATION_CONTROL_CHANGED, {
					"current_control": game_state.current_location.current_control,
					"max_control": game_state.current_location.max_control,
					"delta": actual_added
				})


func _reveal_and_penalty(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var target_spec: String = params.get("target", "all_players")
	var min_cost: int = params.get("min_cost", 1)
	var penalty: Dictionary = params.get("penalty", {})
	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null or player.deck.is_empty():
			continue
		var top_card_id: String = player.deck[0]
		var ci: GameState.CardInstance = game_state.get_card_instance(top_card_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		if card_data.get("cost", 0) >= min_cost:
			# Store revealed card in context for discard_revealed_card
			context["revealed_card_%s" % player_id] = top_card_id
			if not penalty.is_empty():
				var resolver: EffectResolver = EffectResolver.new()
				resolver.resolve(penalty, context, game_state)


func _discard_revealed_card(context: Dictionary, game_state: GameState) -> void:
	var player_id: String = context.get("source_player_id", game_state.current_player_id)
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null:
		return
	var revealed_key: String = "revealed_card_%s" % player_id
	if not context.has(revealed_key):
		return
	var card_instance_id: String = context[revealed_key]
	var idx: int = player.deck.find(card_instance_id)
	if idx != -1:
		player.deck.remove_at(idx)
		player.discard.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "discard"


func _choose_one_per_player(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var options: Array = params.get("options", [])
	if options.is_empty():
		return
	# Auto-pick first option for each player in headless mode
	for player_id in game_state.get_all_player_ids():
		var chosen: Dictionary = options[0].get("effect", {})
		if not chosen.is_empty():
			var player_context: Dictionary = context.duplicate()
			player_context["source_player_id"] = player_id
			var resolver: EffectResolver = EffectResolver.new()
			resolver.resolve(chosen, player_context, game_state)


func _choose_one_all_players(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	# Same as choose_one_per_player - each player makes a choice
	_choose_one_per_player(params, context, game_state)


func _choose_players_gain_attack(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var player_count: int = params.get("player_count", 1)
	var amount: int = params.get("amount", 1)
	# Auto-pick first N players for headless mode
	var all_ids: Array = game_state.get_all_player_ids()
	for i in range(mini(player_count, all_ids.size())):
		var player_id = all_ids[i]
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player != null:
			player.attack_tokens += amount
			EventBus.emit_event(EventBus.ATTACK_GAINED, {
				"player_id": player_id,
				"amount": amount,
				"source": context.get("source", "effect")
			})


func _banish_card(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	# Remove a card from the game
	var target_spec: String = params.get("target", "self")
	var player_id: String = context.get("source_player_id", game_state.current_player_id)
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null or player.hand.is_empty():
		return
	# Auto-banish first card for headless mode
	var card_instance_id: String = player.hand.pop_back()
	game_state.remove_card_instance(card_instance_id)
	EventBus.emit_event(EventBus.CARD_BANISHED, {
		"player_id": player_id,
		"card_instance_id": card_instance_id
	})


func _peek_and_replace_or_discard(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	# Look at top card of deck, choose to keep or discard
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null or player.deck.is_empty():
		return
	# Auto-keep for headless mode
	pass


func _gain_attack_per_card_type(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	var card_type: String = params.get("card_type", "ally")
	var amount_per: int = params.get("amount", 1)
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null:
		return
	var count: int = 0
	match card_type:
		"ally":
			count = player.allies_played_this_turn
		"spell":
			count = player.spells_played_this_turn
		"item":
			count = player.items_played_this_turn
	var total_attack: int = count * amount_per
	if total_attack > 0:
		player.attack_tokens += total_attack
		EventBus.emit_event(EventBus.ATTACK_GAINED, {
			"player_id": game_state.current_player_id,
			"amount": total_attack,
			"source": context.get("source", "effect")
		})


func _house_dice_roll(params: Dictionary, context: Dictionary, game_state: GameState) -> void:
	# Roll a house dice and resolve its effect
	var dice_pool: Array = DataManager.get_house_dice_pool(game_state.game_number)
	if dice_pool.is_empty():
		return
	# Pick a random dice
	var dice_id: String = dice_pool[game_state._rng.randi() % dice_pool.size()]
	var dice_data: Dictionary = DataManager.get_house_dice(dice_id)
	var faces: Array = dice_data.get("faces", [])
	if faces.is_empty():
		return
	# Roll a random face
	var face: Dictionary = faces[game_state._rng.randi() % faces.size()]
	var effect: Dictionary = face.get("effect", {})
	if not effect.is_empty():
		var resolver: EffectResolver = EffectResolver.new()
		resolver.resolve(effect, context, game_state)


func get_description(effect_data: Dictionary) -> String:
	var effect_type: String = effect_data.get("type", "")
	var description: String = effect_data.get("params", {}).get("description", "")
	if description != "":
		return description
	return effect_type
