## Main game screen — Level 2 layout (threat / market / player band).
extends Control

const PHASE_INDICATOR_PATH: String = "res://ui/components/phase_indicator.tscn"
const CARD_TOOLTIP_PATH: String = "res://ui/components/card_tooltip.tscn"
const _CardInspectorClass = preload("res://ui/components/card_inspector.gd")
const HAND_PANEL_PATH: String = "res://ui/panels/hand_panel.tscn"
const MARKET_PANEL_PATH: String = "res://ui/panels/market_panel.tscn"
const VILLAIN_PANEL_PATH: String = "res://ui/panels/villain_panel.tscn"
const LOCATION_PANEL_PATH: String = "res://ui/panels/location_panel.tscn"
const EFFECT_LOG_PANEL_PATH: String = "res://ui/panels/effect_log_panel.tscn"
const DARK_ARTS_PANEL_PATH: String = "res://ui/panels/dark_arts_panel.tscn"
const PLAYER_ZONE_PANEL_PATH: String = "res://ui/panels/player_zone_panel.tscn"
const DEBUG_OVERLAY_PATH: String = "res://ui/debug/debug_overlay.tscn"
const _Metrics = preload("res://ui/layout/game_screen_metrics.gd")
const _ChoiceDialogClass = preload("res://ui/dialogs/choice_dialog.gd")
const _GameOverDialogClass = preload("res://ui/dialogs/game_over_dialog.gd")

const TOP_BAR_H: float = 34.0

enum SelectionState { IDLE, CARD_SELECTED, TARGETING, CHOOSING }
enum UiFocusMode { NONE, FIGHT, BUY, HAND }

var _selection_state: SelectionState = SelectionState.IDLE
var _ui_focus_mode: UiFocusMode = UiFocusMode.NONE
var _game_state_ref = null
var _tooltip: Control = null
var _card_inspector: CanvasLayer = null
var _phase_indicator: Control = null
var _hand_panel: Control = null
var _market_panel: Control = null
var _villain_panel: Control = null
var _location_panel: Control = null
var _effect_log_panel: Control = null
var _dark_arts_panel: Control = null
var _player_zone_panel: Control = null
var _turn_controller: TurnController = null
var _action_queue: ActionQueue = null
var _dark_arts_events_this_turn: Array = []
var _debug_overlay: CanvasLayer = null

var _main_vbox: VBoxContainer = null
var _board_band: BoxContainer = null
var _threat_stack: PanelContainer = null
var _market_zone: PanelContainer = null
var _threat_top: HBoxContainer = null
var _da_cell: Control = null
var _player_band: PanelContainer = null
var _log_layer: Control = null
var _help_layer: Control = null
var _layout_metrics: Dictionary = {}
var _board_is_vertical: bool = false
var _atk_pill: Label = null
var _hp_pill: Label = null
var _gal_pill: Label = null
var _choice_dialog: CanvasLayer = null
var _game_over_dialog: CanvasLayer = null

@onready var top_bar: HBoxContainer = $TopBar
@onready var left_column: VBoxContainer = $MainHBox/LeftColumn
@onready var center_column: VBoxContainer = $MainHBox/CenterColumn
@onready var right_column: VBoxContainer = $MainHBox/RightColumn
@onready var _session: Node = get_node("/root/GameSession")


func _ready() -> void:
	_build_ui()
	_wire_panel_actions()
	_subscribe_events()
	_setup_modal_layers()
	_setup_debug_overlay()
	_bootstrap_from_session()


func initialize(game_state, turn_controller = null, action_queue = null) -> void:
	_game_state_ref = game_state
	_turn_controller = turn_controller
	_action_queue = action_queue
	_wire_panel_actions()
	_update_hero_phase_interactivity()
	_refresh_all_panels()
	if _debug_overlay:
		_debug_overlay.initialize(game_state, _turn_controller, _action_queue)


