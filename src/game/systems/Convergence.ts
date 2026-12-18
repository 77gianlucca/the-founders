/**
 * Carreira de founder: Exit + Convergência AGI (arco longo, pedido de design dez/2026).
 *
 * Três camadas:
 * 1. A startup (uma rodada): kitnet → sede. Termina num EXIT (venda/IPO), que substitui o antigo
 *    Prestige. Liberado a partir do nível EXIT_MIN_LEVEL; quanto mais valuation, mais rende.
 * 2. A carreira (várias startups): cada Exit dá Legacy Points (perks permanentes, systems/Legacy.ts)
 *    e pontos de Convergência AGI.
 * 3. As eras da IA: a Convergência NUNCA zera. Ao cruzar cada limiar, uma era nova começa e libera
 *    verticais e destinos. A Singularidade só pode ser construída na Era AGI.
 *
 * Meta de ritmo: primeiro Exit em 2–4 h; Singularidade em ~6–8 semanas de jogo regular.
 * Os números moram aqui (ERAS, CONVERGENCE_*), para a simulação de carreira ajustar.
 */
import { scenarioConvMult } from './Scenario';
import type { GameState, ZoneId } from '../types';

export type EraId = 'saas' | 'genai' | 'compute' | 'agi';

export interface EraDef {
  id: EraId;
  index: number;
  name: string;
  tagline: string;
  /** Pontos de Convergência acumulados para entrar nesta era. */
  minPoints: number;
  verticals: string[];
  zones: ZoneId[];
}

export const ERAS: EraDef[] = [
  {
    id: 'saas', index: 0, name: 'Era SaaS', minPoints: 0,
    tagline: 'Software vendido por assinatura. Você ainda é mais um founder de kitnet.',
    verticals: ['fintech_ai'], zones: ['city', 'trancoso', 'florianopolis'],
  },
  {
    id: 'genai', index: 1, name: 'Era IA Generativa', minPoints: 250,
    tagline: 'Todo mundo quer um copiloto. Hardware vira gargalo.',
    verticals: ['shenzhen_hw'], zones: ['ibiza', 'courchevel'],
  },
  {
    id: 'compute', index: 2, name: 'Era Compute', minPoints: 1100,
    tagline: 'Quem tem GPU manda. Data centers e modelos próprios.',
    verticals: ['mega_datacenter', 'foundation_ai'], zones: ['silicon_valley', 'russia'],
  },
  {
    id: 'agi', index: 3, name: 'Era AGI', minPoints: 9000,
    tagline: 'A corrida final. Só agora o Projeto Singularidade pode ser construído.',
    verticals: ['singularity_core'], zones: ['china'],
  },
];

/** Nível mínimo para fazer o Exit de uma startup. */
export const EXIT_MIN_LEVEL = 20;

/** Botões da carreira (a simulação sobrescreve com CAREER='{...}'). */
export const CAREER = {
  /** Bônus permanente por Exit (soma). */
  exitMult: 0.1,
  /** Multiplicador por era (potência). */
  eraMult: 1.5,
  /** Pontos de Convergência: escala, expoente e valuation a partir do qual rende. */
  convScale: 12,
  convExp: 1.6,
  convMinLog10: 7,
  convPerModel: 80,
};

export function overrideCareer(o: Partial<typeof CAREER>): void {
  Object.assign(CAREER, o);
}

export interface ConvergenceState {
  points: number;
  /** Exits feitos na carreira (espelha prestigeCount, que outros sistemas leem). */
  exits: number;
  /** Maior valuation já alcançado num Exit. */
  bestExitValuation: number;
  /** Vezes que a Singularidade foi alcançada. */
  singularities: number;
}

export function createConvergenceState(): ConvergenceState {
  return { points: 0, exits: 0, bestExitValuation: 0, singularities: 0 };
}

/**
 * Saves anteriores a este sistema: o progresso que o jogador já tinha não pode ficar trancado.
 * Calcula a era pelo que a startup atual já possui (ou já alcançou).
 */
