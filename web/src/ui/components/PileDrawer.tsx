import type { HogwartsGameState } from '../../engine/types';
import { getCardInstance } from '../../engine/gameState';
import { CardFrame, resolveCardImage, resolveCardName } from './CardFrame';
import { cardNamesFromInstances, groupCardLabels } from '../utils/cardListUtils';

export type PileKind = 'deck' | 'discard';

interface PileDrawerProps {
  kind: PileKind;
  G: HogwartsGameState;
  instanceIds: string[];
  onClose: () => void;
  onInspect: (image: string, alt: string) => void;
}

export function PileDrawer({ kind, G, instanceIds, onClose, onInspect }: PileDrawerProps) {
  const title = kind === 'deck' ? 'Draw pile' : 'Discard pile';
  const orderedIds = kind === 'discard' ? [...instanceIds].reverse() : instanceIds;
  const summary = groupCardLabels(cardNamesFromInstances(G, instanceIds));

  return (
    <div className="pile-drawer-host open">
      <button
        type="button"
        className="pile-drawer-backdrop open"
        onClick={onClose}
        aria-label="Close pile view"
      />
      <aside className="pile-drawer open" aria-label={title}>
        <header className="pile-drawer__head">
          <h2>{title}</h2>
          <span className="pile-drawer__count">{instanceIds.length} cards</span>
          <button type="button" className="pile-drawer__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {summary.length > 0 && (
          <p className="pile-drawer__summary" aria-label="Summary by card name">
            {summary.map(({ name, count }, i) => (
              <span key={name}>
                {i > 0 ? ' · ' : ''}
                {name}
                {count > 1 && <strong> ×{count}</strong>}
              </span>
            ))}
          </p>
        )}
        <ul className="pile-drawer__grid">
          {orderedIds.length === 0 ? (
            <li className="pile-drawer__empty">Empty</li>
          ) : (
            orderedIds.map((id, index) => {
              const inst = getCardInstance(G, id);
              if (!inst) return null;
              const image = resolveCardImage(G, inst);
              const name = resolveCardName(G, inst);
              const orderHint =
                kind === 'deck' && index === 0
                  ? 'Next draw'
                  : kind === 'discard' && index === 0
                    ? 'Top'
                    : undefined;
              return (
                <li key={id} className="pile-drawer__item">
                  {orderHint && <span className="pile-drawer__order">{orderHint}</span>}
                  <CardFrame
                    kind="portrait"
                    image={image}
                    alt={name}
                    onClick={() => onInspect(image, name)}
                    onDoubleClick={() => onInspect(image, name)}
                  />
                  <span className="pile-drawer__name">{name}</span>
                </li>
              );
            })
          )}
        </ul>
      </aside>
    </div>
  );
}
