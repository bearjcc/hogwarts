## Villain row: 4 fixed columns, landscape art, attack +/- overlay on focus.
extends Control

signal villain_focused(villain_index: int)
signal villain_attack_requested(villain_index: int, amount: int)
signal attack_assignment_changed(villain_index: int, amount: int)
signal card_inspect_requested(card_data: Dictionary, instance_id: String)

const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")
const MAX_SLOTS: int = 4
const VILLAIN_W_OVER_H: float = 1170.0 / 870.0
const FOCUS_SCALE: float = 1.06
const IDLE_ALPHA: float = 0.88

const COLOR_DAMAGE_FLASH := Color("#ff0000")

var _slot_entries: Array = []
var _focused_index: int = 0
var _attack_pool: int = 0
var _assignments: Dictionary = {}
var _villain_card_h: float = 132.0

@onready var villains_section: VBoxContainer = $VillainsSection
@onready var villain_grid: GridContainer = $VillainsSection/VillainGrid


func _ready() -> void:
	if villains_section:
		villains_section.alignment = BoxContainer.ALIGNMENT_END
	if villain_grid:
		villain_grid.columns = MAX_SLOTS
		villain_grid.add_theme_constant_override("h_separation", 4)
		villain_grid.add_theme_constant_override("v_separation", 4)
		villain_grid.size_flags_vertical = Control.SIZE_SHRINK_END
	var section_tag: Label = get_node_or_null("VillainsSection/SectionTag")
	if section_tag:
		section_tag.visible = false


func apply_layout_metrics(metrics: Dictionary) -> void:
	_villain_card_h = metrics.get("villain_card_h", metrics.get("board_card_h", 132.0))
	call_deferred("_relayout_slots")


func set_grid_columns(columns: int) -> void:
	if villain_grid:
		villain_grid.columns = clampi(columns, 2, MAX_SLOTS)


func display_villains(villains_data: Array) -> void:
	clear_villains()
	for i in range(MAX_SLOTS):
		if i < villains_data.size():
			_create_slot(i, villains_data[i])
		else:
			_create_empty_slot(i)
	_apply_focus_visuals()
	_refresh_assign_ui()
	call_deferred("_relayout_slots")


func clear_villains() -> void:
	_slot_entries.clear()
	if villain_grid:
		for child in villain_grid.get_children():
			villain_grid.remove_child(child)
			child.queue_free()


func set_attack_pool(total: int, assignments: Dictionary = {}) -> void:
	_attack_pool = total
	_assignments = assignments.duplicate()
	_refresh_assign_ui()


func get_assignments() -> Dictionary:
	return _assignments.duplicate()


func get_focused_index() -> int:
	return _focused_index


func set_focused(villain_index: int) -> void:
	if villain_index < 0 or villain_index >= _slot_entries.size():
		return
	if _slot_entries[villain_index].get("empty", true):
		return
	_focused_index = villain_index
	_apply_focus_visuals()
	_refresh_assign_ui()


func adjust_assignment(villain_index: int, delta: int) -> void:
	if villain_index < 0:
		return
	var cur: int = int(_assignments.get(villain_index, 0))
	var total_assigned: int = _assigned_total()
	if delta > 0 and total_assigned >= _attack_pool:
		return
	if delta < 0 and cur <= 0:
		return
	_assignments[villain_index] = cur + delta
	attack_assignment_changed.emit(villain_index, _assignments[villain_index])
	_refresh_assign_ui()


func apply_assigned_attack(villain_index: int) -> int:
	return int(_assignments.get(villain_index, 0))


func clear_assignments() -> void:
	_assignments.clear()
	_refresh_assign_ui()


func update_villain_hp(_villain_index: int, _current_hp: int, _max_hp: int) -> void:
	pass


func flash_damage(villain_index: int) -> void:
	if villain_index < 0 or villain_index >= _slot_entries.size():
		return
	var card: Control = _slot_entries[villain_index].get("card")
	if card:
		var original_modulate: Color = card.modulate
		var tween: Tween = create_tween()
		tween.tween_property(card, "modulate", COLOR_DAMAGE_FLASH, 0.1)
		tween.tween_property(card, "modulate", original_modulate, 0.3)


