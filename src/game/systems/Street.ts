/**
 * Loop Base ↔ Rua (Plano mestre, seção 4.1 a 4.4).
 *
 *  - Supervisão: um medidor que enche ficando na base e esvazia fora. Multiplica a receita.
 *  - Mural: missões de rua num ponto da cidade. Ao chegar, o jogador escolhe a abordagem.
 *  - Carga: o que a missão rende vai para a mochila e só vale quando entregue na base.
 *  - Salas: construídas com a carga entregue + caixa; dão bônus permanentes na startup.
 *  - Ganho offline: com o jogo fechado ou a aba em segundo plano, a empresa continua rendendo.
 *
 * Tudo aqui roda sem tela. O mundo 3D só informa a posição do jogador (`atBase`, `arrivedId`).
 * Os pontos de missão (`STREET_SPOTS`) ficam sobre as ruas da Founders City; o 3D pode decorá-los.
 */
import type { GameState } from '../types';
import { addNetwork, networkBoardSlots, networkFieldSuccess, networkRarityBoost } from './Network';

export type CargoKind = 'contracts' | 'talent' | 'hardware' | 'data' | 'capital';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type RoomId = 'sales' | 'servers' | 'lab' | 'ops';
export type Approach = 'safe' | 'bold' | 'hat';

export interface StreetSpot {
  id: string;
  label: string;
  district: string;
  x: number;
  z: number;
  kinds: CargoKind[];
}

/** Pontos de missão na Founders City (coordenadas sobre as ruas: anel ±28, eixos x=0/z=0, cinturão ±38,9). */
export const STREET_SPOTS: StreetSpot[] = [
  { id: 'cafe_centro', label: 'Café do Centro', district: 'Centro', x: 0, z: 8, kinds: ['contracts', 'capital'] },
  { id: 'coworking', label: 'Coworking da Avenida', district: 'Bairro Tech', x: 9, z: 0, kinds: ['talent', 'contracts'] },
  { id: 'universidade', label: 'Universidade Federal', district: 'Universidade', x: -28, z: 6, kinds: ['talent', 'data'] },
  { id: 'porto', label: 'Galpão do Porto', district: 'Porto', x: 28, z: 22, kinds: ['hardware'] },
  { id: 'galpoes', label: 'Galpões de Importação', district: 'Porto', x: 22, z: 28, kinds: ['hardware', 'data'] },
  { id: 'financeiro', label: 'Torre do Banco', district: 'Centro Financeiro', x: 10, z: -28, kinds: ['capital', 'contracts'] },
  { id: 'balada', label: 'Fila da Balada', district: 'Zona da Balada', x: 28, z: -9, kinds: ['capital', 'talent'] },
  { id: 'periferia', label: 'Lan House da Periferia', district: 'Periferia', x: -38.9, z: -4, kinds: ['talent', 'data'] },
  { id: 'torre_rival', label: 'Torre do Rival', district: 'Bairro Tech', x: 38.9, z: -20, kinds: ['data', 'contracts'] },
  { id: 'feira', label: 'Feira de Startups', district: 'Centro', x: 0, z: 38.9, kinds: ['contracts', 'capital', 'talent'] },
  { id: 'hub_dados', label: 'Hub de Fibra Óptica', district: 'Data Center', x: 38.9, z: 12, kinds: ['data', 'hardware'] },
  { id: 'mercado', label: 'Mercado de Eletrônicos', district: 'Centro', x: -9, z: 0, kinds: ['hardware', 'contracts'] },
];

export const CARGO_INFO: Record<CargoKind, { label: string; plural: string; icon: string; color: string; incomeSeconds: number; xp: number }> = {
  contracts: { label: 'Contrato', plural: 'Contratos', icon: 'handshake', color: '#34d399', incomeSeconds: 40, xp: 0.6 },
  talent: { label: 'Talento', plural: 'Talentos', icon: 'team', color: '#38bdf8', incomeSeconds: 22, xp: 1.6 },
  hardware: { label: 'Hardware', plural: 'Hardware', icon: 'cpu', color: '#f59e0b', incomeSeconds: 32, xp: 0.8 },
  data: { label: 'Dados', plural: 'Dados', icon: 'agi', color: '#a855f7', incomeSeconds: 26, xp: 1.4 },
  capital: { label: 'Capital', plural: 'Capital', icon: 'coins', color: '#facc15', incomeSeconds: 55, xp: 0.4 },
};

