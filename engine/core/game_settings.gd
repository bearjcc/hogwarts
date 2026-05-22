## Loads and applies persisted display and animation preferences.
extends Node

const SETTINGS_PATH: String = "user://settings.json"

const DEFAULT_WIDTH: int = 1400
const DEFAULT_HEIGHT: int = 800

const RESOLUTION_PRESETS: Array[Vector2i] = [
	Vector2i(1280, 720),
	Vector2i(1366, 768),
	Vector2i(1400, 800),
	Vector2i(1920, 1080),
]

var window_width: int = DEFAULT_WIDTH
var window_height: int = DEFAULT_HEIGHT
var fullscreen: bool = false
var animation_speed: float = 1.0


func _ready() -> void:
	load_settings()
	call_deferred("apply")


func load_settings() -> void:
	if not FileAccess.file_exists(SETTINGS_PATH):
		return
	var file: FileAccess = FileAccess.open(SETTINGS_PATH, FileAccess.READ)
	if file == null:
		return
	var json: JSON = JSON.new()
	if json.parse(file.get_as_text()) != OK:
		file.close()
		return
	file.close()
	var data: Dictionary = json.data
	window_width = int(data.get("window_width", DEFAULT_WIDTH))
	window_height = int(data.get("window_height", DEFAULT_HEIGHT))
	fullscreen = bool(data.get("fullscreen", false))
	animation_speed = float(data.get("animation_speed", 1.0))


func save_settings() -> void:
	var data: Dictionary = {
		"window_width": window_width,
		"window_height": window_height,
		"fullscreen": fullscreen,
		"animation_speed": animation_speed,
	}
	var file: FileAccess = FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if file == null:
		push_error("GameSettings: Failed to write %s" % SETTINGS_PATH)
		return
	file.store_string(JSON.stringify(data, "\t"))
	file.close()


func apply() -> void:
	if not is_inside_tree():
		return
	var win: Window = get_tree().root
	if win == null:
		return

	if fullscreen:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
	else:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
		var size: Vector2i = _clamp_to_screen(Vector2i(window_width, window_height))
		win.size = size

	_sync_animation_speed()


func get_animation_speed() -> float:
	return animation_speed


func set_resolution(width: int, height: int) -> void:
	window_width = width
	window_height = height


func set_fullscreen(enabled: bool) -> void:
	fullscreen = enabled


func set_animation_speed(multiplier: float) -> void:
	animation_speed = clampf(multiplier, 0.25, 4.0)
	_sync_animation_speed()


func get_preset_index() -> int:
	var current := Vector2i(window_width, window_height)
	for i in RESOLUTION_PRESETS.size():
		if RESOLUTION_PRESETS[i] == current:
			return i
	return -1


func apply_preset_index(index: int) -> void:
	if index < 0 or index >= RESOLUTION_PRESETS.size():
		return
	var preset: Vector2i = RESOLUTION_PRESETS[index]
	set_resolution(preset.x, preset.y)


func _sync_animation_speed() -> void:
	if not is_inside_tree():
		return
	var coordinator: Node = get_node_or_null("/root/AnimationCoordinator")
	if coordinator == null:
		return
	coordinator.set_speed(animation_speed)


func _clamp_to_screen(size: Vector2i) -> Vector2i:
	var screen_idx: int = DisplayServer.window_get_current_screen()
	var screen_size: Vector2i = DisplayServer.screen_get_size(screen_idx)
	return Vector2i(mini(size.x, screen_size.x), mini(size.y, screen_size.y))
