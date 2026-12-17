/**
 * Serial Founder — Legacy Points permanentes (bíblia §5.2).
 *
 * - Ganho no Prestige: LP = ⌊((Valuation × Equity%) / 10^7)^0.65 × (1 + 0.2 · ciclo)⌋.
 * - LP compram perks PERMANENTES (sobrevivem a todos os ciclos). Custo do nível n:
 *   base × 1.6^(n-1).
 * - Efeitos são lidos por state.ts/NegotiationModal pelos helpers abaixo (nada é aplicado "por
 *   fora"), então desligar um perk é só zerar o nível.
 */
import type { GameState } from '../types';

export type LegacyPerkId = 'angel_capital' | 'warm_intros' | 'network_mult' | 'energy_ritual' | 'veteran_team';

export interface LegacyPerkDef {
  id: LegacyPerkId;
  name: string;
  /** Nome de ícone de src/ui/icons.ts. */
  icon: string;
  effect: string;
  baseCost: number;
  maxLevel: number;
}

export const LEGACY_PERKS: LegacyPerkDef[] = [
  {
    id: 'angel_capital',
    name: 'Capital Anjo',
    icon: 'coins',
    effect: '+$5K de caixa ao comprar e no início de cada novo ciclo (por nível).',
    baseCost: 250,
    maxLevel: 5,
  },
  {
    id: 'warm_intros',
    name: 'Warm Intros',
    icon: 'handshake',
    effect: '+5 de confiança inicial em toda negociação (por nível).',
    baseCost: 300,
    maxLevel: 3,
  },
  {
    id: 'network_mult',
    name: 'Rede de Founders',
    icon: 'guanxi',
    effect: '+10% de receita permanente (por nível).',
    baseCost: 400,
    maxLevel: 5,
  },
  {
    id: 'energy_ritual',
    name: 'Rotina de Founder',
    icon: 'energy',
    effect: '+10 de energia máxima (por nível).',
    baseCost: 200,
    maxLevel: 3,
  },
  {
    id: 'veteran_team',
    name: 'Time Veterano',
    icon: 'team',
    effect: 'Contratações 10% mais baratas (por nível).',
    baseCost: 350,
    maxLevel: 3,
  },
];

export interface LegacyState {
  points: number;
  earnedTotal: number;
  perks: Partial<Record<LegacyPerkId, number>>;
}

export function createLegacyState(): LegacyState {
  return { points: 0, earnedTotal: 0, perks: {} };
}

/** Retroativo para saves que já fizeram Prestige antes deste sistema existir. */
const RETRO_LP_PER_PRESTIGE = 500;

export function sanitizeLegacyState(raw: unknown, prestigeCount: number): LegacyState {
  if (!raw || typeof raw !== 'object') {
    const retro = Math.max(0, Math.floor(prestigeCount)) * RETRO_LP_PER_PRESTIGE;
    return { points: retro, earnedTotal: retro, perks: {} };
  }
  const r = raw as Partial<LegacyState>;
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const perks: Partial<Record<LegacyPerkId, number>> = {};
  for (const def of LEGACY_PERKS) {
    const lvl = n(r.perks?.[def.id]);
    if (lvl > 0) perks[def.id] = Math.min(def.maxLevel, lvl);
  }
  return { points: n(r.points), earnedTotal: n(r.earnedTotal), perks };
}

export function perkLevel(state: GameState, id: LegacyPerkId): number {
  return state.legacy?.perks[id] ?? 0;
}

export function perkCost(def: LegacyPerkDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(1.6, currentLevel));
}

/** LP que o Prestige atual renderia (bíblia §5.2). Ciclo = prestígios já feitos. */
export function legacyPointsForExit(state: GameState): number {
  const equity = Math.max(0, Math.min(100, state.equity)) / 100;
  const base = Math.pow(Math.max(0, (state.valuation * equity) / 1e7), 0.65);
  return Math.floor(base * (1 + 0.2 * Math.max(0, state.prestigeCount)));
}

export function buyPerk(state: GameState, id: LegacyPerkId): { ok: boolean; reason?: string; level?: number } {
  const def = LEGACY_PERKS.find((p) => p.id === id);
  if (!def) return { ok: false, reason: 'Perk inexistente.' };
  const lvl = perkLevel(state, id);
  if (lvl >= def.maxLevel) return { ok: false, reason: 'Nível máximo.' };
  const cost = perkCost(def, lvl);
  if (state.legacy.points < cost) return { ok: false, reason: `Precisa de ${cost} Legacy Points.` };
  state.legacy.points -= cost;
  state.legacy.perks[id] = lvl + 1;
  if (id === 'angel_capital') {
    state.cash += 5000;
    state.totalEarned += 5000;
  }
  return { ok: true, level: lvl + 1 };
}

// ---- Efeitos (lidos pelos sistemas) ----

export function legacyMrrMult(state: GameState): number {
  return 1 + 0.1 * perkLevel(state, 'network_mult');
}

export function legacyNegotiationBonus(state: GameState): number {
  return 5 * perkLevel(state, 'warm_intros');
}

export function legacyMaxEnergyBonus(state: GameState): number {
  return 10 * perkLevel(state, 'energy_ritual');
}

export function legacyHireCostMult(state: GameState): number {
  return 1 - 0.1 * perkLevel(state, 'veteran_team');
}

export function legacyStartingCash(state: GameState): number {
  return 5000 * perkLevel(state, 'angel_capital');
}