func play_defeat_animation(villain_index: int) -> void:
	if villain_index < 0 or villain_index >= _slot_entries.size():
		return
	var wrapper: Control = _slot_entries[villain_index].get("wrapper")
	if wrapper:
		var tween: Tween = create_tween()
		tween.tween_property(wrapper, "modulate", Color(1, 1, 1, 0), 0.5)


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		_relayout_slots()


func _create_slot(index: int, villain_data: Dictionary) -> void:
	var slot := _make_slot_root(index, true)
	var villain_id: String = villain_data.get("villain_id", "")
	var villain_def: Dictionary = DataManager.get_villain(villain_id)
	var merged: Dictionary = villain_def.duplicate()
	merged["type"] = "villain"

	var card: Card = CARD_SCENE.instantiate() as Card
	card.set_display_mode(CardSceneScript.DisplayMode.ART_NO_CHROME)
	card.set_hover_lift(false)
	card.setup(merged, villain_id)
	card.set_anchors_preset(Control.PRESET_TOP_LEFT)
	card.card_clicked.connect(_on_slot_clicked.bind(index))
	card.card_double_clicked.connect(_on_card_inspect.bind(merged, villain_id))
	slot.get_node("CardAnchor").add_child(card)

	var atk_row := _make_atk_row(index)
	slot.add_child(atk_row)

	villain_grid.add_child(slot)
	_slot_entries.append({
		"wrapper": slot,
		"card": card,
		"atk_row": atk_row,
		"empty": false,
		"index": index,
	})


func _create_empty_slot(index: int) -> void:
	var slot := _make_slot_root(index, false)
	slot.visible = false
	slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	villain_grid.add_child(slot)
	_slot_entries.append({
		"wrapper": slot,
		"card": null,
		"atk_row": null,
		"empty": true,
		"index": index,
	})


func _make_slot_root(index: int, interactive: bool) -> Control:
	var slot := Control.new()
	slot.name = "VillainSlot%d" % index
	slot.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slot.size_flags_vertical = Control.SIZE_SHRINK_END
	slot.clip_contents = true
	slot.mouse_filter = Control.MOUSE_FILTER_STOP if interactive else Control.MOUSE_FILTER_IGNORE
	if interactive:
		slot.gui_input.connect(_on_slot_gui.bind(index))
	var anchor := Control.new()
	anchor.name = "CardAnchor"
	anchor.set_anchors_preset(Control.PRESET_TOP_LEFT)
	anchor.mouse_filter = Control.MOUSE_FILTER_IGNORE
	slot.add_child(anchor)
	return slot


func _make_atk_row(index: int) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.name = "AtkAssign"
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 3)
	row.visible = false
	row.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	row.offset_left = -72
	row.offset_top = 0
	row.offset_right = -4
	row.offset_bottom = 28
	row.mouse_filter = Control.MOUSE_FILTER_STOP

	var minus := Button.new()
	minus.text = "-"
	minus.custom_minimum_size = Vector2(22, 22)
	minus.pressed.connect(_on_minus_pressed.bind(index))

	var val := Label.new()
	val.name = "Val"
	val.text = "0"
	val.custom_minimum_size.x = 20
	val.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	val.add_theme_font_size_override("font_size", 12)
	val.add_theme_color_override("font_color", Color(1, 0.44, 0.44, 1))

	var plus := Button.new()
	plus.text = "+"
	plus.custom_minimum_size = Vector2(22, 22)
	plus.pressed.connect(_on_plus_pressed.bind(index))

	row.add_child(minus)
	row.add_child(val)
	row.add_child(plus)
	return row


