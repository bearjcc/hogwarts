import { useCallback, useEffect } from 'react';
import { getCampaignGames } from '../../engine/dataManager';
import { writeCampaignProgress, readCampaignProgress } from '../sessionStorage';

const TOTAL_GAMES = getCampaignGames().length;

export function GameOverScreen({
  victory,
  gameNumber,
  numPlayers,
  onMenu,
  onRestart,
  onNextGame,
}: {
  victory: boolean;
  gameNumber: number;
  numPlayers: number;
  onMenu: () => void;
  onRestart: () => void;
  onNextGame: () => void;
}) {
  const hasNextGame = gameNumber < TOTAL_GAMES;
  const isCampaignComplete = victory && gameNumber >= TOTAL_GAMES;
  const gameConfig = getCampaignGames().find((g) => g.number === gameNumber);
  const gameName = gameConfig?.name ?? `Game ${gameNumber}`;

  useEffect(() => {
    if (victory) {
      const progress = readCampaignProgress();
      const lastCompleted = progress?.lastCompletedGame ?? 0;
      if (gameNumber > lastCompleted) {
        writeCampaignProgress({
          lastCompletedGame: gameNumber,
          lastPlayedGame: gameNumber,
          lastPlayerCount: numPlayers,
        });
      } else {
        writeCampaignProgress({
          ...(progress ?? {
            lastCompletedGame: gameNumber,
            lastPlayedGame: gameNumber,
            lastPlayerCount: numPlayers,
          }),
          lastPlayedGame: gameNumber,
          lastPlayerCount: numPlayers,
        });
      }
    }
  }, [victory, gameNumber, numPlayers]);

  const handleNextGame = useCallback(() => {
    onNextGame();
  }, [onNextGame]);

  return (
    <div className="game-over-screen" role="dialog" aria-modal="true">
      <div className="game-over-panel">
        {isCampaignComplete ? (
          <>
            <h2 className="game-over-title--victory">Campaign Complete!</h2>
            <p className="game-over-detail">
              All {TOTAL_GAMES} games conquered. The wizarding world is safe.
            </p>
          </>
        ) : victory ? (
          <>
            <h2 className="game-over-title--victory">Heroes Win!</h2>
            <p className="game-over-detail">{gameName} complete — all villains defeated.</p>
          </>
        ) : (
          <>
            <h2 className="game-over-title--defeat">Villains Win</h2>
            <p className="game-over-detail">
              {gameName} lost — the location fell to villain control.
            </p>
          </>
        )}

        <div className="game-over-actions">
          {victory && hasNextGame && (
            <button type="button" className="primary-btn" onClick={handleNextGame}>
              Next Game ({gameNumber + 1})
            </button>
          )}
          {!victory && (
            <button type="button" className="primary-btn" onClick={onRestart}>
              Try Again
            </button>
          )}
          <button type="button" onClick={onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}