func _build_ui() -> void:
	var bg: ColorRect = get_node_or_null("Background")
	if bg:
		bg.color = Color(0.03, 0.02, 0.06, 1)
		bg.mouse_filter = Control.MOUSE_FILTER_IGNORE

	_phase_indicator = load(PHASE_INDICATOR_PATH).instantiate()
	top_bar.add_child(_phase_indicator)
	_move_child_before(_phase_indicator, top_bar.get_node_or_null("TurnLabel"))

	var turn_label: Label = top_bar.get_node_or_null("TurnLabel")
	if turn_label == null:
		turn_label = Label.new()
		turn_label.name = "TurnLabel"
		top_bar.add_child(turn_label)
	turn_label.add_theme_font_size_override("font_size", 14)
	turn_label.add_theme_color_override("font_color", Color(0.94, 0.9, 0.83, 1))

	var player_label: Label = top_bar.get_node_or_null("PlayerLabel")
	if player_label:
		player_label.add_theme_color_override("font_color", Color(0.79, 0.64, 0.15, 1))

	_hp_pill = _make_stat_pill("10 HP", Color(0.24, 0.62, 0.35, 1))
	_atk_pill = _make_stat_pill("0 ATK", Color(0.91, 0.35, 0.35, 1))
	_gal_pill = _make_stat_pill("0 GAL", Color(0.79, 0.64, 0.15, 1))
	top_bar.add_child(_hp_pill)
	top_bar.add_child(_atk_pill)
	top_bar.add_child(_gal_pill)

	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top_bar.add_child(spacer)

	var help_btn := Button.new()
	help_btn.text = "?"
	help_btn.tooltip_text = "Keyboard shortcuts"
	help_btn.custom_minimum_size = Vector2(28, 24)
	help_btn.pressed.connect(_toggle_help)
	top_bar.add_child(help_btn)

	var log_btn := Button.new()
	log_btn.text = "Log"
	log_btn.pressed.connect(_toggle_log)
	top_bar.add_child(log_btn)

	var menu_button: Button = top_bar.get_node_or_null("MenuButton")
	if menu_button == null:
		menu_button = Button.new()
		menu_button.name = "MenuButton"
		menu_button.text = "Menu"
		top_bar.add_child(menu_button)
	menu_button.pressed.connect(_on_menu_pressed)

	left_column.visible = false
	center_column.visible = false
	right_column.visible = false
	var legacy_layout: Control = get_node_or_null("MainHBox")
	if legacy_layout:
		legacy_layout.visible = false
		legacy_layout.mouse_filter = Control.MOUSE_FILTER_IGNORE

	_build_board_layout()

	_tooltip = load(CARD_TOOLTIP_PATH).instantiate()
	add_child(_tooltip)

	_card_inspector = _CardInspectorClass.new()
	add_child(_card_inspector)


func _build_board_layout() -> void:
	if top_bar:
		top_bar.custom_minimum_size.y = TOP_BAR_H

	_main_vbox = VBoxContainer.new()
	_main_vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	_main_vbox.offset_top = TOP_BAR_H + 4
	_main_vbox.add_theme_constant_override("separation", 4)
	add_child(_main_vbox)
	move_child(_main_vbox, 1)

	_board_band = HBoxContainer.new()
	_board_band.name = "BoardBand"
	_board_band.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_board_band.add_theme_constant_override("separation", 4)
	_main_vbox.add_child(_board_band)

	_threat_stack = _zone_panel(Color(0.09, 0.05, 0.07, 0.92), Color(0.7, 0.24, 0.24, 0.12))
	_threat_stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_threat_stack.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_board_band.add_child(_threat_stack)

	var threat_vbox := VBoxContainer.new()
	threat_vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	threat_vbox.add_theme_constant_override("separation", 4)
	_threat_stack.add_child(threat_vbox)

	_add_corner_label(_threat_stack, "Threat", false)

	_threat_top = HBoxContainer.new()
	_threat_top.add_theme_constant_override("separation", 6)
	_threat_top.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	_threat_top.alignment = BoxContainer.ALIGNMENT_END
	threat_vbox.add_child(_threat_top)

	var loc_cell := VBoxContainer.new()
	loc_cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	loc_cell.size_flags_vertical = Control.SIZE_SHRINK_END
	loc_cell.size_flags_stretch_ratio = 1.4
	_threat_top.add_child(loc_cell)
	_location_panel = load(LOCATION_PANEL_PATH).instantiate()
	loc_cell.add_child(_location_panel)
	if _location_panel.has_method("set_compact"):
		_location_panel.set_compact(true)
	if _location_panel.has_method("configure_board_cell"):
		_location_panel.configure_board_cell()

	_da_cell = HBoxContainer.new()
	_da_cell.alignment = BoxContainer.ALIGNMENT_END
	_da_cell.size_flags_horizontal = Control.SIZE_SHRINK_END
	_da_cell.size_flags_vertical = Control.SIZE_SHRINK_END
	_threat_top.add_child(_da_cell)
	_dark_arts_panel = load(DARK_ARTS_PANEL_PATH).instantiate()
	_dark_arts_panel.size_flags_horizontal = Control.SIZE_SHRINK_END
	_dark_arts_panel.size_flags_vertical = Control.SIZE_SHRINK_END
	_da_cell.add_child(_dark_arts_panel)
	if _dark_arts_panel.has_method("set_strip_mode"):
		_dark_arts_panel.set_strip_mode(true)

	_villain_panel = load(VILLAIN_PANEL_PATH).instantiate()
	_villain_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	threat_vbox.add_child(_villain_panel)

	_market_zone = _zone_panel(Color(0.04, 0.055, 0.09, 0.88), Color(0.35, 0.55, 0.84, 0.08))
	_market_zone.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_market_zone.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_board_band.add_child(_market_zone)

	_market_panel = load(MARKET_PANEL_PATH).instantiate()
	_market_panel.size_flags_horizontal = Control.SIZE_SHRINK_END
	_market_panel.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_market_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_market_zone.add_child(_market_panel)
	_add_corner_label(_market_zone, "Diagon Alley", true)

	_player_band = _zone_panel(Color(0.03, 0.05, 0.04, 0.94), Color(0.31, 0.63, 0.39, 0.08))
	_player_band.size_flags_vertical = Control.SIZE_SHRINK_END
	_main_vbox.add_child(_player_band)

	_player_zone_panel = load(PLAYER_ZONE_PANEL_PATH).instantiate()
	_player_zone_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	_player_band.add_child(_player_zone_panel)

	var hand_slot: Control = _player_zone_panel.get_hand_slot() if _player_zone_panel.has_method("get_hand_slot") else null
	_hand_panel = load(HAND_PANEL_PATH).instantiate()
	if hand_slot:
		hand_slot.add_child(_hand_panel)
		_hand_panel.set_anchors_preset(Control.PRESET_FULL_RECT)

	_effect_log_panel = load(EFFECT_LOG_PANEL_PATH).instantiate()
	_log_layer = PanelContainer.new()
	_log_layer.visible = false
	_log_layer.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_log_layer.offset_left = -280
	_log_layer.offset_top = 44
	_log_layer.offset_right = -8
	_log_layer.offset_bottom = 320
	_log_layer.custom_minimum_size = Vector2(260, 260)
	add_child(_log_layer)
	_log_layer.add_child(_effect_log_panel)
	_effect_log_panel.set_anchors_preset(Control.PRESET_FULL_RECT)

	_build_help_modal()
	_apply_layout_metrics()
	set_ui_focus_mode(UiFocusMode.FIGHT)


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		_apply_layout_metrics()


