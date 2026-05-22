## Dark arts event display panel.
## Shows revealed dark arts events with animated reveal and resolve flow.
extends Control

# --- Signals ---
signal dark_arts_resolve_requested(event_index: int)

# --- Constants ---
const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")

# --- Theme ---
const COLOR_REVEALED := Color("#7733aa")
const COLOR_RESOLVED := Color("#444444")
const COLOR_PENDING := Color("#aa5500")

# --- State ---
var _events: Array = []  # Array of { card: Control, data: Dictionary, resolved: bool }
var _current_resolve_index: int = -1

# --- Node References ---
@onready var events_container: VBoxContainer = $EventsContainer
@onready var resolve_button: Button = $ResolveButton
@onready var status_label: Label = $StatusLabel
@onready var title_label: Label = $TitleLabel
@onready var background: ColorRect = $Background

var _strip_mode: bool = false
var _strip_container: HBoxContainer = null
var _strip_card_h: float = 100.0


func _ready() -> void:
	if resolve_button:
		resolve_button.visible = false
		resolve_button.pressed.connect(_on_resolve_pressed)
	if _strip_mode:
		_apply_strip_mode()


func apply_layout_metrics(metrics: Dictionary) -> void:
	_strip_card_h = metrics.get("dark_arts_h", 100.0)


func configure_board_strip() -> void:
	set_anchors_preset(Control.PRESET_TOP_LEFT)
	size_flags_horizontal = Control.SIZE_SHRINK_END
	size_flags_vertical = Control.SIZE_SHRINK_END


func set_strip_mode(enabled: bool) -> void:
	_strip_mode = enabled
	if is_node_ready():
		_apply_strip_mode()
	else:
		call_deferred("_apply_strip_mode")


func _apply_strip_mode() -> void:
	if background:
		background.visible = not _strip_mode
	if title_label:
		title_label.visible = not _strip_mode
	if status_label:
		status_label.visible = not _strip_mode
	if resolve_button:
		resolve_button.visible = false
	if _strip_mode and _strip_container == null:
		_strip_container = HBoxContainer.new()
		_strip_container.name = "StripContainer"
		_strip_container.add_theme_constant_override("separation", 4)
		_strip_container.size_flags_horizontal = Control.SIZE_SHRINK_END
		_strip_container.size_flags_vertical = Control.SIZE_SHRINK_END
		add_child(_strip_container)
		move_child(_strip_container, 0)
	if _strip_container:
		_strip_container.visible = _strip_mode
	if events_container:
		events_container.visible = not _strip_mode
	if _strip_mode:
		configure_board_strip()


## Display dark arts events for the current turn.
func display_events(events_data: Array) -> void:
	clear_events()
	for i in range(events_data.size()):
		var event_data: Dictionary = events_data[i]
		_create_event_display(i, event_data)
	_update_status()


## Clear all events.
func clear_events() -> void:
	_events.clear()
	_current_resolve_index = -1
	var host: Node = _event_host()
	if host:
		for child in host.get_children():
			host.remove_child(child)
			child.queue_free()


func _event_host() -> Node:
	if _strip_mode and _strip_container:
		return _strip_container
	return events_container


## Mark an event as resolved and update display.
func mark_resolved(event_index: int) -> void:
	if event_index < 0 or event_index >= _events.size():
		return
	_events[event_index]["resolved"] = true

	# Update visual
	var entry: Dictionary = _events[event_index]
	var card: Control = entry.get("card")
	if card:
		card.modulate = Color(0.5, 0.5, 0.5, 0.6)

	# Animate resolve
	var wrapper: Control = entry.get("wrapper")
	if wrapper:
		var tween: Tween = create_tween()
		tween.tween_property(wrapper, "modulate", Color(0.6, 0.6, 0.6, 0.8), 0.3)

	# Move to next unresolved
	_advance_to_next_unresolved()
	_update_status()


## Get the current event to resolve.
func get_current_event() -> Dictionary:
	if _current_resolve_index >= 0 and _current_resolve_index < _events.size():
		return _events[_current_resolve_index]
	return {}


# --- Private Methods ---

func _create_event_display(index: int, event_data: Dictionary) -> void:
	var host: Node = _event_host()
	if host == null:
		return
	var wrapper: Control
	if _strip_mode:
		wrapper = Control.new()
		var da_w: float = _strip_card_h
		wrapper.custom_minimum_size = Vector2(da_w, da_w)
	else:
		wrapper = HBoxContainer.new()
		(wrapper as HBoxContainer).add_theme_constant_override("separation", 8)

	var card: Control = CARD_SCENE.instantiate()
	var card_sz := Vector2(_strip_card_h, _strip_card_h) if _strip_mode else Vector2(100, 140)
	card.custom_minimum_size = card_sz
	card.size = card_sz
	var merged: Dictionary = event_data.duplicate()
	merged["type"] = "dark_arts"
	var event_id: String = event_data.get("id", "")
	card.set_display_mode(CardSceneScript.DisplayMode.ART_NO_CHROME)
	card.set_hover_lift(false)
	card.setup(merged, event_id)
	card.set_interactive(false)
	wrapper.add_child(card)

	var status_indicator: ColorRect = ColorRect.new()
	status_indicator.custom_minimum_size = Vector2(8, 8)
	status_indicator.color = COLOR_PENDING
	if not _strip_mode:
		wrapper.add_child(status_indicator)

	host.add_child(wrapper)

	_events.append({
		"card": card,
		"data": event_data,
		"resolved": false,
		"wrapper": wrapper,
		"status_indicator": status_indicator,
		"index": index
	})

	# Animate reveal (flip in)
	card.modulate.a = 0.0
	var tween: Tween = create_tween()
	tween.tween_property(card, "modulate:a", 1.0, 0.4).set_delay(index * 0.2)

	# Set first unresolved as current
	if _current_resolve_index == -1:
		_current_resolve_index = 0
		if resolve_button:
			resolve_button.visible = true


func _get_event_description(event_data: Dictionary) -> String:
	var effects: Array = event_data.get("effects", [])
	if effects.is_empty():
		return event_data.get("flavor", "")
	var parts: Array = []
	for effect in effects:
		var desc: String = effect.get("description", "")
		if desc != "":
			parts.append(desc)
		else:
			var params: Dictionary = effect.get("params", {})
			var prompt: String = params.get("prompt", "")
			if prompt != "":
				parts.append(prompt)
	if parts.is_empty():
		return "Effect: see card"
	return ". ".join(parts)


func _advance_to_next_unresolved() -> void:
	for i in range(_events.size()):
		if not _events[i].get("resolved", false):
			_current_resolve_index = i
			return
	_current_resolve_index = -1
	if resolve_button:
		resolve_button.visible = false


func _update_status() -> void:
	if status_label:
		var resolved_count: int = 0
		for entry in _events:
			if entry.get("resolved", false):
				resolved_count += 1
		status_label.text = "Resolved: %d / %d" % [resolved_count, _events.size()]

	# Update resolve button
	if resolve_button:
		if _current_resolve_index >= 0:
			resolve_button.visible = true
			var event_name: String = _events[_current_resolve_index].get("data", {}).get("name", "Event")
			resolve_button.text = "Resolve: %s" % event_name
		else:
			resolve_button.visible = false


func _on_resolve_pressed() -> void:
	if _current_resolve_index >= 0:
		dark_arts_resolve_requested.emit(_current_resolve_index)
