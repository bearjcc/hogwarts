## Autoload singleton that loads all JSON data files at startup.
## Provides lookup methods for card data, villain data, dark arts events, etc.
## All data lookups go through this manager.
extends Node

## Card database: card_id -> Dictionary (raw JSON data)
var card_database: Dictionary = {}
## Villain database: villain_id -> Dictionary
var villain_database: Dictionary = {}
## Dark Arts database: dark_art_id -> Dictionary
var dark_arts_database: Dictionary = {}
## Location database: location_id -> Dictionary
var location_database: Dictionary = {}
## Hero database: hero_id -> Dictionary
var hero_database: Dictionary = {}
## Proficiency database: prof_id -> Dictionary
var proficiency_database: Dictionary = {}
## House Dice database: dice_id -> Dictionary
var house_dice_database: Dictionary = {}
## Campaign configuration: parsed from campaign.json
var campaign_config: Dictionary = {}


func _ready() -> void:
	load_all_data()


## Load all JSON data files from the data/ directory.
func load_all_data() -> void:
	_load_cards()
	_load_villains()
	_load_dark_arts()
	_load_locations()
	_load_heroes()
	_load_proficiencies()
	_load_house_dice()
	_load_campaign()


# --- Card Loading ---

func _load_cards() -> void:
	card_database.clear()
	_merge_json_into("res://data/cards/starters.json", card_database)
	_merge_json_into("res://data/cards/market.json", card_database)


# --- Individual Data Loaders ---

func _load_villains() -> void:
	villain_database.clear()
	_merge_json_into("res://data/villains/villains.json", villain_database)


func _load_dark_arts() -> void:
	dark_arts_database.clear()
	_merge_json_into("res://data/dark_arts/dark_arts.json", dark_arts_database)


func _load_locations() -> void:
	location_database.clear()
	_merge_json_into("res://data/locations/locations.json", location_database)


func _load_heroes() -> void:
	hero_database.clear()
	_merge_json_into("res://data/heroes/heroes.json", hero_database)


func _load_proficiencies() -> void:
	proficiency_database.clear()
	_merge_json_into("res://data/heroes/proficiencies.json", proficiency_database)


func _load_house_dice() -> void:
	house_dice_database.clear()
	_merge_json_into("res://data/heroes/house_dice.json", house_dice_database)


func _load_campaign() -> void:
	campaign_config = _load_json_file("res://data/campaign/campaign.json")


# --- Generic JSON Helpers ---

## Load a JSON file and return its data as a Dictionary.
func _load_json_file(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		push_warning("DataManager: File not found: %s" % path)
		return {}
	var file: FileAccess = FileAccess.open(path, FileAccess.READ)
	if file == null:
		push_error("DataManager: Failed to open: %s" % path)
		return {}
	var json: JSON = JSON.new()
	var err: int = json.parse(file.get_as_text())
	file.close()
	if err != OK:
		push_error("DataManager: JSON parse error in %s: %s" % [path, json.get_error_message()])
		return {}
	if json.data == null:
		return {}
	return json.data


## Merge all top-level keys from a JSON file into a target dictionary.
func _merge_json_into(path: String, target: Dictionary) -> void:
	var data: Dictionary = _load_json_file(path)
	for key in data:
		target[key] = data[key]


# --- Public Lookup Methods ---

## Get raw card data by card_id.
func get_card(card_id: String) -> Dictionary:
	return card_database.get(card_id, {})


## Get raw villain data by villain_id.
func get_villain(villain_id: String) -> Dictionary:
	return villain_database.get(villain_id, {})


## Get raw dark arts event data by dark_art_id.
func get_dark_art(dark_art_id: String) -> Dictionary:
	return dark_arts_database.get(dark_art_id, {})


## Get raw location data by location_id.
func get_location(location_id: String) -> Dictionary:
	return location_database.get(location_id, {})


## Get raw hero data by hero_id.
func get_hero(hero_id: String) -> Dictionary:
	return hero_database.get(hero_id, {})


## Get raw proficiency data by prof_id.
func get_proficiency(prof_id: String) -> Dictionary:
	return proficiency_database.get(prof_id, {})


## Get raw house dice data by dice_id.
func get_house_dice(dice_id: String) -> Dictionary:
	return house_dice_database.get(dice_id, {})


## Get campaign game configuration by game number (1-15).
func get_campaign_game(game_number: int) -> Dictionary:
	var games: Array = campaign_config.get("games", [])
	for game in games:
		if game.get("number", 0) == game_number:
			return game
	return {}


## Get all cards that belong to a specific set (e.g., "game1", "game2").
func get_cards_by_set(set_id: String) -> Array:
	var result: Array = []
	for card_id in card_database:
		var card: Dictionary = card_database[card_id]
		var sets: Array = card.get("set", [])
		if sets.has(set_id):
			result.append(card)
	return result


## Get the starting deck card IDs for a hero.
## Returns an array of card_id strings (with duplicates for quantity).
func get_starting_deck(hero_id: String) -> Array:
	var hero: Dictionary = get_hero(hero_id)
	if hero.is_empty():
		return []
	var starter_cards: Array = hero.get("starter_cards", [])
	var result: Array = []
	for entry in starter_cards:
		var card_id: String = entry.get("card_id", "")
		var quantity: int = entry.get("quantity", 1)
		for i in range(quantity):
			result.append(card_id)
	return result


## Build the market deck for a given game number.
## Returns card IDs with duplicates based on quantity.
func build_market_deck(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	if game_config.is_empty():
		return []
	var sets: Array = game_config.get("market_card_sets", [])
	var result: Array = []
	for card_id in card_database:
		var card: Dictionary = card_database[card_id]
		var card_sets: Array = card.get("set", [])
		# Check if card belongs to any of the game's sets
		var matches: bool = false
		for s in card_sets:
			if sets.has(s):
				matches = true
				break
		if not matches:
			continue
		# Skip starter-only cards (cost 0 with no set, or hero-specific)
		if card.get("cost", 0) == 0 and card.get("hero", null) != null:
			continue
		var quantity: int = card.get("quantity", 1)
		for i in range(quantity):
			result.append(card_id)
	return result


## Build the dark arts deck for a given game number.
## Returns card IDs from the campaign config's explicit deck list.
func build_dark_arts_deck(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("dark_arts_deck", []).duplicate()


## Build the villain deck for a given game number.
## Returns villain IDs from the campaign config's villain pool.
func build_villain_deck(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("villain_pool", []).duplicate()


## Build the location deck for a given game number.
## Returns location IDs from the campaign config's location pool.
func build_location_deck(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("location_pool", []).duplicate()


## Get the number of villain slots for a given game number.
func get_villain_slots(game_number: int) -> int:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("villain_slots", 1)


## Get the hero IDs available for a given game number.
func get_hero_ids_for_game(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("hero_ids", [])


## Get the proficiency pool for a given game number.
func get_proficiency_pool(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("proficiency_pool", [])


## Get the number of proficiencies each player can select.
func get_proficiency_count(game_number: int) -> int:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("proficiency_count", 0)


## Check if house dice are available for a given game.
func is_house_dice_available(game_number: int) -> bool:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("house_dice_available", false)


## Get the house dice pool for a given game.
func get_house_dice_pool(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("house_dice_pool", [])


## Get the special rules for a given game.
func get_special_rules(game_number: int) -> Array:
	var game_config: Dictionary = get_campaign_game(game_number)
	return game_config.get("special_rules", [])
