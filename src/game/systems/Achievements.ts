/**
 * Conquistas, títulos e cosméticos (Fase 3).
 *
 * - Conquistas por marco e por estilo de jogo (traidor x santo, black hat, colecionador...).
 * - Algumas dão um TÍTULO (aparece embaixo do nome da startup na HUD e no Dossiê) e/ou um
 *   COSMÉTICO: pintura do carro ou tema do celular. Nada disso mexe na economia.
 * - Sobrevive ao Prestige (é do founder, não da startup).
 * - `checkAchievements` roda no loop (~350 ms) e também anota estatísticas que o jogo não guardava
 *   (hubs visitados, se já atrasou aluguel, se já foi preso, maior combo).
 */
import type { GameState } from '../types';
import type { IconName } from '../../ui/icons';
import { CARS, HOMES, ZONES } from '../data';
import { DEAL_NPCS } from '../puzzles';

export type CosmeticKind = 'paint' | 'phone';

export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  name: string;
  /** paint: cor hex do carro. phone: id do tema (CSS data-theme). */
  value: string;
}

export const COSMETICS: CosmeticDef[] = [
  { id: 'paint_terminal', kind: 'paint', name: 'Verde Terminal', value: '#22c55e' },
  { id: 'paint_gold', kind: 'paint', name: 'Ouro de Decacórnio', value: '#eab308' },
  { id: 'paint_predator', kind: 'paint', name: 'Vermelho Predador', value: '#dc2626' },
  { id: 'paint_chrome', kind: 'paint', name: 'Cromo Líquido', value: '#cbd5e1' },
  { id: 'paint_neural', kind: 'paint', name: 'Violeta Neural', value: '#a855f7' },
  { id: 'paint_white', kind: 'paint', name: 'Branco Hat', value: '#f8fafc' },
  { id: 'phone_unicorn', kind: 'phone', name: 'Tema Unicórnio', value: 'unicorn' },
  { id: 'phone_saint', kind: 'phone', name: 'Tema Santo do Vale', value: 'saint' },
  { id: 'phone_firewall', kind: 'phone', name: 'Tema Firewall', value: 'firewall' },
  { id: 'phone_legacy', kind: 'phone', name: 'Tema Legado', value: 'legacy' },
];

export interface FeatStats {
  zones: string[];
  lateRent: boolean;
  jailed: boolean;
  maxCombo: number;
}

export interface FeatState {
  unlocked: string[];
  /** Título em uso (id da conquista que o dá). */
  title: string | null;
  paint: string | null;
  phone: string | null;
  stats: FeatStats;
}

export function createFeatState(): FeatState {
  return { unlocked: [], title: null, paint: null, phone: null, stats: { zones: ['city'], lateRent: false, jailed: false, maxCombo: 0 } };
}

export function sanitizeFeatState(raw: unknown): FeatState {
  const base = createFeatState();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<FeatState>;
  const st = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Partial<FeatStats>;
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  const unlocked = Array.isArray(r.unlocked) ? r.unlocked.filter((x): x is string => typeof x === 'string' && ids.has(x)) : [];
  const cos = new Set(COSMETICS.map((c) => c.id));
  return {
    unlocked,
    title: typeof r.title === 'string' && unlocked.includes(r.title) ? r.title : null,
    paint: typeof r.paint === 'string' && cos.has(r.paint) ? r.paint : null,
    phone: typeof r.phone === 'string' && cos.has(r.phone) ? r.phone : null,
    stats: {
      zones: Array.isArray(st.zones) ? st.zones.filter((z): z is string => typeof z === 'string').slice(0, 20) : base.stats.zones,
      lateRent: Boolean(st.lateRent),
      jailed: Boolean(st.jailed),
      maxCombo: Number.isFinite(Number(st.maxCombo)) ? Math.max(0, Math.floor(Number(st.maxCombo))) : 0,
    },
  };
}

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  icon: IconName;
  /** Título que a conquista libera (opcional). */
  title?: string;
  /** Cosmético que a conquista libera (id de COSMETICS). */
  cosmetic?: string;
  /** Escondida até desbloquear (estilo de jogo). */
  secret?: boolean;
  check: (s: GameState, f: FeatState) => boolean;
}