func _apply_layout_metrics() -> void:
	var vp: Vector2 = get_viewport_rect().size
	_layout_metrics = _Metrics.apply_location_height(_Metrics.from_viewport(vp))
	if _player_band:
		var band_h: float = _layout_metrics.get("player_band_h", 300.0)
		if _layout_metrics.get("board_vertical", false):
			band_h = _layout_metrics.get("player_band_h_narrow", band_h)
		_player_band.custom_minimum_size.y = band_h
	if _market_panel and _market_panel.has_method("set_cell_size"):
		_market_panel.set_cell_size(
			_layout_metrics.get("market_cell_w", 100.0),
			_layout_metrics.get("market_cell_h", 140.0)
		)
	var rack_w: float = _layout_metrics.get("market_rack_w", 220.0)
	if _market_zone:
		_market_zone.custom_minimum_size = Vector2(rack_w, 0.0)
	var da_h: float = _layout_metrics.get("dark_arts_h", 100.0)
	var da_col_w: float = _layout_metrics.get("dark_arts_col_min_w", 72.0)
	if _threat_top:
		_threat_top.custom_minimum_size.y = da_h + 8.0
	if _da_cell:
		_da_cell.custom_minimum_size = Vector2(da_col_w, da_h)
	if _dark_arts_panel:
		_dark_arts_panel.custom_minimum_size = Vector2(da_col_w, da_h)
	if _hand_panel and _hand_panel.has_method("apply_layout_metrics"):
		_hand_panel.apply_layout_metrics(_layout_metrics)
	if _player_zone_panel and _player_zone_panel.has_method("apply_layout_metrics"):
		_player_zone_panel.apply_layout_metrics(_layout_metrics)
	if _location_panel and _location_panel.has_method("apply_layout_metrics"):
		_location_panel.apply_layout_metrics(_layout_metrics)
	if _dark_arts_panel and _dark_arts_panel.has_method("apply_layout_metrics"):
		_dark_arts_panel.apply_layout_metrics(_layout_metrics)
	if _villain_panel and _villain_panel.has_method("apply_layout_metrics"):
		_villain_panel.apply_layout_metrics(_layout_metrics)
	elif _villain_panel and _villain_panel.has_method("set_grid_columns"):
		_villain_panel.set_grid_columns(_layout_metrics.get("villain_columns", 4))
	_apply_board_orientation()
	if _villain_panel and _villain_panel.has_method("_relayout_slots"):
		_villain_panel.call_deferred("_relayout_slots")


func _apply_board_orientation() -> void:
	if _board_band == null or _threat_stack == null or _market_zone == null:
		return
	var vertical: bool = _layout_metrics.get("board_vertical", false)
	if vertical == _board_is_vertical:
		return
	_board_is_vertical = vertical
	if vertical and _board_band is HBoxContainer:
		var threat := _threat_stack
		var market := _market_zone
		_board_band.queue_free()
		_board_band = VBoxContainer.new()
		_board_band.name = "BoardBand"
		_board_band.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_board_band.add_theme_constant_override("separation", 4)
		_main_vbox.add_child(_board_band)
		_main_vbox.move_child(_board_band, 0)
		threat.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		threat.size_flags_vertical = Control.SIZE_EXPAND_FILL
		market.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		market.size_flags_vertical = Control.SIZE_SHRINK_END
		_board_band.add_child(threat)
		_board_band.add_child(market)
	elif not vertical and _board_band is VBoxContainer:
		var threat := _threat_stack
		var market := _market_zone
		_board_band.queue_free()
		_board_band = HBoxContainer.new()
		_board_band.name = "BoardBand"
		_board_band.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_board_band.add_theme_constant_override("separation", 4)
		_main_vbox.add_child(_board_band)
		_main_vbox.move_child(_board_band, 0)
		threat.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		threat.size_flags_vertical = Control.SIZE_EXPAND_FILL
		market.size_flags_horizontal = Control.SIZE_SHRINK_END
		market.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_board_band.add_child(threat)
		_board_band.add_child(market)


