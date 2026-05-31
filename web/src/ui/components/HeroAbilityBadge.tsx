import { getHero } from '../../engine/dataManager';
import type { PlayerState } from '../../engine/types';

interface HeroAbilityBadgeProps {
  player: PlayerState;
  gameNumber?: number;
  compact?: boolean;
}

export function HeroAbilityBadge({ player, gameNumber, compact = false }: HeroAbilityBadgeProps) {
  const hero = getHero(player.characterId);
  const ability = hero?.ability;
  if (!ability) return null;
  // Hide abilities that are not yet available for the current game number.
  if (
    ability.available_from_game != null &&
    gameNumber != null &&
    gameNumber < ability.available_from_game
  ) {
    return null;
  }

  const used = player.abilityUsedThisTurn && (ability.uses_per_turn ?? 0) > 0;

  const desc = compact ? (ability.description ?? '').split('.')[0] : (ability.description ?? '');

  return (
    <span
      className={`ability-badge${used ? ' ability-badge--used' : ''}`}
      aria-label={`Hero ability: ${ability.name}. ${ability.description ?? ''}${used ? ' (used this turn)' : ''}`}
    >
      <span className="ability-badge__icon" aria-hidden="true">
        {used ? '◇' : '◆'}
      </span>
      <span className="ability-badge__body">
        <span className="ability-badge__name">{ability.name}</span>
        {!compact && <span className="ability-badge__desc">{desc}</span>}
      </span>
    </span>
  );
}
