/**
 * Nêmesis (Fase 3): um rival fixo que nota você no começo, corre lado a lado, provoca no feed,
 * lembra das suas traições e escala ao longo do jogo.
 *
 * - Escolhido uma vez (nível 3) entre os founders rivais da cidade, de forma determinística pelo
 *   nome da startup do jogador (cada save tem "o seu" rival).
 * - Valuation dele acompanha o seu com uma folga que depende da hostilidade: quanto mais guerra,
 *   mais ele investe para te passar. Ultrapassar o rival dá clout e irrita.
 * - Hostilidade (0–100) sobe com traições no Club Zero, ao ser ultrapassado e em alguns dilemas;
 *   baixa sozinha devagar. Acima de 60 ele passa a mandar ataques (invasão com o nome dele).
 * - Provocações periódicas mudam de tom com o ato e com quem está na frente.
 */
import type { ActiveThreat, GameState, RivalFounder } from '../types';
import { RIVAL_FOUNDERS } from '../data';

export interface NemesisState {
  rivalId: string | null;
  hostility: number;
  /** Valuation atual do rival (corre junto com o seu). */
  valuation: number;
  /** Quem estava na frente na última checagem. */
  ahead: 'you' | 'them';
  /** Segundos até a próxima provocação. */
  tauntIn: number;
  /** Segundos até poder atacar de novo. */
  attackIn: number;
  /** Total de traições suas já contabilizadas (Trust Ledger). */
  betrayalsSeen: number;
}

export function createNemesisState(): NemesisState {
  return { rivalId: null, hostility: 10, valuation: 0, ahead: 'them', tauntIn: 200, attackIn: 300, betrayalsSeen: 0 };
}

export function sanitizeNemesisState(raw: unknown): NemesisState {
  const b = createNemesisState();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<NemesisState>;
  const n = (v: unknown, d: number, lo: number, hi: number) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d;
  };
  return {
    rivalId: typeof r.rivalId === 'string' && RIVAL_FOUNDERS.some((f) => f.id === r.rivalId) ? r.rivalId : null,
    hostility: n(r.hostility, b.hostility, 0, 100),
    valuation: n(r.valuation, 0, 0, 1e18),
    ahead: r.ahead === 'you' ? 'you' : 'them',
    tauntIn: n(r.tauntIn, b.tauntIn, 0, 1000),
    attackIn: n(r.attackIn, b.attackIn, 0, 2000),
    betrayalsSeen: n(r.betrayalsSeen, 0, 0, 1e6),
  };
}

export function nemesisRival(s: GameState): RivalFounder | undefined {
  const id = s.nemesis?.rivalId;
  return id ? RIVAL_FOUNDERS.find((r) => r.id === id) : undefined;
}

const betrayals = (s: GameState) => Object.values(s.trust?.memory ?? {}).reduce((a, m) => a + (m?.betrayals || 0), 0);

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type NemesisEventKind = 'intro' | 'taunt' | 'overtaken' | 'passedYou' | 'attack';

export interface NemesisEvent {
  kind: NemesisEventKind;
  title: string;
  text: string;
  threat?: ActiveThreat;
}

const TAUNTS_BEHIND: string[] = [
  'Ainda na kitnet? Eu já tô olhando sala na Faria Lima.',
  'Vi seu pitch. Fofo.',
  'Meu SDR de IA fecha mais que o seu time inteiro.',
  'Se precisar de emprego, a gente tá contratando.',
  'Bati mais um recorde de MRR. Só avisando.',
];
const TAUNTS_AHEAD: string[] = [
  'Aproveita enquanto dura. Tenho uma rodada grande chegando.',
  'Seu valuation é bolha. Todo mundo sabe.',
  'Você copiou meu roadmap. Vou provar.',
  'Curtindo a vista lá de cima? A queda é longa.',
];
const TAUNTS_GRUDGE: string[] = [
  'Eu não esqueço quem me apunhalou no Club Zero.',
  'Traição tem preço. Fica de olho nos seus servidores.',
];