func _build_help_modal() -> void:
	_help_layer = ColorRect.new()
	_help_layer.visible = false
	_help_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	_help_layer.color = Color(0, 0, 0, 0.55)
	_help_layer.mouse_filter = Control.MOUSE_FILTER_STOP
	_help_layer.gui_input.connect(func(e: InputEvent):
		if e is InputEventMouseButton and e.pressed:
			_hide_help()
	)
	add_child(_help_layer)

	var panel := PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_CENTER)
	panel.offset_left = -200
	panel.offset_top = -140
	panel.offset_right = 200
	panel.offset_bottom = 140
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.08, 0.06, 0.12, 0.98)
	style.set_corner_radius_all(8)
	style.set_content_margin_all(16)
	panel.add_theme_stylebox_override("panel", style)
	_help_layer.add_child(panel)

	var body := RichTextLabel.new()
	body.fit_content = true
	body.bbcode_enabled = true
	body.scroll_active = false
	body.text = (
		"[b]Keyboard shortcuts[/b]\n\n"
		+ "[b]Space[/b] — Play all cards in hand\n"
		+ "[b]Enter / P[/b] — Play selected hand card\n"
		+ "[b]E[/b] — End turn\n"
		+ "[b]+ / −[/b] — Assign attack to focused villain\n"
		+ "[b]Click[/b] — Select hand card\n"
		+ "[b]Click selected card[/b] — Play card\n"
		+ "[b]Double-click[/b] — Inspect card\n"
		+ "[b]Esc[/b] — Close inspector or this panel"
	)
	panel.add_child(body)


func _zone_panel(bg: Color, _border: Color) -> PanelContainer:
	var panel := PanelContainer.new()
	var style := StyleBoxFlat.new()
	style.bg_color = bg
	style.set_border_width_all(0)
	style.set_corner_radius_all(4)
	style.draw_center = true
	style.shadow_color = Color(0, 0, 0, 0.35)
	style.shadow_size = 6
	style.set_content_margin_all(6)
	panel.add_theme_stylebox_override("panel", style)
	panel.clip_contents = true
	return panel


func _add_corner_label(parent: Control, text: String, right: bool) -> void:
	var lbl := Label.new()
	lbl.text = text.to_upper()
	lbl.add_theme_font_size_override("font_size", 9)
	lbl.add_theme_color_override("font_color", Color(0.79, 0.64, 0.15, 1))
	lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	lbl.set_anchors_preset(Control.PRESET_TOP_LEFT if not right else Control.PRESET_TOP_RIGHT)
	if right:
		lbl.offset_right = -4
	else:
		lbl.offset_left = 4
	lbl.offset_top = 2
	parent.add_child(lbl)


func _add_section_tag(parent: VBoxContainer, text: String) -> void:
	var tag := Label.new()
	tag.text = text.to_upper()
	tag.add_theme_font_size_override("font_size", 8)
	tag.add_theme_color_override("font_color", Color(0.48, 0.45, 0.41, 1))
	parent.add_child(tag)


func _make_stat_pill(text: String, color: Color) -> Label:
	var lbl := Label.new()
	lbl.text = text
	lbl.add_theme_font_size_override("font_size", 12)
	lbl.add_theme_color_override("font_color", color)
	return lbl


func _move_child_before(node: Node, before: Node) -> void:
	if node == null or before == null:
		return
	var parent := before.get_parent()
	if parent:
		parent.move_child(node, before.get_index())


func set_ui_focus_mode(mode: UiFocusMode) -> void:
	_ui_focus_mode = mode
	var market_a := 1.0
	var threat_a := 1.0
	var player_a := 1.0
	match mode:
		UiFocusMode.FIGHT:
			market_a = 0.65
			player_a = 0.88
		UiFocusMode.BUY:
			threat_a = 0.78
			player_a = 0.88
		UiFocusMode.HAND:
			market_a = 0.72
			threat_a = 0.72
	if _market_zone:
		_market_zone.modulate = Color(1, 1, 1, market_a)
	if _threat_stack:
		_threat_stack.modulate = Color(1, 1, 1, threat_a)
	if _player_band:
		_player_band.modulate = Color(1, 1, 1, player_a)


