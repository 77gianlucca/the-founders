/**
 * Segurança por preparação (Plano mestre, seção 4.7).
 *
 * Um ataque que ninguém respondeu se resolve sozinho: o vetor do atacante contra a postura de
 * defesa escolhida (pedra-papel-tesoura), mais a mitigação dos itens de segurança. Só o caixa
 * acima do cofre fica exposto, e a perda tem teto. Responder ao alerta continua possível e
 * dá um bônus (é o contra-hack opcional), mas ficar ausente não é punido além do automático.
 */
import type { ActiveThreat, GameState } from '../types';

export type Posture = 'firewall' | 'honeypot' | 'audit';
export type AttackVector = 'ddos' | 'phishing' | 'insider';
export type Matchup = 'blocked' | 'partial' | 'pass';

export const POSTURES: { id: Posture; label: string; blocks: string; weak: string }[] = [
  { id: 'firewall', label: 'Firewall', blocks: 'Bloqueia DDoS', weak: 'Phishing passa' },
  { id: 'honeypot', label: 'Honeypot', blocks: 'Pega infiltrados e devolve parte do prejuízo', weak: 'DDoS passa' },
  { id: 'audit', label: 'Auditoria', blocks: 'Bloqueia phishing', weak: 'Infiltrado passa' },
];

export const VECTOR_LABEL: Record<AttackVector, string> = {
  ddos: 'DDoS',
  phishing: 'Phishing',
  insider: 'Infiltrado',
};

const TABLE: Record<AttackVector, Record<Posture, Matchup>> = {
  ddos: { firewall: 'blocked', honeypot: 'pass', audit: 'partial' },
  phishing: { firewall: 'pass', honeypot: 'partial', audit: 'blocked' },
  insider: { firewall: 'partial', honeypot: 'blocked', audit: 'pass' },
};

/** Teto de perda por ataque: fração do caixa exposto (acima do cofre). */
export const MAX_LOSS_FRACTION = 0.1;
/** O cofre protege tantos segundos de receita bruta. */
export const VAULT_SECONDS = 300;

export function vectorOf(threat: Pick<ActiveThreat, 'id'>): AttackVector {
  let h = 0;
  for (let i = 0; i < threat.id.length; i++) h = (h * 31 + threat.id.charCodeAt(i)) >>> 0;
  return (['ddos', 'phishing', 'insider'] as const)[h % 3];
}

export function postureOf(state: GameState): Posture {
  const p = state.street?.posture;
  return p === 'honeypot' || p === 'audit' ? p : 'firewall';
}

export function setPosture(state: GameState, p: Posture): void {
  if (state.street) state.street.posture = p;
}

export function vaultAmount(grossPerSec: number): number {
  return Math.max(2_000, grossPerSec * VAULT_SECONDS);
}

export interface AutoDefense {
  vector: AttackVector;
  matchup: Matchup;
  loss: number;
  refund: number;
}

/**
 * Resolve um ataque rival que expirou sem resposta.
 * `mitigation`: fração (0..0,75) vinda dos itens de segurança.
 */
export function resolveUndefendedHack(state: GameState, threat: ActiveThreat, mitigation: number, grossPerSec: number): AutoDefense {
  const vector = vectorOf(threat);
  const matchup = TABLE[vector][postureOf(state)];
  const factor = matchup === 'blocked' ? 0 : matchup === 'partial' ? 0.5 : 1;
  const exposed = Math.max(0, state.cash - vaultAmount(grossPerSec));
  const raw = threat.cashAtRisk * (1 - mitigation) * factor;
  const loss = Math.max(0, Math.min(Math.floor(raw), Math.floor(exposed * MAX_LOSS_FRACTION)));
  const refund = matchup === 'blocked' && postureOf(state) === 'honeypot' ? Math.round(threat.cashAtRisk * 0.08) : 0;
  state.cash = Math.max(0, state.cash - loss + refund);
  if (refund) state.totalEarned += refund;
  return { vector, matchup, loss, refund };
}

/** Multas de batida policial também só atingem o caixa exposto, com teto. */
export function capFine(state: GameState, fine: number, grossPerSec: number, maxFraction: number): number {
  const exposed = Math.max(0, state.cash - vaultAmount(grossPerSec));
  return Math.max(0, Math.min(fine, Math.floor(exposed * maxFraction)));
}
