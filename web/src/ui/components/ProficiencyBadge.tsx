import { getProficiency } from '../../engine/dataManager';
import type { PlayerState } from '../../engine/types';

interface ProficiencyBadgeProps {
  player: PlayerState;
  compact?: boolean;
}

function formatCost(cost: Record<string, unknown> | undefined): string | null {
  if (!cost || Object.keys(cost).length === 0) return null;
  const parts: string[] = [];
  if (typeof cost.influence === 'number') parts.push(`${cost.influence}💰`);
  if (typeof cost.discard_spells === 'number')
    parts.push(`discard ${cost.discard_spells} spell${cost.discard_spells > 1 ? 's' : ''}`);
  if (typeof cost.discard_items === 'number')
    parts.push(`discard ${cost.discard_items} item${cost.discard_items > 1 ? 's' : ''}`);
  return parts.length > 0 ? parts.join(', ') : null;
}

export function ProficiencyBadge({ player, compact = false }: ProficiencyBadgeProps) {
  if (!player.proficiencyId) return null;
  const proficiency = getProficiency(player.proficiencyId);
  if (!proficiency) return null;

  const used = player.proficiencyUsedThisTurn && (proficiency.uses_per_turn ?? 0) > 0;
  const costLabel = formatCost(proficiency.cost as Record<string, unknown> | undefined);

  const desc = compact
    ? (proficiency.description ?? '').split('.')[0]
    : (proficiency.description ?? '');

  return (
    <span
      className={`prof-badge${used ? ' prof-badge--used' : ''}`}
      aria-label={`Proficiency: ${proficiency.name}. ${proficiency.description ?? ''}${used ? ' (used this turn)' : ''}${costLabel ? `. Cost: ${costLabel}` : ''}`}
    >
      <span className="prof-badge__icon" aria-hidden="true">
        {used ? '○' : '●'}
      </span>
      <span className="prof-badge__body">
        <span className="prof-badge__name">{proficiency.name}</span>
        {!compact && <span className="prof-badge__desc">{desc}</span>}
      </span>
    </span>
  );
}
