const SESSION_KEY = 'hogwarts.session';

export interface SessionMeta {
  matchId: string;
  playerId: string;
  numPlayers: number;
  gameNumber: number;
  lastSeen: number;
}

export function readSession(): SessionMeta | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionMeta;
  } catch {
    return null;
  }
}

export function writeSession(meta: Omit<SessionMeta, 'lastSeen'>): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ ...meta, lastSeen: Date.now() } satisfies SessionMeta),
  );
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}
