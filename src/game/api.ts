import { GameState } from './types';

const API_BASE = 'http://127.0.0.1:3001';
const PLAYER_ID_KEY = 'the_founders_player_id';

export interface MacroEvent {
  id: string;
  title: string;
  desc: string;
  mrrMult: number;
  gpuCostMult: number;
  /** Φ_Macro: multiplicador dos múltiplos de valuation (opcional). */
  valuationMult?: number;
}

export interface WorldStateResponse {
  macro: MacroEvent;
  leaderboard: Array<{
    id: string;
    handle: string;
    startupName: string;
    level: number;
    valuation: number;
    zone: string;
    contracts: number;
  }>;
  feed: Array<{ id: string; text: string; zone: string; ts: number }>;
}

export function getPlayerId(): string {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = `founder_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export async function syncStateToBackend(state: GameState): Promise<MacroEvent | null> {
  try {
    const res = await fetch(`${API_BASE}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: getPlayerId(), state }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.macro || null;
  } catch {
    return null;
  }
}

export async function postDealToFeed(text: string, zone: string): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/feed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, zone }),
    });
  } catch {
    // offline fallback
  }
}

export async function fetchWorldState(): Promise<WorldStateResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/api/world-state`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
