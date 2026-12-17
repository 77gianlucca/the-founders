/**
 * Aluguel mensal da residência do founder.
 * Chamado por `tickState` (state.ts) na virada de cada mês do calendário do jogo.
 *
 * Consequências de atraso (Fase 2): cada mês sem pagar é um "strike" (`state.rentStrikes`).
 * - 1º atraso: caixa zerado + estresse (+8, como antes). Aviso.
 * - 2º atraso seguido: aviso de despejo — estresse extra e o síndico espalha a fofoca (-clout).
 * - 3º atraso seguido: DESPEJO. Volta uma residência (perde o bônus de energia/clout dela) ou, já
 *   na kitnet, o síndico só ameaça (estresse e -clout) — sem tirar energia, para não criar uma
 *   espiral sem saída no começo do jogo. Os strikes zeram.
 * - Carência: abaixo do Nv. 3 (tutorial) o atraso não gera strike.
 * Pagar em dia zera os strikes. Mudar de casa (upgrade) também.
 */
import { HOMES } from '../data';
import type { GameState } from '../types';

/** Atrasos seguidos que levam ao despejo. */
export const EVICTION_STRIKES = 3;
/** Abaixo deste nível o atraso não conta strike (carência do começo de jogo). */
export const RENT_GRACE_LEVEL = 3;

export interface RentOutcome {
  rentPaid: boolean;
  rentFailed: boolean;
  rentAmount: number;
  /** Atrasos seguidos depois deste mês (0 se pagou). */
  rentStrikes: number;
  /** Despejo aconteceu neste mês. */
  evicted: boolean;
  /** Nome da residência para onde o founder foi (ou null se dormiu no escritório). */
  evictedTo: string | null;
}

/** Debita o aluguel do mês. Sem caixa suficiente, zera o caixa, marca o alerta e soma um strike. */
export function applyMonthlyRent(state: GameState, monthlyRent: number): RentOutcome {
  const rentAmount = monthlyRent;
  if (state.cash >= rentAmount) {
    state.cash -= rentAmount;
    state.rentDueAlert = state.cash < rentAmount * 1.5;
    state.rentStrikes = 0;
    return { rentPaid: true, rentFailed: false, rentAmount, rentStrikes: 0, evicted: false, evictedTo: null };
  }

  state.cash = Math.max(0, state.cash - rentAmount);
  state.rentDueAlert = true;
  state.stress = Math.min(100, state.stress + 8);
  if (state.level < RENT_GRACE_LEVEL) {
    state.rentStrikes = 0;
    return { rentPaid: false, rentFailed: true, rentAmount, rentStrikes: 0, evicted: false, evictedTo: null };
  }
  state.rentStrikes = Math.max(0, Math.floor(state.rentStrikes || 0)) + 1;

  if (state.rentStrikes === EVICTION_STRIKES - 1) {
    // Aviso de despejo
    state.stress = Math.min(100, state.stress + 6);
    state.clout = Math.max(0, state.clout - 5);
  }

  let evicted = false;
  let evictedTo: string | null = null;
  if (state.rentStrikes >= EVICTION_STRIKES) {
    evicted = true;
    state.rentStrikes = 0;
    state.stress = Math.min(100, state.stress + 12);
    if (state.homeTier > 0) {
      state.homeTier -= 1;
      evictedTo = HOMES[state.homeTier]?.name ?? HOMES[0].name;
    } else {
      // Já na kitnet: sem ter para onde cair, o síndico só ameaça (o estresse +12 acima já pesa).
      state.clout = Math.max(0, state.clout - 10);
    }
  }

  return { rentPaid: false, rentFailed: true, rentAmount, rentStrikes: state.rentStrikes, evicted, evictedTo };
}

/** Fora da virada do mês: o alerta some quando o caixa cobre 2 aluguéis. */
export function clearRentAlertIfSafe(state: GameState, monthlyRent: number): void {
  if (state.rentDueAlert && state.cash >= monthlyRent * 2) state.rentDueAlert = false;
}
