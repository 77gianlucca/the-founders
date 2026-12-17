import type { GameState } from '../types';

/**
 * Rodada de Fechamento (âncora): depois de conquistar a confiança, o founder escolhe QUANTO pedir.
 *
 * Teoria da negociação: quem ancora primeiro define a ZOPA, mas âncora agressiva demais com pouca
 * confiança gera contraproposta. Probabilidades são exibidas na interface (decisão informada,
 * não loteria às cegas). Rejeição nunca perde o contrato: o NPC contrapropõe abaixo do justo e o
 * bônus de "negociação perfeita" se perde.
 */

export type AnchorId = 'safe' | 'fair' | 'aggressive';

export interface AnchorDef {
  id: AnchorId;
  label: string;
  tactic: string;
  /** Multiplicador da recompensa se aceito. */
  mult: number;
  /** Multiplicador se rejeitado (contraproposta). */
  counterMult: number;
  line: string;
  /** Efeito no Trust Ledger (reputação pública) se aceito / se recusado. */
  repAccepted: number;
  repRejected: number;
}

export const ANCHORS: AnchorDef[] = [
  {
    id: 'safe',
    label: 'Proposta segura',
    tactic: 'Fechar rápido',
    mult: 0.85,
    counterMult: 0.85,
    repAccepted: 3,
    repRejected: 3,
    line: 'Deixo 15% na mesa para assinarmos hoje, sem rodada extra de jurídico.',
  },
  {
    id: 'fair',
    label: 'Preço de tabela',
    tactic: 'Valor justo',
    mult: 1.0,
    counterMult: 0.92,
    repAccepted: 0,
    repRejected: 0,
    line: 'O valor é o que conversamos: o ROI paga o contrato no primeiro trimestre.',
  },
  {
    id: 'aggressive',
    label: 'Âncora alta',
    tactic: 'Ancoragem',
    mult: 1.45,
    counterMult: 0.8,
    repAccepted: 0,
    repRejected: -3,
    line: 'Com a exclusividade que discutimos, o número certo é 45% acima. E ainda é barato.',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Chance de o NPC aceitar a âncora. Cresce com a confiança final (65–100) e a paciência que
 * sobrou; cai com a dificuldade do NPC (1–5).
 */
export function anchorAcceptChance(id: AnchorId, trust: number, patience: number, difficulty: number): number {
  const t = clamp((trust - 65) / 35, 0, 1);
  const p = clamp(patience / 100, 0, 1);
  const d = clamp(difficulty - 1, 0, 4);
  if (id === 'safe') return 1;
  if (id === 'fair') return clamp(0.62 + t * 0.3 + p * 0.1 - d * 0.04, 0.4, 0.98);
  return clamp(0.18 + t * 0.45 + p * 0.22 - d * 0.06, 0.08, 0.88);
}

export interface AnchorResult {
  anchor: AnchorDef;
  accepted: boolean;
  chance: number;
  /** Multiplicador final aplicado à recompensa. */
  mult: number;
}

export function resolveAnchor(
  id: AnchorId,
  trust: number,
  patience: number,
  difficulty: number,
  rng: () => number = Math.random
): AnchorResult {
  const anchor = ANCHORS.find((a) => a.id === id) ?? ANCHORS[1];
  const chance = anchorAcceptChance(anchor.id, trust, patience, difficulty);
  const accepted = rng() < chance;
  return { anchor, accepted, chance, mult: accepted ? anchor.mult : anchor.counterMult };
}

/** Aplica o efeito de reputação da âncora no Trust Ledger. Retorna o delta aplicado. */
export function applyAnchorReputation(state: GameState, res: AnchorResult): number {
  const delta = res.accepted ? res.anchor.repAccepted : res.anchor.repRejected;
  if (delta !== 0) state.trust.score = clamp(state.trust.score + delta, 0, 100);
  return delta;
}

export function anchorRepLabel(a: AnchorDef): string {
  if (a.repAccepted > 0) return `+${a.repAccepted} reputação`;
  if (a.repRejected < 0) return `recusa: ${a.repRejected} reputação`;
  return '';
}