const teamSize = (s: GameState) => Object.values(s.team).reduce((a, b) => a + (b || 0), 0);
const betrayals = (s: GameState) => Object.values(s.trust?.memory ?? {}).reduce((a, m) => a + (m?.betrayals || 0), 0);

export const ACHIEVEMENTS: AchievementDef[] = [
  // Marcos
  { id: 'a_hire', name: 'Folha de pagamento', desc: 'Contrate a primeira pessoa.', icon: 'user', check: (s) => teamSize(s) >= 1 },
  { id: 'a_car', name: 'Rodas próprias', desc: 'Compre o primeiro carro.', icon: 'car', check: (s) => s.ownedCars.length >= 1 },
  { id: 'a_seed', name: 'Term sheet assinado', desc: 'Capte a rodada Seed.', icon: 'contract', check: (s) => s.completedAuctions.includes('vc_seed') },
  { id: 'a_deal', name: 'Aperto de mão', desc: 'Feche a primeira negociação num hub.', icon: 'handshake', check: (s) => s.completedDeals.length >= 1 },
  { id: 'a_unicorn', name: 'Primeiro Unicórnio', desc: 'Valuation de $1B.', icon: 'sparkle', title: 'Unicórnio', cosmetic: 'phone_unicorn', check: (s) => s.valuation >= 1e9 },
  { id: 'a_decacorn', name: 'Decacórnio', desc: 'Valuation de $10B.', icon: 'crown', cosmetic: 'paint_gold', check: (s) => s.valuation >= 1e10 },
  { id: 'a_trillion', name: 'Trilionário', desc: 'Valuation de $1T.', icon: 'valuation', title: 'Trilionário', check: (s) => s.valuation >= 1e12 },
  { id: 'a_model', name: 'Pesos próprios', desc: 'Treine a 1ª geração de Foundation Model.', icon: 'cpu', check: (s) => (s.model?.gen || 0) >= 1 },
  { id: 'a_model5', name: 'Laboratório de fronteira', desc: 'Treine as 5 gerações de modelo.', icon: 'ai', title: 'Laboratório de Fronteira', check: (s) => (s.model?.gen || 0) >= 5 },
  { id: 'a_sing', name: 'Singularidade', desc: 'Leve a convergência AGI a 100%.', icon: 'singularity', title: 'Arquiteto da Singularidade', cosmetic: 'paint_neural', check: (s) => s.singularityAchieved },
  { id: 'a_prestige', name: 'Do zero, de novo', desc: 'Faça o primeiro Prestige.', icon: 'refresh', cosmetic: 'phone_legacy', check: (s) => s.prestigeCount >= 1 },

  // Volume
  { id: 'a_commits', name: 'Cem commits', desc: '100 commits com o Claude Code (antes de virar chefe).', icon: 'code', cosmetic: 'paint_terminal', check: (s) => s.claudeCommits >= 100 },
  { id: 'a_tenx', name: '10x Engineer', desc: 'Chegue ao combo máximo.', icon: 'bolt', title: '10x Engineer', check: (_s, f) => f.stats.maxCombo >= 20 },
  { id: 'a_team50', name: 'Cinquenta crachás', desc: 'Time com 50 pessoas.', icon: 'team', title: 'Empregador do Ano', check: (s) => teamSize(s) >= 50 },
  { id: 'a_garage', name: 'Garagem completa', desc: 'Tenha todos os carros.', icon: 'car', title: 'Colecionador', cosmetic: 'paint_chrome', check: (s) => CARS.every((c) => s.ownedCars.includes(c.id)) },
  { id: 'a_home', name: 'Cobertura', desc: 'Chegue à melhor casa.', icon: 'home', check: (s) => s.homeTier >= HOMES.length - 1 },
  { id: 'a_world', name: 'Cidadão do mundo', desc: 'Visite todos os hubs.', icon: 'globe', title: 'Nômade Digital', check: (_s, f) => ZONES.every((z) => f.stats.zones.includes(z.id)) },
  { id: 'a_dealsall', name: 'Rede global', desc: 'Feche com todos os investidores do mundo.', icon: 'handshake', title: 'Dealmaker Global', check: (s) => DEAL_NPCS.every((n) => s.completedDeals.includes(n.id)) },
  { id: 'a_raids', name: 'Muralha', desc: 'Bloqueie 10 invasões ou batidas.', icon: 'shield', cosmetic: 'phone_firewall', check: (s) => (s.raidsBlocked || 0) >= 10 },

  // Estilo de jogo
  { id: 'a_rent', name: 'Inquilino exemplar', desc: 'Chegue ao nível 20 sem nunca atrasar o aluguel.', icon: 'check', secret: true, check: (s, f) => s.level >= 20 && !f.stats.lateRent },
  { id: 'a_betrayer', name: 'Margem predatória', desc: 'Traia rivais 10 vezes no Club Zero.', icon: 'dagger', title: 'Tubarão', cosmetic: 'paint_predator', secret: true, check: (s) => betrayals(s) >= 10 },
  { id: 'a_saint', name: 'Santo do Vale', desc: '20 rodadas no Club Zero sem nunca trair.', icon: 'dove', title: 'Santo do Vale', cosmetic: 'phone_saint', secret: true, check: (s) => (s.trust?.rounds || 0) >= 20 && betrayals(s) === 0 },
  { id: 'a_white', name: 'Chapéu branco', desc: 'Chegue à Series A como White Hat.', icon: 'hatWhite', cosmetic: 'paint_white', secret: true, check: (s) => s.alignment === 'white' && s.completedAuctions.includes('vc_series_a') },
  { id: 'a_black', name: 'Chapéu preto', desc: 'Vire Black Hat.', icon: 'hatBlack', title: 'Black Hat', secret: true, check: (s) => s.alignment === 'black' },
  { id: 'a_jail', name: 'Ficha corrida', desc: 'Seja preso pela Polícia Federal.', icon: 'jail', title: 'Fugitivo', secret: true, check: (_s, f) => f.stats.jailed },
];

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export function cosmeticById(id: string | null | undefined): CosmeticDef | undefined {
  return id ? COSMETICS.find((c) => c.id === id) : undefined;
}

