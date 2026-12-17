/**
 * Missões (Fase 3): a linha principal conta a história da kitnet à Singularidade, um objetivo de
 * cada vez, e as secundárias apontam para os NPCs dos hubs e metas de economia.
 *
 * - Sempre existe um objetivo ativo (`activeMain`), mostrado na HUD e no app Missões.
 * - `checkQuests` roda no loop (~350 ms): conclui o que já foi cumprido, paga a recompensa e avança.
 * - Saves antigos: `syncQuestsSilently` pula, sem pagar, o que o jogador já tinha feito antes de
 *   o sistema existir.
 * - Recompensa em dinheiro = max(piso, N segundos de receita), para valer o mesmo em qualquer fase.
 */
import type { GameState } from '../types';
import type { IconName } from '../../ui/icons';
import { DEAL_NPCS } from '../puzzles';
import { ZONES } from '../data';

export interface QuestState {
  /** Índice da missão principal ativa (== MAIN_QUESTS.length quando a linha acabou). */
  main: number;
  /** Ids de missões secundárias já concluídas. */
  done: string[];
}

export function createQuestState(): QuestState {
  return { main: 0, done: [] };
}

export function sanitizeQuestState(raw: unknown): QuestState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<QuestState>;
  const main = Math.floor(Number(r.main));
  return {
    main: Number.isFinite(main) ? Math.max(0, Math.min(MAIN_QUESTS.length, main)) : 0,
    done: Array.isArray(r.done) ? r.done.filter((x): x is string => typeof x === 'string').slice(0, 500) : [],
  };
}

export interface QuestProgress {
  cur: number;
  target: number;
}

export interface QuestReward {
  /** Piso em dólares. */
  cash?: number;
  /** Segundos de receita bruta (o maior entre isto e o piso). */
  incomeSeconds?: number;
  xp?: number;
  clout?: number;
}

export interface QuestDef {
  id: string;
  act: string;
  title: string;
  /** Onde/como fazer (curto, aparece embaixo do título). */
  hint: string;
  icon: IconName;
  progress: (s: GameState) => QuestProgress;
  reward: QuestReward;
}

const teamSize = (s: GameState) => Object.values(s.team).reduce((a, b) => a + (b || 0), 0);
const has = (n: number, target: number): QuestProgress => ({ cur: Math.min(n, target), target });
const flag = (ok: boolean): QuestProgress => ({ cur: ok ? 1 : 0, target: 1 });

export const ACTS = ['ATO I · KITNET', 'ATO II · SEED', 'ATO III · ESCALA', 'ATO IV · COMPUTE', 'EPÍLOGO'];

