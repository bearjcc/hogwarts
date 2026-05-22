## Headless test runner (scene entry).
## Run: godot --headless --path . res://tests/run_tests.tscn
extends Node

var _failed: int = 0
var _passed: int = 0


func _ready() -> void:
	print("=== Hogwarts Battle tests ===")
	_test_game_state_roundtrip()
	_test_phase_state_machine()
	_test_location_control_caps_at_max()
	_test_cleanup_advances_captured_location()
	_test_stun_sequence_and_recovery()
	_test_villain_replacement_waits_until_cleanup()
	_test_purchase_to_top_of_deck_passives()
	_test_condition_coverage_for_card_data()
	_test_choose_one_headless_autoresolve()
	_test_start_game_smoke()
	_test_resume_phase_sync()
	_test_hero_play_and_end_turn()
	_test_card_scene_click_contract()
	_test_hand_panel_click_contract()
	await _test_game_screen_ui_smoke()
	_print_summary()
	get_tree().quit(1 if _failed > 0 else 0)


func _assert_true(condition: bool, message: String) -> void:
	if condition:
		_passed += 1
	else:
		_failed += 1
		push_error("FAIL: %s" % message)


func _assert_false(condition: bool, message: String) -> void:
	_assert_true(not condition, message)


func _assert_eq(actual: Variant, expected: Variant, message: String) -> void:
	_assert_true(actual == expected, "%s (got %s, want %s)" % [message, str(actual), str(expected)])


func _test_game_state_roundtrip() -> void:
	var gs := GameState.new()
	gs.initialize_rng(42)
	var player := GameState.PlayerState.new()
	player.name = "Harry"
	player.character_id = "harry"
	player.health = 7
	player.attack_tokens = 3
	gs.players["harry"] = player
	gs.current_player_id = "harry"
	gs.turn_number = 2

	var copy := GameState.from_dict(gs.to_dict())
	_assert_eq(copy.players["harry"].health, 7, "roundtrip player health")
	_assert_eq(copy.players["harry"].attack_tokens, 3, "roundtrip attack tokens")
	_assert_eq(copy.turn_number, 2, "roundtrip turn number")
	_assert_eq(copy.rng_seed, 42, "roundtrip rng seed")


func _test_phase_state_machine() -> void:
	var gs := GameState.new()
	var fsm := PhaseStateMachine.new()
	fsm.initialize(gs)
	_assert_true(fsm.transition_to(PhaseStateMachine.DARK_ARTS), "SETUP -> DARK_ARTS")
	_assert_true(fsm.transition_to(PhaseStateMachine.VILLAIN_PHASE), "DARK_ARTS -> VILLAIN")
	_assert_true(fsm.transition_to(PhaseStateMachine.HERO_ACTION), "VILLAIN -> HERO")
	_assert_true(fsm.transition_to(PhaseStateMachine.CLEANUP), "HERO -> CLEANUP")
	_assert_false(fsm.transition_to(PhaseStateMachine.SETUP), "invalid CLEANUP -> SETUP")


func _test_location_control_caps_at_max() -> void:
	var gs := GameState.new()
	gs.current_location = GameState.LocationState.new()
	gs.current_location.location_id = "test_location"
	gs.current_location.max_control = 5
	gs.current_location.current_control = 4

	var resolver := EffectResolver.new()
	resolver.resolve({
		"type": "add_location_control",
		"params": {"amount": 3}
	}, {"source": "test"}, gs)

	_assert_eq(gs.current_location.current_control, 5, "location control ignores overflow")

	gs.current_location.current_control = 4
	var queue := ActionQueue.new(gs)
	queue.execute_immediate(ActionQueue.AddControlAction.new(3))
	_assert_eq(gs.current_location.current_control, 5, "queued location control caps at max")
	queue.undo_last()
	_assert_eq(gs.current_location.current_control, 4, "queued capped control undo restores previous value")


