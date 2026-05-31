import type { HogwartsGameState } from '../../engine/types';
import { getCardInstance } from '../../engine/gameState';
import { resolveCardName } from '../components/CardFrame';

export interface InPlayStack {
  cardId: string;
  instanceIds: string[];
  representativeId: string;
}

export function cardNamesFromInstances(state: HogwartsGameState, instanceIds: string[]): string[] {
  return instanceIds
    .map((id) => {
      const inst = getCardInstance(state, id);
      return inst ? resolveCardName(state, inst) : null;
    })
    .filter((name): name is string => name != null);
}

export function groupCardLabels(names: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count }));
}

/** One tile per card type; preserves first-seen order in play area. */
export function groupInPlayStacks(state: HogwartsGameState, playArea: string[]): InPlayStack[] {
  const order: string[] = [];
  const groups = new Map<string, string[]>();

  for (const id of playArea) {
    const inst = getCardInstance(state, id);
    if (!inst) continue;
    const { cardId } = inst;
    if (!groups.has(cardId)) {
      order.push(cardId);
      groups.set(cardId, []);
    }
    groups.get(cardId)!.push(id);
  }

  return order.map((cardId) => {
    const instanceIds = groups.get(cardId)!;
    return {
      cardId,
      instanceIds,
      representativeId: instanceIds[0]!,
    };
  });
}