export const RARITY_INFO: Record<Rarity, { label: string; mult: number; stock: number; weight: number; color: string }> = {
  common: { label: 'Comum', mult: 1, stock: 1, weight: 68, color: '#94a3b8' },
  rare: { label: 'Rara', mult: 2.5, stock: 2, weight: 24, color: '#38bdf8' },
  epic: { label: 'Épica', mult: 6, stock: 3, weight: 7, color: '#c084fc' },
  legendary: { label: 'Lendária', mult: 15, stock: 5, weight: 1, color: '#fbbf24' },
};
const RARITY_ORDER: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
/** Sem épica por tantas missões seguidas, a próxima é épica. */
export const EPIC_PITY = 12;

export interface RoomDef {
  id: RoomId;
  name: string;
  cargo: CargoKind;
  icon: string;
  desc: (lvl: number) => string;
}

export const MAX_ROOM_LEVEL = 5;
export const ROOMS: RoomDef[] = [
  { id: 'sales', name: 'Sala de Vendas', cargo: 'contracts', icon: 'handshake', desc: (l) => `Receita +${l * 10}%` },
  { id: 'servers', name: 'Sala de Servidores', cargo: 'hardware', icon: 'cpu', desc: (l) => `Supervisão rende até +${Math.round(supervisionMaxFor(l) * 100)}%` },
  { id: 'lab', name: 'Laboratório', cargo: 'data', icon: 'agi', desc: (l) => `XP +${l * 12}%` },
  { id: 'ops', name: 'Operações 24h', cargo: 'talent', icon: 'clock', desc: (l) => `Offline ${Math.round(offlineRateFor(l) * 100)}% por até ${offlineHoursFor(l)} h` },
];

export interface StreetMission {
  id: string;
  kind: CargoKind;
  spotId: string;
  rarity: Rarity;
  title: string;
}

export interface CargoItem {
  kind: CargoKind;
  rarity: Rarity;
  /** Multiplicador extra na entrega (abordagem Grey Hat). */
  bonus?: number;
}

export interface FieldJob {
  id: string;
  kind: CargoKind;
  rarity: Rarity;
  spotId: string;
  title: string;
  /** Fim da operação (ms desde 1970): anda com o jogo fechado. */
  endsAt: number;
  success: boolean;
}

export interface StreetState {
  /** Postura de defesa contra ataques (systems/Security.ts). */
  posture: 'firewall' | 'honeypot' | 'audit';
  /** Campanha de lançamento: segundos restantes ativos e de recarga. */
  campaignLeft: number;
  campaignCooldown: number;
  /** Equipe de campo em missão. */
  field: FieldJob[];
  supervision: number;
  board: StreetMission[];
  boardIn: number;
  activeId: string | null;
  /** Missão cujo ponto o jogador alcançou (o main.ts marca pela posição). */
  arrivedId: string | null;
  backpack: CargoItem[];
  stock: Record<CargoKind, number>;
  rooms: Record<RoomId, number>;
  missionsDone: number;
  deliveries: number;
  sinceEpic: number;
  seq: number;
  /** Próximas missões que pagam em dobro (bônus de retorno). */
  returnBonus: number;
  /** Último instante em que o jogo rodou (ms desde 1970), para o ganho offline. */
  lastSeen: number;
}

export const STREET_UNLOCK_LEVEL = 2;
export const BOARD_SLOTS = 3;
export const BOARD_REFRESH = 600;
export const SUPERVISION_FILL = 900;
export const SUPERVISION_DRAIN = 600;
export const MISSION_ENERGY = 8;
export const BASE_RADIUS = 9;
export const SPOT_RADIUS = 4;
export const RETURN_BONUS_AWAY = 4 * 3600;

export function supervisionMaxFor(serversLvl: number): number {
  return 0.5 + 0.1 * serversLvl;
}
export function offlineRateFor(opsLvl: number): number {
  return 0.6 + 0.08 * opsLvl;
}
export function offlineHoursFor(opsLvl: number): number {
  return [8, 11, 14, 18, 21, 24][Math.max(0, Math.min(5, opsLvl))];
}

const KINDS: CargoKind[] = ['contracts', 'talent', 'hardware', 'data', 'capital'];

