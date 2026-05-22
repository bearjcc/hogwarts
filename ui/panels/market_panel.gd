## Hogwarts market rack: 2x3 grid, capped tile size (Level 2).
extends Control

signal card_purchase_requested(card_display: Control, slot_index: int)
signal card_inspect_requested(card_data: Dictionary, instance_id: String)

const CARD_SCENE: PackedScene = preload("res://game/card_scene.tscn")
const CardSceneScript = preload("res://game/card_scene.gd")
const MARKET_DECK_SCRIPT: Script = preload("res://ui/panels/hogwarts_market_deck.gd")
const NUM_SLOTS: int = 6
const GRID_COLUMNS: int = 2

var _slots: Array = []
var _selected_slot: int = -1
var _player_money: int = 0
var _game_state: GameState = null
var _cell_w: float = 100.0
var _cell_h: float = 140.0

@onready var grid_container: GridContainer = $MarketRack/MarketBody/GridContainer
@onready var deck_count_label: Label = $MarketRack/DeckCountLabel
@onready var market_rack: PanelContainer = $MarketRack


func _ready() -> void:
	size_flags_horizontal = Control.SIZE_SHRINK_END
	size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if grid_container:
		grid_container.columns = GRID_COLUMNS
		grid_container.add_theme_constant_override("h_separation", 8)
		grid_container.add_theme_constant_override("v_separation", 8)
	if deck_count_label:
		deck_count_label.visible = false
	if market_rack:
		var style := StyleBoxFlat.new()
		style.bg_color = Color(0.035, 0.045, 0.07, 0.84)
		style.set_border_width_all(0)
		style.set_corner_radius_all(4)
		style.set_content_margin_all(4)
		market_rack.add_theme_stylebox_override("panel", style)
	_init_slots()


func set_cell_size(cell_w: float, cell_h: float) -> void:
	_cell_w = cell_w
	_cell_h = cell_h
	var rack_size := Vector2(_cell_w * 2.0 + 8.0 + 8.0, _cell_h * 3.0 + 16.0 + 8.0)
	custom_minimum_size = rack_size
	if market_rack:
		market_rack.custom_minimum_size = rack_size


func set_game_state(game_state: GameState) -> void:
	_game_state = game_state


func display_market(available_ids: Array, player_money: int, _deck_remaining: int = -1) -> void:
	_player_money = player_money
	_clear_slots()

	for i in range(NUM_SLOTS):
		if i < available_ids.size() and available_ids[i] != "" and available_ids[i] != null:
			var instance_id: String = available_ids[i]
			var ci = _get_card_instance(instance_id)
			if ci != null:
				var card_data: Dictionary = DataManager.get_card(ci.card_id)
				if not card_data.is_empty():
					_create_slot_card(i, card_data, instance_id)
					continue
		_create_empty_slot()
	_update_affordability()
	if deck_count_label:
		deck_count_label.visible = false


func set_player_money(amount: int) -> void:
	_player_money = amount
	_update_affordability()


func _init_slots() -> void:
	_slots.clear()
	for _i in range(NUM_SLOTS):
		_slots.append(null)


func _clear_slots() -> void:
	_selected_slot = -1
	if grid_container:
		for child in grid_container.get_children():
			grid_container.remove_child(child)
			child.queue_free()
	for i in range(NUM_SLOTS):
		_slots[i] = null


func _get_card_instance(instance_id: String) -> GameState.CardInstance:
	if instance_id == "" or _game_state == null:
		return null
	return _game_state.get_card_instance(instance_id)


func _create_slot_card(slot_index: int, card_data: Dictionary, instance_id: String) -> void:
	var tile: Deck = MARKET_DECK_SCRIPT.new() as Deck
	tile.custom_minimum_size = Vector2(_cell_w, _cell_h)
	tile.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	tile.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tile.card_clicked.connect(_on_market_deck_clicked.bind(slot_index))

	var card_display: Card = CARD_SCENE.instantiate() as Card
	card_display.set_display_mode(CardSceneScript.DisplayMode.ART_NO_CHROME)
	card_display.set_hover_lift(true)
	card_display.setup(card_data, instance_id)
	var cell_sz := Vector2(_cell_w, _cell_h)
	card_display.card_double_clicked.connect(_on_slot_double_clicked.bind(card_data, instance_id))
	tile.set_market_card(card_display, cell_sz)

	grid_container.add_child(tile)

	_slots[slot_index] = card_display
	_update_card_affordability(card_display, card_data.get("cost", 0))


func _create_empty_slot() -> void:
	var tile := Control.new()
	tile.custom_minimum_size = Vector2(_cell_w, _cell_h)
	tile.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	tile.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	grid_container.add_child(tile)


func _update_card_affordability(card: Control, cost: int) -> void:
	if cost > _player_money:
		card.modulate = Color(0.5, 0.5, 0.5, 0.65)
	else:
		card.modulate = Color.WHITE


func _update_affordability() -> void:
	for i in range(NUM_SLOTS):
		if _slots[i] != null:
			var card: Control = _slots[i]
			var card_data: Dictionary = card.get_card_data()
			_update_card_affordability(card, card_data.get("cost", 0))


func _on_market_deck_clicked(card: Card, slot_index: int) -> void:
	_on_slot_clicked(card, slot_index)


func _on_slot_clicked(_card: Control, slot_index: int) -> void:
	if slot_index < 0 or slot_index >= NUM_SLOTS or _slots[slot_index] == null:
		return
	if _selected_slot >= 0 and _selected_slot < NUM_SLOTS and _slots[_selected_slot] != null:
		_slots[_selected_slot].set_highlight(false)

	var card: Control = _slots[slot_index]
	var cost: int = card.get_card_data().get("cost", 0)
	if cost <= _player_money:
		card_purchase_requested.emit(card, slot_index)
		_selected_slot = -1
	else:
		_selected_slot = slot_index
		card.set_highlight(true, Color(0.35, 0.56, 0.83, 1))


func _on_slot_double_clicked(_card: Control, card_data: Dictionary, instance_id: String) -> void:
	card_inspect_requested.emit(card_data, instance_id)


func get_selected_slot() -> int:
	return _selected_slot


func get_card_at_slot(index: int) -> Control:
	if index >= 0 and index < NUM_SLOTS:
		return _slots[index]
	return null
