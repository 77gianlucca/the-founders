/**
 * Desafios diários e semanais (Fase 3).
 *
 * Regras anti-abuso (pedido do design): nada pune quem fica dias sem jogar.
 * - Sem streak, sem "perdeu o dia". Um período novo só troca os desafios e zera o progresso.
 * - Progresso é medido como diferença desde o começo do período (snapshot dos contadores), então
 *   não depende de estar online na virada.
 * - 3 diários + 2 semanais, escolhidos de forma determinística pela data e pelo nome da startup.
 * - Recompensa em segundos de receita + XP + clout, paga na hora em que completa.
 */
import type { GameState } from '../types';
import type { IconName } from '../../ui/icons';
import type { QuestReward } from './Quests';

export interface ChallengeCounters {
  commits: number;
  /** Cargas entregues (Rua); ausente em períodos salvos antes da troca. */
  cargo?: number;
  earned: number;
  deals: number;
  team: number;
  clubRounds: number;
  blocked: number;
  dilemmas: number;
  level: number;
  /** Receita bruta por segundo no início do período (escala as metas de dinheiro). */
  grossAtStart: number;
}

export interface ChallengePeriodState {
  key: string;
  picks: string[];
  start: ChallengeCounters;
  done: string[];
}

export interface ChallengeState {
  daily: ChallengePeriodState | null;
  weekly: ChallengePeriodState | null;
}

export function createChallengeState(): ChallengeState {
  return { daily: null, weekly: null };
}

export function sanitizeChallengeState(raw: unknown): ChallengeState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChallengeState>;
  const per = (p: unknown): ChallengePeriodState | null => {
    if (!p || typeof p !== 'object') return null;
    const x = p as ChallengePeriodState;
    if (typeof x.key !== 'string' || !Array.isArray(x.picks) || !x.start || typeof x.start !== 'object') return null;
    const st = x.start as unknown as Record<string, unknown>;
    const num = (k: string) => (Number.isFinite(Number(st[k])) ? Number(st[k]) : 0);
    return {
      key: x.key,
      picks: x.picks.filter((id): id is string => typeof id === 'string' && ALL.some((c) => c.id === id)),
      start: {
        commits: num('commits'), earned: num('earned'), deals: num('deals'), team: num('team'),
        clubRounds: num('clubRounds'), blocked: num('blocked'), dilemmas: num('dilemmas'), level: num('level'),
        grossAtStart: num('grossAtStart'),
      },
      done: Array.isArray(x.done) ? x.done.filter((id): id is string => typeof id === 'string') : [],
    };
  };
  return { daily: per(r.daily), weekly: per(r.weekly) };
}

const teamSize = (s: GameState) => Object.values(s.team).reduce((a, b) => a + (b || 0), 0);

export function snapshot(s: GameState, gross: number): ChallengeCounters {
  return {
    commits: s.claudeCommits,
    cargo: s.street?.deliveries ?? 0,
    earned: s.totalEarned,
    deals: s.completedDeals.length,
    team: teamSize(s),
    clubRounds: s.trust?.rounds ?? 0,
    blocked: s.raidsBlocked ?? 0,
    dilemmas: s.dilemmas?.history.length ?? 0,
    level: s.level,
    grossAtStart: gross,
  };
}

export interface ChallengeDef {
  id: string;
  kind: 'daily' | 'weekly';
  title: string;
  icon: IconName;
  minLevel: number;
  /** Progresso desde o início do período. */
  progress: (s: GameState, start: ChallengeCounters) => { cur: number; target: number };
  reward: QuestReward;
  /** Só sorteia se isto for verdade no início do período. */
  available?: (s: GameState) => boolean;
}

const has = (cur: number, target: number) => ({ cur: Math.max(0, Math.min(cur, target)), target });
/** Meta de faturamento: N segundos da receita do início do período (piso para começo de jogo). */
const earnTarget = (start: ChallengeCounters, secs: number) => Math.max(2_000, Math.round(start.grossAtStart * secs));

const DAILY: ChallengeDef[] = [
  { id: 'd_cargo', kind: 'daily', title: 'Entregar 3 cargas da Rua', icon: 'map', minLevel: 2,
    progress: (s, st) => has((s.street?.deliveries ?? 0) - (st.cargo ?? Infinity), 3), reward: { incomeSeconds: 90, cash: 300, xp: 150 } },
  { id: 'd_earn', kind: 'daily', title: 'Faturar 15 min de receita', icon: 'cash', minLevel: 2,
    progress: (s, st) => has(s.totalEarned - st.earned, earnTarget(st, 900)), reward: { incomeSeconds: 120, cash: 400, xp: 150 } },
  { id: 'd_hire', kind: 'daily', title: 'Contratar 5 pessoas', icon: 'team', minLevel: 2,
    progress: (s, st) => has(teamSize(s) - st.team, 5), reward: { incomeSeconds: 90, cash: 300, xp: 120 } },
  { id: 'd_club', kind: 'daily', title: '3 rodadas no Club Zero', icon: 'club', minLevel: 5,
    progress: (s, st) => has((s.trust?.rounds ?? 0) - st.clubRounds, 3), reward: { incomeSeconds: 90, xp: 200, clout: 3 } },
  { id: 'd_dilemma', kind: 'daily', title: 'Responder 1 mensagem', icon: 'bell', minLevel: 6,
    progress: (s, st) => has((s.dilemmas?.history.length ?? 0) - st.dilemmas, 1), reward: { incomeSeconds: 60, xp: 120 } },
  { id: 'd_deal', kind: 'daily', title: 'Fechar 1 negociação', icon: 'handshake', minLevel: 14,
    progress: (s, st) => has(s.completedDeals.length - st.deals, 1), reward: { incomeSeconds: 150, xp: 300, clout: 4 } },
  { id: 'd_defend', kind: 'daily', title: 'Bloquear 1 ataque', icon: 'shield', minLevel: 10,
    progress: (s, st) => has((s.raidsBlocked ?? 0) - st.blocked, 1), reward: { incomeSeconds: 120, xp: 250 } },
  { id: 'd_level', kind: 'daily', title: 'Subir 1 nível', icon: 'level', minLevel: 1,
    progress: (s, st) => has(s.level - st.level, 1), reward: { incomeSeconds: 90, cash: 300, xp: 0, clout: 2 } },
];

