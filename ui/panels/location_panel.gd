## Current location display with control tokens and progress.
extends Control

# --- Constants ---
const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")
const CONTROL_TOKEN_SCENE: PackedScene = preload("res://ui/components/control_token.tscn")

# --- Theme ---
const COLOR_WARNING := Color("#ff2222")
const COLOR_NORMAL := Color("#44aa66")

# --- Node References ---
@onready var location_card_container: MarginContainer = $HBoxContainer/LocationCardContainer
@onready var info_panel: VBoxContainer = $HBoxContainer/InfoPanel
@onready var panel_background: ColorRect = $Background
@onready var content_row: HBoxContainer = $HBoxContainer
@onready var location_name_label: Label = $HBoxContainer/InfoPanel/LocationNameLabel
@onready var control_token_container: HBoxContainer = $HBoxContainer/InfoPanel/ControlTokenContainer
@onready var control_progress: ProgressBar = $HBoxContainer/InfoPanel/ControlProgress
@onready var dark_arts_count_label: Label = $HBoxContainer/InfoPanel/DarkArtsCountLabel
@onready var warning_glow: ColorRect = $WarningGlow

# --- State ---
var _location_card: Control = null
var _control_tokens: Control = null
var _current_control: int = 0
var _max_control: int = 5
var _compact: bool = false


func _ready() -> void:
	if warning_glow:
		warning_glow.visible = false
	_apply_compact_mode()


func set_compact(enabled: bool) -> void:
	_compact = enabled
	if is_node_ready():
		_apply_compact_mode()
	else:
		call_deferred("_apply_compact_mode")


func configure_board_cell() -> void:
	set_anchors_preset(Control.PRESET_TOP_LEFT)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	size_flags_vertical = Control.SIZE_SHRINK_END


func _apply_compact_mode() -> void:
	if info_panel:
		info_panel.visible = not _compact
	if panel_background:
		panel_background.visible = not _compact
	if content_row:
		content_row.offset_left = 0.0 if _compact else 10.0
		content_row.offset_top = 0.0 if _compact else 10.0
		content_row.offset_right = 0.0 if _compact else -10.0
		content_row.offset_bottom = 0.0 if _compact else -10.0
	if _compact:
		configure_board_cell()


func apply_layout_metrics(metrics: Dictionary) -> void:
	if not _compact or location_card_container == null:
		return
	var w: float = metrics.get("location_w", metrics.get("location_max_w", 200.0))
	var h: float = metrics.get("location_h", w * (300.0 / 409.0))
	location_card_container.custom_minimum_size = Vector2(w, h)
	custom_minimum_size = Vector2(w, h)
	size = Vector2(w, h)
	if _location_card and is_instance_valid(_location_card):
		var sz := Vector2(w, h)
		if _location_card.has_method("fit_to_size"):
			_location_card.fit_to_size(sz)
		else:
			_location_card.custom_minimum_size = sz
			_location_card.size = sz


## Display the current location.
func display_location(location_data: Dictionary, location_state: Dictionary) -> void:
	_clear()
	var location_id: String = location_state.get("location_id", "")
	_current_control = location_state.get("current_control", 0)
	_max_control = location_state.get("max_control", 5)
	var dark_arts_reveal: int = location_state.get("dark_arts_to_reveal", 1)

	if location_card_container:
		_location_card = CARD_SCENE.instantiate()
		var card_sz := location_card_container.custom_minimum_size
		if card_sz == Vector2.ZERO:
			card_sz = Vector2(160, 118) if _compact else Vector2(180, 250)
		if _location_card.has_method("fit_to_size"):
			_location_card.fit_to_size(card_sz)
		else:
			_location_card.custom_minimum_size = card_sz
			_location_card.size = card_sz
		var merged: Dictionary = location_data.duplicate()
		merged["type"] = "location"
		_location_card.set_display_mode(
			CardSceneScript.DisplayMode.ART_NO_CHROME if _compact else CardSceneScript.DisplayMode.FULL
		)
		_location_card.setup(merged, location_id)
		_location_card.set_interactive(false)
		location_card_container.add_child(_location_card)

		if _compact:
			_control_tokens = CONTROL_TOKEN_SCENE.instantiate()
			_control_tokens.set_control(_current_control, _max_control)
			var token_overlay := Control.new()
			token_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
			token_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
			location_card_container.add_child(token_overlay)
			_control_tokens.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
			_control_tokens.offset_bottom = -6
			token_overlay.add_child(_control_tokens)

	if location_name_label:
		location_name_label.visible = false

	if not _compact and control_token_container:
		_control_tokens = CONTROL_TOKEN_SCENE.instantiate()
		_control_tokens.set_control(_current_control, _max_control)
		control_token_container.add_child(_control_tokens)

	# Set progress bar
	if control_progress:
		control_progress.max_value = _max_control
		control_progress.value = _current_control

	# Set dark arts count
	if dark_arts_count_label:
		dark_arts_count_label.text = "Dark Arts per turn: %d" % dark_arts_reveal

	# Warning glow for high control
	_update_warning()


## Update control level.
func update_control(current: int, maximum: int) -> void:
	_current_control = current
	_max_control = maximum
	if _control_tokens:
		_control_tokens.set_control(current, maximum)
	if control_progress:
		control_progress.max_value = maximum
		control_progress.value = current
	_update_warning()


# --- Private Methods ---

func _clear() -> void:
	if location_card_container:
		for child in location_card_container.get_children():
			location_card_container.remove_child(child)
			child.queue_free()
	_location_card = null
	if control_token_container:
		for child in control_token_container.get_children():
			control_token_container.remove_child(child)
			child.queue_free()
	_location_card = null
	_control_tokens = null


func _update_warning() -> void:
	if warning_glow:
		var is_dangerous: bool = _current_control >= _max_control - 1
		warning_glow.visible = is_dangerous
		if is_dangerous:
			# Animate glow
			var tween: Tween = create_tween()
			tween.set_loops()
			tween.tween_property(warning_glow, "color:a", 0.3, 0.8)
			tween.tween_property(warning_glow, "color:a", 0.1, 0.8)
	if control_progress:
		var fill_style: StyleBoxFlat = control_progress.get_theme_stylebox("fill") as StyleBoxFlat
		if fill_style:
			if _current_control >= _max_control - 1:
				fill_style.bg_color = COLOR_WARNING
			else:
				fill_style.bg_color = COLOR_NORMAL
