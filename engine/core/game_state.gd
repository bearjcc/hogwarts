## Complete serializable game state for the Hogwarts Battle game.
## This is the single source of truth for all game data.
## Fully serializable to/from Dictionary for save/load support.
class_name GameState
extends RefCounted

# --- Inner classes for sub-states ---

## Represents a single unique card instance in the game.
class CardInstance:
	extends RefCounted
	var instance_id: String = ""
	var card_id: String = ""
	var owner_player: String = ""  # Player ID or empty
	var zone: String = "deck"  # deck/hand/discard/play_area/market/villain_deck/dark_arts_deck/location_deck

	func to_dict() -> Dictionary:
		return {
			"instance_id": instance_id,
			"card_id": card_id,
			"owner_player": owner_player,
			"zone": zone
		}

	static func from_dict(d: Dictionary) -> CardInstance:
		var ci := CardInstance.new()
		ci.instance_id = d.get("instance_id", "")
		ci.card_id = d.get("card_id", "")
		ci.owner_player = d.get("owner_player", "")
		ci.zone = d.get("zone", "deck")
		return ci


## Represents a player's state in the game.
class PlayerState:
	extends RefCounted
	var name: String = ""
	var character_id: String = ""
	var proficiency_id: String = ""
	var health: int = 10
	var max_health: int = 10
	var attack_tokens: int = 0
	var money_tokens: int = 0
	var deck: Array = []  # Array of card instance IDs
	var hand: Array = []
	var discard: Array = []
	var play_area: Array = []
	var is_stunned: bool = false
	var spells_played_this_turn: int = 0
	var items_played_this_turn: int = 0
	var allies_played_this_turn: int = 0
	var villains_killed_this_turn: int = 0
	var has_healed_this_turn: bool = false
	var ability_used_this_turn: bool = false

	func to_dict() -> Dictionary:
		return {
			"name": name,
			"character_id": character_id,
			"proficiency_id": proficiency_id,
			"health": health,
			"max_health": max_health,
			"attack_tokens": attack_tokens,
			"money_tokens": money_tokens,
			"deck": deck,
			"hand": hand,
			"discard": discard,
			"play_area": play_area,
			"is_stunned": is_stunned,
			"spells_played_this_turn": spells_played_this_turn,
			"items_played_this_turn": items_played_this_turn,
			"allies_played_this_turn": allies_played_this_turn,
			"villains_killed_this_turn": villains_killed_this_turn,
			"has_healed_this_turn": has_healed_this_turn,
			"ability_used_this_turn": ability_used_this_turn
		}

	static func from_dict(d: Dictionary) -> PlayerState:
		var ps := PlayerState.new()
		ps.name = d.get("name", "")
		ps.character_id = d.get("character_id", "")
		ps.proficiency_id = d.get("proficiency_id", "")
		ps.health = d.get("health", 10)
		ps.max_health = d.get("max_health", 10)
		ps.attack_tokens = d.get("attack_tokens", 0)
		ps.money_tokens = d.get("money_tokens", 0)
		ps.deck = d.get("deck", [])
		ps.hand = d.get("hand", [])
		ps.discard = d.get("discard", [])
		ps.play_area = d.get("play_area", [])
		ps.is_stunned = d.get("is_stunned", false)
		ps.spells_played_this_turn = d.get("spells_played_this_turn", 0)
		ps.items_played_this_turn = d.get("items_played_this_turn", 0)
		ps.allies_played_this_turn = d.get("allies_played_this_turn", 0)
		ps.villains_killed_this_turn = d.get("villains_killed_this_turn", 0)
		ps.has_healed_this_turn = d.get("has_healed_this_turn", false)
		ps.ability_used_this_turn = d.get("ability_used_this_turn", false)
		return ps


## Represents an active villain in play.
class VillainState:
	extends RefCounted
	var villain_id: String = ""
	var current_hp: int = 0
	var max_hp: int = 0
	var is_active: bool = false
	var is_blocked: bool = false
	var control_tokens: int = 0

	func to_dict() -> Dictionary:
		return {
			"villain_id": villain_id,
			"current_hp": current_hp,
			"max_hp": max_hp,
			"is_active": is_active,
			"is_blocked": is_blocked,
			"control_tokens": control_tokens
		}

	static func from_dict(d: Dictionary) -> VillainState:
		var vs := VillainState.new()
		vs.villain_id = d.get("villain_id", "")
		vs.current_hp = d.get("current_hp", 0)
		vs.max_hp = d.get("max_hp", 0)
		vs.is_active = d.get("is_active", false)
		vs.is_blocked = d.get("is_blocked", false)
		vs.control_tokens = d.get("control_tokens", 0)
		return vs


