class_name HogwartsHandDeck extends Deck
## Edge-to-edge hand row using deckbuilder Deck click ownership.

const PORTRAIT_W_OVER_H: float = 7.0 / 10.0
const SELECT_LIFT: float = -8.0

var hand_row_h: float = 120.0
var selected_index: int = -1


func _ready() -> void:
	stack_behavior = STACK_BEHAVIOR.EXACT
	drag_behavior = DRAG_BEHAVIOR.NONE
	max_stack_size = -1
	clip_contents = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
func add_hogwarts_card(card: Card) -> void:
	_add_card(card)
	card.auto_position_enabled = false
	relayout()


func remove_hogwarts_card(card: Card) -> void:
	if card.get_parent() == self:
		remove_child(card)
	_update_display()
	emit_signal("cards_updated")


func clear_cards() -> void:
	for child in get_children():
		if child is Card:
			remove_child(child)
			child.queue_free()
	selected_index = -1
	emit_signal("cards_updated")


func get_card_nodes() -> Array:
	var out: Array = []
	for child in get_children():
		if child is Card:
			out.append(child)
	return out


func relayout() -> void:
	_update_display()


func _update_display() -> void:
	var cards_list: Array = get_card_nodes()
	var n: int = cards_list.size()
	if n == 0:
		return
	var card_h: float = hand_row_h
	var card_w: float = card_h * PORTRAIT_W_OVER_H
	var container_w: float = size.x
	if container_w > 1.0 and n * card_w > container_w:
		card_w = container_w / float(n)
	var x_off: float = 0.0
	if container_w > 1.0:
		var total_w: float = n * card_w
		x_off = maxf(0.0, (container_w - total_w) * 0.5)
	for i in range(n):
		var card: Card = cards_list[i]
		var sz := Vector2(card_w, card_h)
		if card.has_method("fit_to_size"):
			card.fit_to_size(sz)
		else:
			card.custom_minimum_size = sz
			card.size = sz
		card.scale = Vector2.ONE
		card.rotation = 0.0
		card.pivot_offset = Vector2(card_w * 0.5, card_h)
		card.position = Vector2(x_off + float(i) * card_w, SELECT_LIFT if i == selected_index else 0.0)
		card.target_position = card.position
		card.target_rotation = 0.0
		if card.has_method("set_highlight"):
			if i == selected_index:
				card.set_highlight(true, Color(0.37, 0.81, 0.48, 1))
			else:
				card.set_highlight(false)
		card.z_index = 2 if i == selected_index else 0
