## Orchestrates the full turn flow for the Hogwarts Battle game.
## References: GameState, PhaseStateMachine, EffectResolver, ActionQueue.
## Manages turn progression through all phases.
class_name TurnController
extends RefCounted

var game_state: GameState = null
var phase_machine: PhaseStateMachine = null
var effect_resolver: EffectResolver = null
var action_queue: ActionQueue = null


func _init() -> void:
	phase_machine = PhaseStateMachine.new()
	effect_resolver = EffectResolver.new()
	action_queue = ActionQueue.new()
	effect_resolver.set_action_queue(action_queue)


## Initialize and start a new game.
func start_game(game_number: int, hero_ids: Array) -> void:
	# Create fresh game state
	game_state = GameState.new()
	game_state.game_number = game_number
	game_state.initialize_rng(randi() % 1000000)

	# Initialize action queue with game state
	action_queue.game_state = game_state

	# Initialize phase machine
	phase_machine.initialize(game_state)

	# Set up players from hero IDs
	game_state.turn_order = hero_ids.duplicate()
	for hero_id in hero_ids:
		var hero_data: Dictionary = DataManager.get_hero(hero_id)
		if hero_data.is_empty():
			continue
		var player: GameState.PlayerState = GameState.PlayerState.new()
		player.name = hero_data.get("name", hero_id)
		player.character_id = hero_id
		player.health = hero_data.get("starting_hp", 10)
		player.max_health = hero_data.get("starting_hp", 10)
		game_state.players[hero_id] = player

		# Build starting deck
		var starter_card_ids: Array = DataManager.get_starting_deck(hero_id)
		for card_id in starter_card_ids:
			var instance: GameState.CardInstance = game_state.create_card_instance(card_id)
			instance.owner_player = hero_id
			instance.zone = "deck"
			player.deck.append(instance.instance_id)

		# Shuffle starting deck
		game_state.shuffle_player_deck(hero_id)

	# Set first player
	if not hero_ids.is_empty():
		game_state.current_player_id = hero_ids[0]

	# Build villain deck
	var villain_ids: Array = DataManager.build_villain_deck(game_number)
	game_state.villain_deck = villain_ids
	# Shuffle villain deck
	game_state._shuffle_array(game_state.villain_deck)

	# Activate initial villains
	var villain_slots: int = DataManager.get_villain_slots(game_number)
	for i in range(villain_slots):
		if not game_state.villain_deck.is_empty():
			var villain_id: String = game_state.villain_deck.pop_front()
			var villain_data: Dictionary = DataManager.get_villain(villain_id)
			var villain: GameState.VillainState = GameState.VillainState.new()
			villain.villain_id = villain_id
			villain.max_hp = villain_data.get("hp", 5)
			villain.current_hp = villain.max_hp
			villain.is_active = true
			game_state.active_villains.append(villain)

	# Build dark arts deck
	game_state.dark_arts_deck = DataManager.build_dark_arts_deck(game_number)
	game_state._shuffle_array(game_state.dark_arts_deck)

	# Build location deck and set first location
	var location_ids: Array = DataManager.build_location_deck(game_number)
	game_state.location_deck = location_ids
	game_state._shuffle_array(game_state.location_deck)
	_reveal_next_location()

	# Build market
	var market_card_ids: Array = DataManager.build_market_deck(game_number)
	game_state._shuffle_array(market_card_ids)
	game_state.market.deck = market_card_ids
	# Initialize 6 market slots
	game_state.market.available_cards = ["", "", "", "", "", ""]
	# Create card instances for market
	var market_deck_instances: Array = []
	for card_id in market_card_ids:
		var instance: GameState.CardInstance = game_state.create_card_instance(card_id)
		instance.zone = "market"
		market_deck_instances.append(instance.instance_id)
	game_state.market.deck = market_deck_instances
	# Fill initial market slots
	game_state.refill_market()

	# Draw initial hands (6 cards each)
	for hero_id in hero_ids:
		for i in range(6):
			game_state.draw_card_for_player(hero_id)

	# Start the game
	game_state.turn_number = 0
	EventBus.emit_event(EventBus.GAME_STARTED, {"game_number": game_number})

	# Transition to first turn
	start_turn()


