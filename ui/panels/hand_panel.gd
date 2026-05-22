## Hand + in-play strip — edge-to-edge hand row, overlapping in-play only.
extends Control

signal card_selected(card_display: Control)
signal card_deselected
signal card_play_requested(card_display: Control)
signal card_inspect_requested(card_data: Dictionary, instance_id: String)

const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")
const PORTRAIT_W_OVER_H: float = 7.0 / 10.0
const INPLAY_OVERLAP: float = -10.0
const SELECT_LIFT: float = -8.0
const HAND_ZONE_TOP_PAD: float = 28.0

var _card_displays: Array = []
var _in_play_displays: Array = []
var _selected_index: int = -1
var _is_interactive: bool = true
var _hand_row_h: float = 120.0
var _inplay_h: float = 110.0

@onready var hand_zone: Control = $HandZone
@onready var in_play_strip: HBoxContainer = $HandZone/InPlayStrip
@onready var cards_container: HBoxContainer = $HandZone/HandRow
@onready var in_play_label: Label = $HandZone/InPlayLabel


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	clip_contents = false
	if hand_zone:
		hand_zone.clip_contents = false
	if cards_container:
		cards_container.add_theme_constant_override("separation", 0)
		cards_container.alignment = BoxContainer.ALIGNMENT_CENTER
	if in_play_strip:
		in_play_strip.add_theme_constant_override("separation", 0)
		in_play_strip.alignment = BoxContainer.ALIGNMENT_CENTER
	_update_in_play_label()
	_apply_strip_anchors()


func apply_layout_metrics(metrics: Dictionary) -> void:
	_hand_row_h = metrics.get("hand_row_h", 120.0)
	_inplay_h = metrics.get("inplay_h", 110.0)
	_apply_strip_anchors()
	_layout_hand()
	_layout_in_play()


func _apply_strip_anchors() -> void:
	if hand_row_missing():
		return
	var zone_h: float = hand_zone.size.y
	if zone_h < 1.0:
		return
	cards_container.offset_top = -_hand_row_h
	cards_container.offset_bottom = 0.0
	var inplay_visible: bool = not _in_play_displays.is_empty()
	if in_play_strip:
		in_play_strip.offset_top = -( _hand_row_h + 4.0 + (_inplay_h if inplay_visible else 0.0))
		in_play_strip.offset_bottom = in_play_strip.offset_top + _inplay_h
	if in_play_label and inplay_visible:
		in_play_label.offset_top = in_play_strip.offset_top - 14.0
		in_play_label.offset_bottom = in_play_label.offset_top + 12.0


func hand_row_missing() -> bool:
	return hand_zone == null or cards_container == null


func display_hand(card_data_list: Array, instance_ids: Array) -> void:
	clear_hand()
	for i in range(card_data_list.size()):
		var instance_id: String = instance_ids[i] if i < instance_ids.size() else ""
		_add_hand_card(card_data_list[i], instance_id)
	_layout_hand()
	_update_in_play_label()


func display_in_play(card_data_list: Array, instance_ids: Array) -> void:
	_clear_in_play()
	for i in range(card_data_list.size()):
		var instance_id: String = instance_ids[i] if i < instance_ids.size() else ""
		_add_in_play_card(card_data_list[i], instance_id)
	_layout_in_play()
	_update_in_play_label()


func clear_hand() -> void:
	_card_displays.clear()
	_selected_index = -1
	if cards_container:
		for child in cards_container.get_children():
			cards_container.remove_child(child)
			child.queue_free()


func _clear_in_play() -> void:
	_in_play_displays.clear()
	if in_play_strip:
		for child in in_play_strip.get_children():
			in_play_strip.remove_child(child)
			child.queue_free()


func add_card(card_data: Dictionary, instance_id: String) -> void:
	_add_hand_card(card_data, instance_id)
	_layout_hand()
	_update_in_play_label()


func remove_card(instance_id: String) -> void:
	for i in range(_card_displays.size()):
		if _card_displays[i].get_card_instance_id() == instance_id:
			var card: Control = _card_displays[i]
			_card_displays.remove_at(i)
			if cards_container:
				cards_container.remove_child(card)
				card.queue_free()
			if _selected_index == i:
				_selected_index = -1
			elif _selected_index > i:
				_selected_index -= 1
			break
	_layout_hand()
	_update_in_play_label()


func get_selected_card() -> Control:
	if _selected_index >= 0 and _selected_index < _card_displays.size():
		return _card_displays[_selected_index]
	return null


func set_interactive(enabled: bool) -> void:
	_is_interactive = enabled
	for card in _card_displays:
		card.set_interactive(enabled)
	for entry in _in_play_displays:
		var c: Control = entry.get("card")
		if c:
			c.set_interactive(false)


func play_all_cards() -> Array:
	var ids: Array = []
	for card in _card_displays:
		ids.append(card.get_card_instance_id())
	return ids


