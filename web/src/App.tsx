import { Client } from 'boardgame.io/react';
import { Local, SocketIO } from 'boardgame.io/multiplayer';
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import HogwartsBattle, { type HogwartsSetupData } from './game/hogwartsBattle';
import { GameBoard } from './ui/GameBoard';
import { getCampaignGames } from './engine/dataManager';
import {
  clearSession,
  readSession,
  writeSession,
  readCampaignProgress,
  readExpansionSelection,
  writeExpansionSelection,
  type ExpansionSelection,
} from './ui/sessionStorage';
import './styles/game.css';

const SERVER = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:8000';
const USE_LOCAL = import.meta.env.VITE_USE_LOCAL !== 'false';

const CAMPAIGN_GAMES = getCampaignGames();
const TOTAL_GAMES = CAMPAIGN_GAMES.length;

const EXPANSION_RANGES: Record<keyof ExpansionSelection, { label: string; range: string }> = {
  base: { label: 'Base Game', range: 'Games 1–7' },
  monsters: { label: 'Monster Box', range: 'Games 8–11' },
  potions: { label: 'Charms & Potions', range: 'Games 12–15' },
};

function gamesForExpansions(selection: ExpansionSelection): number[] {
  const games: number[] = [];
  for (const g of CAMPAIGN_GAMES) {
    const exp = gameExpansion(g.number);
    if (selection[exp]) games.push(g.number);
  }
  return games;
}

function gameExpansion(gameNumber: number): keyof ExpansionSelection {
  if (gameNumber <= 7) return 'base';
  if (gameNumber <= 11) return 'monsters';
  return 'potions';
}

function readQueryParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    match: params.get('match'),
    player: params.get('player'),
  };
}

function MatchView({
  matchId,
  playerId,
  numPlayers,
  gameNumber,
  onMenu,
  onRestart,
  onNextGame,
}: {
  matchId: string;
  playerId: string;
  numPlayers: number;
  gameNumber: number;
  onMenu: () => void;
  onRestart: () => void;
  onNextGame: () => void;
}) {
  const Board = useCallback(
    (props: ComponentProps<typeof GameBoard>) => (
      <GameBoard {...props} onMenu={onMenu} onRestart={onRestart} onNextGame={onNextGame} />
    ),
    [onMenu, onRestart, onNextGame],
  );

  const game = useMemo(
    () => ({
      ...HogwartsBattle,
      setup: (
        ctx: Parameters<NonNullable<typeof HogwartsBattle.setup>>[0],
        setupData?: HogwartsSetupData,
      ) =>
        HogwartsBattle.setup!(ctx, {
          gameNumber,
          ...setupData,
        }),
    }),
    [gameNumber],
  );

  const AppClient = useMemo(
    () =>
      Client({
        game,
        board: Board,
        numPlayers,
        multiplayer: USE_LOCAL ? Local() : SocketIO({ server: SERVER }),
        debug: false,
      }),
    [Board, game, numPlayers],
  );

  useEffect(() => {
    writeSession({ matchId, playerId, numPlayers, gameNumber });
  }, [matchId, playerId, numPlayers, gameNumber]);

  return <AppClient matchID={matchId} playerID={playerId} />;
}