func _relayout_slots() -> void:
	if villain_grid == null:
		return
	var grid_w: float = villain_grid.size.x
	if grid_w < 40.0:
		call_deferred("_relayout_slots")
		return
	var gap: int = villain_grid.get_theme_constant("h_separation")
	var cols: int = maxi(villain_grid.columns, 1)
	var col_w: float = (grid_w - gap * (cols - 1)) / float(cols)
	var card_h: float = _villain_card_h
	var card_w: float = minf(card_h * VILLAIN_W_OVER_H, col_w)
	for entry in _slot_entries:
		var slot: Control = entry.get("wrapper")
		if slot == null:
			continue
		if entry.get("empty", true):
			slot.custom_minimum_size = Vector2.ZERO
			slot.size = Vector2.ZERO
			continue
		slot.custom_minimum_size = Vector2(col_w, card_h)
		slot.size = Vector2(col_w, card_h)
		var card: Control = entry.get("card")
		if card:
			var sz := Vector2(card_w, card_h)
			if card.has_method("fit_to_size"):
				card.fit_to_size(sz)
			else:
				card.custom_minimum_size = sz
				card.size = sz
			card.position = Vector2(maxf(0.0, (col_w - card_w) * 0.5), 0.0)
	_apply_focus_visuals()
	_refresh_assign_ui()


func _on_slot_clicked(_card: Control, index: int) -> void:
	if index < 0 or index >= _slot_entries.size() or _slot_entries[index].get("empty", true):
		return
	set_focused(index)
	villain_focused.emit(index)
	var amount: int = int(_assignments.get(index, 0))
	if amount > 0:
		villain_attack_requested.emit(index, amount)


func _on_slot_gui(event: InputEvent, index: int) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if _slot_entries[index].get("empty", true):
			return
		set_focused(index)
		villain_focused.emit(index)


func _on_minus_pressed(index: int) -> void:
	adjust_assignment(index, -1)


func _on_plus_pressed(index: int) -> void:
	adjust_assignment(index, 1)


func _on_card_inspect(_card: Control, card_data: Dictionary, instance_id: String) -> void:
	card_inspect_requested.emit(card_data, instance_id)


func _assigned_total() -> int:
	var total := 0
	for v in _assignments.values():
		total += int(v)
	return total


func _apply_focus_visuals() -> void:
	for i in range(_slot_entries.size()):
		var entry: Dictionary = _slot_entries[i]
		if entry.get("empty", true):
			continue
		var card: Control = entry.get("card")
		var slot: Control = entry.get("wrapper")
		if card == null:
			continue
		var focused: bool = i == _focused_index
		card.scale = Vector2(FOCUS_SCALE, FOCUS_SCALE) if focused else Vector2.ONE
		card.pivot_offset = card.size * 0.5
		if focused:
			card.set_highlight(true, Color(1, 0.27, 0.27, 1))
			slot.modulate = Color.WHITE
			slot.z_index = 2
		else:
			card.set_highlight(false)
			slot.modulate = Color(1, 1, 1, IDLE_ALPHA)
			slot.z_index = 0


func _refresh_assign_ui() -> void:
	for i in range(_slot_entries.size()):
		var entry: Dictionary = _slot_entries[i]
		if entry.get("empty", true):
			continue
		var atk_row: HBoxContainer = entry.get("atk_row")
		if atk_row == null:
			continue
		var show_row: bool = i == _focused_index and _attack_pool > 0
		atk_row.visible = show_row
		if show_row:
			var slot: Control = entry.get("wrapper")
			if slot:
				var col_h: float = slot.custom_minimum_size.y
				atk_row.offset_top = col_h * 0.65 - 14.0
				atk_row.offset_bottom = atk_row.offset_top + 28.0
			var val: Label = atk_row.get_node_or_null("Val")
			if val:
				val.text = str(_assignments.get(i, 0))
			var minus: Button = atk_row.get_child(0) as Button
			var plus: Button = atk_row.get_child(2) as Button
			if minus:
				minus.disabled = int(_assignments.get(i, 0)) <= 0
			if plus:
				plus.disabled = _assigned_total() >= _attack_pool