## Start a new turn (advances player, enters DARK_ARTS phase).
func start_turn() -> void:
	if game_state.current_player_id == "" or not game_state.players.has(game_state.current_player_id):
		return

	game_state.turn_number += 1
	game_state.reset_turn_counters()

	EventBus.emit_event(EventBus.TURN_STARTED, {
		"player_id": game_state.current_player_id,
		"turn_number": game_state.turn_number
	})

	# Check for stunned player - revive them
	var player: GameState.PlayerState = game_state.get_current_player()
	if player != null and player.is_stunned:
		revive_hero(game_state.current_player_id)

	# Enter DARK_ARTS phase
	phase_machine.transition_to(PhaseStateMachine.DARK_ARTS)
	execute_dark_arts_phase()


## Execute the Dark Arts phase: reveal and resolve dark arts events.
func execute_dark_arts_phase() -> void:
	if game_state.current_location == null:
		phase_machine.transition_to(PhaseStateMachine.VILLAIN_PHASE)
		execute_villain_phase()
		return

	var reveal_count: int = game_state.current_location.dark_arts_to_reveal
	for i in range(reveal_count):
		var event_id: String = game_state.draw_dark_arts_event()
		if event_id == "":
			break
		EventBus.emit_event(EventBus.DARK_ART_REVEALED, {"dark_art_id": event_id})
		# Resolve dark arts effects
		var dark_art_data: Dictionary = DataManager.get_dark_art(event_id)
		var effects: Array = dark_art_data.get("effects", [])
		var context: Dictionary = {
			"source_player_id": game_state.current_player_id,
			"source": "dark_arts"
		}
		effect_resolver.resolve_effects(effects, context, game_state)
		EventBus.emit_event(EventBus.DARK_ART_RESOLVED, {"dark_art_id": event_id})

	# Transition to villain phase
	phase_machine.transition_to(PhaseStateMachine.VILLAIN_PHASE)
	execute_villain_phase()


## Execute the Villain phase: trigger active villain effects.
func execute_villain_phase() -> void:
	for villain in game_state.active_villains:
		if not villain.is_active:
			continue
		var villain_data: Dictionary = DataManager.get_villain(villain.villain_id)
		# Check if villain plays before dark arts (already resolved) or after
		var ongoing: Dictionary = villain_data.get("ongoing_effect", {})
		if not ongoing.is_empty():
			var context: Dictionary = {
				"source_player_id": game_state.current_player_id,
				"source": "villain",
				"villain_id": villain.villain_id
			}
			effect_resolver.resolve(ongoing, context, game_state)
			EventBus.emit_event(EventBus.VILLAIN_EFFECT_TRIGGERED, {
				"villain_id": villain.villain_id,
				"effect_type": ongoing.get("type", "")
			})

	# Transition to hero action phase
	phase_machine.transition_to(PhaseStateMachine.HERO_ACTION)


## Execute the Hero Action phase: waits for player input.
func execute_hero_action_phase() -> void:
	# This phase is driven by player input via play_card, buy_card, etc.
	pass


## Execute the Cleanup phase: end of turn cleanup.
func execute_cleanup_phase() -> void:
	var player: GameState.PlayerState = game_state.get_current_player()
	if player == null:
		return

	# Discard entire hand
	while not player.hand.is_empty():
		var card_instance_id: String = player.hand.pop_back()
		player.discard.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "discard"
		EventBus.emit_event(EventBus.CARD_DISCARDED, {
			"player_id": game_state.current_player_id,
			"card_instance_id": card_instance_id
		})

	# Discard play area
	while not player.play_area.is_empty():
		var card_instance_id: String = player.play_area.pop_back()
		player.discard.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "discard"

	# Reset resources
	player.attack_tokens = 0
	player.money_tokens = 0

	# Draw new hand of 6
	for i in range(6):
		game_state.draw_card_for_player(game_state.current_player_id)

	# Refill market
	game_state.refill_market()
	EventBus.emit_event(EventBus.MARKET_REFILLED, {})

	_resolve_location_control_at_cleanup()
	_refill_defeated_villain_slots()
	_revive_stunned_heroes()

	# Check win/loss conditions
	if check_win_condition() or check_loss_condition():
		phase_machine.transition_to(PhaseStateMachine.GAME_OVER)
		return

	# Advance to next player
	game_state.advance_to_next_player()

	EventBus.emit_event(EventBus.TURN_ENDED, {
		"player_id": game_state.current_player_id,
		"turn_number": game_state.turn_number
	})

	# Transition back to DARK_ARTS for next turn
	phase_machine.transition_to(PhaseStateMachine.DARK_ARTS)
	start_turn()


