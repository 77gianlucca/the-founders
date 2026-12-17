/**
 * Itens de recuperação (Fase 3): alternativas pagas a voltar para casa. O preço acompanha a
 * receita (segundos de faturamento), então continuam relevantes do início ao fim.
 */
import type { GameState } from '../types';
import type { IconName } from '../../ui/icons';

export type RecoveryId = 'coffee' | 'energy_drink' | 'gym';

export interface RecoveryDef {
  id: RecoveryId;
  name: string;
  icon: IconName;
  desc: string;
  energy: number;
  stress: number;
  /** Preço mínimo em dólares. */
  baseCost: number;
  /** Preço em segundos de receita bruta. */
  incomeSeconds: number;
}

export const RECOVERY_ITEMS: RecoveryDef[] = [
  { id: 'coffee', name: 'Espresso duplo', icon: 'coffee', desc: '+30 energia, +4 estresse', energy: 30, stress: 4, baseCost: 12, incomeSeconds: 15 },
  { id: 'energy_drink', name: 'Energético', icon: 'bottle', desc: '+60 energia, +12 estresse', energy: 60, stress: 12, baseCost: 40, incomeSeconds: 35 },
  { id: 'gym', name: 'Treino + sauna', icon: 'dumbbell', desc: '-30 estresse, -10 energia', energy: -10, stress: -30, baseCost: 60, incomeSeconds: 50 },
];

export function recoveryCost(def: RecoveryDef, grossCashPerSec: number): number {
  return Math.max(def.baseCost, Math.round(grossCashPerSec * def.incomeSeconds));
}

export function buyRecovery(
  state: GameState,
  id: RecoveryId,
  grossCashPerSec: number
): { ok: boolean; reason?: string; def?: RecoveryDef; cost?: number } {
  const def = RECOVERY_ITEMS.find((r) => r.id === id);
  if (!def) return { ok: false, reason: 'Item inválido.' };
  const cost = recoveryCost(def, grossCashPerSec);
  if (state.cash < cost) return { ok: false, reason: 'Caixa insuficiente.' };
  if (def.energy < 0 && state.energy < -def.energy) return { ok: false, reason: 'Energia insuficiente para treinar.' };
  state.cash -= cost;
  state.energy = Math.max(0, Math.min(state.maxEnergy, state.energy + def.energy));
  state.stress = Math.max(0, Math.min(100, state.stress + def.stress));
  return { ok: true, def, cost };
}