const WEEKLY: ChallengeDef[] = [
  { id: 'w_cargo', kind: 'weekly', title: 'Entregar 20 cargas na semana', icon: 'map', minLevel: 2,
    progress: (s, st) => has((s.street?.deliveries ?? 0) - (st.cargo ?? Infinity), 20), reward: { incomeSeconds: 480, cash: 2_000, xp: 800, clout: 8 } },
  { id: 'w_earn', kind: 'weekly', title: 'Faturar 2 h de receita', icon: 'mrr', minLevel: 2,
    progress: (s, st) => has(s.totalEarned - st.earned, earnTarget(st, 7200)), reward: { incomeSeconds: 600, cash: 2_500, xp: 800 } },
  { id: 'w_levels', kind: 'weekly', title: 'Subir 4 níveis', icon: 'crown', minLevel: 1,
    progress: (s, st) => has(s.level - st.level, 4), reward: { incomeSeconds: 480, cash: 2_000, xp: 0, clout: 10 } },
  { id: 'w_deals', kind: 'weekly', title: 'Fechar 3 negociações', icon: 'handshake', minLevel: 14,
    progress: (s, st) => has(s.completedDeals.length - st.deals, 3), reward: { incomeSeconds: 600, xp: 1_500, clout: 12 } },
  { id: 'w_club', kind: 'weekly', title: '12 rodadas no Club Zero', icon: 'club', minLevel: 5,
    progress: (s, st) => has((s.trust?.rounds ?? 0) - st.clubRounds, 12), reward: { incomeSeconds: 420, xp: 900, clout: 10 } },
  { id: 'w_team', kind: 'weekly', title: 'Contratar 25 pessoas', icon: 'team', minLevel: 6,
    progress: (s, st) => has(teamSize(s) - st.team, 25), reward: { incomeSeconds: 480, xp: 900 } },
];

const ALL: ChallengeDef[] = [...DAILY, ...WEEKLY];

export function challengeById(id: string): ChallengeDef | undefined {
  return ALL.find((c) => c.id === id);
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Semana começando na segunda-feira (data da segunda). */
export function weekKey(d: Date): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (m.getDay() + 6) % 7;
  m.setDate(m.getDate() - dow);
  return `W${dayKey(m)}`;
}

function pick(pool: ChallengeDef[], n: number, seed: string, s: GameState): string[] {
  const avail = pool.filter((c) => s.level >= c.minLevel && (!c.available || c.available(s)));
  const scored = avail.map((c) => ({ c, k: hash(seed + c.id) })).sort((a, b) => a.k - b.k);
  return scored.slice(0, n).map((x) => x.c.id);
}

export interface ChallengeCompletion {
  def: ChallengeDef;
  cash: number;
}

/** Troca de período quando muda o dia/semana e paga o que completou. */
export function tickChallenges(
  s: GameState,
  gross: number,
  now: Date,
  pay: (r: QuestReward) => number
): { completions: ChallengeCompletion[]; newDay: boolean } {
  if (!s.challenges) s.challenges = createChallengeState();
  const c = s.challenges;
  const seedBase = s.startupName || 'x';
  let newDay = false;
  const dk = dayKey(now);
  if (!c.daily || c.daily.key !== dk) {
    newDay = c.daily !== null;
    c.daily = { key: dk, picks: pick(DAILY, 3, seedBase + dk, s), start: snapshot(s, gross), done: [] };
  }
  const wk = weekKey(now);
  if (!c.weekly || c.weekly.key !== wk) {
    c.weekly = { key: wk, picks: pick(WEEKLY, 2, seedBase + wk, s), start: snapshot(s, gross), done: [] };
  }
  const completions: ChallengeCompletion[] = [];
  for (const per of [c.daily, c.weekly]) {
    for (const id of per.picks) {
      if (per.done.includes(id)) continue;
      const def = challengeById(id);
      if (!def) continue;
      const p = def.progress(s, per.start);
      if (p.cur >= p.target) {
        per.done.push(id);
        completions.push({ def, cash: pay(def.reward) });
      }
    }
  }
  return { completions, newDay };
}

export interface ChallengeView {
  def: ChallengeDef;
  cur: number;
  target: number;
  done: boolean;
}

export function viewChallenges(s: GameState): { daily: ChallengeView[]; weekly: ChallengeView[] } {
  const v = (per: ChallengePeriodState | null): ChallengeView[] =>
    (per?.picks ?? [])
      .map((id) => challengeById(id))
      .filter((d): d is ChallengeDef => !!d)
      .map((def) => {
        const done = per!.done.includes(def.id);
        const p = def.progress(s, per!.start);
        return { def, cur: done ? p.target : p.cur, target: p.target, done };
      });
  return { daily: v(s.challenges?.daily ?? null), weekly: v(s.challenges?.weekly ?? null) };
}