func _wire_panel_actions() -> void:
	if _hand_panel:
		if not _hand_panel.card_play_requested.is_connected(_on_hand_card_play_requested):
			_hand_panel.card_play_requested.connect(_on_hand_card_play_requested)
		if not _hand_panel.card_inspect_requested.is_connected(_on_card_inspect_requested):
			_hand_panel.card_inspect_requested.connect(_on_card_inspect_requested)
		if not _hand_panel.card_selected.is_connected(_on_hand_card_selected):
			_hand_panel.card_selected.connect(_on_hand_card_selected)
	if _market_panel:
		if not _market_panel.card_purchase_requested.is_connected(_on_market_purchase_requested):
			_market_panel.card_purchase_requested.connect(_on_market_purchase_requested)
		if not _market_panel.card_inspect_requested.is_connected(_on_card_inspect_requested):
			_market_panel.card_inspect_requested.connect(_on_card_inspect_requested)
	if _villain_panel:
		if not _villain_panel.villain_focused.is_connected(_on_villain_focused):
			_villain_panel.villain_focused.connect(_on_villain_focused)
		if not _villain_panel.villain_attack_requested.is_connected(_on_villain_attack_requested):
			_villain_panel.villain_attack_requested.connect(_on_villain_attack_requested)
		if not _villain_panel.card_inspect_requested.is_connected(_on_card_inspect_requested):
			_villain_panel.card_inspect_requested.connect(_on_card_inspect_requested)
		if not _villain_panel.attack_assignment_changed.is_connected(_on_attack_assignment_changed):
			_villain_panel.attack_assignment_changed.connect(_on_attack_assignment_changed)
	if _player_zone_panel:
		if not _player_zone_panel.end_turn_pressed.is_connected(_request_end_turn):
			_player_zone_panel.end_turn_pressed.connect(_request_end_turn)
		if not _player_zone_panel.play_all_pressed.is_connected(_on_play_all_pressed):
			_player_zone_panel.play_all_pressed.connect(_on_play_all_pressed)
	if _location_panel and _location_panel.has_signal("card_inspect_requested"):
		pass


func _subscribe_events() -> void:
	EventBus.subscribe(EventBus.PHASE_ENTERED, _on_phase_entered)
	EventBus.subscribe(EventBus.TURN_STARTED, _on_turn_started)
	EventBus.subscribe(EventBus.CARD_PLAYED, _on_card_played)
	EventBus.subscribe(EventBus.CARD_DRAWN, _on_card_drawn)
	EventBus.subscribe(EventBus.CARD_ACQUIRED, _on_card_acquired)
	EventBus.subscribe(EventBus.VILLAIN_DAMAGED, _on_villain_damaged)
	EventBus.subscribe(EventBus.VILLAIN_DEFEATED, _on_villain_defeated)
	EventBus.subscribe(EventBus.HERO_DAMAGED, _on_hero_damaged)
	EventBus.subscribe(EventBus.HERO_HEALED, _on_hero_healed)
	EventBus.subscribe(EventBus.ATTACK_GAINED, _on_attack_gained)
	EventBus.subscribe(EventBus.MONEY_GAINED, _on_money_gained)
	EventBus.subscribe(EventBus.DARK_ART_REVEALED, _on_dark_art_revealed)
	EventBus.subscribe(EventBus.DARK_ART_RESOLVED, _on_dark_art_resolved)
	EventBus.subscribe(EventBus.LOCATION_CONTROL_CHANGED, _on_location_control_changed)
	EventBus.subscribe(EventBus.MARKET_REFILLED, _on_market_refilled)
	EventBus.subscribe(EventBus.GAME_ENDED, _on_game_ended)
	EventBus.subscribe(EventBus.CHOICE_REQUIRED, _on_choice_required)


func _setup_modal_layers() -> void:
	_choice_dialog = _ChoiceDialogClass.new()
	add_child(_choice_dialog)
	_choice_dialog.option_chosen.connect(_on_choice_option_chosen)

	_game_over_dialog = _GameOverDialogClass.new()
	add_child(_game_over_dialog)
	_game_over_dialog.main_menu_requested.connect(_on_menu_pressed)


func _update_hero_phase_interactivity() -> void:
	var hero_phase: bool = _is_hero_action_phase()
	if _hand_panel:
		_hand_panel.set_interactive(hero_phase)
	if _player_zone_panel:
		_player_zone_panel.set_end_turn_enabled(hero_phase)
		_player_zone_panel.set_play_all_enabled(hero_phase)


func _is_hero_action_phase() -> bool:
	if _turn_controller == null:
		return false
	return _turn_controller.phase_machine.get_current_phase() == PhaseStateMachine.HERO_ACTION


func _current_player_id() -> String:
	if _game_state_ref == null:
		return ""
	return _game_state_ref.current_player_id


