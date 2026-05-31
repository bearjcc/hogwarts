const SESSION_KEY = 'hogwarts.session';
const CAMPAIGN_KEY = 'hogwarts.campaign';
const EXPANSIONS_KEY = 'hogwarts.expansions';

export interface SessionMeta {
  matchId: string;
  playerId: string;
  numPlayers: number;
  gameNumber: number;
  lastSeen: number;
}

export interface CampaignProgress {
  lastCompletedGame: number;
  lastPlayedGame: number;
  lastPlayerCount: number;
}

export interface ExpansionSelection {
  base: boolean;
  monsters: boolean;
  potions: boolean;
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

export function readCampaignProgress(): CampaignProgress | null {
  try {
    const raw = localStorage.getItem(CAMPAIGN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CampaignProgress;
  } catch {
    return null;
  }
}

export function writeCampaignProgress(progress: CampaignProgress): void {
  localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
}

export function readExpansionSelection(): ExpansionSelection {
  try {
    const raw = localStorage.getItem(EXPANSIONS_KEY);
    if (!raw) return { base: true, monsters: false, potions: false };
    return JSON.parse(raw) as ExpansionSelection;
  } catch {
    return { base: true, monsters: false, potions: false };
  }
}

export function writeExpansionSelection(selection: ExpansionSelection): void {
  localStorage.setItem(EXPANSIONS_KEY, JSON.stringify(selection));
}