## Represents the current location in play.
class LocationState:
	extends RefCounted
	var location_id: String = ""
	var current_control: int = 0
	var max_control: int = 5
	var dark_arts_to_reveal: int = 1

	func to_dict() -> Dictionary:
		return {
			"location_id": location_id,
			"current_control": current_control,
			"max_control": max_control,
			"dark_arts_to_reveal": dark_arts_to_reveal
		}

	static func from_dict(d: Dictionary) -> LocationState:
		var ls := LocationState.new()
		ls.location_id = d.get("location_id", "")
		ls.current_control = d.get("current_control", 0)
		ls.max_control = d.get("max_control", 5)
		ls.dark_arts_to_reveal = d.get("dark_arts_to_reveal", 1)
		return ls


## Represents the market state.
class MarketState:
	extends RefCounted
	var available_cards: Array = []  # Array of card instance IDs (6 slots, null for empty)
	var deck: Array = []  # Market draw pile

	func to_dict() -> Dictionary:
		return {
			"available_cards": available_cards,
			"deck": deck
		}

	static func from_dict(d: Dictionary) -> MarketState:
		var ms := MarketState.new()
		ms.available_cards = d.get("available_cards", [])
		ms.deck = d.get("deck", [])
		return ms


# --- Main GameState properties ---

## All players indexed by player ID string.
var players: Dictionary = {}  # Dictionary[String, PlayerState]

## Currently active villains in play.
var active_villains: Array = []  # Array[VillainState]

## Villain draw deck (card IDs).
var villain_deck: Array = []
var villain_discard: Array = []

## Current location.
var current_location: LocationState = null

## Location draw deck (card IDs).
var location_deck: Array = []
var location_discard: Array = []

## Dark Arts draw deck (card IDs).
var dark_arts_deck: Array = []
var dark_arts_discard: Array = []
var dark_arts_played_this_turn: Array = []

## Market state.
var market: MarketState = null

## Current player ID.
var current_player_id: String = ""

## Turn order (array of player IDs).
var turn_order: Array = []

## Current phase name (matches PhaseStateMachine phases).
var current_phase: String = "SETUP"

## Turn number (increments each full round).
var turn_number: int = 0

## RNG seed for deterministic play.
var rng_seed: int = 0

## Internal RNG instance.
var _rng: RandomNumberGenerator = null

## Action history for undo/replay.
var action_history: Array = []

## All card instances by instance ID.
var card_instances: Dictionary = {}  # Dictionary[String, CardInstance]

## Game number (1-15 in campaign).
var game_number: int = 1

## Game over flags.
var is_game_over: bool = false
var is_victory: bool = false

## Counter for generating unique instance IDs.
var _next_instance_counter: int = 0


# --- Initialization ---

func _init() -> void:
	market = MarketState.new()
	_rng = RandomNumberGenerator.new()


## Initialize RNG with a seed for deterministic play.
func initialize_rng(seed_value: int) -> void:
	rng_seed = seed_value
	_rng.seed = seed_value


# --- Card Instance Management ---

## Create a new card instance with a unique ID.
func create_card_instance(card_id: String) -> CardInstance:
	var instance := CardInstance.new()
	instance.instance_id = "card_%s_%d_%d" % [card_id, _next_instance_counter, _rng.randi() % 10000]
	instance.card_id = card_id
	_next_instance_counter += 1
	card_instances[instance.instance_id] = instance
	return instance


## Get a card instance by its unique ID.
func get_card_instance(instance_id: String) -> CardInstance:
	if card_instances.has(instance_id):
		return card_instances[instance_id]
	return null


## Remove a card instance from tracking.
func remove_card_instance(instance_id: String) -> void:
	card_instances.erase(instance_id)


# --- Player Access ---

## Get the current player state.
func get_current_player() -> PlayerState:
	if current_player_id == "" or not players.has(current_player_id):
		return null
	return players[current_player_id]


## Get a player by ID.
func get_player(player_id: String) -> PlayerState:
	if players.has(player_id):
		return players[player_id]
	return null


## Get all player IDs.
func get_all_player_ids() -> Array:
	return players.keys()


## Advance to the next player in turn order.
func advance_to_next_player() -> void:
	if turn_order.is_empty():
		return
	var current_index: int = turn_order.find(current_player_id)
	current_index = (current_index + 1) % turn_order.size()
	current_player_id = turn_order[current_index]


