## Centralized event bus for decoupled communication between game systems.
## All inter-system communication flows through this autoload singleton.
## Uses StringName keys for events and passes Variant data dictionaries.
extends Node

# --- Event name constants ---

# Game lifecycle
const GAME_STARTED: StringName = &"game_started"
const GAME_ENDED: StringName = &"game_ended"
const TURN_STARTED: StringName = &"turn_started"
const TURN_ENDED: StringName = &"turn_ended"

# Phase management
const PHASE_ENTERED: StringName = &"phase_entered"
const PHASE_EXITED: StringName = &"phase_exited"

# Card events
const CARD_PLAYED: StringName = &"card_played"
const CARD_DRAWN: StringName = &"card_drawn"
const CARD_DISCARDED: StringName = &"card_discarded"
const CARD_ACQUIRED: StringName = &"card_acquired"
const CARD_BANISHED: StringName = &"card_banished"

# Villain events
const VILLAIN_REVEALED: StringName = &"villain_revealed"
const VILLAIN_DAMAGED: StringName = &"villain_damaged"
const VILLAIN_DEFEATED: StringName = &"villain_defeated"
const VILLAIN_EFFECT_TRIGGERED: StringName = &"villain_effect_triggered"

# Dark Arts events
const DARK_ART_REVEALED: StringName = &"dark_art_revealed"
const DARK_ART_RESOLVED: StringName = &"dark_art_resolved"

# Hero events
const HERO_DAMAGED: StringName = &"hero_damaged"
const HERO_HEALED: StringName = &"hero_healed"
const HERO_STUNNED: StringName = &"hero_stunned"
const HERO_REVIVED: StringName = &"hero_revived"

# Location events
const LOCATION_CONTROL_CHANGED: StringName = &"location_control_changed"
const LOCATION_LOST: StringName = &"location_lost"

# Resource events
const ATTACK_GAINED: StringName = &"attack_gained"
const MONEY_GAINED: StringName = &"money_gained"
const HEALTH_CHANGED: StringName = &"health_changed"

# Market events
const MARKET_REFILLED: StringName = &"market_refilled"
const DECK_SHUFFLED: StringName = &"deck_shuffled"

# Action events
const ACTION_QUEUED: StringName = &"action_queued"
const ACTION_RESOLVED: StringName = &"action_resolved"

# Save/Load events
const SAVE_COMPLETED: StringName = &"save_completed"
const LOAD_COMPLETED: StringName = &"load_completed"

# Effect events
const EFFECT_RESOLVED: StringName = &"effect_resolved"
const CHOICE_REQUIRED: StringName = &"choice_required"
const CHOICE_MADE: StringName = &"choice_made"


## Subscriber entry stored as a Dictionary:
## { "callable": Callable, "priority": int, "one_shot": bool }

# Map of event name -> Array of subscriber dictionaries
var _subscribers: Dictionary = {}


# --- Public API ---

## Subscribe a callable to an event. Lower priority values fire first.
## [br]If one_shot is true, the subscriber auto-unsubscribes after its first invocation.
func subscribe(event: StringName, callable: Callable, priority: int = 0, one_shot: bool = false) -> void:
	if not _subscribers.has(event):
		_subscribers[event] = []
	var sub := {
		"callable": callable,
		"priority": priority,
		"one_shot": one_shot
	}
	_subscribers[event].append(sub)
	# Keep sorted by priority (ascending)
	_subscribers[event].sort_custom(_compare_subscriber_priority)


## Unsubscribe a callable from an event.
func unsubscribe(event: StringName, callable: Callable) -> void:
	if not _subscribers.has(event):
		return
	_subscribers[event] = _subscribers[event].filter(
		func(s): return s["callable"] != callable
	)


## Emit an event with the given data dictionary.
## All subscribers are called immediately in priority order.
## One-shot subscribers are removed after invocation.
func emit_event(event: StringName, data: Dictionary = {}) -> void:
	if not _subscribers.has(event):
		return
	# Copy list to allow mutation during iteration
	var subs: Array = _subscribers[event].duplicate()
	var to_remove: Array = []
	for sub in subs:
		sub["callable"].call(data)
		if sub["one_shot"]:
			to_remove.append(sub)
	# Remove one-shot subscribers
	for sub in to_remove:
		_subscribers[event].erase(sub)


## Clear all subscribers for a specific event, or all events if event is empty.
func clear(event: StringName = &"") -> void:
	if event == &"":
		_subscribers.clear()
	else:
		_subscribers.erase(event)


## Check if an event has any subscribers.
func has_subscribers(event: StringName) -> bool:
	return _subscribers.has(event) and _subscribers[event].size() > 0


# --- Private Helpers ---

func _compare_subscriber_priority(a: Dictionary, b: Dictionary) -> bool:
	return a["priority"] < b["priority"]
