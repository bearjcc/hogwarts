class_name GameOverDialog
extends CanvasLayer

signal main_menu_requested

var _title: Label
var _subtitle: Label


func _ready() -> void:
	layer = 120
	_build_ui()
	visible = false


func _build_ui() -> void:
	var backdrop := ColorRect.new()
	backdrop.set_anchors_preset(Control.PRESET_FULL_RECT)
	backdrop.color = Color(0, 0, 0, 0.78)
	backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(backdrop)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)

	var panel := PanelContainer.new()
	panel.custom_minimum_size = Vector2(360, 180)
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.07, 0.09, 0.13, 0.98)
	style.set_corner_radius_all(10)
	style.set_content_margin_all(16)
	panel.add_theme_stylebox_override("panel", style)
	center.add_child(panel)

	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 12)
	panel.add_child(body)

	_title = Label.new()
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.add_theme_font_size_override("font_size", 22)
	body.add_child(_title)

	_subtitle = Label.new()
	_subtitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_subtitle.add_theme_font_size_override("font_size", 12)
	_subtitle.add_theme_color_override("font_color", Color(0.75, 0.72, 0.68, 1))
	body.add_child(_subtitle)

	var menu_btn := Button.new()
	menu_btn.text = "Main Menu"
	menu_btn.pressed.connect(_on_menu_pressed)
	body.add_child(menu_btn)


func show_result(victory: bool, game_number: int = 1) -> void:
	if victory:
		_title.text = "Victory!"
		_title.add_theme_color_override("font_color", Color(0.95, 0.82, 0.25, 1))
		_subtitle.text = "Game %d complete." % game_number
	else:
		_title.text = "Defeat"
		_title.add_theme_color_override("font_color", Color(0.92, 0.35, 0.32, 1))
		_subtitle.text = "The location was lost."
	visible = true


func _on_menu_pressed() -> void:
	main_menu_requested.emit()
