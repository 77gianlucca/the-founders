/**
 * Dilemas no celular (Fase 3): de tempos em tempos chega uma mensagem com uma escolha que tem
 * custo de verdade. Nenhuma opção é "a certa": uma paga agora e cobra depois (calor do governo,
 * confiança no ecossistema, estresse), a outra é o inverso.
 *
 * - Uma pendente por vez; a próxima só chega depois de responder (sem punir quem demora).
 * - Valores em dinheiro são "segundos de receita", então pesam igual em qualquer fase.
 * - Conversa com os Hats (o calor do governo sobe nas escolhas black hat) e com o Trust Ledger.
 */
import type { GameState } from '../types';
import type { IconName } from '../../ui/icons';

export interface DilemmaEffect {
  /** Segundos de receita bruta (negativo = custo). */
  incomeSeconds?: number;
  clout?: number;
  stress?: number;
  energy?: number;
  govHeat?: number;
  /** Pontos no Trust Ledger (reputação no ecossistema). */
  trust?: number;
  /** Variação permanente do MRR (0.03 = +3%). */
  mrr?: number;
  /** Hostilidade do Nêmesis (systems/Nemesis.ts). */
  nemesis?: number;
}

export interface DilemmaOption {
  label: string;
  /** Uma linha sobre a consequência, mostrada depois da escolha. */
  outcome: string;
  effect: DilemmaEffect;
}

export interface DilemmaDef {
  id: string;
  from: string;
  icon: IconName;
  text: string;
  minLevel: number;
  available?: (s: GameState) => boolean;
  options: [DilemmaOption, DilemmaOption];
}

const teamSize = (s: GameState) => Object.values(s.team).reduce((a, b) => a + (b || 0), 0);

