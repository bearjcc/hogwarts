extends Card
## Hogwarts card visual: scanned art, extends deckbuilder Card for click/drag compatibility.

signal card_clicked(card_node: Control)
signal card_double_clicked(card_node: Control)
signal card_hovered(card_node: Control)
signal card_unhovered(card_node: Control)
signal card_hover_started(card_node: Control)
signal card_hover_ended(card_node: Control)

const CARD_W := 180
const CARD_H := 252

enum DisplayMode { FULL, ART_ONLY, ART_NO_CHROME }

var hogwarts_data: Dictionary = {}
var display_mode: DisplayMode = DisplayMode.FULL
var hover_lift_enabled: bool = true
var card_id: String = ""
var instance_id: String = ""
var is_selectable: bool = true
var _last_click_time_msec: int = 0
var is_highlighted: bool = false
var _is_hovering: bool = false
var _original_scale: Vector2 = Vector2.ONE
var _fit_size: Vector2 = Vector2.ZERO

var card_panel: Panel
var card_image: TextureRect
var name_label: Label
var cost_badge: Label
var cost_bg: Panel
var desc_label: RichTextLabel


func _ready() -> void:
	auto_position_enabled = false
	if _fit_size == Vector2.ZERO and custom_minimum_size == Vector2.ZERO:
		custom_minimum_size = Vector2(CARD_W, CARD_H)
	if _fit_size == Vector2.ZERO and anchor_left == anchor_right and anchor_top == anchor_bottom:
		if size == Vector2.ZERO:
			size = custom_minimum_size
	_build_ui()
	if _fit_size != Vector2.ZERO:
		_apply_fit_size()
	super._ready()
	mouse_filter = Control.MOUSE_FILTER_STOP
	mouse_entered.connect(_on_mouse_entered)
	mouse_exited.connect(_on_mouse_exited)
	if not _parent_is_deck():
		gui_input.connect(_on_gui_input)


func _parent_is_deck() -> bool:
	return get_parent() is Deck


func update_display() -> void:
	if is_ready and not hogwarts_data.is_empty():
		_apply_setup()


func _build_ui() -> void:
	# Main card panel
	card_panel = Panel.new()
	card_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	card_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var default_style := StyleBoxFlat.new()
	default_style.bg_color = Color(0.08, 0.08, 0.12, 0.95)
	default_style.border_color = Color(0.4, 0.4, 0.4)
	default_style.set_border_width_all(3)
	default_style.set_corner_radius_all(10)
	default_style.shadow_color = Color(0, 0, 0, 0.4)
	default_style.shadow_size = 4
	card_panel.add_theme_stylebox_override("panel", default_style)
	add_child(card_panel)
	
	# Card image (fills most of the card)
	card_image = TextureRect.new()
	card_image.anchor_left = 0.02
	card_image.anchor_top = 0.02
	card_image.anchor_right = 0.98
	card_image.anchor_bottom = 0.98
	card_image.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
	card_image.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	card_image.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(card_image)
	
	# Name label at bottom
	name_label = Label.new()
	name_label.anchor_left = 0.05
	name_label.anchor_top = 0.85
	name_label.anchor_right = 0.95
	name_label.anchor_bottom = 0.98
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	name_label.text = "Card Name"
	name_label.add_theme_font_size_override("font_size", 12)
	name_label.add_theme_color_override("font_color", Color(0.9, 0.88, 0.8))
	name_label.clip_text = true
	name_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(name_label)
	
	# Cost badge background
	cost_bg = Panel.new()
	cost_bg.anchor_left = -0.01
	cost_bg.anchor_top = -0.01
	cost_bg.anchor_right = 0.19
	cost_bg.anchor_bottom = 0.13
	var cost_style := StyleBoxFlat.new()
	cost_style.bg_color = Color(0.15, 0.35, 0.65)
	cost_style.set_corner_radius_all(12)
	cost_style.border_color = Color(0.3, 0.5, 0.8)
	cost_style.set_border_width_all(2)
	cost_bg.add_theme_stylebox_override("panel", cost_style)
	cost_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(cost_bg)
	
	# Cost badge text
	cost_badge = Label.new()
	cost_badge.anchor_left = 0.0
	cost_badge.anchor_top = 0.0
	cost_badge.anchor_right = 0.18
	cost_badge.anchor_bottom = 0.13
	cost_badge.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cost_badge.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	cost_badge.text = "0"
	cost_badge.add_theme_font_size_override("font_size", 16)
	cost_badge.add_theme_color_override("font_color", Color(1, 1, 1))
	cost_badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(cost_badge)
	
	# Description overlay (hidden by default)
	desc_label = RichTextLabel.new()
	desc_label.visible = false
	desc_label.anchor_left = 0.05
	desc_label.anchor_top = 0.05
	desc_label.anchor_right = 0.95
	desc_label.anchor_bottom = 0.82
	desc_label.bbcode_enabled = true
	desc_label.fit_content = true
	desc_label.scroll_active = false
	desc_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(desc_label)


