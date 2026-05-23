export function GameOverScreen({
  victory,
  gameNumber,
  onMenu,
  onRestart,
}: {
  victory: boolean;
  gameNumber: number;
  onMenu: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="game-over-screen" role="dialog" aria-modal="true">
      <div className="game-over-panel">
        <h2>{victory ? 'Heroes win!' : 'Villains win'}</h2>
        <p className="game-over-detail">
          {victory
            ? `Game ${gameNumber} complete — all villains defeated.`
            : `Game ${gameNumber} lost — the location fell to villain control.`}
        </p>
        <div className="game-over-actions">
          <button type="button" className="primary-btn" onClick={onRestart}>
            Play again
          </button>
          <button type="button" onClick={onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}
