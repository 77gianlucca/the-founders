/**
 * Aluguel mensal da residência do founder.
 * Chamado por `tickState` (state.ts) na virada de cada mês do calendário do jogo.
 */
import type { GameState } from '../types';

export interface RentOutcome {
  rentPaid: boolean;
  rentFailed: boolean;
  rentAmount: number;
}

/** Debita o aluguel do mês. Sem caixa suficiente, zera o caixa e marca o alerta. */
export function applyMonthlyRent(state: GameState, monthlyRent: number): RentOutcome {
  const rentAmount = monthlyRent;
  if (state.cash >= rentAmount) {
    state.cash -= rentAmount;
    state.rentDueAlert = state.cash < rentAmount * 1.5;
    return { rentPaid: true, rentFailed: false, rentAmount };
  }
  state.cash = Math.max(0, state.cash - rentAmount);
  state.rentDueAlert = true;
  state.stress = Math.min(100, state.stress + 8);
  return { rentPaid: false, rentFailed: true, rentAmount };
}

/** Fora da virada do mês: o alerta some quando o caixa cobre 2 aluguéis. */
export function clearRentAlertIfSafe(state: GameState, monthlyRent: number): void {
  if (state.rentDueAlert && state.cash >= monthlyRent * 2) state.rentDueAlert = false;
}