func setup(data: Dictionary, p_instance_id: String = "") -> void:
	hogwarts_data = data
	card_id = data.get("id", hogwarts_data.get("villain_id", ""))
	instance_id = p_instance_id
	if instance_id == "":
		instance_id = card_id

	if not is_node_ready():
		call_deferred("_apply_setup")
		return
	_apply_setup()


func set_display_mode(mode: DisplayMode) -> void:
	display_mode = mode
	if is_node_ready():
		_apply_chrome_visibility()


func set_hover_lift(enabled: bool) -> void:
	hover_lift_enabled = enabled


func fit_to_size(sz: Vector2) -> void:
	_fit_size = sz
	_apply_fit_size()


func _apply_fit_size() -> void:
	var sz: Vector2 = _fit_size
	if sz == Vector2.ZERO:
		return
	custom_minimum_size = sz
	size = sz


func _apply_setup() -> void:
	if hogwarts_data.is_empty():
		return
	var data: Dictionary = hogwarts_data

	var tex: Texture2D = load_texture_from_data(data)
	var has_art: bool = tex != null
	if has_art and card_image:
		card_image.texture = tex
	elif name_label:
		name_label.visible = display_mode == DisplayMode.FULL
		name_label.text = data.get("name", "Unknown")

	if not has_art and display_mode == DisplayMode.FULL:
		var cost: int = data.get("cost", 0)
		if cost_badge:
			cost_badge.text = str(cost)
		if cost_bg:
			cost_bg.visible = cost > 0
		if cost_badge:
			cost_badge.visible = cost > 0

	_apply_chrome_visibility()
	_set_type_color(data.get("type", ""))


func _apply_chrome_visibility() -> void:
	var show_text_chrome: bool = display_mode == DisplayMode.FULL
	if name_label:
		name_label.visible = show_text_chrome and card_image.texture == null
	if cost_badge:
		cost_badge.visible = show_text_chrome
	if cost_bg:
		cost_bg.visible = show_text_chrome
	_apply_art_bounds(not show_text_chrome)
	if card_panel:
		var style := card_panel.get_theme_stylebox("panel") as StyleBoxFlat
		if style:
			match display_mode:
				DisplayMode.ART_NO_CHROME:
					style.bg_color = Color(0, 0, 0, 0)
					style.set_border_width_all(0)
					style.shadow_size = 0
				DisplayMode.ART_ONLY:
					style.bg_color = Color(0, 0, 0, 0)
					style.set_border_width_all(0)
					style.shadow_size = 0
				_:
					style.bg_color = Color(0.08, 0.08, 0.12, 0.95)
					style.set_border_width_all(3)
					style.shadow_size = 4


func _apply_art_bounds(fill_card: bool) -> void:
	if card_image == null:
		return
	var inset: float = 0.0 if fill_card else 0.02
	card_image.anchor_left = inset
	card_image.anchor_top = inset
	card_image.anchor_right = 1.0 - inset
	card_image.anchor_bottom = 1.0 - inset
	card_image.offset_left = 0.0
	card_image.offset_top = 0.0
	card_image.offset_right = 0.0
	card_image.offset_bottom = 0.0