# --- Villain Access ---

## Get the first active villain.
func get_active_villain() -> VillainState:
	for villain in active_villains:
		if villain.is_active:
			return villain
	return null


## Get all active villains.
func get_all_active_villains() -> Array:
	var result: Array = []
	for villain in active_villains:
		if villain.is_active:
			result.append(villain)
	return result


## Check if all villains have been defeated (no active villains and villain deck empty).
func all_villains_defeated() -> bool:
	if not active_villains.all(func(v): return not v.is_active):
		return false
	return villain_deck.is_empty()


## Check if any player is dead (health <= 0).
func any_player_dead() -> bool:
	for player_id in players:
		if players[player_id].health <= 0:
			return true
	return false


# --- Location Access ---

## Check if the current location is at max control (location lost).
func is_location_lost() -> bool:
	if current_location == null:
		return false
	return current_location.current_control >= current_location.max_control


## Add control to the current location, ignoring overflow beyond available spaces.
func add_location_control(amount: int) -> int:
	if current_location == null or amount <= 0:
		return 0
	var old_control: int = current_location.current_control
	current_location.current_control = mini(current_location.max_control, current_location.current_control + amount)
	return current_location.current_control - old_control


## Remove control from the current location without going below zero.
func remove_location_control(amount: int) -> int:
	if current_location == null or amount <= 0:
		return 0
	var old_control: int = current_location.current_control
	current_location.current_control = maxi(0, current_location.current_control - amount)
	return old_control - current_location.current_control


## Apply the full stun sequence once per turn.
func stun_player(player_id: String) -> bool:
	var player: PlayerState = get_player(player_id)
	if player == null or player.is_stunned:
		return false
	player.is_stunned = true
	player.health = 0
	player.attack_tokens = 0
	player.money_tokens = 0
	var discard_count: int = player.hand.size() / 2
	for i in range(discard_count):
		if player.hand.is_empty():
			break
		var card_instance_id: String = player.hand.pop_back()
		player.discard.append(card_instance_id)
		var ci: CardInstance = get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "discard"
	add_location_control(1)
	return true


# --- Deck Operations ---

## Draw a card from the player's deck into their hand.
## Handles reshuffling discard into deck when deck is empty.
func draw_card_for_player(player_id: String) -> String:
	var player: PlayerState = get_player(player_id)
	if player == null:
		return ""
	# If deck is empty, shuffle discard into deck
	if player.deck.is_empty():
		if player.discard.is_empty():
			return ""  # No cards to draw
		player.deck = player.discard.duplicate()
		player.discard.clear()
		_shuffle_array(player.deck)
	if player.deck.is_empty():
		return ""
	var card_instance_id: String = player.deck.pop_front()
	player.hand.append(card_instance_id)
	# Update card instance zone
	var ci: CardInstance = get_card_instance(card_instance_id)
	if ci != null:
		ci.zone = "hand"
		ci.owner_player = player_id
	return card_instance_id


## Shuffle the player's deck using the game's RNG.
func shuffle_player_deck(player_id: String) -> void:
	var player: PlayerState = get_player(player_id)
	if player != null:
		_shuffle_array(player.deck)


## Draw a dark arts event from the deck.
func draw_dark_arts_event() -> String:
	if dark_arts_deck.is_empty():
		if dark_arts_discard.is_empty():
			return ""
		dark_arts_deck = dark_arts_discard.duplicate()
		dark_arts_discard.clear()
		_shuffle_array(dark_arts_deck)
	if dark_arts_deck.is_empty():
		return ""
	var event_id: String = dark_arts_deck.pop_front()
	dark_arts_discard.append(event_id)
	dark_arts_played_this_turn.append(event_id)
	return event_id


## Draw a villain from the villain deck.
func draw_villain() -> String:
	if villain_deck.is_empty():
		return ""
	return villain_deck.pop_front()


## Refill the market from the market deck.
func refill_market() -> void:
	if market == null:
		return
	for i in range(market.available_cards.size()):
		if market.available_cards[i] == "" or market.available_cards[i] == null:
			if not market.deck.is_empty():
				market.available_cards[i] = market.deck.pop_front()


# --- Turn Management ---

