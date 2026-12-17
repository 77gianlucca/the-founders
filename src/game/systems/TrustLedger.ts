/**
 * TRUST LEDGER — histórico de confiança e Dilema do Prisioneiro REPETIDO (bíblia §1.1).
 *
 * - A "Mesa Secreta" da Club Zero tem frequentadores fixos (`TABLE_REGULARS`). O oponente gira
 *   entre eles, então você reencontra os mesmos rivais e eles LEMBRAM da sua última jogada.
 * - Cada frequentador tem uma estratégia clássica de jogo repetido (determinística por rival):
 *   Tit-for-Tat, Grim Trigger, Tit-for-Tat Generoso e Oportunista. Há 10% de "ruído de mercado".
 * - `score` (0–100, começa em 50) é a reputação pública de cumprir pactos. Consequências:
 *   • negociações com NPCs começam com confiança ajustada (±10);
 *   • trair quem cooperou marca "Margem Predatória" por 5 min → Term Sheets de VC custam +2% equity;
 *   • score muito baixo (< 30) deixa os rivais mais agressivos (invasões mais prováveis).
 * - A matriz de payoff (caixa/clout/guanxi/estresse) NÃO mudou: só quem é o oponente e como ele decide.
 */
import { RIVAL_FOUNDERS } from '../data';
import type { GameState, RivalFounder } from '../types';

export type PDMove = 'C' | 'D';
export type RivalStrategy = 'tit_for_tat' | 'grim' | 'generous' | 'opportunist';

export interface TrustRound {
  rivalId: string;
  you: PDMove;
  them: PDMove;
  /** Date.now() da rodada. */
  at: number;
}

export interface RivalMemory {
  /** Sua última jogada contra este rival. */
  lastYou: PDMove;
  /** Quantas vezes você traiu este rival. */
  betrayals: number;
  /** Grim Trigger disparado: este rival nunca mais coopera (salvo raro perdão). */
  grudge: boolean;
}

export interface TrustLedgerState {
  score: number;
  rounds: number;
  history: TrustRound[];
  memory: Record<string, RivalMemory>;
  /** Até quando (Date.now) dura o marcador público "Margem Predatória". 0 = inativo. */
  predatoryUntil: number;
}

export const TRUST_START = 50;
const HISTORY_MAX = 12;
const NOISE = 0.1;
const PREDATORY_MS = 5 * 60 * 1000;
/** Pontos de equity extras nos Term Sheets enquanto a Margem Predatória está ativa. */
export const PREDATORY_EQUITY_PENALTY = 2;

/** Frequentadores da Mesa Secreta (founders do começo de jogo) e a estratégia de cada um. */
const TABLE_REGULARS: Array<{ id: string; strategy: RivalStrategy }> = [
  { id: 'r0', strategy: 'tit_for_tat' },
  { id: 'r0b', strategy: 'grim' },
  { id: 'r_tr1', strategy: 'generous' },
  { id: 'r_fl1', strategy: 'opportunist' },
];

export const STRATEGY_HINT: Record<RivalStrategy, string> = {
  tit_for_tat: 'Retribui na mesma moeda: repete a sua última jogada contra ele.',
  grim: 'Gatilho implacável: coopera até a primeira traição — depois nunca mais.',
  generous: 'Generoso: costuma retribuir, mas às vezes perdoa uma traição.',
  opportunist: 'Oportunista: só coopera com quem tem reputação alta (Trust ≥ 50).',
};

export function createTrustLedger(): TrustLedgerState {
  return { score: TRUST_START, rounds: 0, history: [], memory: {}, predatoryUntil: 0 };
}

/** Sanitiza o ledger vindo do save (saves antigos não têm o campo). */
export function sanitizeTrustLedger(raw: unknown): TrustLedgerState {
  const base = createTrustLedger();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<TrustLedgerState>;
  const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const move = (v: unknown): PDMove => (v === 'D' ? 'D' : 'C');
  const memory: Record<string, RivalMemory> = {};
  if (r.memory && typeof r.memory === 'object') {
    for (const [id, m] of Object.entries(r.memory)) {
      if (!m || typeof m !== 'object') continue;
      memory[id] = {
        lastYou: move((m as RivalMemory).lastYou),
        betrayals: Math.max(0, Math.floor(num((m as RivalMemory).betrayals, 0))),
        grudge: Boolean((m as RivalMemory).grudge),
      };
    }
  }
  return {
    score: Math.min(100, Math.max(0, num(r.score, TRUST_START))),
    rounds: Math.max(0, Math.floor(num(r.rounds, 0))),
    history: Array.isArray(r.history)
      ? r.history.slice(-HISTORY_MAX).map((h) => ({
          rivalId: String(h?.rivalId ?? ''),
          you: move(h?.you),
          them: move(h?.them),
          at: num(h?.at, 0),
        }))
      : [],
    memory,
    predatoryUntil: Math.max(0, num(r.predatoryUntil, 0)),
  };
}