/** Avança o rival. `rng` injetável para testes. Devolve eventos para a UI anunciar. */
export function tickNemesis(s: GameState, dt: number, rng: () => number = Math.random): NemesisEvent[] {
  if (!s.nemesis) s.nemesis = createNemesisState();
  const n = s.nemesis;
  const out: NemesisEvent[] = [];
  if (s.level < 3 || s.singularityAchieved) return out;

  if (!n.rivalId) {
    const pool = RIVAL_FOUNDERS.filter((r) => r.zone === 'city');
    const pick = (pool.length ? pool : RIVAL_FOUNDERS)[hash(s.startupName || 'x') % (pool.length || RIVAL_FOUNDERS.length)];
    n.rivalId = pick.id;
    n.valuation = Math.max(s.valuation * 1.6, pick.valuation * 0.3);
    n.ahead = n.valuation > s.valuation ? 'them' : 'you';
    n.betrayalsSeen = betrayals(s);
    out.push({
      kind: 'intro',
      title: `Nêmesis: ${pick.handle}`,
      text: `${pick.startup} reparou em você. "Mais um founder de kitnet achando que vai mudar o mundo." Ele vai te acompanhar daqui pra frente.`,
    });
    return out;
  }
  const rival = nemesisRival(s);
  if (!rival) return out;

  // Traições novas no Club Zero
  const b = betrayals(s);
  if (b > n.betrayalsSeen) {
    n.hostility = Math.min(100, n.hostility + (b - n.betrayalsSeen) * 12);
    n.betrayalsSeen = b;
  }
  // Esfria devagar (~0,5/min)
  // A rivalidade escala com o jogo: um piso que sobe com o nível (até 50). Abaixo de 60 ele só
  // provoca; quem leva a guerra para ataques é o próprio jogador (traições, dilemas, ultrapassagens).
  const floor = Math.min(50, s.level * 0.9);
  n.hostility = Math.max(floor, n.hostility - 0.008 * dt);

  // Corrida de valuation: alvo entre 0,8× e 1,35× o seu, mais alto quanto maior a hostilidade.
  const targetRatio = 0.8 + 0.55 * (n.hostility / 100) + 0.08 * Math.sin(Date.now() / 90_000);
  const target = Math.max(rival.valuation * 0.3, s.valuation * targetRatio);
  n.valuation += (target - n.valuation) * Math.min(1, dt / 45);
  // Histerese de 8% para não ficar trocando de posição a cada oscilação.
  const nowAhead: 'you' | 'them' =
    n.ahead === 'them' ? (s.valuation > n.valuation * 1.08 ? 'you' : 'them') : s.valuation < n.valuation / 1.08 ? 'them' : 'you';
  if (nowAhead !== n.ahead) {
    n.ahead = nowAhead;
    if (nowAhead === 'you') {
      n.hostility = Math.min(100, n.hostility + 6);
      s.clout += 4;
      out.push({ kind: 'overtaken', title: `Você passou ${rival.handle}`, text: `Seu valuation ultrapassou o da ${rival.startup}. +4 clout. Ele não gostou nada.` });
    } else {
      out.push({ kind: 'passedYou', title: `${rival.handle} passou você`, text: `A ${rival.startup} está valendo mais que a sua startup agora. Reaja.` });
    }
  }

  // Provocações
  n.tauntIn -= dt;
  if (n.tauntIn <= 0) {
    n.tauntIn = 300 + rng() * 180;
    const lines = n.hostility >= 60 && b > 0 ? TAUNTS_GRUDGE : nowAhead === 'you' ? TAUNTS_AHEAD : TAUNTS_BEHIND;
    out.push({ kind: 'taunt', title: `${rival.handle} no feed`, text: `"${lines[Math.floor(rng() * lines.length)]}"` });
  }

  // Ataques quando a guerra esquenta
  n.attackIn -= dt;
  if (n.hostility >= 60 && n.attackIn <= 0 && !s.activeThreat && s.jailSeconds <= 0 && s.valuation > 250_000) {
    n.attackIn = 480 + rng() * 240;
    const threat: ActiveThreat = {
      id: `nemesis_${Date.now()}`,
      kind: 'rival_hack',
      attackerName: `${rival.startup} (${rival.handle})`,
      severity: Math.max(1, Math.min(5, Math.floor(s.level / 10) + (n.hostility >= 85 ? 2 : 1))),
      timeLeft: 18,
      cashAtRisk: Math.max(2000, Math.round(s.cash * 0.12 + s.mrr)),
    };
    s.activeThreat = threat;
    out.push({ kind: 'attack', title: `${rival.handle} atacou você`, text: 'Seu Nêmesis contratou hackers contra a sua startup. Defenda no alerta vermelho!', threat });
  }
  return out;
}