## End the current turn (player action).
func end_turn() -> void:
	phase_machine.transition_to(PhaseStateMachine.CLEANUP)
	execute_cleanup_phase()


## Check if the game has been won.
func check_win_condition() -> bool:
	# Win: all villains defeated and villain deck empty
	if game_state.all_villains_defeated():
		return true
	return false


## Check if the game has been lost.
func check_loss_condition() -> bool:
	# Loss: all locations controlled. Stunned heroes recover at end of turn.
	if _all_locations_controlled():
		return true
	return false


# --- Hero Action Phase Methods ---

## Play a card from hand.
func play_card(player_id: String, card_instance_id: String) -> bool:
	if phase_machine.get_current_phase() != PhaseStateMachine.HERO_ACTION:
		return false
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null:
		return false
	if not player.hand.has(card_instance_id):
		return false

	# Move card from hand to play area
	var action: ActionQueue.PlayCardAction = ActionQueue.PlayCardAction.new(player_id, card_instance_id)
	action_queue.execute_immediate(action)

	# Resolve card effects
	var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
	if ci != null:
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		var effects: Array = card_data.get("effects", [])
		var context: Dictionary = {
			"source_player_id": player_id,
			"source_card_instance_id": card_instance_id,
			"source": "card_play"
		}
		effect_resolver.resolve_effects(effects, context, game_state)

	return true


## Buy a card from the market.
func buy_card(player_id: String, market_index: int) -> bool:
	if phase_machine.get_current_phase() != PhaseStateMachine.HERO_ACTION:
		return false
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null:
		return false
	if market_index < 0 or market_index >= game_state.market.available_cards.size():
		return false
	var card_instance_id = game_state.market.available_cards[market_index]
	if card_instance_id == "" or card_instance_id == null:
		return false

	# Get card cost
	var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
	if ci == null:
		return false
	var card_data: Dictionary = DataManager.get_card(ci.card_id)
	var cost: int = card_data.get("cost", 0)
	if player.money_tokens < cost:
		return false

	var to_top_of_deck := _should_acquire_to_top_of_deck(player, card_data.get("type", ""))
	var action: ActionQueue.BuyCardAction = ActionQueue.BuyCardAction.new(player_id, card_instance_id, cost, to_top_of_deck)
	action_queue.execute_immediate(action)
	return true


## Attack a villain with attack tokens (all unassigned tokens).
func attack_villain(player_id: String, villain_index: int) -> bool:
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null:
		return false
	return attack_villain_with_amount(player_id, villain_index, player.attack_tokens)


## Spend up to [param amount] attack tokens on one villain.
func attack_villain_with_amount(player_id: String, villain_index: int, amount: int) -> bool:
	if phase_machine.get_current_phase() != PhaseStateMachine.HERO_ACTION:
		return false
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null or player.attack_tokens <= 0:
		return false
	if amount <= 0:
		return false
	if villain_index < 0 or villain_index >= game_state.active_villains.size():
		return false
	var villain: GameState.VillainState = game_state.active_villains[villain_index]
	if not villain.is_active:
		return false

	var damage: int = mini(amount, player.attack_tokens)
	player.attack_tokens -= damage

	var action: ActionQueue.DamageVillainAction = ActionQueue.DamageVillainAction.new(villain_index, damage, player_id)
	action_queue.execute_immediate(action)

	if villain.current_hp <= 0:
		_defeat_villain(villain_index)

	return true


## Use a proficiency ability.
func use_proficiency(player_id: String, _proficiency_id: String) -> bool:
	if phase_machine.get_current_phase() != PhaseStateMachine.HERO_ACTION:
		return false
	# Proficiency resolution would go here
	return true


# --- Stun Handling ---

