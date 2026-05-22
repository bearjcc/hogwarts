## Player status display panel.
## Shows character info, health, attack/money tokens, stun status, and deck counts.
extends Control

# --- Signals ---
signal player_panel_clicked(player_id: String)

# --- Theme ---
const COLOR_ACTIVE_BORDER := Color("#ffd700")
const COLOR_HEALTH_HIGH := Color("#44aa66")
const COLOR_HEALTH_MED := Color("#cc8844")
const COLOR_HEALTH_LOW := Color("#cc3333")
const COLOR_STUNNED := Color(0.4, 0.4, 0.4, 0.8)

# --- State ---
var _player_id: String = ""
var _is_active: bool = false

# --- Node References ---
@onready var active_border: ColorRect = $ActiveBorder
@onready var character_name_label: Label = $VBoxContainer/CharacterNameLabel
@onready var portrait_rect: ColorRect = $VBoxContainer/HBoxContainer/PortraitRect
@onready var health_bar: ProgressBar = $VBoxContainer/HBoxContainer/VBoxContainer/HealthBar
@onready var health_label: Label = $VBoxContainer/HBoxContainer/VBoxContainer/HealthLabel
@onready var attack_label: Label = $VBoxContainer/ResourceRow/AttackLabel
@onready var money_label: Label = $VBoxContainer/ResourceRow/MoneyLabel
@onready var deck_count_label: Label = $VBoxContainer/DeckRow/DeckCountLabel
@onready var discard_count_label: Label = $VBoxContainer/DeckRow/DiscardCountLabel
@onready var proficiency_label: Label = $VBoxContainer/ProficiencyLabel
@onready var stun_overlay: ColorRect = $StunOverlay
@onready var stun_label: Label = $StunOverlay/StunLabel


func _ready() -> void:
	if active_border:
		active_border.visible = false
	if stun_overlay:
		stun_overlay.visible = false


## Setup the panel with player data.
func setup_player(player_id: String, player_data: Dictionary) -> void:
	_player_id = player_id
	var char_name: String = player_data.get("name", "Unknown")
	var character_id: String = player_data.get("character_id", "")

	if character_name_label:
		character_name_label.text = char_name

	# Try to load hero portrait
	var hero_data: Dictionary = DataManager.get_hero(character_id)
	if not hero_data.is_empty():
		var image_path: String = hero_data.get("image", "")
		if image_path != "":
			var full_path: String = "res://images/%s" % image_path
			if ResourceLoader.exists(full_path):
				pass  # Portrait loading handled by TextureRect if available

	# Set proficiency
	if proficiency_label:
		var prof_id: String = player_data.get("proficiency_id", "")
		if prof_id != "":
			var prof_data: Dictionary = DataManager.get_proficiency(prof_id)
			proficiency_label.text = "Prof: %s" % prof_data.get("name", prof_id)
			proficiency_label.visible = true
		else:
			proficiency_label.visible = false


## Update the display with current player state.
func update_display(player_state: Dictionary) -> void:
	var health: int = player_state.get("health", 0)
	var max_health: int = player_state.get("max_health", 10)
	var attack: int = player_state.get("attack_tokens", 0)
	var money: int = player_state.get("money_tokens", 0)
	var deck_count: int = player_state.get("deck_count", 0)
	var discard_count: int = player_state.get("discard_count", 0)
	var is_stunned: bool = player_state.get("is_stunned", false)

	# Health
	if health_bar:
		health_bar.max_value = max_health
		health_bar.value = health
		var pct: float = float(health) / float(max_health) if max_health > 0 else 0.0
		var fill_style: StyleBoxFlat = health_bar.get_theme_stylebox("fill") as StyleBoxFlat
		if fill_style:
			if pct > 0.6:
				fill_style.bg_color = COLOR_HEALTH_HIGH
			elif pct > 0.3:
				fill_style.bg_color = COLOR_HEALTH_MED
			else:
				fill_style.bg_color = COLOR_HEALTH_LOW

	if health_label:
		health_label.text = "HP: %d / %d" % [health, max_health]

	# Resources
	if attack_label:
		attack_label.text = "ATK: %d" % attack
	if money_label:
		money_label.text = "GAL: %d" % money

	# Deck/Discard counts
	if deck_count_label:
		deck_count_label.text = "Deck: %d" % deck_count
	if discard_count_label:
		discard_count_label.text = "Discard: %d" % discard_count

	# Stun overlay
	if stun_overlay:
		stun_overlay.visible = is_stunned
	if stun_label:
		stun_label.visible = is_stunned


## Set whether this player is the active player.
func set_active(active: bool) -> void:
	_is_active = active
	if active_border:
		active_border.visible = active
		if active:
			var tween: Tween = create_tween()
			tween.set_loops(3)
			tween.tween_property(active_border, "color:a", 0.8, 0.3)
			tween.tween_property(active_border, "color:a", 0.3, 0.3)


## Get the player ID.
func get_player_id() -> String:
	return _player_id


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		accept_event()
		player_panel_clicked.emit(_player_id)
