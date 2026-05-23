import type { HogwartsGameState } from '../../engine/types';
import { getHeroName } from '../components/CardFrame';
import { GameIcon } from '../components/GameIcon';
import { HudStat } from '../components/HudStat';

interface BoardHeaderProps {
  G: HogwartsGameState;
  playerId: string;
  unassigned: number;
  showLog: boolean;
  onMenu?: () => void;
  onHelp: () => void;
  onToggleLog: () => void;
}

export function BoardHeader({
  G,
  playerId,
  unassigned,
  showLog,
  onMenu,
  onHelp,
  onToggleLog,
}: BoardHeaderProps) {
  const player = G.players[playerId];
  if (!player) return null;

  const phaseLabel = G.currentPhase.replace(/_/g, ' ');
  const stunned = player.isStunned;

  return (
    <header className="top-bar">
      <div className="top-bar__left">
        <span className="phase-badge">{phaseLabel}</span>
        <span>
          Turn <strong>{G.turnNumber}</strong>
        </span>
        <span className="hero">{getHeroName(player.characterId)}</span>
        <span className="game-tag">Game {G.gameNumber}</span>
      </div>
      <div className="top-bar__center">
        <HudStat icon="hp" variant="hp" value={player.health} />
        <HudStat
          icon="attack"
          variant="atk"
          value={player.attackTokens}
          sub={unassigned > 0 ? `(${unassigned} free)` : undefined}
          hot={unassigned > 0}
        />
        <HudStat icon="gal" variant="gal" value={player.moneyTokens} />
        {stunned && (
          <span className="hud-stat hud-stat--stun">
            <GameIcon name="warning" size={14} />
            <span className="hud-stat__val">Stunned</span>
          </span>
        )}
      </div>
      <div className="top-bar__right">
        {onMenu && (
          <button type="button" className="top-bar__menu" onClick={onMenu}>
            Menu
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          onClick={onHelp}
          title="Help (?)"
          aria-label="Help"
        >
          <GameIcon name="help" size={16} />
        </button>
        <button
          type="button"
          className={showLog ? 'active' : ''}
          onClick={onToggleLog}
          aria-expanded={showLog}
          aria-label="Log"
        >
          <GameIcon name="log" size={16} />
        </button>
      </div>
    </header>
  );
}
