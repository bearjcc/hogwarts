## Draw pile | hand slot | discard + play-area action buttons.
extends Control

signal end_turn_pressed
signal play_all_pressed

const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")
const DECK_BACK_PATH: String = "res://images/starters/CardBack.png"
const PILE_W: float = 80.0
const PILE_H: float = 112.0

var _pile_w: float = PILE_W
var _pile_h: float = PILE_H

@onready var hand_slot: Control = $PlayerBand/HandZone/HandSlot
@onready var deck_count_label: Label = $PlayerBand/DrawCol/DeckFrame/CountLabel
@onready var discard_count_label: Label = $PlayerBand/DiscardCol/DiscardFrame/CountLabel
@onready var discard_top_slot: Control = $PlayerBand/DiscardCol/DiscardFrame/TopCardSlot
@onready var deck_art: TextureRect = $PlayerBand/DrawCol/DeckFrame/CardArt
@onready var deck_frame: PanelContainer = $PlayerBand/DrawCol/DeckFrame
@onready var discard_frame: Control = $PlayerBand/DiscardCol/DiscardFrame
@onready var play_all_button: Button = $PlayerBand/HandZone/ActionOverlay/PlayAllButton
@onready var end_turn_button: Button = $PlayerBand/HandZone/ActionOverlay/EndTurnButton

var _game_state: GameState = null
var _player_id: String = ""


func _ready() -> void:
	if play_all_button:
		play_all_button.pressed.connect(func(): play_all_pressed.emit())
	if end_turn_button:
		end_turn_button.pressed.connect(func(): end_turn_pressed.emit())
	if deck_art:
		var tex: Texture2D = load(DECK_BACK_PATH) as Texture2D
		if tex:
			deck_art.texture = tex
	_apply_tabletop_style()


func get_hand_slot() -> Control:
	return hand_slot


func apply_layout_metrics(metrics: Dictionary) -> void:
	_pile_w = metrics.get("pile_w", PILE_W)
	_pile_h = metrics.get("pile_h", PILE_H)
	if deck_frame:
		deck_frame.custom_minimum_size = Vector2(_pile_w, _pile_h)
	if discard_frame:
		discard_frame.custom_minimum_size = Vector2(_pile_w, _pile_h)


func _apply_tabletop_style() -> void:
	if deck_frame:
		deck_frame.add_theme_stylebox_override("panel", _pile_style())
	if discard_frame and discard_frame.get_node_or_null("PileBackground") == null:
		var bg := Panel.new()
		bg.name = "PileBackground"
		bg.set_anchors_preset(Control.PRESET_FULL_RECT)
		bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
		bg.add_theme_stylebox_override("panel", _pile_style())
		discard_frame.add_child(bg)
		discard_frame.move_child(bg, 0)
	_style_count_badge(deck_count_label)
	_style_count_badge(discard_count_label)
	if play_all_button:
		_style_action_button(play_all_button, Color(0.08, 0.36, 0.16, 1), Color(0.35, 0.81, 0.48, 1))
	if end_turn_button:
		_style_action_button(end_turn_button, Color(0.55, 0.08, 0.10, 1), Color(1.0, 0.34, 0.34, 1))


func _pile_style() -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.02, 0.02, 0.025, 0.88)
	style.border_color = Color(0.22, 0.18, 0.13, 1)
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	style.shadow_color = Color(0, 0, 0, 0.45)
	style.shadow_size = 8
	style.shadow_offset = Vector2(2, 3)
	return style


func _style_count_badge(label: Label) -> void:
	if label == null:
		return
	label.custom_minimum_size = Vector2(28, 22)
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.03, 0.025, 0.03, 0.92)
	style.set_corner_radius_all(2)
	style.set_content_margin_all(3)
	label.add_theme_stylebox_override("normal", style)


func _style_action_button(button: Button, bg: Color, accent: Color) -> void:
	button.add_theme_color_override("font_color", Color(0.94, 0.9, 0.83, 1))
	button.add_theme_font_size_override("font_size", 10)
	button.add_theme_stylebox_override("normal", _button_style(bg, accent, 1.0))
	button.add_theme_stylebox_override("hover", _button_style(bg.lightened(0.08), accent, 1.0))
	button.add_theme_stylebox_override("pressed", _button_style(bg.darkened(0.08), accent, 1.0))
	button.add_theme_stylebox_override("disabled", _button_style(bg, Color(0.25, 0.25, 0.25, 1), 0.45))


func _button_style(bg: Color, border: Color, alpha: float) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = Color(bg.r, bg.g, bg.b, bg.a * alpha)
	style.border_color = Color(border.r, border.g, border.b, border.a * alpha)
	style.set_border_width_all(1)
	style.set_corner_radius_all(4)
	style.set_content_margin_all(5)
	style.shadow_color = Color(0, 0, 0, 0.35 * alpha)
	style.shadow_size = 5
	return style


func set_end_turn_enabled(enabled: bool) -> void:
	if end_turn_button:
		end_turn_button.disabled = not enabled


func set_play_all_enabled(enabled: bool) -> void:
	if play_all_button:
		play_all_button.disabled = not enabled


func set_game_state(game_state: GameState, player_id: String) -> void:
	_game_state = game_state
	_player_id = player_id
	refresh()


func refresh() -> void:
	if _game_state == null or _player_id == "":
		return
	var player: GameState.PlayerState = _game_state.get_player(_player_id)
	if player == null:
		return
	if deck_count_label:
		deck_count_label.text = str(player.deck.size())
	if discard_count_label:
		discard_count_label.text = str(player.discard.size())
	_update_discard_top(player)


func _update_discard_top(player: GameState.PlayerState) -> void:
	if discard_top_slot == null:
		return
	for child in discard_top_slot.get_children():
		child.queue_free()
	if player.discard.is_empty():
		return
	var top_id: String = player.discard[player.discard.size() - 1]
	var ci: GameState.CardInstance = _game_state.get_card_instance(top_id)
	if ci == null:
		return
	var card_data: Dictionary = DataManager.get_card(ci.card_id)
	if card_data.is_empty():
		return
	var card: Control = CARD_SCENE.instantiate()
	card.custom_minimum_size = Vector2(_pile_w, _pile_h)
	card.set_anchors_preset(Control.PRESET_FULL_RECT)
	card.set_display_mode(CardSceneScript.DisplayMode.ART_ONLY)
	card.setup(card_data, top_id)
	card.set_interactive(false)
	discard_top_slot.add_child(card)