export const MAIN_QUESTS: QuestDef[] = [
  // ---------------- ATO I ----------------
  { id: 'm_commit', act: ACTS[0], title: 'Primeiros commits', hint: 'Segure o ritmo no [ESPAÇO]: 10 commits com o Claude Code.', icon: 'code',
    progress: (s) => has(s.claudeCommits, 10), reward: { cash: 60, xp: 30 } },
  { id: 'm_sdr', act: ACTS[0], title: 'Alguém para prospectar', hint: 'Celular [TAB] → Prédio HQ → contrate um SDR Júnior.', icon: 'user',
    progress: (s) => has(s.team['sdr_junior'] || 0, 1), reward: { cash: 120, xp: 40 } },
  { id: 'm_closer', act: ACTS[0], title: 'Feche o funil', hint: 'SDR gera lead, Closer transforma em receita. Contrate um Closer Pleno.', icon: 'handshake',
    progress: (s) => has(s.team['closer_pleno'] || 0, 1), reward: { cash: 200, xp: 60 } },
  { id: 'm_mvp', act: ACTS[0], title: 'MVP que não cai', hint: 'Prédio HQ → Produtos: leve o Claude MVP ao nível 3.', icon: 'rocket',
    progress: (s) => has(s.products['claude_mvp'] || 0, 3), reward: { incomeSeconds: 40, cash: 250, xp: 80 } },
  { id: 'm_car', act: ACTS[0], title: 'Rodas próprias', hint: 'Celular → Garagem: compre seu primeiro carro. [F] entra e sai.', icon: 'car',
    progress: (s) => has(s.ownedCars.length, 1), reward: { incomeSeconds: 40, cash: 300, xp: 90, clout: 3 } },
  { id: 'm_team5', act: ACTS[0], title: 'Squad de cinco', hint: 'Tenha 5 pessoas no time. Cuidado com o burn: cada contratação pesa.', icon: 'team',
    progress: (s) => has(teamSize(s), 5), reward: { incomeSeconds: 60, cash: 500, xp: 150 } },
  { id: 'm_home', act: ACTS[0], title: 'Adeus, kitnet', hint: 'Celular → Casa: mude para um lugar melhor (mais energia máxima).', icon: 'home',
    progress: (s) => has(s.homeTier, 1), reward: { incomeSeconds: 60, cash: 800, xp: 200, clout: 5 } },

  // ---------------- ATO II ----------------
  { id: 'm_lvl8', act: ACTS[1], title: 'Founder em formação', hint: 'Chegue ao nível 8. Invista os pontos de skill no Rank [R].', icon: 'level',
    progress: (s) => has(s.level, 8), reward: { incomeSeconds: 60, cash: 1_000, xp: 0 } },
  { id: 'm_seed', act: ACTS[1], title: 'Rodada Seed', hint: 'Valuation de $400K libera o leilão de term sheets (Celular → Rodadas VC).', icon: 'contract',
    progress: (s) => flag(s.completedAuctions.includes('vc_seed')), reward: { incomeSeconds: 90, xp: 400, clout: 8 } },
  { id: 'm_office', act: ACTS[1], title: 'Escritório de verdade', hint: 'Prédio HQ → suba o escritório. Multiplica a receita de tudo.', icon: 'office',
    progress: (s) => has(s.officeTier, 1), reward: { incomeSeconds: 90, xp: 400 } },
  { id: 'm_trip', act: ACTS[1], title: 'Primeiro negócio fora', hint: 'No nível 14 Trancoso abre. Viaje [M] e feche com um investidor local.', icon: 'jet',
    progress: (s) => has(s.completedDeals.length, 1), reward: { incomeSeconds: 120, xp: 600, clout: 10 } },
  { id: 'm_fintech', act: ACTS[1], title: 'Primeira vertical', hint: 'Celular → Império: abra a Fintech de Crédito IA.', icon: 'bank',
    progress: (s) => has(s.verticals['fintech_ai'] || 0, 1), reward: { incomeSeconds: 120, xp: 600 } },

  // ---------------- ATO III ----------------
  { id: 'm_seriesA', act: ACTS[2], title: 'Series A', hint: 'Valuation de $4M. Escolha bem: diluição agora custa caro no IPO.', icon: 'contract',
    progress: (s) => flag(s.completedAuctions.includes('vc_series_a')), reward: { incomeSeconds: 150, xp: 1_000, clout: 15 } },
  { id: 'm_team15', act: ACTS[2], title: 'Quinze cadeiras', hint: 'Time com 15 pessoas. Equilibre SDRs e Closers no funil.', icon: 'team',
    progress: (s) => has(teamSize(s), 15), reward: { incomeSeconds: 150, xp: 1_000 } },
  { id: 'm_deals3', act: ACTS[2], title: 'Rede de capital', hint: 'Feche 3 negociações em hubs diferentes. Reputação viaja junto.', icon: 'handshake',
    progress: (s) => has(s.completedDeals.length, 3), reward: { incomeSeconds: 180, xp: 1_500, clout: 20 } },
  { id: 'm_seriesB', act: ACTS[2], title: 'Series B', hint: 'Valuation de $45M. Agora você é alvo: reforce a segurança [C].', icon: 'contract',
    progress: (s) => flag(s.completedAuctions.includes('vc_series_b')), reward: { incomeSeconds: 180, xp: 2_000, clout: 25 } },
  { id: 'm_lvl25', act: ACTS[2], title: 'Peso pesado', hint: 'Chegue ao nível 25.', icon: 'crown',
    progress: (s) => has(s.level, 25), reward: { incomeSeconds: 180, xp: 0, clout: 20 } },

  // ---------------- ATO IV ----------------
  { id: 'm_dc', act: ACTS[3], title: 'Mega Data Center', hint: 'Império → Mega Data Center (nível 30). Compute é o novo petróleo.', icon: 'datacenter',
    progress: (s) => has(s.verticals['mega_datacenter'] || 0, 1), reward: { incomeSeconds: 240, xp: 3_000 } },
  { id: 'm_model', act: ACTS[3], title: 'Modelo próprio', hint: 'Treine a 1ª geração de Foundation Model no Data Center.', icon: 'cpu',
    progress: (s) => has(s.model?.gen || 0, 1), reward: { incomeSeconds: 240, xp: 3_000, clout: 30 } },
  { id: 'm_foundation', act: ACTS[3], title: 'Laboratório de fronteira', hint: 'Império → Foundation AI (nível 36).', icon: 'ai',
    progress: (s) => has(s.verticals['foundation_ai'] || 0, 1), reward: { incomeSeconds: 300, xp: 4_000 } },
  { id: 'm_core', act: ACTS[3], title: 'Núcleo da Singularidade', hint: 'Império → Singularity Core (nível 40).', icon: 'agi',
    progress: (s) => has(s.verticals['singularity_core'] || 0, 1), reward: { incomeSeconds: 300, xp: 5_000 } },
  { id: 'm_sing', act: ACTS[3], title: 'Singularidade', hint: 'Despeje compute e caixa na convergência até 100%.', icon: 'singularity',
    progress: (s) => ({ cur: Math.min(100, Math.round(s.singularityAchieved ? 100 : s.singularityProgress || 0)), target: 100 }),
    reward: { incomeSeconds: 600, xp: 10_000, clout: 100 } },

  // ---------------- EPÍLOGO ----------------
  { id: 'm_prestige', act: ACTS[4], title: 'Recomeçar mais forte', hint: 'Faça o ciclo de Prestige e gaste Legacy Points nos perks.', icon: 'refresh',
    progress: (s) => has(s.prestigeCount, 1), reward: { cash: 5_000, xp: 500 } },
];

