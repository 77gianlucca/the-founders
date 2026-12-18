/**
 * Cenário de mercado por rodada (Plano mestre, seção 4.9).
 *
 * Depois de um Exit, a próxima startup começa com 3 cenários sorteados; o jogador escolhe um.
 * Cenários mais difíceis pagam mais Convergência no Exit seguinte. Sem escolha, vale o neutro.
 */
import type { GameState } from '../types';

export interface ScenarioDef {
  id: string;
  name: string;
  desc: string;
  incomeMult: number;
  costMult: number;
  convBonus: number;
  /** Multiplicador extra de receita só para White Hat (regulação). */
  whiteBonus?: number;
}

export const SCENARIOS: ScenarioDef[] = [
  { id: 'boom', name: 'Boom de IA', desc: 'Receita +25%, contratar e evoluir produtos custa 30% a mais.', incomeMult: 1.25, costMult: 1.3, convBonus: 0 },
  { id: 'credit', name: 'Crise de crédito', desc: 'Receita −10%, tudo custa 15% a menos. Convergência +15%.', incomeMult: 0.9, costMult: 0.85, convBonus: 0.15 },
  { id: 'regulation', name: 'Regulação pesada', desc: 'White Hat ganha +15% de receita; Grey e Black perdem 10%. Convergência +10%.', incomeMult: 0.9, costMult: 1, convBonus: 0.1, whiteBonus: 1.15 / 0.9 },
  { id: 'gpu_war', name: 'Guerra de GPUs', desc: 'Produtos de IA custam 20% a mais. Convergência +10%.', incomeMult: 1, costMult: 1.2, convBonus: 0.1 },
  { id: 'winter', name: 'Inverno de IA', desc: 'Receita −20%. Convergência +30%.', incomeMult: 0.8, costMult: 1, convBonus: 0.3 },
  { id: 'bubble', name: 'Bolha', desc: 'Receita +30%, mas o Exit rende 20% menos Convergência.', incomeMult: 1.3, costMult: 1, convBonus: -0.2 },
];

export interface ScenarioState {
  id: string | null;
  choices: string[];
}

export function createScenarioState(): ScenarioState {
  return { id: null, choices: [] };
}

export function sanitizeScenarioState(raw: unknown): ScenarioState {
  const s = createScenarioState();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<ScenarioState>;
  const valid = (id: unknown): id is string => typeof id === 'string' && SCENARIOS.some((x) => x.id === id);
  s.id = valid(r.id) ? r.id : null;
  s.choices = Array.isArray(r.choices) ? r.choices.filter(valid).slice(0, 3) : [];
  return s;
}

export function rollScenarioChoices(rng: () => number = Math.random): string[] {
  const pool = SCENARIOS.map((x) => x.id);
  const out: string[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

export function currentScenario(state: GameState): ScenarioDef | null {
  const id = state.scenario?.id;
  return id ? SCENARIOS.find((x) => x.id === id) ?? null : null;
}

export function chooseScenario(state: GameState, id: string): boolean {
  if (!state.scenario || state.scenario.id || !state.scenario.choices.includes(id)) return false;
  state.scenario.id = id;
  state.scenario.choices = [];
  return true;
}

export function scenarioIncomeMult(state: GameState): number {
  const sc = currentScenario(state);
  if (!sc) return 1;
  return sc.incomeMult * (sc.whiteBonus && state.alignment === 'white' ? sc.whiteBonus : 1);
}

export function scenarioCostMult(state: GameState): number {
  return currentScenario(state)?.costMult ?? 1;
}

export function scenarioConvMult(state: GameState): number {
  return 1 + (currentScenario(state)?.convBonus ?? 0);
}