func _refresh_all_panels() -> void:
	if _game_state_ref == null:
		return

	if _phase_indicator:
		_phase_indicator.set_phase(_game_state_ref.current_phase)

	var turn_label: Label = top_bar.get_node_or_null("TurnLabel")
	if turn_label:
		turn_label.text = "Turn %d" % _game_state_ref.turn_number

	var player_label: Label = top_bar.get_node_or_null("PlayerLabel")
	var current_player = _game_state_ref.get_current_player()
	if player_label:
		player_label.text = current_player.name if current_player else "-"

	_update_top_stats(current_player)

	if _villain_panel:
		var saved_assign: Dictionary = _villain_panel.get_assignments()
		var villains_data: Array = []
		for v in _game_state_ref.active_villains:
			villains_data.append({
				"villain_id": v.villain_id,
				"current_hp": v.current_hp,
				"max_hp": v.max_hp,
				"is_active": v.is_active
			})
		_villain_panel.display_villains(villains_data)
		if current_player:
			_villain_panel.set_attack_pool(current_player.attack_tokens, saved_assign)

	if _location_panel and _game_state_ref.current_location:
		var loc = _game_state_ref.current_location
		var loc_data: Dictionary = DataManager.get_location(loc.location_id)
		_location_panel.display_location(loc_data, loc.to_dict())

	if _market_panel and _game_state_ref.market:
		if _market_panel.has_method("set_game_state"):
			_market_panel.set_game_state(_game_state_ref)
		var money: int = current_player.money_tokens if current_player else 0
		var deck_left: int = _game_state_ref.market.deck.size()
		_market_panel.display_market(_game_state_ref.market.available_cards, money, deck_left)

	if _hand_panel and current_player:
		var hand_data: Array = []
		var hand_ids: Array = []
		for inst_id in current_player.hand:
			var ci = _game_state_ref.get_card_instance(inst_id)
			if ci:
				hand_data.append(DataManager.get_card(ci.card_id))
				hand_ids.append(inst_id)
		_hand_panel.display_hand(hand_data, hand_ids)

		var in_play_data: Array = []
		var in_play_ids: Array = []
		for inst_id in current_player.play_area:
			var ci2 = _game_state_ref.get_card_instance(inst_id)
			if ci2:
				in_play_data.append(DataManager.get_card(ci2.card_id))
				in_play_ids.append(inst_id)
		if _hand_panel.has_method("display_in_play"):
			_hand_panel.display_in_play(in_play_data, in_play_ids)

	if _player_zone_panel and _player_zone_panel.has_method("set_game_state"):
		_player_zone_panel.set_game_state(_game_state_ref, _game_state_ref.current_player_id)


func _update_top_stats(player: GameState.PlayerState) -> void:
	if player == null:
		return
	if _hp_pill:
		_hp_pill.text = "%d HP" % player.health
	if _gal_pill:
		_gal_pill.text = "%d GAL" % player.money_tokens
	if _atk_pill and _villain_panel:
		var assigned: int = 0
		for v in _villain_panel.get_assignments().values():
			assigned += int(v)
		var unassigned: int = player.attack_tokens - assigned
		_atk_pill.text = "%d ATK (%d free)" % [player.attack_tokens, maxi(0, unassigned)]
		_atk_pill.add_theme_color_override(
			"font_color",
			Color(1, 0.44, 0.44, 1) if unassigned > 0 else Color(0.91, 0.35, 0.35, 1)
		)


func _on_hand_card_selected(_card: Control) -> void:
	set_ui_focus_mode(UiFocusMode.HAND)


func _on_villain_focused(_index: int) -> void:
	set_ui_focus_mode(UiFocusMode.FIGHT)


func _on_attack_assignment_changed(_index: int, _amount: int) -> void:
	_update_top_stats(_game_state_ref.get_current_player() if _game_state_ref else null)


func _on_villain_attack_requested(villain_index: int, amount: int) -> void:
	if _turn_controller == null or not _is_hero_action_phase():
		return
	var player_id: String = _current_player_id()
	if player_id == "":
		return
	if _turn_controller.attack_villain_with_amount(player_id, villain_index, amount):
		if _villain_panel:
			_villain_panel.clear_assignments()
		_refresh_all_panels()


func _on_card_inspect_requested(card_data: Dictionary, instance_id: String) -> void:
	if _card_inspector and _card_inspector.has_method("show_card"):
		_card_inspector.show_card(card_data, instance_id)


func _on_play_all_pressed() -> void:
	if not _can_hero_act("Play all"):
		return
	if _hand_panel == null:
		_log_hero_action_blocked("Play all", "hand panel missing")
		return
	var ids: Array = _hand_panel.play_all_cards().duplicate()
	if ids.is_empty():
		_log_hero_action_blocked("Play all", "hand is empty")
		return
	set_ui_focus_mode(UiFocusMode.HAND)
	var player_id: String = _current_player_id()
	for inst_id in ids:
		_turn_controller.play_card(player_id, inst_id)
	_refresh_all_panels()


func _on_play_selected_pressed() -> void:
	if not _can_hero_act("Play card"):
		return
	if _hand_panel == null:
		_log_hero_action_blocked("Play card", "hand panel missing")
		return
	if not _hand_panel.play_selected_card():
		_log_hero_action_blocked("Play card", "select a hand card first")


func _can_hero_act(_action_label: String) -> bool:
	if _turn_controller == null:
		_log_hero_action_blocked(_action_label, "no active game session")
		return false
	if not _is_hero_action_phase():
		var phase: String = ""
		if _turn_controller.phase_machine:
			phase = _turn_controller.phase_machine.get_current_phase()
		_log_hero_action_blocked(_action_label, "not hero phase (now %s)" % phase)
		return false
	return true


