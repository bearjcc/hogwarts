import { Client } from 'boardgame.io/react';
import { Local } from 'boardgame.io/multiplayer';
import { SocketIO } from 'boardgame.io/multiplayer';
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import HogwartsBattle, { type HogwartsSetupData } from './game/hogwartsBattle';
import { GameBoard } from './ui/GameBoard';
import { clearSession, readSession, writeSession } from './ui/sessionStorage';
import './styles/game.css';

const SERVER = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:8000';
const USE_LOCAL = import.meta.env.VITE_USE_LOCAL !== 'false';

const HEROES = ['harry', 'ron', 'hermione', 'neville'] as const;
const GAME_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;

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
}: {
  matchId: string;
  playerId: string;
  numPlayers: number;
  gameNumber: number;
  onMenu: () => void;
  onRestart: () => void;
}) {
  const Board = useCallback(
    (props: ComponentProps<typeof GameBoard>) => (
      <GameBoard {...props} onMenu={onMenu} onRestart={onRestart} />
    ),
    [onMenu, onRestart],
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

  useEffect(() => {
    const q = readQueryParams();
    if (q.match && q.player) {
      setMatchId(q.match);
      setPlayerId(q.player);
      setScreen('game');
    }
  }, []);

  const enterGame = useCallback(
    (id: string, pid: string, players: number, game: number) => {
      setMatchId(id);
      setPlayerId(pid);
      setNumPlayers(players);
      setGameNumber(game);
      setScreen('game');
      writeSession({ matchId: id, playerId: pid, numPlayers: players, gameNumber: game });
    },
    [],
  );

  const returnToMenu = useCallback(() => {
    setScreen('menu');
  }, []);

  const restartGame = useCallback(() => {
    const id = `local-${Date.now()}`;
    enterGame(id, '0', numPlayers, gameNumber);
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
        />
      </div>
    );
  }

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
            {savedSession.matchId.length > 20 ? '…' : ''} · Player{' '}
            {savedSession.playerId} · Game {savedSession.gameNumber}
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
        <label className="menu-field">
          Players
          <select
            value={numPlayers}
            onChange={(e) => setNumPlayers(Number(e.target.value))}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="menu-field">
          Campaign game
          <select
            value={gameNumber}
            onChange={(e) => setGameNumber(Number(e.target.value))}
          >
            {GAME_NUMBERS.map((n) => (
              <option key={n} value={n}>
                Game {n}
              </option>
            ))}
          </select>
        </label>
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
        <p className="hero-list">Heroes: {HEROES.join(', ')}</p>
      </section>

      {showSettings && (
        <div className="settings-modal" onClick={() => setShowSettings(false)}>
          <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>
            <p className="settings-stub">
              Graphics and animation settings coming soon. Session resume uses local
              storage only — full save/load is not yet implemented.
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
