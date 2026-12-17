/**
 * Micro-loop "terminal flow" (bíblia §2.1/2.4): os primeiros 0–30 s de jogo precisam de
 * recompensa variável. Cada [ESPAÇO] alimenta um combo que sobe de faixa (Flow → Hyperfocus →
 * 10x Engineer) e cada commit tem chance de ser "crítico" (×5), com pity timer para garantir
 * que a sorte não some por muito tempo.
 */
import type { GameState } from '../types';

export type FlowTierId = 'warmup' | 'flow' | 'hyper' | 'tenx';

export interface FlowTier {
  id: FlowTierId;
  label: string;
  mult: number;
}

export const COMBO_MAX = 20;
export const CRIT_CHANCE = 0.08;
export const CRIT_MULT = 5;
/** Garante um crítico a cada no máximo N commits sem crítico. */
export const CRIT_PITY = 20;

export function flowTier(combo: number): FlowTier {
  const c = Math.max(0, Math.min(COMBO_MAX, Math.floor(combo)));
  if (c >= COMBO_MAX) return { id: 'tenx', label: '10x Engineer', mult: 3.0 };
  if (c >= 10) return { id: 'hyper', label: 'Hyperfocus', mult: 2.0 };
  if (c >= 5) return { id: 'flow', label: 'Flow', mult: 1.5 };
  return { id: 'warmup', label: 'Aquecendo', mult: 1 + c * 0.04 };
}

/**
 * Rola o commit crítico e atualiza o pity counter. `rng` injetável para testes.
 * Exaustão nunca critica (burnout não é hora de sorte).
 */
export function rollCriticalCommit(state: GameState, exhausted: boolean, rng: () => number = Math.random): boolean {
  if (exhausted) return false;
  const pity = Math.max(0, Math.floor(state.critPity || 0)) + 1;
  const crit = pity >= CRIT_PITY || rng() < CRIT_CHANCE;
  state.critPity = crit ? 0 : pity;
  return crit;
}

export function sanitizeCritPity(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(CRIT_PITY - 1, n)) : 0;
}