func play_selected_card() -> bool:
	if not _is_interactive or _selected_index < 0 or _selected_index >= _card_displays.size():
		return false
	card_play_requested.emit(_card_displays[_selected_index])
	return true


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		_apply_strip_anchors()
		_layout_hand()
		_layout_in_play()


func _add_hand_card(card_data: Dictionary, instance_id: String) -> void:
	var card_display: Control = CARD_SCENE.instantiate()
	cards_container.add_child(card_display)
	card_display.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	card_display.set_display_mode(CardSceneScript.DisplayMode.ART_NO_CHROME)
	card_display.set_hover_lift(false)
	card_display.setup(card_data, instance_id)
	card_display.set_interactive(_is_interactive)
	card_display.card_clicked.connect(_on_card_clicked)
	card_display.card_double_clicked.connect(_on_card_double_clicked.bind(card_data, instance_id))
	_card_displays.append(card_display)


func _add_in_play_card(card_data: Dictionary, instance_id: String) -> void:
	if in_play_strip == null:
		return
	var tile := Control.new()
	tile.size_flags_vertical = Control.SIZE_SHRINK_END
	in_play_strip.add_child(tile)
	var card_display: Control = CARD_SCENE.instantiate()
	tile.add_child(card_display)
	card_display.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	card_display.set_display_mode(CardSceneScript.DisplayMode.ART_NO_CHROME)
	card_display.set_hover_lift(false)
	card_display.setup(card_data, instance_id)
	card_display.set_interactive(false)
	card_display.card_double_clicked.connect(_on_card_double_clicked.bind(card_data, instance_id))
	_in_play_displays.append({"tile": tile, "card": card_display})


func _layout_hand() -> void:
	if hand_row_missing() or _card_displays.is_empty():
		return
	var n: int = _card_displays.size()
	var card_h: float = _hand_row_h
	var card_w: float = card_h * PORTRAIT_W_OVER_H
	var container_w: float = cards_container.size.x
	if container_w > 1.0 and n * card_w > container_w:
		card_w = container_w / float(n)
	for i in range(n):
		var card: Control = _card_displays[i]
		var sz := Vector2(card_w, card_h)
		if card.has_method("fit_to_size"):
			card.fit_to_size(sz)
		else:
			card.custom_minimum_size = sz
			card.size = sz
		card.scale = Vector2.ONE
		card.pivot_offset = Vector2(card_w * 0.5, card_h)
		card.position.y = SELECT_LIFT if i == _selected_index else 0.0
		if i == _selected_index:
			card.set_highlight(true, Color(0.37, 0.81, 0.48, 1))
		else:
			card.set_highlight(false)
		card.z_index = 2 if i == _selected_index else 0


func _layout_in_play() -> void:
	if in_play_strip == null:
		return
	var card_h: float = _inplay_h
	var card_w: float = card_h * PORTRAIT_W_OVER_H
	var x_off: float = 0.0
	for i in range(_in_play_displays.size()):
		var entry: Dictionary = _in_play_displays[i]
		var tile: Control = entry.get("tile")
		var card: Control = entry.get("card")
		if tile == null or card == null:
			continue
		tile.custom_minimum_size = Vector2(card_w + (INPLAY_OVERLAP if i > 0 else 0.0), card_h)
		tile.size = tile.custom_minimum_size
		var sz := Vector2(card_w, card_h)
		if card.has_method("fit_to_size"):
			card.fit_to_size(sz)
		else:
			card.custom_minimum_size = sz
			card.size = sz
		card.scale = Vector2.ONE
		card.position = Vector2(x_off, 0.0)
		if i > 0:
			x_off += card_w + INPLAY_OVERLAP
		else:
			x_off += card_w
	_apply_strip_anchors()


func _update_in_play_label() -> void:
	var has_in_play: bool = not _in_play_displays.is_empty()
	if in_play_label:
		in_play_label.visible = has_in_play
	if in_play_strip:
		in_play_strip.visible = has_in_play
	_apply_strip_anchors()


func _on_card_clicked(card: Control) -> void:
	if not _is_interactive:
		return
	var index: int = _card_displays.find(card)
	if index == -1:
		return
	if _selected_index == index:
		_deselect_current()
	else:
		_deselect_current()
		_selected_index = index
		card.set_highlight(true, Color(0.37, 0.81, 0.48, 1))
		card_selected.emit(card)
	_layout_hand()


func _on_card_double_clicked(card_data: Dictionary, instance_id: String, _card: Control) -> void:
	card_inspect_requested.emit(card_data, instance_id)


func _deselect_current() -> void:
	if _selected_index >= 0 and _selected_index < _card_displays.size():
		_card_displays[_selected_index].set_highlight(false)
	_selected_index = -1
	card_deselected.emit()