## Reset per-turn counters for all players.
func reset_turn_counters() -> void:
	for player_id in players:
		var player: PlayerState = players[player_id]
		player.attack_tokens = 0
		player.money_tokens = 0
		player.spells_played_this_turn = 0
		player.items_played_this_turn = 0
		player.allies_played_this_turn = 0
		player.villains_killed_this_turn = 0
		player.has_healed_this_turn = false
		player.ability_used_this_turn = false
	dark_arts_played_this_turn.clear()


# --- Serialization ---

## Serialize the entire game state to a Dictionary.
func to_dict() -> Dictionary:
	var players_dict: Dictionary = {}
	for player_id in players:
		players_dict[player_id] = players[player_id].to_dict()

	var villains_array: Array = []
	for villain in active_villains:
		villains_array.append(villain.to_dict())

	var card_instances_dict: Dictionary = {}
	for instance_id in card_instances:
		card_instances_dict[instance_id] = card_instances[instance_id].to_dict()

	var location_dict: Dictionary = {}
	if current_location != null:
		location_dict = current_location.to_dict()

	var market_dict: Dictionary = {}
	if market != null:
		market_dict = market.to_dict()

	return {
		"players": players_dict,
		"active_villains": villains_array,
		"villain_deck": villain_deck,
		"villain_discard": villain_discard,
		"current_location": location_dict,
		"location_deck": location_deck,
		"location_discard": location_discard,
		"dark_arts_deck": dark_arts_deck,
		"dark_arts_discard": dark_arts_discard,
		"dark_arts_played_this_turn": dark_arts_played_this_turn,
		"market": market_dict,
		"current_player_id": current_player_id,
		"turn_order": turn_order,
		"current_phase": current_phase,
		"turn_number": turn_number,
		"rng_seed": rng_seed,
		"action_history": action_history,
		"card_instances": card_instances_dict,
		"game_number": game_number,
		"is_game_over": is_game_over,
		"is_victory": is_victory,
		"_next_instance_counter": _next_instance_counter
	}


## Deserialize a Dictionary into this GameState.
static func from_dict(d: Dictionary) -> GameState:
	var gs := GameState.new()

	# Restore players
	var players_dict: Dictionary = d.get("players", {})
	for player_id in players_dict:
		gs.players[player_id] = PlayerState.from_dict(players_dict[player_id])

	# Restore villains
	gs.active_villains.clear()
	for v_dict in d.get("active_villains", []):
		gs.active_villains.append(VillainState.from_dict(v_dict))

	gs.villain_deck = d.get("villain_deck", [])
	gs.villain_discard = d.get("villain_discard", [])

	# Restore location
	var loc_dict: Dictionary = d.get("current_location", {})
	if not loc_dict.is_empty():
		gs.current_location = LocationState.from_dict(loc_dict)
	else:
		gs.current_location = null

	gs.location_deck = d.get("location_deck", [])
	gs.location_discard = d.get("location_discard", [])

	gs.dark_arts_deck = d.get("dark_arts_deck", [])
	gs.dark_arts_discard = d.get("dark_arts_discard", [])
	gs.dark_arts_played_this_turn = d.get("dark_arts_played_this_turn", [])

	# Restore market
	var market_dict: Dictionary = d.get("market", {})
	if not market_dict.is_empty():
		gs.market = MarketState.from_dict(market_dict)
	else:
		gs.market = MarketState.new()

	gs.current_player_id = d.get("current_player_id", "")
	gs.turn_order = d.get("turn_order", [])
	gs.current_phase = d.get("current_phase", "SETUP")
	gs.turn_number = d.get("turn_number", 0)
	gs.rng_seed = d.get("rng_seed", 0)
	gs.action_history = d.get("action_history", [])

	# Restore card instances
	var ci_dict: Dictionary = d.get("card_instances", {})
	for instance_id in ci_dict:
		gs.card_instances[instance_id] = CardInstance.from_dict(ci_dict[instance_id])

	gs.game_number = d.get("game_number", 1)
	gs.is_game_over = d.get("is_game_over", false)
	gs.is_victory = d.get("is_victory", false)
	gs._next_instance_counter = d.get("_next_instance_counter", 0)

	# Re-initialize RNG with saved seed
	gs.initialize_rng(gs.rng_seed)

	return gs


## Create a deep copy of this game state for undo support.
func deep_copy() -> GameState:
	return GameState.from_dict(to_dict())


# --- Private Helpers ---

## Shuffle an array in place using the game's RNG.
func _shuffle_array(arr: Array) -> void:
	for i in range(arr.size() - 1, 0, -1):
		var j: int = _rng.randi_range(0, i)
		var temp = arr[i]
		arr[i] = arr[j]
		arr[j] = temp