export const DILEMMAS: DilemmaDef[] = [
  {
    id: 'd_offshore', from: 'Anjo "discreto"', icon: 'briefcase', minLevel: 5,
    text: 'Tenho um cheque pronto pra você hoje. Só precisa entrar por uma conta nas Ilhas Cayman. Sem perguntas, sem board.',
    options: [
      { label: 'Aceitar o cheque', outcome: 'O caixa engordou. A Receita Federal anotou seu CNPJ.', effect: { incomeSeconds: 120, govHeat: 18, trust: -4 } },
      { label: 'Recusar', outcome: 'A história vazou num grupo de founders. Pegou bem.', effect: { clout: 5, trust: 3 } },
    ],
  },
  {
    id: 'd_talk', from: 'Organização do Founders Summit', icon: 'mic', minLevel: 6,
    text: 'Abriu uma vaga no palco principal amanhã cedo. Plateia de 3 mil pessoas. Topa?',
    options: [
      { label: 'Subir no palco', outcome: 'Viralizou no LinkedIn. Você dormiu 3 horas.', effect: { clout: 10, energy: -35, stress: 8 } },
      { label: 'Ficar codando', outcome: 'Ninguém lembrou de você, mas o release saiu.', effect: { incomeSeconds: 50 } },
    ],
  },
  {
    id: 'd_friend', from: 'Seu primeiro dev', icon: 'user', minLevel: 7, available: (s) => teamSize(s) >= 5,
    text: 'Cara, sei que tô rendendo menos. Tá tudo difícil em casa. Você ainda conta comigo?',
    options: [
      { label: 'Demitir', outcome: 'O burn caiu. O Glassdoor da empresa, também.', effect: { incomeSeconds: 40, clout: -4, stress: 10 } },
      { label: 'Segurar e mentorar', outcome: 'Ele voltou com tudo meses depois.', effect: { energy: -20, stress: 6, mrr: 0.015 } },
    ],
  },
  {
    id: 'd_scrape', from: 'Growth hacker do time', icon: 'scan', minLevel: 9,
    text: 'Consegui raspar o dataset inteiro de um concorrente. É ouro. Treino o modelo com isso?',
    options: [
      { label: 'Usar os dados', outcome: 'O modelo melhorou. O jurídico do rival está lendo seus termos de uso.', effect: { mrr: 0.03, govHeat: 12, trust: -8, nemesis: 10 } },
      { label: 'Apagar tudo', outcome: 'Você dorme tranquilo. O rival nem ficou sabendo.', effect: { trust: 4, clout: 2 } },
    ],
  },
  {
    id: 'd_leak', from: 'Segurança (urgente)', icon: 'alert', minLevel: 10,
    text: 'Um bug expôs e-mails de clientes por 6 horas. Ninguém percebeu ainda. Comunicamos?',
    options: [
      { label: 'Abafar', outcome: 'Silêncio por enquanto. Se descobrirem, vai doer mais.', effect: { govHeat: 22, trust: -6 } },
      { label: 'Divulgar e corrigir', outcome: 'Custou caro, mas a transparência virou case.', effect: { incomeSeconds: -60, clout: 8, trust: 6 } },
    ],
  },
  {
    id: 'd_pivot', from: 'Seu cofundador', icon: 'idea', minLevel: 12,
    text: 'O mercado virou para agentes autônomos. Se a gente pivotar agora, pega a onda. Se errar, queima o caixa.',
    options: [
      { label: 'Pivotar', outcome: 'Três meses de caos e um produto muito melhor.', effect: { incomeSeconds: -120, stress: 18, mrr: 0.05 } },
      { label: 'Seguir o plano', outcome: 'Foco mantido. O time agradeceu a calmaria.', effect: { stress: -15 } },
    ],
  },
  {
    id: 'd_poach', from: 'Recrutador de Big Tech', icon: 'contract', minLevel: 14,
    text: 'Vamos oferecer o triplo para o seu CTO. Só estou avisando por educação.',
    options: [
      { label: 'Cobrir a oferta', outcome: 'O CTO ficou. Sua folha, também, mais pesada.', effect: { incomeSeconds: -150, mrr: 0.02 } },
      { label: 'Deixar ir', outcome: 'Ele foi. O roadmap atrasou.', effect: { mrr: -0.03, stress: 10 } },
    ],
  },
  {
    id: 'd_truce', from: 'Mensagem do seu Nêmesis', icon: 'swords', minLevel: 15,
    available: (s) => (s.nemesis?.rivalId ?? null) !== null && (s.nemesis?.hostility ?? 0) >= 35,
    text: 'Essa guerra está custando caro pros dois. Trégua? Eu paro de mexer com você se você parar comigo.',
    options: [
      { label: 'Aceitar a trégua', outcome: 'O clima esfriou. Por enquanto.', effect: { nemesis: -45, incomeSeconds: -40 } },
      { label: 'Recusar em público', outcome: 'O ecossistema adorou o drama. Seu rival, não.', effect: { nemesis: 20, clout: 8 } },
    ],
  },
  {
    id: 'd_crunch', from: 'Head de Engenharia', icon: 'team', minLevel: 16, available: (s) => teamSize(s) >= 15,
    text: 'O time está no limite. Dou uma semana de folga ou seguramos o crunch até o lançamento?',
    options: [
      { label: 'Semana de folga', outcome: 'Todo mundo voltou inteiro.', effect: { incomeSeconds: -90, stress: -30 } },
      { label: 'Crunch até lançar', outcome: 'Lançou. Duas pessoas pediram demissão.', effect: { incomeSeconds: 140, stress: 25 } },
    ],
  },
  {
    id: 'd_acquire', from: 'Founder de uma startup rival', icon: 'handshake', minLevel: 18,
    text: 'Vamos fechar as portas. Você quer o time e o código por uma fração do que valem?',
    options: [
      { label: 'Comprar barato', outcome: 'Acqui-hire relâmpago. O time chegou meio ressentido.', effect: { incomeSeconds: -200, mrr: 0.05, trust: -3 } },
      { label: 'Ajudar a recolocar o time', outcome: 'Você ganhou uma rede de ex-founders leais.', effect: { trust: 10, clout: 6 } },
    ],
  },
  {
    id: 'd_gov', from: 'Ministério da Defesa', icon: 'shield', minLevel: 20,
    text: 'Contrato de IA para vigilância, sigiloso e muito bem pago. A comunidade open-source não vai gostar.',
    options: [
      { label: 'Assinar', outcome: 'Dinheiro do governo e amigos em Brasília.', effect: { incomeSeconds: 260, govHeat: -25, clout: -8 } },
      { label: 'Recusar', outcome: 'Você virou referência de ética em IA.', effect: { clout: 10, trust: 5 } },
    ],
  },
  {
    id: 'd_gpu', from: 'Fornecedor em Shenzhen', icon: 'gpu', minLevel: 24,
    text: 'Tenho 4 mil GPUs que "caíram do caminhão". Metade do preço. Entrego amanhã.',
    options: [
      { label: 'Comprar', outcome: 'Compute barato. A alfândega está curiosa.', effect: { incomeSeconds: 150, govHeat: 20, trust: -5 } },
      { label: 'Recusar', outcome: 'Você pagou o preço cheio, mas com nota fiscal.', effect: { incomeSeconds: -40, trust: 3 } },
    ],
  },
  {
    id: 'd_safety', from: 'Pesquisadora de alinhamento', icon: 'brain', minLevel: 30,
    text: 'O novo modelo está fazendo coisas que não pedimos. Pausamos o treino por um mês para entender?',
    options: [
      { label: 'Pausar e investigar', outcome: 'Acharam o problema. O mundo agradece, os investidores nem tanto.', effect: { incomeSeconds: -180, clout: 15, trust: 8 } },
      { label: 'Acelerar', outcome: 'O benchmark subiu. Ninguém sabe bem por quê.', effect: { mrr: 0.06, stress: 15, govHeat: 10 } },
    ],
  },
];

