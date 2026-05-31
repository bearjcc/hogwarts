import type { HogwartsGameState } from '../../engine/types';
import { getHeroName } from '../components/CardFrame';
import { ResourceMedallion } from '../components/ResourceMedallion';

interface BoardHeaderProps {
  G: HogwartsGameState;
  numPlayers: number;
  showLog: boolean;
  peekedPlayerId: string | null;
  onMenu?: () => void;
  onHelp: () => void;
  onToggleLog: () => void;
  onAllyClick: (playerId: string) => void;
}

function isLowHealth(health: number, maxHealth: number): boolean {
  return health <= Math.ceil(maxHealth * 0.6);
}

export function BoardHeader({
  G,
  numPlayers: _numPlayers,
  showLog,
  peekedPlayerId,
  onMenu,
  onHelp,
  onToggleLog,
  onAllyClick,
}: BoardHeaderProps) {
  void _numPlayers;
  const activePlayer = G.players[G.currentPlayerId];
  if (!activePlayer) return null;

  const stunned = activePlayer.isStunned;

  return (
    <header className="top-bar">
      <div className="ally-strip" aria-label="Party roster">
        {Object.entries(G.players).map(([id, p]) => {
          const heroName = getHeroName(p.characterId);
          const isActive = id === G.currentPlayerId;
          const isPeeked = id === peekedPlayerId;
          const danger = isLowHealth(p.health, p.maxHealth);
          return (
            <button
              key={id}
              type="button"
              className={`ally-chip${danger ? ' danger' : ''}${isActive ? ' active' : ''}${isPeeked ? ' peeked' : ''}${p.isStunned ? ' stunned' : ''}`}
              data-hero={p.characterId}
              onClick={() => onAllyClick(id)}
              aria-label={`${heroName}, ${p.health} of ${p.maxHealth} health, ${p.hand.length} cards in hand${isActive ? ', your turn' : ''}`}
            >
              {isActive && (
                <span className="ally-chip__turn" aria-hidden="true">
                  Your turn
                </span>
              )}
              <span className="ally-chip__name">{heroName}</span>
              <span className="ally-chip__stats">
                <ResourceMedallion
                  kind="heart"
                  x={p.health}
                  y={p.maxHealth}
                  ariaLabel={`${heroName} health ${p.health} of ${p.maxHealth}`}
                />
                <span className="hand-back" aria-hidden="true" title="Cards in hand">
                  {p.hand.length}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="top-bar__tools">
        {stunned && (
          <span
            className="token-pool token-pool--stun"
            style={{ fontSize: 11, color: 'var(--atk-hot)' }}
          >
            Stunned
          </span>
        )}
        <button
          type="button"
          className="seal-btn"
          onClick={onHelp}
          title="Shortcuts & help"
          aria-label="Help"
        >
          ?
        </button>
        <button
          type="button"
          className={`seal-btn${showLog ? ' active' : ''}`}
          onClick={onToggleLog}
          aria-expanded={showLog}
          aria-label="Game log"
          title="Game log"
        >
          &#x1F4DC;
        </button>
        {onMenu && (
          <button
            type="button"
            className="seal-btn"
            onClick={onMenu}
            title="Pause menu"
            aria-label="Pause menu"
          >
            &#9776;
          </button>
        )}
      </div>
    </header>
  );
}
