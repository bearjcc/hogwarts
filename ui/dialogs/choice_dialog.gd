class_name ChoiceDialog
extends CanvasLayer

signal option_chosen(option_index: int)

var _panel: PanelContainer
var _buttons: Array[Button] = []


func _ready() -> void:
	layer = 110
	_build_ui()
	visible = false


func _build_ui() -> void:
	var backdrop := ColorRect.new()
	backdrop.set_anchors_preset(Control.PRESET_FULL_RECT)
	backdrop.color = Color(0, 0, 0, 0.65)
	backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(backdrop)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)

	_panel = PanelContainer.new()
	_panel.custom_minimum_size = Vector2(320, 120)
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.08, 0.1, 0.14, 0.98)
	style.set_corner_radius_all(8)
	style.set_content_margin_all(12)
	_panel.add_theme_stylebox_override("panel", style)
	center.add_child(_panel)

	var body := VBoxContainer.new()
	body.name = "Body"
	body.add_theme_constant_override("separation", 8)
	_panel.add_child(body)

	var title := Label.new()
	title.name = "Title"
	title.text = "Choose one"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 14)
	body.add_child(title)

	var row := VBoxContainer.new()
	row.name = "Options"
	row.add_theme_constant_override("separation", 6)
	body.add_child(row)


func present(options: Array, prompt: String = "Choose one") -> void:
	var body := _panel.get_node_or_null("Body") as VBoxContainer
	if body == null:
		return
	var row := body.get_node_or_null("Options") as VBoxContainer
	if row == null:
		return
	for b in _buttons:
		if is_instance_valid(b):
			b.queue_free()
	_buttons.clear()
	for child in row.get_children():
		child.queue_free()

	var title: Label = body.get_node_or_null("Title") as Label
	if title:
		title.text = prompt

	for i in range(options.size()):
		var opt: Dictionary = options[i]
		var btn := Button.new()
		btn.text = opt.get("label", "Option %d" % (i + 1))
		btn.pressed.connect(_on_option_pressed.bind(i))
		row.add_child(btn)
		_buttons.append(btn)

	visible = true


func dismiss() -> void:
	visible = false


func _on_option_pressed(index: int) -> void:
	dismiss()
	option_chosen.emit(index)