export function unlockedCosmetics(s: GameState): CosmeticDef[] {
  const got = new Set(s.feats?.unlocked ?? []);
  return ACHIEVEMENTS.filter((a) => a.cosmetic && got.has(a.id))
    .map((a) => cosmeticById(a.cosmetic))
    .filter((c): c is CosmeticDef => !!c);
}

export function currentTitle(s: GameState): string | null {
  const id = s.feats?.title;
  return id ? achievementById(id)?.title ?? null : null;
}

export function paintHex(s: GameState): number | null {
  const c = cosmeticById(s.feats?.paint);
  return c && c.kind === 'paint' ? parseInt(c.value.slice(1), 16) : null;
}

export function phoneTheme(s: GameState): string | null {
  const c = cosmeticById(s.feats?.phone);
  return c && c.kind === 'phone' ? c.value : null;
}

/** Anota estatísticas e desbloqueia o que foi cumprido. Devolve as novas conquistas. */
export function checkAchievements(s: GameState): AchievementDef[] {
  if (!s.feats) s.feats = createFeatState();
  const f = s.feats;
  if (!f.stats.zones.includes(s.currentZone)) f.stats.zones.push(s.currentZone);
  if (s.rentStrikes > 0) f.stats.lateRent = true;
  if (s.jailSeconds > 0) f.stats.jailed = true;
  if (s.comboCount > f.stats.maxCombo) f.stats.maxCombo = s.comboCount;

  const got = new Set(f.unlocked);
  const fresh: AchievementDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (got.has(a.id)) continue;
    if (a.check(s, f)) {
      f.unlocked.push(a.id);
      fresh.push(a);
      // Primeiro título ganho já entra em uso (o jogador troca no app Conquistas).
      if (a.title && !f.title) f.title = a.id;
    }
  }
  return fresh;
}

export function equipTitle(s: GameState, achievementId: string | null): boolean {
  if (!s.feats) return false;
  if (achievementId === null) {
    s.feats.title = null;
    return true;
  }
  const a = achievementById(achievementId);
  if (!a?.title || !s.feats.unlocked.includes(achievementId)) return false;
  s.feats.title = achievementId;
  return true;
}

export function equipCosmetic(s: GameState, cosmeticId: string, on: boolean): boolean {
  if (!s.feats) return false;
  const c = cosmeticById(cosmeticId);
  if (!c || !unlockedCosmetics(s).some((u) => u.id === cosmeticId)) return false;
  if (c.kind === 'paint') s.feats.paint = on ? c.id : null;
  else s.feats.phone = on ? c.id : null;
  return true;
}
