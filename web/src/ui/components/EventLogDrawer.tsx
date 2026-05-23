import type { LogEntry } from '../gameSelectors';

export function EventLogDrawer({
  open,
  entries,
  onClose,
}: {
  open: boolean;
  entries: LogEntry[];
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <aside className="event-log" aria-label="Event log">
      <header className="event-log__header">
        <h2>Event log</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close log">
          ×
        </button>
      </header>
      <ul className="event-log__list">
        {entries.length === 0 ? (
          <li className="event-log__empty">No events yet this session.</li>
        ) : (
          entries.map((e) => (
            <li key={e.id} className={`event-log__item event-log__item--${e.kind}`}>
              <span className="event-log__turn">T{e.turn}</span>
              {e.text}
            </li>
          ))
        )}
      </ul>
    </aside>
  );
}
