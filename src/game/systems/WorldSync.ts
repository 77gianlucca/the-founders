/**
 * Camada "MMORPG" do jogo: sincronização com o servidor (`server/index.mjs`), evento macro global,
 * ranking global de jogadores reais e feed da rede.
 *
 * Regras de projeto:
 * - O jogo SEMPRE funciona offline. Sem servidor, os multiplicadores macro são neutros (1.0) e o
 *   balanceamento é exatamente o do single-player.
 * - Nada daqui vai para o save (`GameState`): o evento macro é estado de sessão, não progresso.
 * - Backoff: com o servidor fora do ar, tenta de novo a cada `OFFLINE_RETRY_MS` em vez de a cada
 *   save (evita spam de erros de conexão no console).
 */
import { fetchWorldState, getPlayerId, MacroEvent, syncStateToBackend, WorldStateResponse } from '../api';
import type { GameState } from '../types';

export interface MacroMultipliers {
  mrrMult: number;
  gpuCostMult: number;
  /** Φ_Macro do valuation (bíblia §3.2). Servidores antigos não mandam → 1.0. */
  valuationMult: number;
}

export type LeaderboardEntry = WorldStateResponse['leaderboard'][number];
export type FeedEntry = WorldStateResponse['feed'][number];

export interface NetworkSnapshot {
  online: boolean;
  macro: MacroEvent | null;
  leaderboard: LeaderboardEntry[];
  feed: FeedEntry[];
  playerId: string;
}

const NEUTRAL: MacroMultipliers = { mrrMult: 1, gpuCostMult: 1, valuationMult: 1 };
/** Faixa aceita para multiplicadores vindos da rede (protege a economia de dados ruins). */
const MULT_MIN = 0.5;
const MULT_MAX = 2;
const WORLD_REFRESH_MS = 20_000;
const OFFLINE_RETRY_MS = 30_000;
/** Falhas seguidas antes de considerar offline (um soluço de rede não derruba o evento). */
const FAILS_TO_OFFLINE = 2;

let activeMacro: MacroEvent | null = null;

const clampMult = (v: unknown): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 1;
  return Math.min(MULT_MAX, Math.max(MULT_MIN, n));
};

/** Multiplicadores do evento macro ativo (neutros offline). Lido por `computeEconomy` e custos. */
export function getMacroMultipliers(): MacroMultipliers {
  if (!activeMacro) return NEUTRAL;
  return {
    mrrMult: clampMult(activeMacro.mrrMult),
    gpuCostMult: clampMult(activeMacro.gpuCostMult),
    valuationMult: clampMult(activeMacro.valuationMult ?? 1),
  };
}

export function getActiveMacro(): MacroEvent | null {
  return activeMacro;
}

export interface WorldSyncCallbacks {
  /** Evento macro mudou (inclui ficar offline → `next` null). A economia deve ser recalculada. */
  onMacroChange: (next: MacroEvent | null, prev: MacroEvent | null) => void;
  /** Conectou/desconectou. */
  onOnlineChange?: (online: boolean) => void;
}

export class WorldSync {
  private online = false;
  private fails = 0;
  private retryAt = 0;
  private lastWorldFetch = -Infinity;
  private busy = false;
  private leaderboard: LeaderboardEntry[] = [];
  private feed: FeedEntry[] = [];

  constructor(private callbacks: WorldSyncCallbacks) {}

  snapshot(): NetworkSnapshot {
    return {
      online: this.online,
      macro: activeMacro,
      leaderboard: this.leaderboard,
      feed: this.feed,
      playerId: getPlayerId(),
    };
  }

  isOnline(): boolean {
    return this.online;
  }

  /** Envia o estado (chamado no autosave). Respeita o backoff quando offline. */
  async push(state: GameState): Promise<void> {
    if (this.busy || performance.now() < this.retryAt) return;
    this.busy = true;
    try {
      const macro = await syncStateToBackend(state);
      if (macro) this.succeed(macro);
      else this.fail();
    } finally {
      this.busy = false;
    }
    // Ranking/feed numa cadência mais lenta que o save.
    if (this.online && performance.now() - this.lastWorldFetch >= WORLD_REFRESH_MS) {
      void this.pullWorld();
    }
  }

  /** Busca ranking global + feed + evento macro. */
  async pullWorld(): Promise<void> {
    if (performance.now() < this.retryAt) return;
    this.lastWorldFetch = performance.now();
    const ws = await fetchWorldState();
    if (!ws) {
      this.fail();
      return;
    }
    this.leaderboard = Array.isArray(ws.leaderboard) ? ws.leaderboard.slice(0, 25) : [];
    this.feed = Array.isArray(ws.feed) ? ws.feed.slice(0, 10) : [];
    this.succeed(ws.macro ?? null);
  }

  private succeed(macro: MacroEvent | null): void {
    this.fails = 0;
    this.retryAt = 0;
    this.setOnline(true);
    this.setMacro(macro);
  }

  private fail(): void {
    this.fails++;
    if (this.fails >= FAILS_TO_OFFLINE) {
      this.retryAt = performance.now() + OFFLINE_RETRY_MS;
      this.setOnline(false);
      this.setMacro(null);
    }
  }

  private setOnline(v: boolean): void {
    if (this.online === v) return;
    this.online = v;
    this.callbacks.onOnlineChange?.(v);
  }

  private setMacro(next: MacroEvent | null): void {
    const prev = activeMacro;
    if ((prev?.id ?? null) === (next?.id ?? null)) {
      activeMacro = next; // mesmo evento: só atualiza os dados
      return;
    }
    activeMacro = next;
    this.callbacks.onMacroChange(next, prev);
  }
}