func _test_cleanup_advances_captured_location() -> void:
	var tc := _build_cleanup_turn_controller()
	var gs: GameState = tc.game_state
	gs.location_deck = ["hagridshut"]
	gs.current_location.current_control = gs.current_location.max_control

	tc.end_turn()

	_assert_false(gs.is_game_over, "full location does not lose while location deck remains")
	_assert_eq(gs.location_discard, ["castlegates"], "captured location is discarded")
	_assert_eq(gs.current_location.location_id, "hagridshut", "next location is revealed")
	_assert_eq(gs.current_location.current_control, 0, "revealed location starts with no control")

	tc = _build_cleanup_turn_controller()
	gs = tc.game_state
	gs.current_location.current_control = gs.current_location.max_control

	tc.end_turn()

	_assert_true(gs.is_game_over, "full final location loses the game")
	_assert_false(gs.is_victory, "location exhaustion is a loss")


func _test_stun_sequence_and_recovery() -> void:
	var gs := GameState.new()
	gs.initialize_rng(11)
	var player := GameState.PlayerState.new()
	player.name = "Harry"
	player.character_id = "harry"
	player.health = 2
	player.max_health = 10
	player.attack_tokens = 3
	player.money_tokens = 4
	for i in range(5):
		var card := gs.create_card_instance("test_card_%d" % i)
		card.owner_player = "harry"
		card.zone = "hand"
		player.hand.append(card.instance_id)
	gs.players["harry"] = player
	gs.current_player_id = "harry"
	gs.current_location = GameState.LocationState.new()
	gs.current_location.location_id = "castlegates"
	gs.current_location.max_control = 5
	gs.current_location.current_control = 1

	var resolver := EffectResolver.new()
	resolver.resolve({
		"type": "deal_damage",
		"params": {"amount": 3, "target": "active_player"}
	}, {"source": "test", "source_player_id": "harry"}, gs)

	_assert_true(player.is_stunned, "damage to zero stuns hero")
	_assert_eq(player.health, 0, "stunned hero stays at zero this turn")
	_assert_eq(player.attack_tokens, 0, "stun discards attack tokens")
	_assert_eq(player.money_tokens, 0, "stun discards influence tokens")
	_assert_eq(player.hand.size(), 3, "stun discards half hand rounded down")
	_assert_eq(player.discard.size(), 2, "stunned cards move to discard")
	_assert_eq(gs.current_location.current_control, 2, "stun adds one location control")

	resolver.resolve({
		"type": "heal",
		"params": {"amount": 5, "target": "active_player"}
	}, {"source": "test", "source_player_id": "harry"}, gs)
	resolver.resolve({
		"type": "deal_damage",
		"params": {"amount": 1, "target": "active_player"}
	}, {"source": "test", "source_player_id": "harry"}, gs)
	_assert_eq(player.health, 0, "stunned hero ignores more health changes")
	_assert_eq(player.discard.size(), 2, "stun does not repeat in same turn")
	_assert_eq(gs.current_location.current_control, 2, "stun control is added once")

	var tc := _build_cleanup_turn_controller()
	var cleanup_player: GameState.PlayerState = tc.game_state.get_player("harry")
	cleanup_player.health = 0
	cleanup_player.max_health = 10
	cleanup_player.is_stunned = true

	tc.end_turn()

	_assert_false(tc.game_state.is_game_over, "stun is not an instant loss")
	_assert_false(cleanup_player.is_stunned, "stunned hero recovers at active turn cleanup")
	_assert_eq(cleanup_player.health, 10, "stunned hero recovers to max health")


