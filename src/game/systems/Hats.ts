/**
 * Efeitos da doutrina (White / Grey / Black Hat) FORA da guerra cyber.
 * A parte cyber (MRR, Heat, invasões, prisão) continua em state.ts/ALIGNMENT_INFO; aqui fica o
 * lado "mesa de negociação", para que a escolha de Hat também mude como os NPCs te recebem:
 *
 * - White Hat: reputação limpa → +6 de confiança inicial; recompensa normal.
 * - Grey Hat: zona cinzenta → confiança neutra; +10% na recompensa (cláusulas criativas).
 * - Black Hat: intimidação → -6 de confiança inicial; +25% na recompensa (quando fecha, arranca mais).
 */
import type { GameState, HatAlignment } from '../types';

interface HatDealEffect {
  trust: number;
  rewardMult: number;
  /** Frase curta para a interface (pt-BR). */
  label: string;
}

const HAT_DEAL: Record<HatAlignment, HatDealEffect> = {
  white: { trust: 6, rewardMult: 1.0, label: 'White Hat: reputação limpa (+6 confiança)' },
  grey: { trust: 0, rewardMult: 1.1, label: 'Grey Hat: cláusulas criativas (+10% recompensa)' },
  black: { trust: -6, rewardMult: 1.25, label: 'Black Hat: intimidação (-6 confiança, +25% recompensa)' },
};

export function hatDealEffectFor(hat: HatAlignment): HatDealEffect {
  return HAT_DEAL[hat] ?? HAT_DEAL.white;
}

export function hatDealEffect(state: GameState): HatDealEffect {
  return hatDealEffectFor(state.alignment);
}
