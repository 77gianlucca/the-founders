/**
 * Valuation dinâmico (bíblia §3.2): Valuation = ARR × [4 + 12·g_MoM + …] × Φ_Macro.
 *
 * O jogo já calcula um valuation-base a partir do ARR (state.ts/computeEconomy). Este módulo
 * aplica os dois termos que faltavam, como MULTIPLICADORES limitados:
 * - Crescimento mês a mês (g): média móvel exponencial do crescimento do MRR a cada virada de
 *   mês do calendário, com teto anti-exploit de 8%/mês. Relativo ao múltiplo-base 4, o termo
 *   12·g vira ×(1 + 3g) → no máximo +24%. Crescimento negativo não pune (piso 0).
 * - Φ_Macro: ciclo de mercado vindo do evento global da rede (`valuationMult`), limitado a
 *   [0.7, 1.4]. Offline = 1.0.
 */
import type { GameState } from '../types';
import { getMacroMultipliers } from './WorldSync';

export const GROWTH_CAP = 0.08;
const GROWTH_EMA = 0.35;
const MACRO_MIN = 0.7;
const MACRO_MAX = 1.4;

export interface GrowthState {
  /** MRR na última virada de mês. */
  lastMrr: number;
  /** Crescimento mensal suavizado (0..GROWTH_CAP). */
  ema: number;
}

export function createGrowthState(): GrowthState {
  return { lastMrr: 0, ema: 0 };
}

export function sanitizeGrowthState(raw: unknown): GrowthState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<GrowthState>;
  const lastMrr = Number(r.lastMrr);
  const ema = Number(r.ema);
  return {
    lastMrr: Number.isFinite(lastMrr) ? Math.max(0, lastMrr) : 0,
    ema: Number.isFinite(ema) ? Math.min(GROWTH_CAP, Math.max(0, ema)) : 0,
  };
}

/** Chamado na virada de cada mês do calendário do jogo. */
export function recordMonthlyGrowth(state: GameState): void {
  const g = state.growth;
  if (g.lastMrr > 0) {
    const raw = (state.mrr - g.lastMrr) / g.lastMrr;
    const clamped = Math.min(GROWTH_CAP, Math.max(0, raw));
    g.ema = g.ema + (clamped - g.ema) * GROWTH_EMA;
  }
  g.lastMrr = state.mrr;
}

export interface ValuationMultiple {
  /** Crescimento mensal suavizado usado no múltiplo (0..0.08). */
  growth: number;
  growthMult: number;
  macroMult: number;
  total: number;
}

export function valuationMultiple(state: GameState): ValuationMultiple {
  const growth = Math.min(GROWTH_CAP, Math.max(0, state.growth?.ema ?? 0));
  const growthMult = 1 + 3 * growth;
  const macroMult = Math.min(MACRO_MAX, Math.max(MACRO_MIN, getMacroMultipliers().valuationMult));
  return { growth, growthMult, macroMult, total: growthMult * macroMult };
}