func _test_villain_replacement_waits_until_cleanup() -> void:
	var tc := _build_cleanup_turn_controller()
	var gs: GameState = tc.game_state
	var player: GameState.PlayerState = gs.get_player("harry")
	player.attack_tokens = 1
	gs.villain_deck = ["quirrell"]
	var villain := GameState.VillainState.new()
	villain.villain_id = "dracomalfoy"
	villain.max_hp = 1
	villain.current_hp = 1
	villain.is_active = true
	gs.active_villains = [villain]

	_assert_true(tc.attack_villain_with_amount("harry", 0, 1), "defeat villain with assigned attack")
	_assert_false(gs.active_villains[0].is_active, "defeated villain stays inactive until cleanup")
	_assert_eq(gs.active_villains[0].villain_id, "dracomalfoy", "defeated villain is not replaced immediately")
	_assert_eq(gs.villain_deck, ["quirrell"], "next villain remains in deck until cleanup")

	tc.end_turn()

	_assert_eq(gs.villain_discard, ["dracomalfoy"], "defeated villain moves to discard at cleanup")
	_assert_eq(gs.active_villains[0].villain_id, "quirrell", "next villain reveals at cleanup")
	_assert_true(gs.active_villains[0].is_active, "replacement villain is active")
	_assert_false(gs.is_game_over, "replacement villain prevents premature victory")

	tc = _build_cleanup_turn_controller()
	gs = tc.game_state
	player = gs.get_player("harry")
	player.attack_tokens = 1
	gs.villain_deck = []
	villain = GameState.VillainState.new()
	villain.villain_id = "dracomalfoy"
	villain.max_hp = 1
	villain.current_hp = 1
	villain.is_active = true
	gs.active_villains = [villain]

	_assert_true(tc.attack_villain_with_amount("harry", 0, 1), "defeat final villain")
	tc.end_turn()

	_assert_true(gs.is_game_over, "final defeated villain wins at cleanup")
	_assert_true(gs.is_victory, "final villain defeat is victory")


func _test_purchase_to_top_of_deck_passives() -> void:
	var tc := _build_cleanup_turn_controller()
	var gs: GameState = tc.game_state
	var player: GameState.PlayerState = gs.get_player("harry")
	player.money_tokens = 3
	var passive_card := gs.create_card_instance("wingardiumleviosa")
	passive_card.owner_player = "harry"
	passive_card.zone = "play_area"
	player.play_area.append(passive_card.instance_id)
	var item_card := gs.create_card_instance("quidditchgear")
	item_card.zone = "market"
	gs.market.available_cards = [item_card.instance_id]

	_assert_true(tc.buy_card("harry", 0), "buy item with matching top-deck passive")
	_assert_eq(player.deck[0], item_card.instance_id, "matching purchased item goes on top of deck")
	_assert_false(player.discard.has(item_card.instance_id), "matching purchased item skips discard")
	_assert_eq(item_card.zone, "deck", "matching purchased card zone is deck")

	tc = _build_cleanup_turn_controller()
	gs = tc.game_state
	player = gs.get_player("harry")
	player.money_tokens = 5
	passive_card = gs.create_card_instance("wingardiumleviosa")
	passive_card.owner_player = "harry"
	passive_card.zone = "play_area"
	player.play_area.append(passive_card.instance_id)
	var spell_card := gs.create_card_instance("descendo")
	spell_card.zone = "market"
	gs.market.available_cards = [spell_card.instance_id]

	_assert_true(tc.buy_card("harry", 0), "buy spell without matching item passive")
	_assert_true(player.discard.has(spell_card.instance_id), "non-matching purchased card goes to discard")
	_assert_false(player.deck.has(spell_card.instance_id), "non-matching purchased card skips deck")
	_assert_eq(spell_card.zone, "discard", "non-matching purchased card zone is discard")


func _test_condition_coverage_for_card_data() -> void:
	var gs := GameState.new()
	gs.initialize_rng(13)
	var harry := GameState.PlayerState.new()
	harry.name = "Harry"
	harry.character_id = "harry"
	harry.items_played_this_turn = 1
	harry.allies_played_this_turn = 1
	harry.health = 10
	harry.max_health = 10
	var fred := gs.create_card_instance("fredweasley")
	fred.owner_player = "harry"
	fred.zone = "play_area"
	harry.play_area.append(fred.instance_id)
	gs.players["harry"] = harry
	gs.current_player_id = "harry"
	var ron := GameState.PlayerState.new()
	ron.name = "Ron"
	ron.character_id = "ron"
	var broom := gs.create_card_instance("firebolt")
	broom.owner_player = "ron"
	broom.zone = "play_area"
	ron.play_area.append(broom.instance_id)
	var dobby := gs.create_card_instance("dobbythehouseelf")
	dobby.owner_player = "ron"
	dobby.zone = "hand"
	ron.hand.append(dobby.instance_id)
	gs.players["ron"] = ron
	var villain := GameState.VillainState.new()
	villain.villain_id = "deatheater"
	villain.is_active = true
	gs.active_villains = [villain]

	var resolver := EffectResolver.new()
	var context := {"source": "test", "source_player_id": "harry"}
	resolver.resolve(_conditional_gain_attack({"type": "ally_played_this_turn"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "card_type_played_this_turn", "card_type": "item"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "card_in_play", "card_id": "fredweasley"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "at_max_health"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "villain_in_play", "villain_id": "deatheater"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "card_in_other_player_hand", "card_id": "dobbythehouseelf"}), context, gs)
	resolver.resolve(_conditional_gain_attack({"type": "other_player_has_keyword_in_play", "keyword": "broom"}), context, gs)

	_assert_eq(harry.attack_tokens, 7, "data-backed condition types resolve true branches")