export interface DilemmaHistoryItem {
  id: string;
  choice: 0 | 1;
}

export interface DilemmaState {
  pending: string | null;
  /** Segundos de jogo até a próxima mensagem. */
  nextIn: number;
  seen: string[];
  history: DilemmaHistoryItem[];
}

export const FIRST_DELAY = 150;
const INTERVAL_MIN = 240;
const INTERVAL_MAX = 380;

export function createDilemmaState(): DilemmaState {
  return { pending: null, nextIn: FIRST_DELAY, seen: [], history: [] };
}

export function sanitizeDilemmaState(raw: unknown): DilemmaState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<DilemmaState>;
  const ids = new Set(DILEMMAS.map((d) => d.id));
  const nextIn = Number(r.nextIn);
  return {
    pending: typeof r.pending === 'string' && ids.has(r.pending) ? r.pending : null,
    nextIn: Number.isFinite(nextIn) ? Math.max(0, Math.min(INTERVAL_MAX, nextIn)) : FIRST_DELAY,
    seen: Array.isArray(r.seen) ? r.seen.filter((x): x is string => typeof x === 'string' && ids.has(x)) : [],
    history: Array.isArray(r.history)
      ? r.history
          .filter((h): h is DilemmaHistoryItem => !!h && ids.has((h as DilemmaHistoryItem).id))
          .map((h) => ({ id: h.id, choice: (h.choice === 1 ? 1 : 0) as 0 | 1 }))
          .slice(-20)
      : [],
  };
}

export function dilemmaById(id: string | null | undefined): DilemmaDef | undefined {
  return id ? DILEMMAS.find((d) => d.id === id) : undefined;
}

export function pendingDilemma(s: GameState): DilemmaDef | undefined {
  return dilemmaById(s.dilemmas?.pending);
}

