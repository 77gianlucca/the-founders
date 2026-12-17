/**
 * Laboratório de Foundation Models: progressão visível do fim de jogo (bíblia §Data Center).
 *
 * Com a vertical "Criar IA do Zero" ativa, o founder treina gerações sucessivas de modelo próprio.
 * Cada treino custa caixa na largada e consome o FLUXO de PetaFLOPS/s (80% vai para o treino,
 * 20% continua acumulando para o boost da Singularidade). Ao terminar, a geração dá bônus
 * permanente de MRR, valuation e acelera a convergência AGI.
 *
 * O estoque de PF acumulado NÃO é gasto aqui (continua sendo do boost da Singularidade).
 */
import type { GameState } from '../types';

export interface ModelLabState {
  /** Gerações já treinadas (0 = nenhuma). */
  gen: number;
  /** Há um treino da geração `gen + 1` em andamento. */
  training: boolean;
  /** PetaFLOPS já investidos no treino atual. */
  progress: number;
}

export interface ModelGenDef {
  /** Sufixo do nome (o prefixo vem do nome da startup). */
  suffix: string;
  params: string;
  /** PetaFLOPS de treino necessários. */
  flops: number;
  /** Custo em caixa para iniciar (antes do multiplicador de GPU do evento macro). */
  cash: number;
  /** Multiplicador de MRR desta geração (acumula com as anteriores). */
  mrrMult: number;
  /** Bônus de valuation (soma). */
  valuation: number;
  /** "Benchmark" exibido na interface (0–100). */
  bench: number;
}

export const MODEL_GENS: ModelGenDef[] = [
  { suffix: '1', params: '7B', flops: 3_600, cash: 400_000, mrrMult: 1.08, valuation: 60_000_000, bench: 42 },
  { suffix: '2', params: '70B', flops: 12_000, cash: 1_200_000, mrrMult: 1.12, valuation: 240_000_000, bench: 58 },
  { suffix: '3', params: '400B', flops: 36_000, cash: 3_500_000, mrrMult: 1.18, valuation: 900_000_000, bench: 71 },
  { suffix: '4', params: '2T MoE', flops: 90_000, cash: 9_000_000, mrrMult: 1.25, valuation: 3_000_000_000, bench: 84 },
  { suffix: 'Frontier', params: '10T MoE', flops: 220_000, cash: 25_000_000, mrrMult: 1.35, valuation: 10_000_000_000, bench: 95 },
];

/** Fração do fluxo de compute desviada para o treino. */
export const TRAINING_SHARE = 0.8;

export function createModelLabState(): ModelLabState {
  return { gen: 0, training: false, progress: 0 };
}

export function sanitizeModelLabState(raw: unknown): ModelLabState {
  const base = createModelLabState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<ModelLabState>;
  const gen = Math.floor(Number(r.gen));
  base.gen = Number.isFinite(gen) ? Math.max(0, Math.min(MODEL_GENS.length, gen)) : 0;
  base.training = r.training === true && base.gen < MODEL_GENS.length;
  const p = Number(r.progress);
  base.progress = base.training && Number.isFinite(p) ? Math.max(0, p) : 0;
  return base;
}

/** Nome comercial do modelo: primeira palavra da startup + geração (ex.: "Nexus-2 · 70B"). */
export function modelName(state: GameState, gen: number): string {
  const def = MODEL_GENS[gen - 1];
  if (!def) return '';
  const prefix = (state.startupName || 'Founders').trim().split(/\s+/)[0].slice(0, 14) || 'Founders';
  return `${prefix}-${def.suffix} · ${def.params}`;
}

export function nextModelGen(state: GameState): ModelGenDef | null {
  return MODEL_GENS[state.model.gen] ?? null;
}

export function modelTrainingCost(state: GameState, gpuCostMult: number): number {
  const next = nextModelGen(state);
  return next ? Math.round(next.cash * gpuCostMult) : 0;
}

export function canTrainModels(state: GameState): boolean {
  return (state.verticals['foundation_ai'] || 0) > 0;
}

export function startModelTraining(
  state: GameState,
  gpuCostMult: number
): { ok: boolean; reason?: string; name?: string } {
  if (!canTrainModels(state)) return { ok: false, reason: 'Lance a vertical "Criar IA do Zero" primeiro.' };
  if (state.model.training) return { ok: false, reason: 'Já existe um treino em andamento.' };
  const next = nextModelGen(state);
  if (!next) return { ok: false, reason: 'Você já treinou o modelo de fronteira.' };
  const cost = modelTrainingCost(state, gpuCostMult);
  if (state.cash < cost) return { ok: false, reason: 'Caixa insuficiente para alugar a janela de treino.' };
  state.cash -= cost;
  state.model.training = true;
  state.model.progress = 0;
  return { ok: true, name: modelName(state, state.model.gen + 1) };
}

/**
 * Avança o treino com o fluxo de compute deste tick. Retorna o PF que sobra para o estoque e a
 * geração concluída (ou 0).
 */
export function tickModelTraining(state: GameState, computeFlow: number): { leftover: number; completedGen: number } {
  if (!state.model.training || computeFlow <= 0) return { leftover: computeFlow, completedGen: 0 };
  const next = nextModelGen(state);
  if (!next) {
    state.model.training = false;
    return { leftover: computeFlow, completedGen: 0 };
  }
  const toTraining = computeFlow * TRAINING_SHARE;
  state.model.progress += toTraining;
  if (state.model.progress >= next.flops) {
    state.model.gen += 1;
    state.model.training = false;
    state.model.progress = 0;
    return { leftover: computeFlow - toTraining, completedGen: state.model.gen };
  }
  return { leftover: computeFlow - toTraining, completedGen: 0 };
}

export function trainingFraction(state: GameState): number {
  const next = nextModelGen(state);
  if (!state.model.training || !next) return 0;
  return Math.min(1, state.model.progress / next.flops);
}

/** Multiplicador de MRR acumulado das gerações treinadas. */
export function modelMrrMult(state: GameState): number {
  let m = 1;
  for (let i = 0; i < state.model.gen && i < MODEL_GENS.length; i++) m *= MODEL_GENS[i].mrrMult;
  return m;
}

export function modelValuationBonus(state: GameState): number {
  let v = 0;
  for (let i = 0; i < state.model.gen && i < MODEL_GENS.length; i++) v += MODEL_GENS[i].valuation;
  return v;
}

/** Cada geração acelera a convergência da Singularidade em +12%. */
export function modelSingularityMult(state: GameState): number {
  return 1 + state.model.gen * 0.12;
}

export function currentBench(state: GameState): number {
  return state.model.gen > 0 ? MODEL_GENS[state.model.gen - 1].bench : 0;
}

/**
 * Curva de loss (decrescente com ruído determinístico) para o gráfico do treino.
 * Retorna pontos normalizados [0..1] até a fração atual.
 */
export function lossCurve(fraction: number, seed: number, points = 40): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const n = Math.max(2, Math.round(points * Math.max(0.02, fraction)));
  for (let i = 0; i < n; i++) {
    const x = (i / (points - 1));
    const noise = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
    const jitter = (noise - Math.floor(noise) - 0.5) * 0.06 * (1 - x * 0.6);
    const y = Math.min(1, Math.max(0, 0.12 + 0.86 * Math.exp(-3.4 * x) + jitter));
    out.push({ x, y });
  }
  return out;
}
