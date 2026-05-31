import type { HogwartsGameState, PlayerState } from '../../engine/types';
import { cardNamesFromInstances, groupCardLabels } from '../utils/cardListUtils';
import { getHeroName } from './CardFrame';
import { HeroAbilityBadge } from './HeroAbilityBadge';
import { ProficiencyBadge } from './ProficiencyBadge';

interface AllyPeekPanelProps {
  G: HogwartsGameState;
  player: PlayerState;
  open: boolean;
  onClose: () => void;
}

function CardList({ names }: { names: string[] }) {
  const grouped = groupCardLabels(names);
  if (!grouped.length) return <>—</>;
  return grouped.map(({ name, count }, i) => (
    <span key={name}>
      {i > 0 ? ' · ' : ''}
      {name}
      {count > 1 && <span className="count"> ×{count}</span>}
    </span>
  ));
}

export function AllyPeekPanel({ G, player, open, onClose }: AllyPeekPanelProps) {
  const handNames = cardNamesFromInstances(G, player.hand);
  const inPlayNames = cardNamesFromInstances(G, player.playArea);
  const heroName = getHeroName(player.characterId);

  return (
    <>
      <button
        type="button"
        className={`peek-backdrop${open ? ' open' : ''}`}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        aria-label="Close ally peek"
      />
      <div className={`peek-panel${open ? ' open' : ''}`} aria-hidden={!open}>
        <div className="peek-panel__inner">
          <div className="peek-panel__head">
            <strong>{heroName}</strong>
            <span className="peek-panel__meta">
              ♥ {player.health}/{player.maxHealth} · Deck {player.deck.length} · Discard{' '}
              {player.discard.length}
            </span>
            <button
              type="button"
              className="peek-panel__close"
              onClick={onClose}
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="peek-panel__badges">
            <HeroAbilityBadge player={player} gameNumber={G.gameNumber} compact />
            <ProficiencyBadge player={player} compact />
          </div>
          <div className="peek-panel__row">
            <span className="peek-panel__label">Hand ({player.hand.length})</span>
            <span className="peek-panel__cards">
              <CardList names={handNames} />
            </span>
          </div>
          <div className="peek-panel__row">
            <span className="peek-panel__label">In play</span>
            <span className="peek-panel__cards">
              <CardList names={inPlayNames} />
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
