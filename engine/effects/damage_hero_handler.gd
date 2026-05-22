## Handler for the deal_damage effect type.
## Damages a hero. Checks for stun at 0 health.
## Supports targets: active_player, all_players, other_players, self.
class_name DamageHeroHandler
extends EffectHandler


func resolve(effect_data: Dictionary, context: Dictionary, game_state: GameState, action_queue: ActionQueue) -> void:
	var params: Dictionary = effect_data.get("params", {})
	var amount: int = params.get("amount", 0)
	var target_spec: String = params.get("target", "active_player")

	# Check for Invisibility Cloak reduction (if the target player has one in play)
	var target_ids: Array = get_target_player_ids(target_spec, game_state, context)
	for player_id in target_ids:
		var player: GameState.PlayerState = game_state.get_player(player_id)
		if player == null:
			continue
		if player.is_stunned:
			continue

		# Check for damage reduction effects (Invisibility Cloak)
		var actual_damage: int = _calculate_damage(player, amount, game_state)

		player.health = maxi(0, player.health - actual_damage)
		EventBus.emit_event(EventBus.HERO_DAMAGED, {
			"player_id": player_id,
			"amount": actual_damage,
			"source": context.get("source", "effect")
		})

		# Check for stun (health reaches 0)
		if player.health <= 0:
			if action_queue != null:
				action_queue.execute_immediate(ActionQueue.StunHeroAction.new(player_id))
			elif game_state.stun_player(player_id):
				EventBus.emit_event(EventBus.HERO_STUNNED, {"player_id": player_id})


## Calculate actual damage after reduction effects.
func _calculate_damage(player: GameState.PlayerState, base_damage: int, game_state: GameState) -> int:
	var damage: int = base_damage
	# Check for Invisibility Cloak in play area (reduces damage by 1)
	for card_instance_id in player.play_area:
		var ci: GameState.CardInstance = game_state.get_card_instance(card_instance_id)
		if ci != null and ci.card_id == "invisibilitycloak":
			damage = maxi(0, damage - 1)
			break
	return damage


func get_description(effect_data: Dictionary) -> String:
	var amount: int = effect_data.get("params", {}).get("amount", 0)
	var target: String = effect_data.get("params", {}).get("target", "active_player")
	return "Deal %d damage to %s" % [amount, target]