export interface TableOpponent {
  rival: RivalFounder;
  strategy: RivalStrategy;
  memory: RivalMemory | null;
}

/** Quem senta na mesa na PRÓXIMA rodada (mostrado antes da escolha). */
export function getNextOpponent(state: GameState): TableOpponent {
  const regulars = TABLE_REGULARS.map((t) => ({ ...t, rival: RIVAL_FOUNDERS.find((r) => r.id === t.id) })).filter(
    (t): t is { id: string; strategy: RivalStrategy; rival: RivalFounder } => Boolean(t.rival)
  );
  if (regulars.length === 0) {
    // Dados sem os frequentadores (não deve acontecer): primeiro rival, Tit-for-Tat.
    const rival = RIVAL_FOUNDERS[0];
    return { rival, strategy: 'tit_for_tat', memory: state.trust.memory[rival.id] ?? null };
  }
  const pick = regulars[state.trust.rounds % regulars.length];
  return { rival: pick.rival, strategy: pick.strategy, memory: state.trust.memory[pick.rival.id] ?? null };
}

/** Decisão do rival (com ruído de mercado). `rand` injetável para testes. */
export function decideRivalMove(state: GameState, opp: TableOpponent, rand: () => number = Math.random): PDMove {
  const mem = opp.memory;
  const score = state.trust.score;
  let move: PDMove;
  switch (opp.strategy) {
    case 'tit_for_tat':
      move = mem ? mem.lastYou : score >= 40 ? 'C' : 'D';
      break;
    case 'grim':
      move = mem?.grudge ? (rand() < 0.05 ? 'C' : 'D') : 'C';
      break;
    case 'generous':
      move = mem ? (mem.lastYou === 'D' && rand() >= 0.35 ? 'D' : 'C') : 'C';
      break;
    case 'opportunist':
      move = score >= 50 ? (rand() < 0.75 ? 'C' : 'D') : 'D';
      break;
  }
  if (rand() < NOISE) move = move === 'C' ? 'D' : 'C';
  return move;
}

/** Registra a rodada, atualiza memória do rival, score e marcador de Margem Predatória. */
export function recordRound(state: GameState, opp: TableOpponent, you: PDMove, them: PDMove, now = Date.now()): void {
  const t = state.trust;
  const prev = t.memory[opp.rival.id];
  const betrayed = you === 'D';
  t.memory[opp.rival.id] = {
    lastYou: you,
    betrayals: (prev?.betrayals ?? 0) + (betrayed ? 1 : 0),
    grudge: Boolean(prev?.grudge) || (opp.strategy === 'grim' && betrayed),
  };

  let delta = 0;
  if (you === 'C') delta = them === 'D' ? 6 : 4; // honrar pacto mesmo traído vale mais
  else if (them === 'C') {
    delta = -12; // trair quem cooperou
    t.predatoryUntil = now + PREDATORY_MS;
  } else delta = -5; // guerra de preços
  t.score = Math.min(100, Math.max(0, t.score + delta));

  t.rounds += 1;
  t.history.push({ rivalId: opp.rival.id, you, them, at: now });
  if (t.history.length > HISTORY_MAX) t.history.splice(0, t.history.length - HISTORY_MAX);
}

export function isPredatory(state: GameState, now = Date.now()): boolean {
  return state.trust.predatoryUntil > now;
}

/** Ajuste de confiança inicial nas negociações com NPCs: -10 (score 0) a +10 (score 100). */
export function negotiationTrustBonus(state: GameState): number {
  return Math.round((state.trust.score - TRUST_START) / 5);
}

/** Equity cobrada por um Term Sheet considerando a Margem Predatória. */
export function effectiveEquityCost(state: GameState, baseEquityCost: number): number {
  return isPredatory(state) ? baseEquityCost + PREDATORY_EQUITY_PENALTY : baseEquityCost;
}

/** Multiplicador da chance de invasões de rivais: reputação muito baixa atrai retaliação. */
export function rivalAggressionMult(state: GameState): number {
  return state.trust.score < 30 ? 1.5 : 1;
}

export function trustLabel(score: number): string {
  if (score >= 80) return 'Palavra de ouro';
  if (score >= 60) return 'Confiável';
  if (score >= 40) return 'Neutro';
  if (score >= 20) return 'Suspeito';
  return 'Predador';
}
