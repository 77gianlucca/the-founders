/**
 * Network (antigo "Guanxi"): quem você conhece. Vai de 0 a 100 e fica no campo `state.guanxi`
 * (nome antigo mantido por causa dos saves).
 *
 * Diferente da Confiança do Club Zero (TrustLedger: se você cumpre a palavra), o Network mede o
 * tamanho e a qualidade da sua rede. Ele sobe com acordos, entregas da Rua e equipe de campo, e
 * cai quando você trai parceiros.
 *
 * Efeitos:
 * - Contratar fica mais barato (até −12%) ou mais caro com rede fraca (+10% abaixo de 20).
 * - O mural da Rua sorteia cargas raras com mais frequência; com 70+ ganha uma 4ª missão.
 * - A equipe de campo acerta mais (60% a 90%).
 * - Negociações com NPCs começam com até ±5 de confiança.
 */
import type { GameState } from '../types';

export const NETWORK_EXTRA_SLOT_AT = 70;

export function networkOf(state: Pick<GameState, 'guanxi'>): number {
  const n = Number(state.guanxi);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 35;
}

export function networkLabel(n: number): string {
  if (n >= 80) return 'Influente';
  if (n >= 60) return 'Bem conectado';
  if (n >= 30) return 'Conhecido';
  return 'Isolado';
}

/** Multiplicador do custo de contratação. */
export function networkHireMult(state: Pick<GameState, 'guanxi'>): number {
  const n = networkOf(state);
  if (n < 20) return 1.1;
  return 1 - (Math.max(0, n - 40) / 60) * 0.12;
}

/** Multiplicador do peso de raridades acima de comum no mural (1 a 2). */
export function networkRarityBoost(state: Pick<GameState, 'guanxi'>): number {
  return 1 + networkOf(state) / 100;
}

export function networkBoardSlots(state: Pick<GameState, 'guanxi'>): number {
  return networkOf(state) >= NETWORK_EXTRA_SLOT_AT ? 1 : 0;
}

/** Chance de sucesso da equipe de campo. */
export function networkFieldSuccess(state: Pick<GameState, 'guanxi'>): number {
  return Math.max(0.6, Math.min(0.9, 0.75 + ((networkOf(state) - 50) / 50) * 0.1));
}

/** Ajuste de confiança inicial nas negociações: −5 a +5. */
export function networkNegotiationBonus(state: Pick<GameState, 'guanxi'>): number {
  return Math.round((networkOf(state) - 50) / 10);
}

export function addNetwork(state: GameState, delta: number): void {
  state.guanxi = Math.max(0, Math.min(100, networkOf(state) + delta));
}

/** Resumo curto dos efeitos atuais, para a tela. */
export function networkEffects(state: Pick<GameState, 'guanxi'>): string[] {
  const hire = Math.round((networkHireMult(state) - 1) * 100);
  const out = [
    hire === 0 ? 'Contratação a preço normal' : `Contratação ${hire > 0 ? '+' : ''}${hire}%`,
    `Cargas raras ×${networkRarityBoost(state).toFixed(2)} no mural`,
    `Equipe de campo ${Math.round(networkFieldSuccess(state) * 100)}% de acerto`,
  ];
  const neg = networkNegotiationBonus(state);
  if (neg !== 0) out.push(`Negociação ${neg > 0 ? '+' : ''}${neg} de confiança inicial`);
  if (networkBoardSlots(state)) out.push('4ª missão no mural');
  return out;
}