func _log_hero_action_blocked(action_label: String, reason: String) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("%s blocked: %s" % [action_label, reason], "system")


func _toggle_log() -> void:
	if _log_layer:
		_log_layer.visible = not _log_layer.visible


func _toggle_help() -> void:
	if _help_layer == null:
		return
	if _help_layer.visible:
		_hide_help()
	else:
		_help_layer.visible = true
		_help_layer.move_to_front()


func _hide_help() -> void:
	if _help_layer:
		_help_layer.visible = false


# --- Event handlers (unchanged behavior) ---

func _on_phase_entered(data: Dictionary) -> void:
	if _phase_indicator:
		_phase_indicator.set_phase(data.get("phase", ""))
	if _effect_log_panel:
		_effect_log_panel.add_entry("Phase: %s" % data.get("phase", ""), "system")
	_update_hero_phase_interactivity()
	_refresh_all_panels()


func _on_turn_started(data: Dictionary) -> void:
	_dark_arts_events_this_turn.clear()
	if _dark_arts_panel and _dark_arts_panel.has_method("clear_events"):
		_dark_arts_panel.clear_events()
	if _effect_log_panel:
		_effect_log_panel.add_entry("Turn %d started for %s" % [data.get("turn_number", 0), data.get("player_id", "")], "system")
	_refresh_all_panels()


func _on_card_played(data: Dictionary) -> void:
	var card_id: String = data.get("card_id", "")
	var card_data: Dictionary = DataManager.get_card(card_id)
	if _effect_log_panel:
		_effect_log_panel.add_entry("Played: %s" % card_data.get("name", card_id), "card_play")
	_set_selection_state(SelectionState.IDLE)
	_refresh_all_panels()


