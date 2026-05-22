class_name HogwartsMarketDeck extends Deck
## Single-slot market tile: framework click routing, no drag.

func _ready() -> void:
	stack_behavior = STACK_BEHAVIOR.EXACT
	drag_behavior = DRAG_BEHAVIOR.NONE
	max_stack_size = 1
	mouse_filter = Control.MOUSE_FILTER_PASS


func set_market_card(card: Card, cell_size: Vector2) -> void:
	for child in get_children():
		if child is Card:
			remove_child(child)
			child.queue_free()
	if card != null:
		_add_card(card)
		card.auto_position_enabled = false
		if card.has_method("fit_to_size"):
			card.fit_to_size(cell_size)
		else:
			card.custom_minimum_size = cell_size
			card.size = cell_size
		card.position = Vector2.ZERO
		card.target_position = Vector2.ZERO
	_update_display()