export function sanitizeConvergenceState(raw: unknown, legacy: Partial<GameState>): ConvergenceState {
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  // Era mínima pelo que a startup atual já possui: progresso existente nunca fica trancado,
  // mesmo que os limiares das eras mudem num rebalanceamento.
  const v = (legacy.verticals ?? {}) as Record<string, number>;
  const owns = (id: string) => (v[id] || 0) > 0;
  let era = 0;
  if (owns('shenzhen_hw')) era = 1;
  if (owns('mega_datacenter') || owns('foundation_ai')) era = 2;
  if (owns('singularity_core') || legacy.singularityAchieved) era = 3;
  const floor = ERAS[era].minPoints;
  if (raw && typeof raw === 'object') {
    const r = raw as Partial<ConvergenceState>;
    return {
      points: Math.max(floor, n(r.points)),
      exits: Math.floor(n(r.exits)),
      bestExitValuation: n(r.bestExitValuation),
      singularities: Math.floor(n(r.singularities)),
    };
  }
  return {
    points: floor,
    exits: Math.floor(n(legacy.prestigeCount)),
    bestExitValuation: 0,
    singularities: legacy.singularityAchieved ? 1 : 0,
  };
}

export function eraIndex(s: GameState): number {
  const pts = s.convergence?.points ?? 0;
  let idx = 0;
  for (const e of ERAS) if (pts >= e.minPoints) idx = e.index;
  return idx;
}

export function currentEra(s: GameState): EraDef {
  return ERAS[eraIndex(s)];
}

export function nextEra(s: GameState): EraDef | undefined {
  return ERAS[eraIndex(s) + 1];
}

/** Era que libera uma vertical/destino (undefined = sempre liberado). */
export function eraForVertical(id: string): EraDef | undefined {
  return ERAS.find((e) => e.verticals.includes(id));
}

export function eraForZone(id: ZoneId): EraDef | undefined {
  return ERAS.find((e) => e.zones.includes(id));
}

/** Motivo de bloqueio por era, ou null se liberado. */
export function verticalEraLock(s: GameState, id: string): string | null {
  const e = eraForVertical(id);
  return e && e.index > eraIndex(s) ? `Liberado na ${e.name}` : null;
}

export function zoneEraLock(s: GameState, id: ZoneId): string | null {
  const e = eraForZone(id);
  return e && e.index > eraIndex(s) ? `Liberado na ${e.name}` : null;
}

/** Multiplicador permanente da carreira: suave por Exit (+10%), um salto por era (×1,5). */
export function careerMult(s: GameState): number {
  const exits = s.convergence?.exits ?? s.prestigeCount ?? 0;
  return (1 + CAREER.exitMult * exits) * Math.pow(CAREER.eraMult, eraIndex(s));
}

export function canExit(s: GameState): { ok: boolean; reason?: string } {
  if (s.singularityAchieved) return { ok: true };
  if (s.level < EXIT_MIN_LEVEL) return { ok: false, reason: `O Exit libera no nível ${EXIT_MIN_LEVEL}.` };
  return { ok: true };
}

/**
 * Pontos de Convergência que o Exit atual renderia.
 * Cresce com o valuation (log), com modelos treinados e com a Singularidade.
 * Valuation ≤ $10M não rende nada; cada ×10 acima disso rende mais que o anterior.
 */
export function convergenceForExit(s: GameState): number {
  const v = Math.max(1, s.valuation);
  const decades = Math.max(0, Math.log10(v) - CAREER.convMinLog10);
  const base = CAREER.convScale * Math.pow(decades, CAREER.convExp);
  const models = CAREER.convPerModel * (s.model?.gen ?? 0);
  const sing = s.singularityAchieved ? 500 : 0;
  return Math.floor((base + models + sing) * scenarioConvMult(s));
}

/** Aplica o Exit à Convergência (antes do reset da startup). Devolve se mudou de era. */
export function applyExitConvergence(s: GameState): { gained: number; newEra: EraDef | null } {
  const before = eraIndex(s);
  const gained = convergenceForExit(s);
  const c = s.convergence;
  c.points += gained;
  c.exits += 1;
  c.bestExitValuation = Math.max(c.bestExitValuation, s.valuation);
  if (s.singularityAchieved) c.singularities += 1;
  const after = eraIndex(s);
  return { gained, newEra: after > before ? ERAS[after] : null };
}