export function App() {
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [matchId, setMatchId] = useState('');
  const [playerId, setPlayerId] = useState('0');
  const [numPlayers, setNumPlayers] = useState(1);
  const [gameNumber, setGameNumber] = useState(1);
  const [joinId, setJoinId] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [savedSession, setSavedSession] = useState(() => readSession());
  const [expansions, setExpansions] = useState<ExpansionSelection>(() => readExpansionSelection());

  const campaignProgress = useMemo(() => readCampaignProgress(), []);

  useEffect(() => {
    const q = readQueryParams();
    if (q.match && q.player) {
      setMatchId(q.match);
      setPlayerId(q.player);
      setScreen('game');
    }
  }, []);

  const availableGames = useMemo(() => gamesForExpansions(expansions), [expansions]);

  const currentGameConfig = useMemo(
    () => CAMPAIGN_GAMES.find((g) => g.number === gameNumber),
    [gameNumber],
  );

  const maxPlayers = currentGameConfig?.hero_ids.length ?? 4;

  // Clamp player count when game changes
  useEffect(() => {
    setNumPlayers((prev) => Math.min(prev, maxPlayers));
  }, [maxPlayers]);

  // Clamp game number when expansions change
  useEffect(() => {
    if (!availableGames.includes(gameNumber)) {
      setGameNumber(availableGames[0] ?? 1);
    }
  }, [availableGames, gameNumber]);

  const enterGame = useCallback((id: string, pid: string, players: number, game: number) => {
    setMatchId(id);
    setPlayerId(pid);
    setNumPlayers(players);
    setGameNumber(game);
    setScreen('game');
    writeSession({ matchId: id, playerId: pid, numPlayers: players, gameNumber: game });
  }, []);

  const returnToMenu = useCallback(() => {
    setScreen('menu');
    setSavedSession(readSession());
  }, []);

  const restartGame = useCallback(() => {
    const id = `local-${Date.now()}`;
    enterGame(id, '0', numPlayers, gameNumber);
  }, [enterGame, numPlayers, gameNumber]);

  const nextGame = useCallback(() => {
    const next = gameNumber + 1;
    if (next <= TOTAL_GAMES) {
      const nextConfig = CAMPAIGN_GAMES.find((g) => g.number === next);
      const nextMax = nextConfig?.hero_ids.length ?? 4;
      const players = Math.min(numPlayers, nextMax);
      const id = `local-${Date.now()}`;
      enterGame(id, '0', players, next);
    }
  }, [enterGame, numPlayers, gameNumber]);

  const startLocal = () => {
    const id = joinId.trim() || `local-${Date.now()}`;
    enterGame(id, '0', numPlayers, gameNumber);
  };

  const joinLocal = () => {
    if (!joinId.trim()) return;
    enterGame(joinId.trim(), '1', Math.max(2, numPlayers), gameNumber);
  };

  const resumeSession = () => {
    if (!savedSession) return;
    enterGame(
      savedSession.matchId,
      savedSession.playerId,
      savedSession.numPlayers,
      savedSession.gameNumber,
    );
  };

  const createMatch = async () => {
    const res = await fetch(`${SERVER}/games/hogwarts-battle/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numPlayers }),
    });
    if (!res.ok) {
      alert('Failed to create match. Is the server running?');
      return;
    }
    const data = (await res.json()) as { matchID: string };
    enterGame(data.matchID, '0', numPlayers, gameNumber);
  };

  const toggleExpansion = (key: keyof ExpansionSelection) => {
    if (key === 'base') return; // base is always on
    setExpansions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeExpansionSelection(next);
      return next;
    });
  };

  if (screen === 'game' && matchId) {
    return (
      <div className="app-root">
        <MatchView
          matchId={matchId}
          playerId={playerId}
          numPlayers={numPlayers}
          gameNumber={gameNumber}
          onMenu={returnToMenu}
          onRestart={restartGame}
          onNextGame={nextGame}
        />
      </div>
    );
  }

  const suggestedGame = campaignProgress
    ? Math.min((campaignProgress.lastCompletedGame ?? 0) + 1, TOTAL_GAMES)
    : 1;

  return (
    <div className="main-menu">
      <header className="menu-header">
        <h1>Hogwarts Battle</h1>
        <p className="menu-tagline">Cooperative deckbuilder — web edition</p>
      </header>

      {savedSession && (
        <section className="menu-section menu-resume">
          <h2>Continue</h2>
          <p className="menu-meta">
            Match {savedSession.matchId.slice(0, 20)}
            {savedSession.matchId.length > 20 ? '…' : ''} · Player {savedSession.playerId} · Game{' '}
            {savedSession.gameNumber}
          </p>
          <button type="button" className="primary-btn" onClick={resumeSession}>
            Resume last match
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              clearSession();
              setSavedSession(null);
            }}
          >
            Clear saved session
          </button>
        </section>
      )}

      <section className="menu-section">
        <h2>New game</h2>

        <fieldset className="expansion-fieldset">
          <legend>Expansions</legend>
          {(['base', 'monsters', 'potions'] as const).map((key) => (
            <label
              key={key}
              className={`expansion-check ${key === 'base' ? 'expansion-locked' : ''}`}
            >
              <input
                type="checkbox"
                aria-label={`${EXPANSION_RANGES[key].label} (${EXPANSION_RANGES[key].range})`}
                checked={expansions[key]}
                onChange={() => toggleExpansion(key)}
                disabled={key === 'base'}
              />
              <span className="expansion-label">
                <span className="expansion-name">{EXPANSION_RANGES[key].label}</span>
                <span className="expansion-range">{EXPANSION_RANGES[key].range}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="menu-field">
          Campaign game
          <select value={gameNumber} onChange={(e) => setGameNumber(Number(e.target.value))}>
            {availableGames.map((n) => {
              const cfg = CAMPAIGN_GAMES.find((g) => g.number === n);
              const isSuggested = n === suggestedGame && campaignProgress;
              return (
                <option key={n} value={n}>
                  Game {n}: {cfg?.name ?? `Game ${n}`}
                  {isSuggested ? ' ★' : ''}
                </option>
              );
            })}
          </select>
          {campaignProgress && (
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                if (availableGames.includes(suggestedGame)) {
                  setGameNumber(suggestedGame);
                }
              }}
            >
              Jump to suggested: Game {suggestedGame}
            </button>
          )}
        </label>

        <label className="menu-field">
          Players
          <select value={numPlayers} onChange={(e) => setNumPlayers(Number(e.target.value))}>
            {Array.from({ length: maxPlayers }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        {currentGameConfig && (
          <p className="menu-meta game-info">
            Heroes: {currentGameConfig.hero_ids.join(', ')}
            {currentGameConfig.special_rules && currentGameConfig.special_rules.length > 0 && (
              <> · Rules: {currentGameConfig.special_rules.join(', ')}</>
            )}
          </p>
        )}

        <button type="button" className="primary-btn" onClick={startLocal}>
          New local game (Player 0)
        </button>
      </section>

      <section className="menu-section">
        <h2>Join match</h2>
        <div className="join-row">
          <input
            value={joinId}
            onChange={(e) => setJoinId(e.target.value)}
            placeholder="Local match ID"
            aria-label="Match ID"
          />
          <button type="button" onClick={joinLocal}>
            Join (Player 1)
          </button>
        </div>
        {!USE_LOCAL && (
          <button type="button" onClick={createMatch}>
            Create online match
          </button>
        )}
      </section>

      <section className="menu-section menu-footer">
        <button type="button" className="text-btn" onClick={() => setShowSettings(true)}>
          Settings
        </button>
      </section>

      {showSettings && (
        <div className="settings-modal" onClick={() => setShowSettings(false)}>
          <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>
            <p className="settings-stub">
              Graphics and animation settings coming soon. Session resume uses local storage only —
              full save/load is not yet implemented.
            </p>
            <button type="button" onClick={() => setShowSettings(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