static func load_texture_from_data(data: Dictionary) -> Texture2D:
	var img: String = data.get("image", "")
	if img == "":
		return null
	var path: String = "res://images/%s" % img
	if not ResourceLoader.exists(path):
		return null
	return load(path) as Texture2D


func get_card_data() -> Dictionary:
	return hogwarts_data


func get_card_instance_id() -> String:
	return instance_id


func set_interactive(enabled: bool) -> void:
	set_selectable(enabled)


func _set_type_color(card_type: String) -> void:
	if display_mode != DisplayMode.FULL:
		return
	var border_color = Color(0.4, 0.4, 0.4)
	match card_type:
		"spell":
			border_color = Color(0.3, 0.5, 0.9)
		"ally":
			border_color = Color(0.2, 0.8, 0.3)
		"item":
			border_color = Color(0.9, 0.7, 0.1)
		"villain", "villain-creature":
			border_color = Color(0.8, 0.15, 0.15)
		"dark_arts":
			border_color = Color(0.5, 0.1, 0.5)
		"location":
			border_color = Color(0.6, 0.4, 0.2)
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.08, 0.08, 0.12, 0.95)
	style.border_color = border_color
	style.set_border_width_all(3)
	style.set_corner_radius_all(10)
	style.shadow_color = Color(0, 0, 0, 0.4)
	style.shadow_size = 4
	card_panel.add_theme_stylebox_override("panel", style)


func set_highlight(enabled: bool, accent: Color = Color(1, 0.9, 0.2)) -> void:
	is_highlighted = enabled
	var style := card_panel.get_theme_stylebox("panel") as StyleBoxFlat
	if style == null:
		return
	if enabled:
		style.shadow_color = Color(accent.r, accent.g, accent.b, 0.6)
		style.shadow_size = 8
	else:
		style.shadow_color = Color(0, 0, 0, 0.4)
		style.shadow_size = 4 if display_mode == DisplayMode.FULL else 0


func set_selectable(enabled: bool) -> void:
	is_selectable = enabled
	mouse_filter = Control.MOUSE_FILTER_STOP if enabled else Control.MOUSE_FILTER_IGNORE
	modulate.a = 1.0 if enabled else 0.5


func _on_mouse_entered() -> void:
	_is_hovering = true
	card_hovered.emit(self)
	card_hover_started.emit(self)
	if not hover_lift_enabled:
		return
	var hover_scale: float = 1.05 if display_mode != DisplayMode.FULL else 1.15
	var tween = create_tween()
	tween.tween_property(self, "scale", _original_scale * hover_scale, 0.15).set_ease(Tween.EASE_OUT)
	# Move to front so it renders on top
	var parent = get_parent()
	if parent:
		parent.move_child(self, parent.get_child_count() - 1)
	z_index = 10


func _on_mouse_exited() -> void:
	_is_hovering = false
	card_unhovered.emit(self)
	card_hover_ended.emit(self)
	if not hover_lift_enabled:
		return
	var tween = create_tween()
	tween.tween_property(self, "scale", _original_scale, 0.15).set_ease(Tween.EASE_OUT)
	z_index = 0


func _on_gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if is_selectable:
			var now: int = Time.get_ticks_msec()
			if now - _last_click_time_msec < 350:
				card_double_clicked.emit(self)
				_last_click_time_msec = 0
			else:
				card_clicked.emit(self)
				_last_click_time_msec = now
			var tween = create_tween()
			tween.tween_property(self, "scale", Vector2(0.95, 0.95), 0.05)
			tween.tween_property(self, "scale", _original_scale, 0.1)
			accept_event()


## Animate this card flying to a target position, then queue_free.
func animate_to(target_pos: Vector2, duration: float = 0.3, callback: Callable = Callable()) -> void:
	var tween = create_tween()
	tween.tween_property(self, "position", target_pos, duration).set_ease(Tween.EASE_IN)
	tween.tween_property(self, "modulate:a", 0.0, duration * 0.5)
	if callback.is_valid():
		tween.tween_callback(callback)
	tween.tween_callback(queue_free)


## Get a brief description of what this card does.
func get_effect_description() -> String:
	return hogwarts_data.get("description", "")
