## Scrolling log of game events.
## Color-coded entries with auto-scroll and max entry limit.
extends Control

# --- Category Colors ---
const COLOR_DAMAGE := Color("#cc3333")
const COLOR_HEAL := Color("#44aa66")
const COLOR_PURCHASE := Color("#d4a843")
const COLOR_CARD_PLAY := Color("#4488cc")
const COLOR_DARK_ARTS := Color("#7733aa")
const COLOR_VILLAIN := Color("#992222")
const COLOR_INFO := Color("#888888")
const COLOR_SYSTEM := Color("#aaaaaa")

# --- Config ---
const MAX_ENTRIES: int = 100

# --- State ---
var _entries: Array = []

# --- Node References ---
@onready var scroll_container: ScrollContainer = $ScrollContainer
@onready var entries_container: VBoxContainer = $ScrollContainer/EntriesContainer
@onready var clear_button: Button = $ClearButton


func _ready() -> void:
	if clear_button:
		clear_button.pressed.connect(_on_clear_pressed)


## Add a log entry with a category for color coding.
func add_entry(text: String, category: String = "info") -> void:
	var color: Color = _get_category_color(category)
	var timestamp: String = _get_timestamp()
	var entry_text: String = "[color=#%s]%s[/color] %s" % [color.to_html(false), timestamp, text]

	var label: RichTextLabel = RichTextLabel.new()
	label.bbcode_enabled = true
	label.text = entry_text
	label.fit_content = true
	label.scroll_following = true
	label.custom_minimum_size = Vector2(0, 20)
	label.add_theme_font_size_override("normal_font_size", 12)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE

	if entries_container:
		entries_container.add_child(label)
		_entries.append(label)

	# Trim old entries
	while _entries.size() > MAX_ENTRIES:
		var old: RichTextLabel = _entries.pop_front() as RichTextLabel
		if old and is_instance_valid(old):
			old.queue_free()

	# Auto-scroll to bottom
	_auto_scroll.call_deferred()


## Clear all entries.
func clear_log() -> void:
	_entries.clear()
	if entries_container:
		for child in entries_container.get_children():
			entries_container.remove_child(child)
			child.queue_free()


# --- Private Methods ---

func _get_category_color(category: String) -> Color:
	match category:
		"damage":
			return COLOR_DAMAGE
		"heal":
			return COLOR_HEAL
		"purchase":
			return COLOR_PURCHASE
		"card_play":
			return COLOR_CARD_PLAY
		"dark_arts":
			return COLOR_DARK_ARTS
		"villain":
			return COLOR_VILLAIN
		"system":
			return COLOR_SYSTEM
		_:
			return COLOR_INFO


func _get_timestamp() -> String:
	var time: Dictionary = Time.get_time_dict_from_system()
	return "[%02d:%02d:%02d]" % [time.hour, time.minute, time.second]


func _auto_scroll() -> void:
	if scroll_container == null or entries_container == null or not is_inside_tree():
		return
	await get_tree().process_frame
	if not is_inside_tree() or entries_container.get_child_count() == 0:
		return
	scroll_container.ensure_control_visible(entries_container.get_child(entries_container.get_child_count() - 1) as Control)


func _on_clear_pressed() -> void:
	clear_log()