func _conditional_gain_attack(condition: Dictionary) -> Dictionary:
	return {
		"type": "conditional",
		"condition": condition,
		"then": {"type": "gain_attack", "params": {"amount": 1}}
	}


func _test_choose_one_headless_autoresolve() -> void:
	var gs := GameState.new()
	var harry := GameState.PlayerState.new()
	harry.name = "Harry"
	harry.character_id = "harry"
	gs.players["harry"] = harry
	gs.current_player_id = "harry"
	var resolver := EffectResolver.new()
	resolver.resolve({
		"type": "choose_one",
		"params": {
			"options": [
				{"label": "Gain 2 attack", "effect": {"type": "gain_attack", "params": {"amount": 2}}},
				{"label": "Gain 1 attack", "effect": {"type": "gain_attack", "params": {"amount": 1}}},
			]
		}
	}, {"source": "test", "source_player_id": "harry"}, gs)
	_assert_eq(harry.attack_tokens, 2, "headless choose_one auto-resolves first option")


func _build_cleanup_turn_controller() -> TurnController:
	var tc := TurnController.new()
	var gs := GameState.new()
	gs.initialize_rng(7)
	tc.game_state = gs
	tc.action_queue.game_state = gs
	tc.phase_machine.initialize(gs)

	var player := GameState.PlayerState.new()
	player.name = "Harry"
	player.character_id = "harry"
	gs.players["harry"] = player
	gs.current_player_id = "harry"
	gs.turn_order = ["harry"]
	gs.villain_deck = ["draco"]
	gs.dark_arts_deck = []
	gs.market.available_cards = []
	gs.current_location = GameState.LocationState.new()
	gs.current_location.location_id = "castlegates"
	gs.current_location.max_control = 5
	gs.current_location.dark_arts_to_reveal = 1

	tc.phase_machine.transition_to(PhaseStateMachine.DARK_ARTS)
	tc.phase_machine.transition_to(PhaseStateMachine.VILLAIN_PHASE)
	tc.phase_machine.transition_to(PhaseStateMachine.HERO_ACTION)
	return tc


func _test_start_game_smoke() -> void:
	var tc := TurnController.new()
	tc.start_game(1, ["harry"])
	var gs: GameState = tc.game_state
	_assert_true(gs != null, "game state created")
	_assert_eq(gs.current_player_id, "harry", "first player")
	_assert_eq(tc.phase_machine.get_current_phase(), PhaseStateMachine.HERO_ACTION, "hero phase after auto DA/villain")
	var harry: GameState.PlayerState = gs.get_player("harry")
	_assert_true(harry != null, "harry player exists")
	_assert_true(harry.hand.size() > 0 and harry.hand.size() <= 6, "opening hand remains playable")
	_assert_eq(gs.active_villains.size(), 1, "one active villain slot game 1")
	_assert_eq(gs.market.available_cards.size(), 6, "six market slots")