func _on_card_drawn(_data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("Drew a card", "card_play")


func _on_card_acquired(data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("Bought a card for %d" % data.get("cost", 0), "purchase")
	set_ui_focus_mode(UiFocusMode.BUY)
	_refresh_all_panels()


func _on_villain_damaged(data: Dictionary) -> void:
	var villain_id: String = data.get("villain_id", "")
	var villain_data: Dictionary = DataManager.get_villain(villain_id)
	if _effect_log_panel:
		_effect_log_panel.add_entry("Dealt %d to %s" % [data.get("amount", 0), villain_data.get("name", villain_id)], "damage")
	if _villain_panel:
		_villain_panel.flash_damage(data.get("villain_index", 0))


func _on_villain_defeated(data: Dictionary) -> void:
	var villain_id: String = data.get("villain_id", "")
	var villain_data: Dictionary = DataManager.get_villain(villain_id)
	if _effect_log_panel:
		_effect_log_panel.add_entry("Defeated: %s!" % villain_data.get("name", villain_id), "villain")
	if _villain_panel:
		_villain_panel.play_defeat_animation(data.get("villain_index", 0))


func _on_hero_damaged(data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("%s took %d damage" % [data.get("player_id", ""), data.get("amount", 0)], "damage")
	_refresh_all_panels()


func _on_hero_healed(data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("%s healed %d" % [data.get("player_id", ""), data.get("amount", 0)], "heal")
	_refresh_all_panels()


func _on_attack_gained(_data: Dictionary) -> void:
	_refresh_all_panels()


func _on_money_gained(_data: Dictionary) -> void:
	_refresh_all_panels()


func _on_dark_art_revealed(data: Dictionary) -> void:
	var event_id: String = data.get("dark_art_id", data.get("event_id", ""))
	var event_data: Dictionary = DataManager.get_dark_art(event_id)
	if not event_data.is_empty():
		_dark_arts_events_this_turn.append(event_data)
		if _dark_arts_panel and _dark_arts_panel.has_method("display_events"):
			_dark_arts_panel.display_events(_dark_arts_events_this_turn)
	if _effect_log_panel:
		_effect_log_panel.add_entry("Dark Arts: %s" % event_data.get("name", event_id), "dark_arts")


func _on_dark_art_resolved(data: Dictionary) -> void:
	var event_id: String = data.get("dark_art_id", data.get("event_id", ""))
	if _dark_arts_panel and _dark_arts_panel.has_method("mark_resolved"):
		for i in range(_dark_arts_events_this_turn.size()):
			if _dark_arts_events_this_turn[i].get("id", "") == event_id:
				_dark_arts_panel.mark_resolved(i)
				break


func _on_location_control_changed(data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("Location control: %d" % data.get("current_control", 0), "villain")


func _on_market_refilled(_data: Dictionary) -> void:
	if _effect_log_panel:
		_effect_log_panel.add_entry("Market refilled", "system")


func _on_game_ended(data: Dictionary) -> void:
	if _hand_panel:
		_hand_panel.set_interactive(false)
	if _player_zone_panel:
		_player_zone_panel.set_end_turn_enabled(false)
		_player_zone_panel.set_play_all_enabled(false)
	if _effect_log_panel:
		_effect_log_panel.add_entry("Game Over — %s" % ("Victory!" if data.get("victory", false) else "Defeat"), "system")
	if _game_over_dialog:
		_game_over_dialog.show_result(data.get("victory", false), data.get("game_number", 1))


func _on_choice_required(_data: Dictionary) -> void:
	if _choice_dialog == null or _session.pending_choice.is_empty():
		return
	var pending: Dictionary = _session.pending_choice
	var options: Array = pending.get("options", [])
	if options.is_empty():
		return
	_set_selection_state(SelectionState.CHOOSING)
	_choice_dialog.present(options)


func _on_choice_option_chosen(option_index: int) -> void:
	var pending: Dictionary = _session.pending_choice
	if pending.is_empty() or _turn_controller == null:
		return
	var options: Array = pending.get("options", [])
	if option_index < 0 or option_index >= options.size():
		return
	var context: Dictionary = pending.get("context", {})
	var chosen: Dictionary = options[option_index]
	_turn_controller.effect_resolver.resolve(chosen.get("effect", {}), context, _game_state_ref)
	EventBus.emit_event(EventBus.CHOICE_MADE, {
		"choice_id": pending.get("choice_id", ""),
		"option_index": option_index,
	})
	_session.pending_choice = {}
	_set_selection_state(SelectionState.IDLE)
	_refresh_all_panels()


func _set_selection_state(new_state: SelectionState) -> void:
	_selection_state = new_state
	if new_state == SelectionState.IDLE and _hand_panel:
		var selected = _hand_panel.get_selected_card()
		if selected:
			selected.set_highlight(false)


func _request_end_turn() -> void:
	if not _can_hero_act("End turn"):
		return
	if _effect_log_panel:
		_effect_log_panel.add_entry("End turn", "system")
	_turn_controller.end_turn()
	if _villain_panel:
		_villain_panel.clear_assignments()
	_refresh_all_panels()


func _on_hand_card_play_requested(card: Control) -> void:
	if not _can_hero_act("Play card"):
		return
	var instance_id: String = card.get_card_instance_id()
	if instance_id == "":
		_log_hero_action_blocked("Play card", "missing instance id")
		return
	if _turn_controller.play_card(_current_player_id(), instance_id):
		_set_selection_state(SelectionState.IDLE)
		set_ui_focus_mode(UiFocusMode.HAND)
		_refresh_all_panels()
	else:
		_log_hero_action_blocked("Play card", "engine rejected play")


func _on_market_purchase_requested(_card: Control, slot_index: int) -> void:
	if _turn_controller == null or not _is_hero_action_phase():
		return
	set_ui_focus_mode(UiFocusMode.BUY)
	if _turn_controller.buy_card(_current_player_id(), slot_index):
		_refresh_all_panels()


func _on_menu_pressed() -> void:
	_session.save_current_game()
	get_tree().change_scene_to_file("res://ui/screens/main_menu.tscn")


func _bootstrap_from_session() -> void:
	if not _session.has_active_session():
		_session.start_new_game({"game_number": 1, "hero_ids": ["harry"]})
	var tc: TurnController = _session.turn_controller
	initialize(tc.game_state, tc, tc.action_queue)


func _setup_debug_overlay() -> void:
	if not OS.is_debug_build():
		return
	var debug_scene: PackedScene = load(DEBUG_OVERLAY_PATH)
	if debug_scene:
		_debug_overlay = debug_scene.instantiate()
		add_child(_debug_overlay)


func _input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		if _help_layer and _help_layer.visible:
			_hide_help()
			get_viewport().set_input_as_handled()
			return
		if _card_inspector and _card_inspector.has_method("is_open") and _card_inspector.is_open():
			if _card_inspector.has_method("close_inspector"):
				_card_inspector.close_inspector()
			get_viewport().set_input_as_handled()
			return
		_set_selection_state(SelectionState.IDLE)
	if _card_inspector and _card_inspector.has_method("is_open") and _card_inspector.is_open():
		return
	if _help_layer and _help_layer.visible:
		return
	if not _is_hero_action_phase():
		return
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_SPACE:
				_on_play_all_pressed()
				get_viewport().set_input_as_handled()
			KEY_ENTER, KEY_KP_ENTER, KEY_P:
				_on_play_selected_pressed()
				get_viewport().set_input_as_handled()
			KEY_E:
				_request_end_turn()
				get_viewport().set_input_as_handled()
			KEY_EQUAL, KEY_KP_ADD:
				_adjust_focused_attack(1)
				get_viewport().set_input_as_handled()
			KEY_MINUS, KEY_KP_SUBTRACT:
				_adjust_focused_attack(-1)
				get_viewport().set_input_as_handled()
	if event is InputEventKey and event.keycode == KEY_F12 and event.pressed and not event.echo:
		if _debug_overlay:
			_debug_overlay.toggle_overlay()
			get_viewport().set_input_as_handled()


func _adjust_focused_attack(delta: int) -> void:
	if _villain_panel == null:
		return
	set_ui_focus_mode(UiFocusMode.FIGHT)
	_villain_panel.adjust_assignment(_villain_panel.get_focused_index(), delta)
	_update_top_stats(_game_state_ref.get_current_player() if _game_state_ref else null)
