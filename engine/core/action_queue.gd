## Command pattern implementation for all game actions.
## Each action modifies GameState directly and is logged to action_history.
## Supports undo by popping from history and calling undo().
class_name ActionQueue
extends RefCounted

# --- Base Action class ---

## Base class for all game actions. Subclass for each action type.
class Action:
	extends RefCounted

	## Execute the action, modifying game_state.
	func execute(game_state: GameState) -> void:
		pass

	## Undo the action, reverting game_state.
	func undo(game_state: GameState) -> void:
		pass

	## Serialize the action to a Dictionary for logging.
	func to_dict() -> Dictionary:
		return {"type": "unknown"}

	## Get a human-readable description.
	func get_description() -> String:
		return "Unknown action"


# --- Concrete Action Classes ---

class DrawCardAction:
	extends Action
	var player_id: String
	var count: int

	func _init(p_player_id: String, p_count: int = 1) -> void:
		player_id = p_player_id
		count = p_count

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		for i in range(count):
			var card_instance_id: String = game_state.draw_card_for_player(player_id)
			if card_instance_id != "":
				EventBus.emit_event(EventBus.CARD_DRAWN, {
					"player_id": player_id,
					"card_instance_id": card_instance_id
				})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		for i in range(count):
			if not player.hand.is_empty():
				var card_instance_id: String = player.hand.pop_back()
				player.deck.push_front(card_instance_id)
				var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
				if ci != null:
					ci.zone = "deck"

	func to_dict() -> Dictionary:
		return {"type": "draw_card", "player_id": player_id, "count": count}

	func get_description() -> String:
		return "Player %s draws %d card(s)" % [player_id, count]