// ---------------- Secundárias ----------------

export interface SideQuestDef extends QuestDef {
  /** Só aparece quando isto é verdade. */
  available: (s: GameState) => boolean;
}

const zoneUnlock = (zone: string) => ZONES.find((z) => z.id === zone)?.unlockLevel ?? 1;
const zoneName = (zone: string) => ZONES.find((z) => z.id === zone)?.name ?? zone;

const NPC_SIDE: SideQuestDef[] = DEAL_NPCS.map((n) => ({
  id: `s_deal_${n.id}`,
  act: 'SECUNDÁRIA · ' + zoneName(n.zone).toUpperCase(),
  title: `Fechar com ${n.name}`,
  hint: `${n.company} em ${zoneName(n.zone)}. Viaje [M] e aperte [E] perto do NPC.`,
  icon: 'handshake' as IconName,
  available: (s: GameState) => s.level >= zoneUnlock(n.zone),
  progress: (s: GameState) => flag(s.completedDeals.includes(n.id)),
  reward: { incomeSeconds: 60 + n.difficulty * 30, xp: 150 * n.difficulty, clout: 2 * n.difficulty },
}));

const ECON_SIDE: SideQuestDef[] = [
  { id: 's_sdrai5', act: 'SECUNDÁRIA · TIME', title: 'Exército de SDRs IA', hint: 'Tenha 5 SDRs de IA.', icon: 'robot',
    available: (s) => s.level >= 8, progress: (s) => has(s.team['sdr_ai'] || 0, 5), reward: { incomeSeconds: 90, xp: 300 } },
  { id: 's_copilot5', act: 'SECUNDÁRIA · PRODUTO', title: 'Copilot nível 5', hint: 'Prédio HQ → Produtos: Copilot SaaS no nível 5.', icon: 'code',
    available: (s) => s.level >= 9, progress: (s) => has(s.products['copilot_saas'] || 0, 5), reward: { incomeSeconds: 90, xp: 400 } },
  { id: 's_cars3', act: 'SECUNDÁRIA · GARAGEM', title: 'Colecionador', hint: 'Tenha 3 carros na garagem.', icon: 'car',
    available: (s) => s.ownedCars.length >= 1, progress: (s) => has(s.ownedCars.length, 3), reward: { incomeSeconds: 60, xp: 300, clout: 8 } },
  { id: 's_security', act: 'SECUNDÁRIA · CYBER', title: 'Blindagem básica', hint: 'Cyber [C]: compre 2 itens de segurança.', icon: 'shield',
    available: (s) => s.level >= 6, progress: (s) => has(Object.values(s.security || {}).filter((v) => (v || 0) > 0).length, 2), reward: { incomeSeconds: 60, xp: 250 } },
  { id: 's_blocked3', act: 'SECUNDÁRIA · CYBER', title: 'Firewall humano', hint: 'Bloqueie 3 invasões ou batidas.', icon: 'cyber',
    available: (s) => s.level >= 10, progress: (s) => has(s.raidsBlocked || 0, 3), reward: { incomeSeconds: 120, xp: 500, clout: 10 } },
  { id: 's_hard', act: 'SECUNDÁRIA · HARDWARE', title: 'Fábrica em Shenzhen', hint: 'Império → Hardware de Shenzhen (nível 22).', icon: 'gpu',
    available: (s) => s.level >= 22, progress: (s) => has(s.verticals['shenzhen_hw'] || 0, 1), reward: { incomeSeconds: 150, xp: 800 } },
  { id: 's_team40', act: 'SECUNDÁRIA · TIME', title: 'Unicórnio de verdade', hint: 'Time com 40 pessoas.', icon: 'team',
    available: (s) => s.level >= 18, progress: (s) => has(teamSize(s), 40), reward: { incomeSeconds: 180, xp: 1_200 } },
];