function emptyStock(): Record<CargoKind, number> {
  return { contracts: 0, talent: 0, hardware: 0, data: 0, capital: 0 };
}

export function createStreetState(): StreetState {
  return {
    posture: 'firewall',
    campaignLeft: 0,
    campaignCooldown: 0,
    field: [],
    supervision: 0,
    board: [],
    boardIn: 0,
    activeId: null,
    arrivedId: null,
    backpack: [],
    stock: emptyStock(),
    rooms: { sales: 0, servers: 0, lab: 0, ops: 0 },
    missionsDone: 0,
    deliveries: 0,
    sinceEpic: 0,
    seq: 0,
    returnBonus: 0,
    lastSeen: Date.now(),
  };
}

function num(v: unknown, d: number, min = -Infinity, max = Infinity): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d;
}
const isKind = (k: unknown): k is CargoKind => typeof k === 'string' && (KINDS as string[]).includes(k);
const isRarity = (r: unknown): r is Rarity => typeof r === 'string' && (RARITY_ORDER as string[]).includes(r);

export function sanitizeStreetState(raw: unknown): StreetState {
  const s = createStreetState();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Partial<StreetState>;
  s.supervision = num(r.supervision, 0, 0, 1);
  s.posture = r.posture === 'honeypot' || r.posture === 'audit' ? r.posture : 'firewall';
  s.campaignLeft = num(r.campaignLeft, 0, 0, CAMPAIGN_DURATION);
  s.campaignCooldown = num(r.campaignCooldown, 0, 0, CAMPAIGN_COOLDOWN);
  if (Array.isArray(r.field)) {
    s.field = r.field
      .filter((f) => f && typeof f.id === 'string' && isKind(f.kind) && isRarity(f.rarity) && typeof f.endsAt === 'number')
      .slice(0, 3)
      .map((f) => ({ id: f.id, kind: f.kind, rarity: f.rarity, spotId: String(f.spotId), title: String(f.title ?? ''), endsAt: f.endsAt, success: !!f.success }));
  }
  s.boardIn = num(r.boardIn, 0, 0, BOARD_REFRESH);
  if (Array.isArray(r.board)) {
    s.board = r.board
      .filter((m) => m && typeof m.id === 'string' && isKind(m.kind) && isRarity(m.rarity) && STREET_SPOTS.some((p) => p.id === m.spotId))
      .slice(0, 6)
      .map((m) => ({ id: m.id, kind: m.kind, rarity: m.rarity, spotId: m.spotId, title: String(m.title ?? '') }));
  }
  s.activeId = typeof r.activeId === 'string' && s.board.some((m) => m.id === r.activeId) ? r.activeId : null;
  if (Array.isArray(r.backpack)) {
    s.backpack = r.backpack.filter((c) => c && isKind(c.kind) && isRarity(c.rarity)).slice(0, 7).map((c) => ({ kind: c.kind, rarity: c.rarity, ...(typeof c.bonus === 'number' ? { bonus: num(c.bonus, 1, 1, 2) } : {}) }));
  }
  for (const k of KINDS) s.stock[k] = Math.floor(num(r.stock?.[k], 0, 0, 1e6));
  for (const room of ROOMS) s.rooms[room.id] = Math.floor(num(r.rooms?.[room.id], 0, 0, MAX_ROOM_LEVEL));
  s.missionsDone = Math.floor(num(r.missionsDone, 0, 0));
  s.deliveries = Math.floor(num(r.deliveries, 0, 0));
  s.sinceEpic = Math.floor(num(r.sinceEpic, 0, 0, EPIC_PITY));
  s.seq = Math.floor(num(r.seq, 0, 0));
  s.returnBonus = Math.floor(num(r.returnBonus, 0, 0, 3));
  s.lastSeen = num(r.lastSeen, Date.now(), 0);
  return s;
}

// ---------------------------------------------------------------------------
// Multiplicadores usados pela economia
// ---------------------------------------------------------------------------

export function supervisionMult(state: GameState): number {
  const s = state.street;
  if (!s) return 1;
  return 1 + supervisionMaxFor(s.rooms.servers) * s.supervision;
}

export const CAMPAIGN_DURATION = 30;
export const CAMPAIGN_COOLDOWN = 240;
export const CAMPAIGN_BOOST = 0.5;