class PlayCardAction:
	extends Action
	var player_id: String
	var card_instance_id: String

	func _init(p_player_id: String, p_card_instance_id: String) -> void:
		player_id = p_player_id
		card_instance_id = p_card_instance_id

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		var idx: int = player.hand.find(card_instance_id)
		if idx == -1:
			return
		player.hand.remove_at(idx)
		player.play_area.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "play_area"
		# Track card type played this turn
		var card_data: Dictionary = DataManager.get_card(ci.card_id if ci else "")
		var card_type: String = card_data.get("type", "")
		match card_type:
			"spell":
				player.spells_played_this_turn += 1
			"item":
				player.items_played_this_turn += 1
			"ally":
				player.allies_played_this_turn += 1
		EventBus.emit_event(EventBus.CARD_PLAYED, {
			"player_id": player_id,
			"card_instance_id": card_instance_id,
			"card_id": ci.card_id if ci else ""
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		var idx: int = player.play_area.find(card_instance_id)
		if idx == -1:
			return
		player.play_area.remove_at(idx)
		player.hand.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "hand"

	func to_dict() -> Dictionary:
		return {"type": "play_card", "player_id": player_id, "card_instance_id": card_instance_id}

	func get_description() -> String:
		return "Player %s plays card %s" % [player_id, card_instance_id]


class BuyCardAction:
	extends Action
	var player_id: String
	var card_instance_id: String
	var cost: int
	var to_top_of_deck: bool

	func _init(p_player_id: String, p_card_instance_id: String, p_cost: int, p_to_top_of_deck: bool = false) -> void:
		player_id = p_player_id
		card_instance_id = p_card_instance_id
		cost = p_cost
		to_top_of_deck = p_to_top_of_deck

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		if player.money_tokens < cost:
			return
		player.money_tokens -= cost
		# Remove from market
		if game_state.market != null:
			var idx: int = game_state.market.available_cards.find(card_instance_id)
			if idx != -1:
				game_state.market.available_cards[idx] = ""
		if to_top_of_deck:
			player.deck.push_front(card_instance_id)
		else:
			player.discard.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "deck" if to_top_of_deck else "discard"
			ci.owner_player = player_id
		EventBus.emit_event(EventBus.CARD_ACQUIRED, {
			"player_id": player_id,
			"card_instance_id": card_instance_id,
			"cost": cost,
			"zone": "deck" if to_top_of_deck else "discard"
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.money_tokens += cost
		player.deck.erase(card_instance_id)
		player.discard.erase(card_instance_id)
		if game_state.market != null:
			for i in range(game_state.market.available_cards.size()):
				if game_state.market.available_cards[i] == "":
					game_state.market.available_cards[i] = card_instance_id
					break
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "market"
			ci.owner_player = ""

	func to_dict() -> Dictionary:
		return {"type": "buy_card", "player_id": player_id, "card_instance_id": card_instance_id, "cost": cost, "to_top_of_deck": to_top_of_deck}

	func get_description() -> String:
		return "Player %s buys card %s for %d" % [player_id, card_instance_id, cost]


class DamageVillainAction:
	extends Action
	var villain_index: int
	var amount: int
	var player_id: String

	func _init(p_villain_index: int, p_amount: int, p_player_id: String) -> void:
		villain_index = p_villain_index
		amount = p_amount
		player_id = p_player_id

	func execute(game_state: GameState) -> void:
		if villain_index < 0 or villain_index >= game_state.active_villains.size():
			return
		var villain: GameState.VillainState = game_state.active_villains[villain_index]
		villain.current_hp = maxi(0, villain.current_hp - amount)
		EventBus.emit_event(EventBus.VILLAIN_DAMAGED, {
			"villain_id": villain.villain_id,
			"amount": amount,
			"player_id": player_id
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		if villain_index < 0 or villain_index >= game_state.active_villains.size():
			return
		var villain: GameState.VillainState = game_state.active_villains[villain_index]
		villain.current_hp = mini(villain.max_hp, villain.current_hp + amount)

	func to_dict() -> Dictionary:
		return {"type": "damage_villain", "villain_index": villain_index, "amount": amount, "player_id": player_id}

	func get_description() -> String:
		return "Player %s damages villain %d for %d" % [player_id, villain_index, amount]


class DamageHeroAction:
	extends Action
	var player_id: String
	var amount: int

	func _init(p_player_id: String, p_amount: int) -> void:
		player_id = p_player_id
		amount = p_amount

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.health = maxi(0, player.health - amount)
		EventBus.emit_event(EventBus.HERO_DAMAGED, {
			"player_id": player_id,
			"amount": amount
		})
		# Check for stun
		if player.health <= 0:
			if game_state.stun_player(player_id):
				EventBus.emit_event(EventBus.HERO_STUNNED, {"player_id": player_id})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.health = mini(player.max_health, player.health + amount)
		if player.health > 0:
			player.is_stunned = false

	func to_dict() -> Dictionary:
		return {"type": "damage_hero", "player_id": player_id, "amount": amount}

	func get_description() -> String:
		return "Player %s takes %d damage" % [player_id, amount]


class HealHeroAction:
	extends Action
	var player_id: String
	var amount: int
	var source_player_id: String

	func _init(p_player_id: String, p_amount: int, p_source_player_id: String = "") -> void:
		player_id = p_player_id
		amount = p_amount
		source_player_id = p_source_player_id

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		var old_health: int = player.health
		player.health = mini(player.max_health, player.health + amount)
		var actual_heal: int = player.health - old_health
		if actual_heal > 0:
			EventBus.emit_event(EventBus.HERO_HEALED, {
				"player_id": player_id,
				"amount": actual_heal,
				"source_player_id": source_player_id
			})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.health = maxi(0, player.health - amount)

	func to_dict() -> Dictionary:
		return {"type": "heal_hero", "player_id": player_id, "amount": amount, "source_player_id": source_player_id}

	func get_description() -> String:
		return "Player %s heals %d" % [player_id, amount]


class GainAttackAction:
	extends Action
	var player_id: String
	var amount: int

	func _init(p_player_id: String, p_amount: int) -> void:
		player_id = p_player_id
		amount = p_amount

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.attack_tokens += amount
		EventBus.emit_event(EventBus.ATTACK_GAINED, {
			"player_id": player_id,
			"amount": amount
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player != null:
			player.attack_tokens = maxi(0, player.attack_tokens - amount)

	func to_dict() -> Dictionary:
		return {"type": "gain_attack", "player_id": player_id, "amount": amount}

	func get_description() -> String:
		return "Player %s gains %d attack" % [player_id, amount]


class GainMoneyAction:
	extends Action
	var player_id: String
	var amount: int

	func _init(p_player_id: String, p_amount: int) -> void:
		player_id = p_player_id
		amount = p_amount

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		player.money_tokens += amount
		EventBus.emit_event(EventBus.MONEY_GAINED, {
			"player_id": player_id,
			"amount": amount
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player != null:
			player.money_tokens = maxi(0, player.money_tokens - amount)

	func to_dict() -> Dictionary:
		return {"type": "gain_money", "player_id": player_id, "amount": amount}

	func get_description() -> String:
		return "Player %s gains %d money" % [player_id, amount]


class AddControlAction:
	extends Action
	var amount: int
	var applied_amount: int = 0

	func _init(p_amount: int) -> void:
		amount = p_amount

	func execute(game_state: GameState) -> void:
		if game_state.current_location == null:
			return
		applied_amount = game_state.add_location_control(amount)
		if applied_amount <= 0:
			return
		EventBus.emit_event(EventBus.LOCATION_CONTROL_CHANGED, {
			"current_control": game_state.current_location.current_control,
			"max_control": game_state.current_location.max_control,
			"delta": applied_amount
		})
		# Check if location is lost
		if game_state.current_location.current_control >= game_state.current_location.max_control:
			EventBus.emit_event(EventBus.LOCATION_LOST, {
				"location_id": game_state.current_location.location_id
			})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		game_state.remove_location_control(applied_amount)

	func to_dict() -> Dictionary:
		return {"type": "add_control", "amount": amount}

	func get_description() -> String:
		return "Add %d control to location" % amount


class RemoveControlAction:
	extends Action
	var amount: int
	var applied_amount: int = 0

	func _init(p_amount: int) -> void:
		amount = p_amount

	func execute(game_state: GameState) -> void:
		if game_state.current_location == null:
			return
		applied_amount = game_state.remove_location_control(amount)
		if applied_amount > 0:
			EventBus.emit_event(EventBus.LOCATION_CONTROL_CHANGED, {
				"current_control": game_state.current_location.current_control,
				"max_control": game_state.current_location.max_control,
				"delta": -applied_amount
			})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		game_state.add_location_control(applied_amount)

	func to_dict() -> Dictionary:
		return {"type": "remove_control", "amount": amount}

	func get_description() -> String:
		return "Remove %d control from location" % amount


class DiscardCardAction:
	extends Action
	var player_id: String
	var card_instance_id: String

	func _init(p_player_id: String, p_card_instance_id: String) -> void:
		player_id = p_player_id
		card_instance_id = p_card_instance_id

	func execute(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		var idx: int = player.hand.find(card_instance_id)
		if idx == -1:
			return
		player.hand.remove_at(idx)
		player.discard.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "discard"
		EventBus.emit_event(EventBus.CARD_DISCARDED, {
			"player_id": player_id,
			"card_instance_id": card_instance_id
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			return
		var idx: int = player.discard.find(card_instance_id)
		if idx == -1:
			return
		player.discard.remove_at(idx)
		player.hand.append(card_instance_id)
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null:
			ci.zone = "hand"

	func to_dict() -> Dictionary:
		return {"type": "discard_card", "player_id": player_id, "card_instance_id": card_instance_id}

	func get_description() -> String:
		return "Player %s discards %s" % [player_id, card_instance_id]


class ShuffleDeckAction:
	extends Action
	var player_id: String

	func _init(p_player_id: String) -> void:
		player_id = p_player_id

	func execute(game_state: GameState) -> void:
		game_state.shuffle_player_deck(player_id)
		EventBus.emit_event(EventBus.DECK_SHUFFLED, {"player_id": player_id})
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass  # Cannot undo a shuffle

	func to_dict() -> Dictionary:
		return {"type": "shuffle_deck", "player_id": player_id}

	func get_description() -> String:
		return "Player %s shuffles deck" % player_id


class EndTurnAction:
	extends Action

	func execute(game_state: GameState) -> void:
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass  # Cannot undo end turn

	func to_dict() -> Dictionary:
		return {"type": "end_turn"}

	func get_description() -> String:
		return "End turn"


class RevealDarkArtsAction:
	extends Action
	var count: int

	func _init(p_count: int = 1) -> void:
		count = p_count

	func execute(game_state: GameState) -> void:
		for i in range(count):
			var event_id: String = game_state.draw_dark_arts_event()
			if event_id != "":
				EventBus.emit_event(EventBus.DARK_ART_REVEALED, {
					"dark_art_id": event_id
				})
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass  # Cannot undo dark arts reveal

	func to_dict() -> Dictionary:
		return {"type": "reveal_dark_arts", "count": count}

	func get_description() -> String:
		return "Reveal %d dark arts event(s)" % count


class ActivateVillainAction:
	extends Action
	var villain_index: int

	func _init(p_villain_index: int) -> void:
		villain_index = p_villain_index

	func execute(game_state: GameState) -> void:
		if villain_index < 0 or villain_index >= game_state.active_villains.size():
			return
		var villain: GameState.VillainState = game_state.active_villains[villain_index]
		EventBus.emit_event(EventBus.VILLAIN_EFFECT_TRIGGERED, {
			"villain_id": villain.villain_id,
			"villain_index": villain_index
		})
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass

	func to_dict() -> Dictionary:
		return {"type": "activate_villain", "villain_index": villain_index}

	func get_description() -> String:
		return "Activate villain at index %d" % villain_index


class DefeatVillainAction:
	extends Action
	var villain_index: int

	func _init(p_villain_index: int) -> void:
		villain_index = p_villain_index

	func execute(game_state: GameState) -> void:
		if villain_index < 0 or villain_index >= game_state.active_villains.size():
			return
		var villain: GameState.VillainState = game_state.active_villains[villain_index]
		villain.current_hp = 0
		villain.is_active = false
		# Track kill for current player
		var player: GameState.PlayerState = game_state.get_current_player()
		if player != null:
			player.villains_killed_this_turn += 1
		EventBus.emit_event(EventBus.VILLAIN_DEFEATED, {
			"villain_id": villain.villain_id,
			"villain_index": villain_index
		})
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		if villain_index < 0 or villain_index >= game_state.active_villains.size():
			return
		var villain: GameState.VillainState = game_state.active_villains[villain_index]
		villain.is_active = true
		var player: GameState.PlayerState = game_state.get_current_player()
		if player != null:
			player.villains_killed_this_turn = maxi(0, player.villains_killed_this_turn - 1)

	func to_dict() -> Dictionary:
		return {"type": "defeat_villain", "villain_index": villain_index}

	func get_description() -> String:
		return "Defeat villain at index %d" % villain_index


class StunHeroAction:
	extends Action
	var player_id: String

	func _init(p_player_id: String) -> void:
		player_id = p_player_id

	func execute(game_state: GameState) -> void:
		if not game_state.stun_player(player_id):
			return
		EventBus.emit_event(EventBus.HERO_STUNNED, {"player_id": player_id})
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass  # Complex undo not supported for stun

	func to_dict() -> Dictionary:
		return {"type": "stun_hero", "player_id": player_id}

	func get_description() -> String:
		return "Stun hero %s" % player_id


class MoveCardAction:
	extends Action
	var card_instance_id: String
	var from_zone: String
	var to_zone: String
	var player_id: String

	func _init(p_card_instance_id: String, p_from_zone: String, p_to_zone: String, p_player_id: String = "") -> void:
		card_instance_id = p_card_instance_id
		from_zone = p_from_zone
		to_zone = p_to_zone
		player_id = p_player_id

	func execute(game_state: GameState) -> void:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			return
		# Remove from source zone
		_remove_from_zone(ci, from_zone, game_state)
		# Add to target zone
		_add_to_zone(ci, to_zone, game_state)
		ci.zone = to_zone
		if player_id != "":
			ci.owner_player = player_id
		game_state.action_history.append(to_dict())

	func undo(game_state: GameState) -> void:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci == null:
			return
		_remove_from_zone(ci, to_zone, game_state)
		_add_to_zone(ci, from_zone, game_state)
		ci.zone = from_zone

	func _remove_from_zone(ci: GameState.CardInstance, zone: String, game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(ci.owner_player)
		match zone:
			"hand":
				if player != null:
					player.hand.erase(ci.instance_id)
			"deck":
				if player != null:
					player.deck.erase(ci.instance_id)
			"discard":
				if player != null:
					player.discard.erase(ci.instance_id)
			"play_area":
				if player != null:
					player.play_area.erase(ci.instance_id)
			"market":
				if game_state.market != null:
					var idx: int = game_state.market.available_cards.find(ci.instance_id)
					if idx != -1:
						game_state.market.available_cards[idx] = ""

	func _add_to_zone(ci: GameState.CardInstance, zone: String, game_state: GameState) -> void:
		var player: GameState.PlayerState = game_state.get_player(ci.owner_player)
		match zone:
			"hand":
				if player != null:
					player.hand.append(ci.instance_id)
			"deck":
				if player != null:
					player.deck.append(ci.instance_id)
			"discard":
				if player != null:
					player.discard.append(ci.instance_id)
			"play_area":
				if player != null:
					player.play_area.append(ci.instance_id)
			"market":
				if game_state.market != null:
					for i in range(game_state.market.available_cards.size()):
						if game_state.market.available_cards[i] == "":
							game_state.market.available_cards[i] = ci.instance_id
							break

	func to_dict() -> Dictionary:
		return {"type": "move_card", "card_instance_id": card_instance_id, "from_zone": from_zone, "to_zone": to_zone, "player_id": player_id}

	func get_description() -> String:
		return "Move card %s from %s to %s" % [card_instance_id, from_zone, to_zone]


class RefillMarketAction:
	extends Action

	func execute(game_state: GameState) -> void:
		game_state.refill_market()
		EventBus.emit_event(EventBus.MARKET_REFILLED, {})
		game_state.action_history.append(to_dict())

	func undo(_game_state: GameState) -> void:
		pass  # Cannot undo market refill easily

	func to_dict() -> Dictionary:
		return {"type": "refill_market"}

	func get_description() -> String:
		return "Refill market"


# --- Action Queue Processing ---

## The queue of pending actions.
var _queue: Array = []

## History of executed actions for undo support.
var _history: Array = []

## Reference to the game state.
var game_state: GameState = null


func _init(p_game_state: GameState = null) -> void:
	game_state = p_game_state


## Enqueue an action for execution.
func enqueue(action: Action) -> void:
	_queue.append(action)
	EventBus.emit_event(EventBus.ACTION_QUEUED, {"action": action.to_dict()})


## Process all queued actions sequentially.
func process_queue() -> void:
	while not _queue.is_empty():
		var action: Action = _queue.pop_front()
		action.execute(game_state)
		_history.append(action)
		EventBus.emit_event(EventBus.ACTION_RESOLVED, {"action": action.to_dict()})


## Execute a single action immediately (bypass queue).
func execute_immediate(action: Action) -> void:
	action.execute(game_state)
	_history.append(action)
	EventBus.emit_event(EventBus.ACTION_RESOLVED, {"action": action.to_dict()})


## Undo the last action from history.
func undo_last() -> bool:
	if _history.is_empty():
		return false
	var action: Action = _history.pop_back()
	action.undo(game_state)
	return true


## Clear the queue without executing.
func clear_queue() -> void:
	_queue.clear()


## Clear action history.
func clear_history() -> void:
	_history.clear()


## Get the number of pending actions in the queue.
func pending_count() -> int:
	return _queue.size()


## Get the number of actions in history.
func history_count() -> int:
	return _history.size()