/** Avança o relógio; devolve o dilema que acabou de chegar (se chegou). */
export function tickDilemmas(s: GameState, dt: number, rng: () => number = Math.random): DilemmaDef | null {
  if (!s.dilemmas) s.dilemmas = createDilemmaState();
  const d = s.dilemmas;
  if (d.pending || s.level < 5 || s.jailSeconds > 0) return null;
  d.nextIn -= dt;
  if (d.nextIn > 0) return null;
  let pool = DILEMMAS.filter((x) => s.level >= x.minLevel && !d.seen.includes(x.id) && (!x.available || x.available(s)));
  if (!pool.length) {
    // Já viu todos os disponíveis: recomeça o ciclo (menos o último, para não repetir em seguida).
    const last = d.history[d.history.length - 1]?.id;
    d.seen = [];
    pool = DILEMMAS.filter((x) => s.level >= x.minLevel && x.id !== last && (!x.available || x.available(s)));
  }
  d.nextIn = INTERVAL_MIN + rng() * (INTERVAL_MAX - INTERVAL_MIN);
  if (!pool.length) return null;
  const pick = pool[Math.floor(rng() * pool.length)];
  d.pending = pick.id;
  d.seen.push(pick.id);
  return pick;
}

export function effectCash(e: DilemmaEffect, gross: number): number {
  return Math.round((e.incomeSeconds ?? 0) * Math.max(1, gross));
}

/** Resumo curto para o botão ("+$12K · +18 calor · -4 confiança"). */
export function describeEffect(e: DilemmaEffect, gross: number, fmt: (n: number) => string): string {
  const parts: string[] = [];
  const cash = effectCash(e, gross);
  const sg = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  if (cash) parts.push(`${cash > 0 ? '+' : '-'}${fmt(Math.abs(cash))}`);
  if (e.mrr) parts.push(`${sg(Math.round(e.mrr * 100))}% MRR`);
  if (e.clout) parts.push(`${sg(e.clout)} clout`);
  if (e.trust) parts.push(`${sg(e.trust)} confiança`);
  if (e.govHeat) parts.push(`${sg(e.govHeat)} calor gov.`);
  if (e.stress) parts.push(`${sg(e.stress)} estresse`);
  if (e.energy) parts.push(`${sg(e.energy)} energia`);
  if (e.nemesis) parts.push(`${sg(e.nemesis)} rivalidade`);
  return parts.join(' · ');
}

export function resolveDilemma(
  s: GameState,
  choice: 0 | 1,
  gross: number
): { ok: boolean; def?: DilemmaDef; option?: DilemmaOption; cash?: number } {
  const def = pendingDilemma(s);
  if (!def) return { ok: false };
  const opt = def.options[choice];
  const e = opt.effect;
  const cash = effectCash(e, gross);
  // Custo nunca deixa o caixa negativo: cobra o que tiver.
  s.cash = Math.max(0, s.cash + cash);
  if (cash > 0) s.totalEarned += cash;
  s.clout = Math.max(0, s.clout + (e.clout ?? 0));
  s.stress = Math.max(0, Math.min(100, s.stress + (e.stress ?? 0)));
  s.energy = Math.max(0, Math.min(s.maxEnergy, s.energy + (e.energy ?? 0)));
  s.govHeat = Math.max(0, Math.min(100, s.govHeat + (e.govHeat ?? 0)));
  if (e.trust && s.trust) s.trust.score = Math.max(0, Math.min(100, s.trust.score + e.trust));
  if (e.mrr) s.permanentMrrMult = Math.max(0.5, s.permanentMrrMult * (1 + e.mrr));
  if (e.nemesis && s.nemesis) s.nemesis.hostility = Math.max(0, Math.min(100, s.nemesis.hostility + e.nemesis));
  s.dilemmas.pending = null;
  s.dilemmas.history.push({ id: def.id, choice });
  if (s.dilemmas.history.length > 20) s.dilemmas.history.shift();
  return { ok: true, def, option: opt, cash };
}