func _test_resume_phase_sync() -> void:
	var tc := TurnController.new()
	tc.start_game(1, ["harry"])
	tc.game_state.current_phase = PhaseStateMachine.HERO_ACTION

	var resumed := TurnController.new()
	resumed.game_state = tc.game_state
	resumed.action_queue.game_state = tc.game_state
	resumed.phase_machine.initialize(tc.game_state)
	_assert_eq(resumed.phase_machine.get_current_phase(), PhaseStateMachine.SETUP, "fresh FSM starts at SETUP")
	resumed.phase_machine.sync_to_saved_phase(tc.game_state.current_phase)
	_assert_eq(
		resumed.phase_machine.get_current_phase(),
		PhaseStateMachine.HERO_ACTION,
		"resume restores hero action phase"
	)


func _test_hero_play_and_end_turn() -> void:
	var tc := TurnController.new()
	tc.start_game(1, ["harry"])
	var gs: GameState = tc.game_state
	var harry: GameState.PlayerState = gs.get_player("harry")
	_assert_true(harry != null and not harry.hand.is_empty(), "hero has opening hand")
	_assert_eq(tc.phase_machine.get_current_phase(), PhaseStateMachine.HERO_ACTION, "ready for hero actions")

	var inst_id: String = harry.hand[0]
	var hand_before: int = harry.hand.size()
	var play_before: int = harry.play_area.size()
	_assert_true(tc.play_card("harry", inst_id), "play one hand card")
	_assert_false(harry.hand.has(inst_id), "card leaves hand")
	_assert_true(harry.play_area.has(inst_id), "card enters play area")
	_assert_eq(harry.hand.size(), hand_before - 1, "hand shrinks by one")
	_assert_eq(harry.play_area.size(), play_before + 1, "play area grows by one")

	tc.phase_machine.transition_to(PhaseStateMachine.CLEANUP)
	tc.execute_cleanup_phase()
	_assert_false(harry.play_area.has(inst_id), "cleanup clears play area")
	_assert_eq(harry.play_area.size(), 0, "play area empty after cleanup")
	_assert_eq(harry.hand.size(), 6, "cleanup draws six cards")

	tc.end_turn()
	_assert_eq(tc.phase_machine.get_current_phase(), PhaseStateMachine.HERO_ACTION, "next turn reaches hero phase")


func _test_card_scene_click_contract() -> void:
	var scene: PackedScene = load("res://game/card_scene.tscn")
	var card: Control = scene.instantiate()
	add_child(card)
	card.setup({"id": "test", "name": "Test Card"}, "test_inst")

	var clicked := {"count": 0}
	card.card_clicked.connect(func(_card: Control): clicked["count"] += 1)

	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.pressed = true
	card._on_gui_input(event)
	_assert_eq(clicked["count"], 1, "interactive card emits click")
	_assert_eq(card.mouse_filter, Control.MOUSE_FILTER_STOP, "interactive card catches mouse input")

	card.set_interactive(false)
	card._on_gui_input(event)
	_assert_eq(clicked["count"], 1, "inactive card does not emit click")
	_assert_eq(card.mouse_filter, Control.MOUSE_FILTER_IGNORE, "inactive card does not block clicks")

	var dbl := {"count": 0}
	card.set_interactive(true)
	card.card_double_clicked.connect(func(_c: Control): dbl["count"] += 1)
	card._on_gui_input(event)
	card._on_gui_input(event)
	_assert_eq(dbl["count"], 1, "card double-click emits card_double_clicked")
	_assert_true(card is Card, "card_scene extends deckbuilder Card")

	remove_child(card)
	card.queue_free()


func _test_hand_panel_click_contract() -> void:
	var scene: PackedScene = load("res://ui/panels/hand_panel.tscn")
	var hand: Control = scene.instantiate()
	add_child(hand)
	hand.display_hand([{"id": "test", "name": "Test Card"}], ["test_inst"])

	var card: Control = hand.hand_deck.get_card_nodes()[0]
	var played := {"count": 0}
	var inspected := {"count": 0}
	hand.card_play_requested.connect(func(_card: Control): played["count"] += 1)
	hand.card_inspect_requested.connect(func(_data: Dictionary, _id: String): inspected["count"] += 1)

	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.pressed = true
	card._on_gui_input(event)
	_assert_eq(hand.get_selected_card(), card, "hand card click selects card")
	card._on_gui_input(event)
	_assert_eq(inspected["count"], 1, "hand card double-click requests inspect")
	card._last_click_time_msec = 0
	card._on_gui_input(event)
	_assert_eq(played["count"], 1, "selected hand card click requests play")
	_assert_true(hand.play_selected_card(), "selected hand card can request play")
	_assert_eq(played["count"], 2, "hand emits play request for selected card")

	hand.set_interactive(false)
	_assert_eq(card.mouse_filter, Control.MOUSE_FILTER_IGNORE, "disabled hand card does not block clicks")

	remove_child(hand)
	hand.queue_free()