export const SIDE_QUESTS: SideQuestDef[] = [...ECON_SIDE, ...NPC_SIDE];

/** Máximo de secundárias ativas ao mesmo tempo (as primeiras disponíveis da lista). */
export const MAX_ACTIVE_SIDE = 3;

export function activeMain(s: GameState): QuestDef | null {
  return MAIN_QUESTS[s.quests?.main ?? 0] ?? null;
}

export function activeSide(s: GameState): SideQuestDef[] {
  const done = new Set(s.quests?.done ?? []);
  const open = (list: SideQuestDef[]) => list.filter((q) => !done.has(q.id) && q.available(s));
  // Até 2 NPCs (motivo para viajar) e o resto metas de economia.
  const npc = open(NPC_SIDE).slice(0, 2);
  const econ = open(ECON_SIDE).slice(0, MAX_ACTIVE_SIDE - npc.length);
  return [...npc, ...econ];
}

export function isComplete(q: QuestDef, s: GameState): boolean {
  const p = q.progress(s);
  return p.cur >= p.target;
}

export function rewardCash(r: QuestReward, grossCashPerSec: number): number {
  return Math.round(Math.max(r.cash ?? 0, (r.incomeSeconds ?? 0) * grossCashPerSec));
}

export function describeReward(r: QuestReward, grossCashPerSec: number, fmt: (n: number) => string): string {
  const parts: string[] = [];
  const cash = rewardCash(r, grossCashPerSec);
  if (cash > 0) parts.push(fmt(cash));
  if (r.xp) parts.push(`${r.xp} XP`);
  if (r.clout) parts.push(`+${r.clout} clout`);
  return parts.join(' · ');
}

export interface QuestCompletion {
  quest: QuestDef;
  main: boolean;
  cash: number;
  xp: number;
  clout: number;
  /** Ato novo começou (para a HUD anunciar). */
  newAct?: string;
}

/**
 * Conclui o que estiver cumprido. `grantXp` vem do state.ts (evita import circular).
 * Conclui no máximo uma principal por chamada, para cada conquista ter seu momento na tela.
 */
export function checkQuests(
  s: GameState,
  grossCashPerSec: number,
  grantXp: (xp: number) => void
): QuestCompletion[] {
  if (!s.quests) s.quests = createQuestState();
  const out: QuestCompletion[] = [];
  const pay = (q: QuestDef, main: boolean): QuestCompletion => {
    const cash = rewardCash(q.reward, grossCashPerSec);
    s.cash += cash;
    s.totalEarned += cash;
    s.clout += q.reward.clout ?? 0;
    if (q.reward.xp) grantXp(q.reward.xp);
    return { quest: q, main, cash, xp: q.reward.xp ?? 0, clout: q.reward.clout ?? 0 };
  };

  const m = activeMain(s);
  if (m && isComplete(m, s)) {
    const c = pay(m, true);
    s.quests.main += 1;
    const next = activeMain(s);
    if (next && next.act !== m.act) c.newAct = next.act;
    out.push(c);
  }
  for (const q of activeSide(s)) {
    if (isComplete(q, s)) {
      s.quests.done.push(q.id);
      out.push(pay(q, false));
    }
  }
  return out;
}

/** Save antigo: avança sem pagar pelo que já estava feito. */
export function syncQuestsSilently(s: GameState): void {
  if (!s.quests) s.quests = createQuestState();
  while (s.quests.main < MAIN_QUESTS.length && isComplete(MAIN_QUESTS[s.quests.main], s)) s.quests.main += 1;
  for (const q of SIDE_QUESTS) {
    if (!s.quests.done.includes(q.id) && q.available(s) && isComplete(q, s)) s.quests.done.push(q.id);
  }
}