/** A Campanha abre com o primeiro escritório (antes disso, o founder ainda coda sozinho). */
export function campaignUnlocked(state: GameState): boolean {
  return state.officeTier >= 1;
}

export function campaignMult(state: GameState): number {
  return (state.street?.campaignLeft ?? 0) > 0 ? 1 + CAMPAIGN_BOOST : 1;
}

export function launchCampaign(state: GameState): { ok: boolean; reason?: string } {
  const s = state.street;
  if (!campaignUnlocked(state)) return { ok: false, reason: 'A Campanha abre com o primeiro escritório.' };
  if (s.campaignLeft > 0) return { ok: false, reason: 'A campanha já está no ar.' };
  if (s.campaignCooldown > 0) return { ok: false, reason: `Recarga: ${Math.ceil(s.campaignCooldown)} s.` };
  s.campaignLeft = CAMPAIGN_DURATION;
  s.campaignCooldown = CAMPAIGN_COOLDOWN;
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Equipe de campo
// ---------------------------------------------------------------------------

export const FIELD_MIN_STAFF = 3;
export const FIELD_SUCCESS = 0.75;
export const FIELD_VALUE = 0.6;

export function fieldSlots(state: GameState): number {
  const staff = Object.values(state.team ?? {}).reduce((a, b) => a + b, 0);
  if (staff < FIELD_MIN_STAFF) return 0;
  return 1 + (state.street.rooms.ops >= 3 ? 1 : 0) + (state.street.rooms.sales >= 3 ? 1 : 0);
}

export function fieldDuration(spotId: string): number {
  const spot = spotById(spotId);
  const d = spot ? Math.hypot(spot.x + 18, spot.z + 18) : 40;
  return Math.round(300 + d * 8);
}

export function sendField(state: GameState, missionId: string, now: number = Date.now(), rng: () => number = Math.random): { ok: boolean; reason?: string } {
  const s = state.street;
  const m = s.board.find((x) => x.id === missionId);
  if (!m) return { ok: false, reason: 'Missão não está mais no mural.' };
  const slots = fieldSlots(state);
  if (slots === 0) return { ok: false, reason: `Contrate pelo menos ${FIELD_MIN_STAFF} pessoas para ter equipe de campo.` };
  if (s.field.length >= slots) return { ok: false, reason: 'Toda a equipe de campo está fora.' };
  s.board = s.board.filter((x) => x.id !== m.id);
  if (s.activeId === m.id) cancelMission(state);
  s.field.push({ id: m.id, kind: m.kind, rarity: m.rarity, spotId: m.spotId, title: m.title, endsAt: now + fieldDuration(m.spotId) * 1000, success: rng() < networkFieldSuccess(state) });
  return { ok: true };
}

export interface FieldReturn {
  job: FieldJob;
  cash: number;
}

function resolveField(state: GameState, grossPerSec: number, now: number): FieldReturn[] {
  const s = state.street;
  const out: FieldReturn[] = [];
  s.field = s.field.filter((job) => {
    if (job.endsAt > now) return true;
    let cash = 0;
    if (job.success) {
      const r = RARITY_INFO[job.rarity];
      cash = Math.round(Math.max(60, grossPerSec * CARGO_INFO[job.kind].incomeSeconds) * r.mult * FIELD_VALUE);
      s.stock[job.kind] += r.stock;
      state.cash += cash;
      state.totalEarned += cash;
      addNetwork(state, 1);
    }
    out.push({ job, cash });
    return false;
  });
  return out;
}

export function roomIncomeMult(state: GameState): number {
  return 1 + 0.1 * (state.street?.rooms.sales ?? 0);
}

export function roomXpMult(state: GameState): number {
  return 1 + 0.12 * (state.street?.rooms.lab ?? 0);
}

export function backpackCapacity(state: GameState): number {
  const caps: Record<string, number> = { uno_escada: 3, civic_turbo: 4, porsche_911: 5, cyber_gt: 6, lambo_neon: 7 };
  return state.equippedCar ? caps[state.equippedCar] ?? 3 : 2;
}

export function streetUnlocked(state: GameState): boolean {
  return state.level >= STREET_UNLOCK_LEVEL;
}

export function spotById(id: string): StreetSpot | undefined {
  return STREET_SPOTS.find((s) => s.id === id);
}

export function activeMission(state: GameState): StreetMission | null {
  const s = state.street;
  return s?.activeId ? s.board.find((m) => m.id === s.activeId) ?? null : null;
}

// ---------------------------------------------------------------------------
// Mural
// ---------------------------------------------------------------------------

const TITLES: Record<CargoKind, string[]> = {
  contracts: ['Fechar piloto com cliente', 'Renovar contrato enterprise', 'Demo para diretor de compras'],
  talent: ['Recrutar engenheira de ML', 'Convencer dev sênior a sair da big tech', 'Contratar designer de produto'],
  hardware: ['Buscar lote de GPUs', 'Retirar servidores na alfândega', 'Comprar placas de rede usadas'],
  data: ['Comprar base de dados licenciada', 'Coletar dataset de parceiro', 'Baixar logs de um terminal'],
  capital: ['Café com anjo investidor', 'Pitch relâmpago para fundo', 'Cobrar aporte prometido'],
};

function rollRarity(s: StreetState, rng: () => number, boost = 1): Rarity {
  if (s.sinceEpic >= EPIC_PITY - 1) return 'epic';
  // Network: mais contatos, mais cargas raras (pesos acima de comum ×1 a ×2).
  const w = (r: Rarity) => RARITY_INFO[r].weight * (r === 'common' ? 1 : boost);
  const total = RARITY_ORDER.reduce((a, r) => a + w(r), 0);
  let x = rng() * total;
  for (const r of RARITY_ORDER) {
    x -= w(r);
    if (x <= 0) return r;
  }
  return 'common';
}

function newMission(s: StreetState, rng: () => number, taken: Set<string>, boost = 1): StreetMission {
  const free = STREET_SPOTS.filter((p) => !taken.has(p.id));
  const spot = free[Math.floor(rng() * free.length)] ?? STREET_SPOTS[0];
  const kind = spot.kinds[Math.floor(rng() * spot.kinds.length)];
  const titles = TITLES[kind];
  s.seq += 1;
  return { id: `m${s.seq}`, kind, spotId: spot.id, rarity: rollRarity(s, rng, boost), title: titles[Math.floor(rng() * titles.length)] };
}

export function refreshBoard(state: GameState, rng: () => number = Math.random): void {
  const s = state.street;
  const keep = s.board.filter((m) => m.id === s.activeId);
  const taken = new Set(keep.map((m) => m.spotId));
  const board = [...keep];
  const slots = BOARD_SLOTS + networkBoardSlots(state);
  const boost = networkRarityBoost(state);
  while (board.length < slots) {
    const m = newMission(s, rng, taken, boost);
    taken.add(m.spotId);
    board.push(m);
  }
  s.board = board;
  s.boardIn = BOARD_REFRESH;
}

export function acceptMission(state: GameState, id: string): boolean {
  const s = state.street;
  if (!streetUnlocked(state) || !s.board.some((m) => m.id === id)) return false;
  s.activeId = id;
  s.arrivedId = null;
  return true;
}

export function cancelMission(state: GameState): void {
  state.street.activeId = null;
  state.street.arrivedId = null;
}

// ---------------------------------------------------------------------------
// Abordagem no ponto da missão
// ---------------------------------------------------------------------------

export interface ApproachOption {
  id: Approach;
  label: string;
  detail: string;
  chance: number;
  rarityUp: number;
}

export function approachOptions(state: GameState): ApproachOption[] {
  const hat = state.alignment;
  const hatOpt: ApproachOption =
    hat === 'black'
      ? { id: 'hat', label: 'Hackear', detail: 'Invade o sistema deles. Calor do governo +8.', chance: 0.72, rarityUp: 1 }
      : hat === 'white'
        ? { id: 'hat', label: 'Proposta transparente', detail: 'Abre os números. Custa mais energia (+6).', chance: 0.8, rarityUp: 1 }
        : { id: 'hat', label: 'Negociar nos bastidores', detail: 'Usa contatos. Paga 50% a mais na entrega.', chance: 0.75, rarityUp: 0 };
  return [
    { id: 'safe', label: 'Abordagem segura', detail: 'Faz o básico bem feito.', chance: 0.92, rarityUp: 0 },
    { id: 'bold', label: 'Abordagem ousada', detail: 'Pede mais. Se der certo, a carga sobe de raridade.', chance: 0.6, rarityUp: 1 },
    hatOpt,
  ];
}

export interface MissionResult {
  ok: boolean;
  reason?: string;
  success?: boolean;
  item?: CargoItem;
  xp?: number;
}

export function attemptMission(state: GameState, approach: Approach, rng: () => number = Math.random): MissionResult {
  const s = state.street;
  const m = activeMission(state);
  if (!m) return { ok: false, reason: 'Nenhuma missão ativa.' };
  if (s.arrivedId !== m.id) return { ok: false, reason: 'Vá até o ponto da missão no mapa.' };
  if (s.backpack.length >= backpackCapacity(state)) return { ok: false, reason: 'Mochila cheia. Entregue a carga na base primeiro.' };
  const opt = approachOptions(state).find((o) => o.id === approach);
  if (!opt) return { ok: false, reason: 'Abordagem inválida.' };
  const energy = MISSION_ENERGY + (approach === 'hat' && state.alignment === 'white' ? 6 : 0);
  if (state.energy < energy) return { ok: false, reason: 'Sem energia. Descanse em casa.' };

  state.energy -= energy;
  if (approach === 'hat' && state.alignment === 'black') state.govHeat = Math.min(100, state.govHeat + 8);
  const success = rng() < opt.chance;
  const xpBase = 20 + state.level * 6;
  s.board = s.board.filter((x) => x.id !== m.id);
  s.activeId = null;
  s.arrivedId = null;
  if (s.board.length === 0) s.boardIn = 0;

  if (!success) {
    return { ok: true, success: false, xp: Math.round(xpBase * 0.3) };
  }
  let idx = RARITY_ORDER.indexOf(m.rarity) + opt.rarityUp;
  idx = Math.min(RARITY_ORDER.length - 1, idx);
  const rarity = RARITY_ORDER[idx];
  s.sinceEpic = idx >= 2 ? 0 : s.sinceEpic + 1;
  const item: CargoItem = { kind: m.kind, rarity, ...(approach === 'hat' && state.alignment === 'grey' ? { bonus: 1.5 } : {}) };
  s.backpack.push(item);
  s.missionsDone += 1;
  return { ok: true, success: true, item, xp: Math.round(xpBase * RARITY_INFO[rarity].mult * CARGO_INFO[m.kind].xp * roomXpMult(state)) };
}

// ---------------------------------------------------------------------------
// Entrega na base
// ---------------------------------------------------------------------------

export interface DeliveryReport {
  items: CargoItem[];
  cash: number;
  xp: number;
  bonus: boolean;
}

function deliver(state: GameState, grossPerSec: number): DeliveryReport | null {
  const s = state.street;
  if (s.backpack.length === 0) return null;
  let cash = 0;
  let xp = 0;
  const bonus = s.returnBonus > 0;
  for (const it of s.backpack) {
    const info = CARGO_INFO[it.kind];
    const r = RARITY_INFO[it.rarity];
    const extra = it.bonus ?? 1;
    cash += Math.max(60, grossPerSec * info.incomeSeconds) * r.mult * extra;
    xp += (15 + state.level * 4) * r.mult * info.xp;
    s.stock[it.kind] += r.stock;
  }
  if (bonus) {
    cash *= 2;
    s.returnBonus -= 1;
  }
  cash = Math.round(cash);
  state.cash += cash;
  state.totalEarned += cash;
  const items = s.backpack;
  s.backpack = [];
  s.deliveries += items.length;
  // Cada entrega amplia a rede; contratos valem o dobro.
  addNetwork(state, items.reduce((a, it) => a + (it.kind === 'contracts' ? 2 : 1), 0));
  return { items, cash, xp: Math.round(xp * roomXpMult(state)), bonus };
}

// ---------------------------------------------------------------------------
// Salas
// ---------------------------------------------------------------------------

export function roomCost(state: GameState, id: RoomId, grossPerSec: number): { cargo: number; cash: number } | null {
  const lvl = state.street.rooms[id];
  if (lvl >= MAX_ROOM_LEVEL) return null;
  const n = lvl + 1;
  return { cargo: 2 * n, cash: Math.round(Math.max(400 * n, grossPerSec * 90 * Math.pow(n, 1.5))) };
}

export function buildRoom(state: GameState, id: RoomId, grossPerSec: number): { ok: boolean; reason?: string } {
  const def = ROOMS.find((r) => r.id === id);
  const cost = roomCost(state, id, grossPerSec);
  if (!def || !cost) return { ok: false, reason: 'Sala no nível máximo.' };
  if (state.street.stock[def.cargo] < cost.cargo) return { ok: false, reason: `Faltam ${CARGO_INFO[def.cargo].plural.toLowerCase()}.` };
  if (state.cash < cost.cash) return { ok: false, reason: 'Caixa insuficiente.' };
  state.street.stock[def.cargo] -= cost.cargo;
  state.cash -= cost.cash;
  state.street.rooms[id] += 1;
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Tick e ganho offline
// ---------------------------------------------------------------------------

export interface StreetTick {
  delivery: DeliveryReport | null;
  boardRefreshed: boolean;
  field: FieldReturn[];
  campaignEnded: boolean;
}

/**
 * `atBase`: o jogador está na Founders City perto da HQ ou de casa.
 * `grossPerSec`: receita bruta por segundo (computeEconomy().totalCashPerSec).
 */
export function tickStreet(
  state: GameState,
  dt: number,
  atBase: boolean,
  grossPerSec: number,
  now: number = Date.now(),
  rng: () => number = Math.random
): StreetTick {
  const s = state.street;
  s.lastSeen = now;
  const out: StreetTick = { delivery: null, boardRefreshed: false, field: [], campaignEnded: false };
  if (!state.started) return out;
  if (s.campaignLeft > 0) {
    s.campaignLeft = Math.max(0, s.campaignLeft - dt);
    out.campaignEnded = s.campaignLeft === 0;
  }
  s.campaignCooldown = Math.max(0, s.campaignCooldown - dt);
  if (!streetUnlocked(state)) return out;
  if (s.field.length) out.field = resolveField(state, grossPerSec, now);
  s.supervision = Math.max(0, Math.min(1, s.supervision + (atBase ? dt / SUPERVISION_FILL : -dt / SUPERVISION_DRAIN)));
  s.boardIn -= dt;
  if (s.boardIn <= 0 || s.board.length === 0) {
    refreshBoard(state, rng);
    out.boardRefreshed = true;
  }
  if (atBase) out.delivery = deliver(state, grossPerSec);
  return out;
}

export interface OfflineReport {
  field: FieldReturn[];
  seconds: number;
  counted: number;
  cash: number;
  rate: number;
  capHours: number;
  returnBonus: boolean;
}

/**
 * Credita o tempo em que o jogo não rodou. `netPerSecNoSupervision`: receita líquida por segundo
 * sem o bônus de supervisão (quem não está na base não supervisiona).
 */
export function applyOffline(state: GameState, netPerSecNoSupervision: number, now: number = Date.now()): OfflineReport | null {
  const s = state.street;
  if (!state.started) {
    s.lastSeen = now;
    return null;
  }
  const seconds = (now - s.lastSeen) / 1000;
  s.lastSeen = now;
  if (!(seconds >= 30)) return null;
  const capHours = offlineHoursFor(s.rooms.ops);
  const counted = Math.min(seconds, capHours * 3600);
  const rate = offlineRateFor(s.rooms.ops);
  const cash = Math.max(0, Math.round(netPerSecNoSupervision * rate * counted));
  state.cash += cash;
  state.totalEarned += cash;
  s.supervision = Math.max(0, s.supervision - seconds / SUPERVISION_DRAIN);
  const field = s.field.length ? resolveField(state, Math.max(0, netPerSecNoSupervision), now) : [];
  s.campaignLeft = 0;
  s.campaignCooldown = Math.max(0, s.campaignCooldown - seconds);
  const returnBonus = seconds >= RETURN_BONUS_AWAY && streetUnlocked(state);
  if (returnBonus) s.returnBonus = 3;
  if (seconds >= BOARD_REFRESH) s.boardIn = 0;
  return { field, seconds, counted, cash, rate, capHours, returnBonus };
}

/** Distância do jogador até o ponto da missão ativa (null fora da cidade ou sem missão). */
export function distanceToActive(state: GameState, x: number, z: number): number | null {
  const m = activeMission(state);
  if (!m || state.currentZone !== 'city') return null;
  const spot = spotById(m.spotId);
  return spot ? Math.hypot(spot.x - x, spot.z - z) : null;
}