func _test_game_screen_ui_smoke() -> void:
	GameSession.start_new_game({"game_number": 1, "hero_ids": ["harry"]})
	var screen_scene: PackedScene = load("res://ui/screens/game_screen.tscn")
	var screen: Control = screen_scene.instantiate()
	add_child(screen)
	await get_tree().process_frame
	await get_tree().process_frame

	var player: GameState.PlayerState = GameSession.turn_controller.game_state.get_player("harry")
	_assert_eq(GameSession.turn_controller.phase_machine.get_current_phase(), PhaseStateMachine.HERO_ACTION, "game screen starts in hero action")
	_assert_true(screen._hand_panel != null and screen._hand_panel.get_child_count() > 0, "game screen has hand panel")
	_assert_true(screen._player_zone_panel != null, "game screen has player zone panel")
	_assert_false(screen._player_zone_panel.play_all_button.disabled, "Play All enabled in hero phase")
	_assert_false(screen._player_zone_panel.end_turn_button.disabled, "End Turn enabled in hero phase")
	var action_overlay: Control = screen._player_zone_panel.get_node("PlayerBand/HandZone/ActionOverlay")
	_assert_true(action_overlay.size.y <= 40.0, "action overlay does not cover hand cards")
	var legacy_layout: Control = screen.get_node_or_null("MainHBox")
	_assert_true(legacy_layout == null or not legacy_layout.visible, "legacy MainHBox does not cover rebuilt board")

	var hand_card: Control = screen._hand_panel.cards_container.get_child(0)
	_assert_eq(hand_card.mouse_filter, Control.MOUSE_FILTER_STOP, "visible hand card catches clicks")
	_assert_false(action_overlay.get_global_rect().has_point(hand_card.get_global_rect().get_center()), "hand card center is not under action overlay")
	var click_event := InputEventMouseButton.new()
	click_event.button_index = MOUSE_BUTTON_LEFT
	click_event.pressed = true
	hand_card._on_gui_input(click_event)
	_assert_eq(screen._hand_panel.get_selected_card(), hand_card, "visible hand card click selects")

	var hand_before: int = player.hand.size()
	screen._player_zone_panel.play_all_button.emit_signal("pressed")
	_assert_true(player.play_area.size() >= hand_before, "Play All button moves hand cards to play area")
	_assert_eq(player.hand.size(), 0, "Play All button empties hand")

	screen._player_zone_panel.end_turn_button.emit_signal("pressed")
	_assert_true(player.hand.size() > 0, "End Turn button advances and redraws hand")

	_assert_true(screen._market_panel != null, "game screen has market panel")
	_assert_true(screen._market_panel.grid_container.get_child_count() == 6, "market renders six slots")
	for child in screen._market_panel.grid_container.get_children():
		_assert_true(child.custom_minimum_size.x <= 108.0, "market slot width stays capped")
		_assert_true(child.custom_minimum_size.y <= 155.0, "market slot height stays capped")
		if child.get_child_count() > 0:
			var market_card: Control = child.get_child(0) as Control
			_assert_true(market_card.size.x <= child.custom_minimum_size.x + 1.0, "market card width fits slot")
			_assert_true(market_card.size.y <= child.custom_minimum_size.y + 1.0, "market card height fits slot")

	remove_child(screen)
	screen.queue_free()


func _print_summary() -> void:
	print("Passed: %d  Failed: %d" % [_passed, _failed])
