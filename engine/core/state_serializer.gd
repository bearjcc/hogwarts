## Serializes GameState to/from JSON files for save/load support.
## Save files are stored at user://saves/.
## Campaign progress is stored at user://campaign_progress.json.
class_name StateSerializer
extends RefCounted

const SAVE_DIR: String = "user://saves/"
const CAMPAIGN_FILE: String = "user://campaign_progress.json"
const SAVE_VERSION: int = 1


## Ensure the save directory exists.
func _init() -> void:
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)


## Save the game state to a slot.
func save_game(game_state: GameState, slot: int) -> bool:
	var path: String = SAVE_DIR + "save_%d.json" % slot
	var file: FileAccess = FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		push_error("StateSerializer: Failed to open save file: %s" % path)
		return false
	var save_data: Dictionary = {
		"version": SAVE_VERSION,
		"timestamp": Time.get_datetime_string_from_system(),
		"game_state": game_state.to_dict()
	}
	file.store_string(JSON.stringify(save_data, "\t"))
	file.close()
	EventBus.emit_event(EventBus.SAVE_COMPLETED, {"slot": slot})
	return true


## Load a game state from a slot. Returns null if failed.
func load_game(slot: int) -> GameState:
	var path: String = SAVE_DIR + "save_%d.json" % slot
	if not FileAccess.file_exists(path):
		return null
	var file: FileAccess = FileAccess.open(path, FileAccess.READ)
	if file == null:
		return null
	var json: JSON = JSON.new()
	var err: int = json.parse(file.get_as_text())
	file.close()
	if err != OK:
		push_error("StateSerializer: JSON parse error in save file: %s" % path)
		return null
	var save_data: Dictionary = json.data
	var game_state_dict: Dictionary = save_data.get("game_state", {})
	if game_state_dict.is_empty():
		return null
	var game_state: GameState = GameState.from_dict(game_state_dict)
	EventBus.emit_event(EventBus.LOAD_COMPLETED, {"slot": slot})
	return game_state


## Save campaign progress to disk.
func save_campaign_progress(progress: Dictionary) -> bool:
	var file: FileAccess = FileAccess.open(CAMPAIGN_FILE, FileAccess.WRITE)
	if file == null:
		push_error("StateSerializer: Failed to open campaign progress file")
		return false
	file.store_string(JSON.stringify(progress, "\t"))
	file.close()
	return true


## Load campaign progress from disk.
func load_campaign_progress() -> Dictionary:
	if not FileAccess.file_exists(CAMPAIGN_FILE):
		return {}
	var file: FileAccess = FileAccess.open(CAMPAIGN_FILE, FileAccess.READ)
	if file == null:
		return {}
	var json: JSON = JSON.new()
	var err: int = json.parse(file.get_as_text())
	file.close()
	if err != OK:
		return {}
	return json.data


## Get save metadata without loading the full game state.
func get_save_info(slot: int) -> Dictionary:
	var path: String = SAVE_DIR + "save_%d.json" % slot
	if not FileAccess.file_exists(path):
		return {}
	var file: FileAccess = FileAccess.open(path, FileAccess.READ)
	if file == null:
		return {}
	var json: JSON = JSON.new()
	var err: int = json.parse(file.get_as_text())
	file.close()
	if err != OK:
		return {}
	var data: Dictionary = json.data
	return {
		"slot": slot,
		"version": data.get("version", 0),
		"timestamp": data.get("timestamp", ""),
		"game_number": data.get("game_state", {}).get("game_number", 0),
		"turn_number": data.get("game_state", {}).get("turn_number", 0),
		"is_game_over": data.get("game_state", {}).get("is_game_over", false)
	}


## List all available save slots.
func list_saves() -> Array:
	var saves: Array = []
	var dir: DirAccess = DirAccess.open(SAVE_DIR)
	if dir == null:
		return saves
	dir.list_dir_begin()
	var file_name: String = dir.get_next()
	while file_name != "":
		if file_name.begins_with("save_") and file_name.ends_with(".json"):
			var num_str: String = file_name.replace("save_", "").replace(".json", "")
			var slot: int = num_str.to_int()
			if slot > 0:
				saves.append(get_save_info(slot))
		file_name = dir.get_next()
	dir.list_dir_end()
	return saves


## Delete a save file.
func delete_save(slot: int) -> bool:
	var path: String = SAVE_DIR + "save_%d.json" % slot
	if FileAccess.file_exists(path):
		var err: int = DirAccess.remove_absolute(path)
		return err == OK
	return false


## Check if a save exists in a given slot.
func has_save(slot: int) -> bool:
	return FileAccess.file_exists(SAVE_DIR + "save_%d.json" % slot)
