/**
 * Ritmo global da partida (Fase 3).
 *
 * Diagnóstico (tools/sim-playthrough.ts, dez/2026): um jogador ativo chegava à Singularidade em
 * ~1m30s e um casual em ~2 min. XP de compras e de cliques subia níveis demais, o custo do time e
 * dos produtos crescia devagar e o valuation (~15.000× a receita/s) liberava as rodadas VC em
 * segundos, inundando o caixa. Ao mesmo tempo, cada [ESPAÇO] custava 3 de energia e +2 de estresse
 * (que nunca caía sozinho): o jogador passava ~70% do tempo indo descansar.
 *
 * Todos os botões ficam num objeto só. Ajuste aqui e rode `npm run sim:playthrough` para ver o
 * efeito em cada marco. Metas (perfil ativo): nível 5 em ~2–4 min, nível 10 em ~10–15 min,
 * nível 20 em ~45–60 min, nível 30 em ~1h30–2h, Singularidade em ~3–5 h.
 */
export const PACING = {
  /** XP para passar do nível L: xpBase × L^xpExp. */
  xpBase: 100,
  xpExp: 2.85,
  /** Multiplicador do XP ganho em compras (time, produto, casa, carro, escritório, VC). */
  purchaseXpMult: 0.15,
  /** Multiplicador do XP passivo (time trabalhando). */
  passiveXpMult: 0.4,
  /** Multiplicador do XP de cada commit [ESPAÇO]. */
  clickXpMult: 1,
  /** Crescimento extra do custo de cada contratação/nível de produto (soma ao costMult). */
  costGrowthBonus: 0.4,
  /** Multiplicador do preço-base das verticais. */
  bigTicketMult: 1,
  /** Escala do termo de receita no valuation (adia as rodadas VC). */
  valuationArrScale: 0.05,
  /** Multiplicador da receita passiva (vendas + produtos + verticais). */
  passiveCashMult: 0.12,

  // --- Energia / estresse do micro-loop ---
  /** Energia gasta por commit. */
  sprintEnergyCost: 1.2,
  /** Estresse somado por commit. */
  sprintStress: 0.25,
  /** Segundos sem codar até o estresse começar a baixar. */
  stressCalmDelay: 1.5,
  /** Estresse que baixa por segundo parado/andando (antes do bônus da casa). */
  stressDecayPerSec: 0.9,
  /** Estresse que baixa por segundo dirigindo ou num hub (explorar alivia). */
  stressDecayExploring: 1.6,
};

export type PacingKey = keyof typeof PACING;

/** Usado pela simulação para varrer parâmetros sem rebuild. */
export function overridePacing(patch: Partial<typeof PACING>): void {
  Object.assign(PACING, patch);
}

export function xpForLevel(level: number): number {
  return Math.floor(PACING.xpBase * Math.pow(Math.max(1, level), PACING.xpExp));
}

export function purchaseXp(amount: number): number {
  return Math.max(1, Math.round(amount * PACING.purchaseXpMult));
}

// --- Estado de sessão do micro-loop (não vai para o save) ---
let secondsSinceSprint = 99;
let exploring = false;

export function noteSprint(): void {
  secondsSinceSprint = 0;
}

/** main.ts informa se o jogador está dirigindo ou fora da cidade natal. */
export function setExploring(v: boolean): void {
  exploring = v;
}

/**
 * Estresse que baixa neste tick. Codar sem parar segura o estresse; andar, dirigir e viajar
 * aliviam. A casa melhor alivia mais rápido (homeTier).
 */
export function stressRelief(dt: number, homeTier: number): number {
  secondsSinceSprint += dt;
  if (secondsSinceSprint < PACING.stressCalmDelay) return 0;
  const base = exploring ? PACING.stressDecayExploring : PACING.stressDecayPerSec;
  return base * (1 + homeTier * 0.15) * dt;
}