## Stun a hero: set stunned, discard half hand, add control.
func stun_hero(player_id: String) -> void:
	var action: ActionQueue.StunHeroAction = ActionQueue.StunHeroAction.new(player_id)
	action_queue.execute_immediate(action)


## Revive a stunned hero at the start of their turn.
func revive_hero(player_id: String) -> void:
	var player: GameState.PlayerState = game_state.get_player(player_id)
	if player == null or not player.is_stunned:
		return
	player.is_stunned = false
	player.health = player.max_health
	EventBus.emit_event(EventBus.HERO_REVIVED, {"player_id": player_id})


# --- Villain Defeat ---

func _defeat_villain(villain_index: int) -> void:
	var villain: GameState.VillainState = game_state.active_villains[villain_index]
	var villain_data: Dictionary = DataManager.get_villain(villain.villain_id)

	# Mark as defeated
	var action: ActionQueue.DefeatVillainAction = ActionQueue.DefeatVillainAction.new(villain_index)
	action_queue.execute_immediate(action)

	# Resolve death effect
	var death_effect: Dictionary = villain_data.get("death_effect", {})
	if not death_effect.is_empty():
		var context: Dictionary = {
			"source_player_id": game_state.current_player_id,
			"source": "villain_death",
			"villain_id": villain.villain_id
		}
		effect_resolver.resolve(death_effect, context, game_state)


func _resolve_location_control_at_cleanup() -> void:
	if not game_state.is_location_lost():
		return

	var captured_location_id: String = game_state.current_location.location_id
	game_state.location_discard.append(captured_location_id)
	var next_location_id: String = _reveal_next_location()
	EventBus.emit_event(EventBus.LOCATION_LOST, {
		"location_id": captured_location_id,
		"next_location_id": next_location_id
	})


func _reveal_next_location() -> String:
	if game_state.location_deck.is_empty():
		game_state.current_location = null
		return ""

	var loc_id: String = game_state.location_deck.pop_front()
	var loc_data: Dictionary = DataManager.get_location(loc_id)
	game_state.current_location = GameState.LocationState.new()
	game_state.current_location.location_id = loc_id
	game_state.current_location.max_control = loc_data.get("max_control", 5)
	game_state.current_location.dark_arts_to_reveal = loc_data.get("dark_arts_reveal_count", 1)
	game_state.current_location.current_control = 0
	return loc_id


func _revive_stunned_heroes() -> void:
	for player_id in game_state.get_all_player_ids():
		revive_hero(player_id)


func _refill_defeated_villain_slots() -> void:
	for i in range(game_state.active_villains.size()):
		var villain: GameState.VillainState = game_state.active_villains[i]
		if villain.is_active:
			continue
		if villain.villain_id != "" and not game_state.villain_discard.has(villain.villain_id):
			game_state.villain_discard.append(villain.villain_id)
		if game_state.villain_deck.is_empty():
			continue
		var new_villain_id: String = game_state.villain_deck.pop_front()
		game_state.active_villains[i] = _create_villain_state(new_villain_id)
		EventBus.emit_event(EventBus.VILLAIN_REVEALED, {
			"villain_id": new_villain_id,
			"villain_index": i
		})


func _create_villain_state(villain_id: String) -> GameState.VillainState:
	var villain_data: Dictionary = DataManager.get_villain(villain_id)
	var villain: GameState.VillainState = GameState.VillainState.new()
	villain.villain_id = villain_id
	villain.max_hp = villain_data.get("hp", 5)
	villain.current_hp = villain.max_hp
	villain.is_active = true
	return villain


func _should_acquire_to_top_of_deck(player: GameState.PlayerState, purchased_card_type: String) -> bool:
	for card_instance_id in player.play_area:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			continue
		var card_data: Dictionary = DataManager.get_card(ci.card_id)
		var passive: Dictionary = card_data.get("passive_effect", {})
		match passive.get("type", ""):
			"purchased_spells_to_deck":
				if purchased_card_type == "spell":
					return true
			"purchased_items_to_deck":
				if purchased_card_type == "item":
					return true
			"purchased_allies_to_deck":
				if purchased_card_type == "ally":
					return true
	return false


func _all_locations_controlled() -> bool:
	return game_state.current_location == null and game_state.location_deck.is_empty() and not game_state.location_discard.is_empty()
