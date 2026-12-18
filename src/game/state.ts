import {
  AI_PRODUCTS,
  ALIGNMENT_INFO,
  CARS,
  getSeasonFromMonth,
  HOMES,
  OFFICE_TIERS,
  RIVAL_FOUNDERS,
  SECURITY_ITEMS,
  STARTERS,
  TEAM_ROLES,
  VC_AUCTIONS,
  VERTICALS,
  ZONES,
} from './data';
import { DEAL_NPCS } from './puzzles';
import {
  createLegacyState,
  legacyHireCostMult,
  legacyMaxEnergyBonus,
  legacyMrrMult,
  legacyPointsForExit,
  legacyStartingCash,
  sanitizeLegacyState,
} from './systems/Legacy';
import { hatDealEffect } from './systems/Hats';
import {
  createModelLabState,
  modelMrrMult,
  modelSingularityMult,
  modelValuationBonus,
  sanitizeModelLabState,
  tickModelTraining,
} from './systems/FoundationModel';
import { COMBO_MAX, CRIT_MULT, flowTier, rollCriticalCommit, sanitizeCritPity, type FlowTier } from './systems/Flow';
import { managementOverheadFraction } from './systems/Payroll';
import { applyMonthlyRent, clearRentAlertIfSafe } from './systems/Rent';
import {
  createTrustLedger,
  decideRivalMove,
  effectiveEquityCost,
  getNextOpponent,
  recordRound,
  rivalAggressionMult,
  sanitizeTrustLedger,
} from './systems/TrustLedger';
import { createGrowthState, recordMonthlyGrowth, sanitizeGrowthState, valuationMultiple } from './systems/Valuation';
import { createFeatState, sanitizeFeatState } from './systems/Achievements';
import { createDilemmaState, sanitizeDilemmaState } from './systems/Dilemmas';
import { createNemesisState, sanitizeNemesisState } from './systems/Nemesis';
import { createChallengeState, sanitizeChallengeState, snapshot as challengeSnapshot, tickChallenges, type ChallengeCompletion } from './systems/Challenges';
import { rewardCash } from './systems/Quests';
import {
  applyExitConvergence,
  canExit,
  careerMult,
  createConvergenceState,
  sanitizeConvergenceState,
  verticalEraLock,
  zoneEraLock,
} from './systems/Convergence';
import { campaignMult, createStreetState, roomIncomeMult, roomXpMult, sanitizeStreetState, supervisionMult } from './systems/Street';
import { VECTOR_LABEL, POSTURES, capFine, postureOf, resolveUndefendedHack } from './systems/Security';
import { createScenarioState, rollScenarioChoices, sanitizeScenarioState, scenarioCostMult, scenarioIncomeMult } from './systems/Scenario';
import { networkHireMult } from './systems/Network';
import { createQuestState, sanitizeQuestState, syncQuestsSilently, checkQuests, type QuestCompletion } from './systems/Quests';
import { PACING, noteSprint, purchaseXp, stressRelief, xpForLevel } from './systems/Pacing';
import { getMacroMultipliers } from './systems/WorldSync';
import {
  ActiveThreat,
  GameState,
  HatAlignment,
  NoticeMeta,
  NoticeTone,
  StarterDef,
  StarterId,
  StatKey,
  ZoneId,
} from './types';

/**
 * Em desenvolvimento, `?slot=nome` na URL usa um save separado (testes não tocam no save principal).
 * No build de produção o parâmetro é ignorado.
 */
function devSaveSlot(): string {
  try {
    const env = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
    if (!env?.DEV || typeof location === 'undefined') return '';
    const slot = new URLSearchParams(location.search).get('slot');
    return slot && /^[a-z0-9_-]{1,24}$/i.test(slot) ? `__${slot}` : '';
  } catch {
    return '';
  }
}
const SAVE_KEY = `the_founders_save_v2${devSaveSlot()}`;
const VALID_ZONES: ZoneId[] = [
  'city',
  'trancoso',
  'florianopolis',
  'ibiza',
  'courchevel',
  'silicon_valley',
  'russia',
  'china',
];
const VALID_ALIGNMENTS: HatAlignment[] = ['white', 'grey', 'black'];

let threatCooldown = 20;

const BLACK_HAT_ATTACKERS = [
  'Sindicato ZeroDay',
  'RedKremlin Botnet',
  'Phantom Exploit Crew',
  'DarkPool Syndicate',
  'Krypton Ransom Group',
];

function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function xpRequiredForLevel(level: number): number {
  return xpForLevel(level);
}

export function getStarter(starterId: StarterId): StarterDef {
  return STARTERS.find((s) => s.id === starterId) || STARTERS[0];
}

export function getPrestigeMult(state: GameState): number {
  // Carreira de founder: +25% por Exit e ×2 por era (antes: ×2 por ciclo, explodia em poucos ciclos).
  return careerMult(state);
}

export function createInitialState(): GameState {
  return {
    started: false,
    founderName: 'Founder',
    startupName: 'NexusAI',
    starterId: 'outbound_fire',

    cash: 150,
    totalEarned: 150,
    mrr: 0,
    mmrScore: 800,
    leads: 0,
    valuation: 50_000,
    equity: 100,
    distribution: 1.0,
    clout: 0,
    guanxi: 35,
    energy: 100,
    maxEnergy: 100,
    stress: 10,

    level: 1,
    xp: 0,
    xpToNext: xpRequiredForLevel(1),
    skillPoints: 1,
    stats: {
      pitch: 1,
      negociacao: 1,
      tech: 1,
      distribuicao: 1,
    },

    currentZone: 'city',
    officeTier: 0,
    homeTier: 0,
    ownedCars: [],
    equippedCar: null,

    month: 10, // Outono -> Inverno (Courchevel) logo à frente
    year: 2026,
    monthProgress: 0,
    rentDueAlert: false,
    rentStrikes: 0,
    trust: createTrustLedger(),
    growth: createGrowthState(),
    legacy: createLegacyState(),
    model: createModelLabState(),
    quests: createQuestState(),
    feats: createFeatState(),
    dilemmas: createDilemmaState(),
    nemesis: createNemesisState(),
    challenges: createChallengeState(),
    convergence: createConvergenceState(),
    street: createStreetState(),
    scenario: createScenarioState(),

    team: {},
    products: { claude_mvp: 1 },
    verticals: {},
    completedDeals: [],
    completedAuctions: [],
    activeContracts: [],
    permanentMrrMult: 1.0,

    alignment: 'white',
    security: {},
    govHeat: 0,
    jailSeconds: 0,
    activeThreat: null,
    successfulRaids: 0,
    raidsBlocked: 0,

    computePetaflops: 0,
    singularityProgress: 0,
    singularityAchieved: false,
    prestigeCount: 0,

    claudeCommits: 0,
    comboCount: 0,
    critPity: 0,
    soundEnabled: true,
    tutorialDismissed: false,
  };
}

export function loadState(): GameState {
  const base = createInitialState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const zone: ZoneId =
      parsed.currentZone && VALID_ZONES.includes(parsed.currentZone)
        ? parsed.currentZone
        : 'city';
    const alignment: HatAlignment =
      parsed.alignment && VALID_ALIGNMENTS.includes(parsed.alignment)
        ? parsed.alignment
        : 'white';

    const sanitizedSecurity: Record<string, number> = {};
    if (parsed.security && typeof parsed.security === 'object') {
      for (const [k, v] of Object.entries(parsed.security)) {
        const n = Math.floor(Number(v));
        if (Number.isFinite(n) && n > 0) {
          sanitizedSecurity[k] = n;
        }
      }
    }

    let sanitizedThreat: ActiveThreat | null = null;
    if (
      parsed.activeThreat &&
      typeof parsed.activeThreat === 'object' &&
      (parsed.activeThreat.kind === 'rival_hack' || parsed.activeThreat.kind === 'gov_raid') &&
      Number.isFinite(parsed.activeThreat.timeLeft) &&
      parsed.activeThreat.timeLeft > 0
    ) {
      sanitizedThreat = {
        id: String(parsed.activeThreat.id || `threat_${Date.now()}`),
        kind: parsed.activeThreat.kind,
        attackerName: String(parsed.activeThreat.attackerName || 'Sindicato Desconhecido'),
        severity: clampNum(Number(parsed.activeThreat.severity) || 1, 1, 5),
        timeLeft: clampNum(Number(parsed.activeThreat.timeLeft), 1, 60),
        cashAtRisk: Math.max(0, Math.round(Number(parsed.activeThreat.cashAtRisk) || 0)),
      };
    }

    const loaded: GameState = {
      ...base,
      ...parsed,
      currentZone: zone,
      alignment,
      security: sanitizedSecurity,
      govHeat: Number.isFinite(Number(parsed.govHeat))
        ? clampNum(Number(parsed.govHeat), 0, 100)
        : 0,
      jailSeconds: Number.isFinite(Number(parsed.jailSeconds))
        ? Math.max(0, Number(parsed.jailSeconds))
        : 0,
      activeThreat: sanitizedThreat,
      successfulRaids: Number.isFinite(Number(parsed.successfulRaids))
        ? Math.max(0, Math.floor(Number(parsed.successfulRaids)))
        : 0,
      raidsBlocked: Number.isFinite(Number(parsed.raidsBlocked))
        ? Math.max(0, Math.floor(Number(parsed.raidsBlocked)))
        : 0,
      stats: { ...base.stats, ...(parsed.stats || {}) },
      team: { ...base.team, ...(parsed.team || {}) },
      products: { ...base.products, ...(parsed.products || {}) },
      verticals: { ...base.verticals, ...(parsed.verticals || {}) },
      ownedCars: Array.isArray(parsed.ownedCars) ? [...parsed.ownedCars] : [],
      completedDeals: Array.isArray(parsed.completedDeals) ? [...parsed.completedDeals] : [],
      completedAuctions: Array.isArray(parsed.completedAuctions)
        ? [...parsed.completedAuctions]
        : [],
      activeContracts: Array.isArray(parsed.activeContracts) ? [...parsed.activeContracts] : [],
      trust: sanitizeTrustLedger(parsed.trust),
      growth: sanitizeGrowthState(parsed.growth),
      legacy: sanitizeLegacyState(parsed.legacy, Number(parsed.prestigeCount) || 0),
      model: sanitizeModelLabState(parsed.model),
      quests: sanitizeQuestState(parsed.quests),
      feats: sanitizeFeatState(parsed.feats),
      dilemmas: sanitizeDilemmaState(parsed.dilemmas),
      nemesis: sanitizeNemesisState(parsed.nemesis),
      challenges: sanitizeChallengeState(parsed.challenges),
      convergence: sanitizeConvergenceState(parsed.convergence, parsed),
      street: sanitizeStreetState(parsed.street),
      scenario: sanitizeScenarioState(parsed.scenario),
      critPity: sanitizeCritPity(parsed.critPity),
      comboCount: 0,
      rentStrikes: Number.isFinite(Number(parsed.rentStrikes))
        ? clampNum(Math.floor(Number(parsed.rentStrikes)), 0, 2)
        : 0,
    };
    // Curva de XP pode mudar entre versões (systems/Pacing.ts): recalcula o alvo do nível atual.
    loaded.xpToNext = xpRequiredForLevel(Math.max(1, Math.floor(Number(loaded.level) || 1)));
    computeEconomy(loaded);
    if (parsed.quests === undefined) syncQuestsSilently(loaded);
    return loaded;
  } catch {
    return base;
  }
}

export function saveState(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function resetSavedState(): GameState {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
  return createInitialState();
}

export function startGameWithStarter(
  state: GameState,
  founderName: string,
  startupName: string,
  starterId: StarterId
): void {
  const fresh = createInitialState();
  const preservedPrestige = state.prestigeCount;
  const preservedSound = state.soundEnabled;
  const preservedLegacy = state.legacy;
  const preservedFeats = state.feats;
  const preservedConvergence = state.convergence;

  Object.assign(state, fresh);
  state.legacy = preservedLegacy ?? fresh.legacy;
  state.feats = preservedFeats ?? fresh.feats;
  state.convergence = preservedConvergence ?? fresh.convergence;

  state.started = true;
  state.founderName = founderName.trim() || 'Founder';
  state.startupName = startupName.trim() || 'NexusAI';
  state.starterId = starterId;
  state.prestigeCount = preservedPrestige;
  state.soundEnabled = preservedSound;

  // Começa quebrado na kitnet
  state.cash = 150;
  state.totalEarned = 150;
  state.energy = 100;
  state.maxEnergy = 100;
  state.stress = 10;
  state.mmrScore = 800;
  state.homeTier = 0;
  state.officeTier = 0;
  state.ownedCars = [];
  state.equippedCar = null;
  state.currentZone = 'city';
  threatCooldown = 25;

  // Identidade estratégica do Starter (estilo Pokémon)
  if (starterId === 'outbound_fire') {
    state.leads = 6;
    state.guanxi = 30;
  } else if (starterId === 'vertical_water') {
    state.guanxi = 50;
    state.distribution = 1.1;
  } else if (starterId === 'infra_electric') {
    state.guanxi = 38;
    state.computePetaflops = 1.0;
  }

  computeEconomy(state);
  state.mmrScore = 800;
  saveState(state);
}

export function getRoleCost(state: GameState, roleId: string): number {
  const role = TEAM_ROLES.find((r) => r.id === roleId);
  if (!role) return 0;
  const count = state.team[roleId] || 0;
  return Math.floor(role.baseCost * Math.pow(role.costMult + PACING.costGrowthBonus, count) * legacyHireCostMult(state) * scenarioCostMult(state) * networkHireMult(state));
}

export function getProductCost(state: GameState, productId: string): number {
  const prod = AI_PRODUCTS.find((p) => p.id === productId);
  if (!prod) return 0;
  const lvl = state.products[productId] || 0;
  return Math.floor(prod.baseCost * Math.pow(prod.costMult + PACING.costGrowthBonus, lvl) * scenarioCostMult(state));
}

export function getVerticalCost(state: GameState, verticalId: string): number {
  const v = VERTICALS.find((item) => item.id === verticalId);
  if (!v) return 0;
  const lvl = state.verticals[verticalId] || 0;
  // Evento macro da rede (ex.: escassez de GPUs) encarece/barateia só as verticais de compute.
  const gpuMult = GPU_CATEGORIES.has(v.category) ? getMacroMultipliers().gpuCostMult : 1;
  return Math.floor(v.cost * PACING.bigTicketMult * Math.pow(1.65, lvl) * gpuMult);
}

/** Verticais cujo custo segue o preço de GPU (evento macro `gpuCostMult`). */
const GPU_CATEGORIES = new Set<string>(['hardware', 'datacenter', 'foundation', 'singularity']);

export function getSecurityCost(state: GameState, id: string): number {
  const item = SECURITY_ITEMS.find((s) => s.id === id);
  if (!item) return 0;
  const lvl = state.security[id] || 0;
  return Math.floor(item.baseCost * Math.pow(item.costMult, lvl));
}

export function getSecurityPower(state: GameState): number {
  let power = 0;
  for (const item of SECURITY_ITEMS) {
    const lvl = state.security[item.id] || 0;
    if (lvl > 0) {
      power += lvl * item.defensePower;
    }
  }
  if (state.completedDeals.includes('russia_anya')) {
    power += 30;
  }
  return power;
}

export function getHeatReductionPower(state: GameState): number {
  let reduction = 0;
  for (const item of SECURITY_ITEMS) {
    const lvl = state.security[item.id] || 0;
    if (lvl > 0) {
      reduction += lvl * item.heatReduction;
    }
  }
  return reduction;
}

export function getExposureRisk(state: GameState): number {
  const valPressure = Math.max(0, (Math.log10(Math.max(10_000, state.valuation)) - 4.7) * 26);
  const alignFactor =
    state.alignment === 'black' ? 1.35 : state.alignment === 'grey' ? 0.95 : 0.45;
  const alignFloor = state.alignment === 'black' ? 15 : 0;
  const secMitigation = getSecurityPower(state) * 0.28;
  const raw = valPressure * alignFactor + alignFloor - secMitigation;
  const minFloor = state.alignment === 'black' ? 8 : 0;
  return Math.round(clampNum(raw, minFloor, 100));
}

export function getSingularityBoostCost(state: GameState): {
  computeCost: number;
  cashCost: number;
} {
  const step = Math.floor(state.singularityProgress / 20);
  return {
    computeCost: Math.round(140 + step * 80),
    cashCost: Math.round((350_000 + step * 150_000) * getMacroMultipliers().gpuCostMult),
  };
}

export interface ComputedEconomy {
  leadsPerSec: number;
  closeCapacityPerSec: number;
  avgDealValue: number;
  productMrrPerSec: number;
  salesMrrPerSec: number;
  verticalMrrPerSec: number;
  /** Receita BRUTA por segundo (base do MRR e do valuation). */
  totalCashPerSec: number;
  /** Overhead de gestão do time (Payroll.ts) — sai do caixa a cada segundo. */
  burnPerSec: number;
  /** O que de fato entra no caixa por segundo (bruto − burn). */
  netCashPerSec: number;
  computePerSec: number;
  monthlyRent: number;
  xpPerSec: number;
  clickCash: number;
  clickXp: number;
  distributionMult: number;
  cloutMult: number;
  prestigeMult: number;
  alignmentMult: number;
  totalStaff: number;
  effectiveMaxEnergy: number;
}

export function computeEconomy(state: GameState): ComputedEconomy {
  const starter = getStarter(state.starterId);
  const home = HOMES[state.homeTier] || HOMES[0];
  const office = OFFICE_TIERS[state.officeTier] || OFFICE_TIERS[0];
  const prestigeMult = getPrestigeMult(state);

  const effectiveMaxEnergy = 100 + home.maxEnergyBonus + legacyMaxEnergyBonus(state);
  state.maxEnergy = effectiveMaxEnergy;
  if (state.energy > effectiveMaxEnergy) {
    state.energy = effectiveMaxEnergy;
  }

  let leadsPerSec = 0.25;
  let closeCapacityPerSec = 0.2;
  let weightedDealValue = 0;
  let totalCloseCap = 0;
  let xpPerSec = 0.5;
  let staffDistBonus = 0;
  let totalStaff = 0;

  for (const role of TEAM_ROLES) {
    const count = state.team[role.id] || 0;
    if (count <= 0) continue;
    totalStaff += count;
    leadsPerSec += role.leadsPerSec * count;
    if (role.closeCapacityPerSec > 0) {
      closeCapacityPerSec += role.closeCapacityPerSec * count;
      weightedDealValue += role.closeCapacityPerSec * role.dealValue * count;
      totalCloseCap += role.closeCapacityPerSec * count;
    }
    xpPerSec += role.xpPerSec * count;
    staffDistBonus += role.distBonus * count;
  }

  let productMrr = 0;
  let clickBonus = 15;
  let valuationProductMult = 1;
  for (const prod of AI_PRODUCTS) {
    const lvl = state.products[prod.id] || 0;
    if (lvl <= 0) continue;
    productMrr += prod.mrrBonus * lvl;
    clickBonus += prod.clickBonus * lvl;
    valuationProductMult += prod.valuationMult * lvl;
  }

  let verticalMrrRaw = 0;
  let verticalComputeRaw = 0;
  let verticalValuationBonus = 0;
  let totalVerticalLevels = 0;
  for (const v of VERTICALS) {
    const lvl = state.verticals[v.id] || 0;
    if (lvl <= 0) continue;
    totalVerticalLevels += lvl;
    verticalMrrRaw += v.mrrPerSec * lvl;
    verticalComputeRaw += v.computePerSec * lvl;
    verticalValuationBonus += v.valuationBonus * lvl;
  }

  const statDistMult = 1 + (state.stats.distribuicao - 1) * 0.12;
  const statTechMult = 1 + (state.stats.tech - 1) * 0.15;
  const statPitchMult = 1 + (state.stats.pitch - 1) * 0.1;

  const cloutMult = 1 + Math.min(2.5, state.clout * 0.004);
  const distributionMult = (state.distribution + staffDistBonus) * statDistMult * cloutMult;
  const burnoutMult = state.stress >= 90 ? 0.72 : state.stress >= 75 ? 0.88 : 1.0;
  const singularityCashMult = state.singularityAchieved ? 4.0 : 1.0;
  const alignmentMult = ALIGNMENT_INFO[state.alignment]?.mrrMult ?? 1.0;
  // Evento macro global (servidor). Offline = 1.0 → mesmo balanceamento do single-player.
  const macroMrrMult = getMacroMultipliers().mrrMult;
  const globalMult =
    macroMrrMult *
    legacyMrrMult(state) *
    modelMrrMult(state) *
    office.mrrMult *
    state.permanentMrrMult *
    distributionMult *
    prestigeMult *
    burnoutMult *
    singularityCashMult *
    alignmentMult *
    supervisionMult(state) *
    roomIncomeMult(state) *
    campaignMult(state) *
    scenarioIncomeMult(state);

  const avgDealValue = totalCloseCap > 0 ? weightedDealValue / totalCloseCap : 18;
  const effectiveClosesPerSec = Math.min(leadsPerSec, closeCapacityPerSec);

  const pcm = PACING.passiveCashMult;
  const salesMrrPerSec =
    effectiveClosesPerSec * avgDealValue * statPitchMult * globalMult * starter.cashMult * 0.45 * pcm;
  const productMrrPerSec =
    productMrr * 0.22 * statTechMult * globalMult * starter.retentionMult * pcm;
  const verticalMrrPerSec =
    verticalMrrRaw * 0.38 * globalMult * ((starter.retentionMult + starter.computeMult) * 0.5) * pcm;
  const totalCashPerSec = salesMrrPerSec + productMrrPerSec + verticalMrrPerSec;
  // Burn rate superlinear: overhead de gestão sobre a receita de vendas (cresce ~N^1.18 no total).
  const burnPerSec = salesMrrPerSec * managementOverheadFraction(totalStaff);
  const netCashPerSec = totalCashPerSec - burnPerSec;

  // Compute PetaFLOPS/s from verticals + late AI infra + engineers
  const baseTechCompute =
    (state.team['dev_claude'] || 0) * 0.02 +
    (state.products['custom_llm'] || 0) * 0.2 +
    (state.products['global_os'] || 0) * 0.8;
  const computePerSec =
    (verticalComputeRaw + baseTechCompute) *
    starter.computeMult *
    statTechMult *
    prestigeMult *
    (state.singularityAchieved ? 5.0 : 1.0);

  const clickCash = Math.round(
    clickBonus * statTechMult * starter.cashMult * Math.sqrt(Math.max(1, globalMult))
  );
  const clickXp = Math.round(
    (14 + state.level * 3.8) *
      (1 + (state.stats.tech - 1) * 0.1) *
      (0.85 + starter.computeMult * 0.3) *
      Math.sqrt(prestigeMult)
  );

  // Update MRR
  state.mrr = Math.round(totalCashPerSec * 30);

  // Update Valuation (shoots past $1T+ once Singularity is achieved!)
  const annualRunRate = totalCashPerSec * 120 * PACING.valuationArrScale;
  const moatFactor = 1 + starter.moatStart * 0.06;
  const baseValuation = Math.round(
    (50_000 + annualRunRate * 14 * valuationProductMult * starter.retentionMult * moatFactor) *
      (1 + state.completedDeals.length * 0.35 + state.clout * 0.002) +
      (verticalValuationBonus + modelValuationBonus(state)) * prestigeMult
  );

  if (state.singularityAchieved) {
    state.valuation = Math.max(
      1_250_000_000_000,
      Math.round(
        baseValuation * 18 +
          state.computePetaflops * 250_000_000 +
          state.prestigeCount * 500_000_000_000
      )
    );
  } else {
    // Múltiplo dinâmico: crescimento MoM (teto) × ciclo de mercado da rede (systems/Valuation.ts).
    state.valuation = Math.max(50_000, Math.round(baseValuation * valuationMultiple(state).total));
  }

  // Competitive Startup MMR Rating (800 -> 9999)
  const mrrLogScore =
    state.mrr > 140 ? Math.floor(Math.log10(Math.max(1, state.mrr / 140)) * 380) : 0;
  const rawMmr =
    800 +
    (state.level - 1) * 85 +
    mrrLogScore +
    state.completedDeals.length * 320 +
    state.completedAuctions.length * 180 +
    Math.floor(state.clout * 2.2) +
    totalVerticalLevels * 260 +
    Math.min(600, state.claudeCommits * 4) +
    (state.singularityAchieved ? 2500 : 0) +
    state.prestigeCount * 450;
  state.mmrScore = Math.max(800, Math.min(9999, Math.round(rawMmr)));

  const effectiveXpPerSec =
    xpPerSec *
    (1 + state.level * 0.04) *
    (0.85 + starter.computeMult * 0.25) *
    prestigeMult *
    roomXpMult(state);

  return {
    leadsPerSec,
    closeCapacityPerSec,
    avgDealValue,
    productMrrPerSec,
    salesMrrPerSec,
    verticalMrrPerSec,
    totalCashPerSec,
    burnPerSec,
    netCashPerSec,
    computePerSec,
    monthlyRent: home.monthlyRent,
    xpPerSec: effectiveXpPerSec,
    clickCash,
    clickXp,
    distributionMult,
    cloutMult,
    prestigeMult,
    alignmentMult,
    totalStaff,
    effectiveMaxEnergy,
  };
}

export interface TickEvents {
  leveledUp: boolean;
  newLevel: number;
  unlockedWorld: boolean;
  seasonChanged: boolean;
  newSeason: string;
  rentPaid: boolean;
  rentAmount: number;
  rentFailed: boolean;
  /** Atrasos seguidos após este tick (só relevante quando rentFailed). */
  rentStrikes: number;
  /** Despejo neste tick; `evictedTo` = nova residência (null = dormiu no escritório). */
  evicted: boolean;
  evictedTo: string | null;
  singularityCompleted: boolean;
  /** Geração de Foundation Model concluída neste tick (0/ausente = nenhuma). */
  modelTrained?: number;
  threatSpawned?: ActiveThreat | null;
  threatExpiredResult?: ({
    title: string;
    detail: string;
    arrested: boolean;
    cashLost: number;
  } & NoticeMeta) | null;
  releasedFromJail?: boolean;
}

export function addXp(
  state: GameState,
  amount: number
): { leveledUp: boolean; unlockedWorld: boolean } {
  const prevLevel = state.level;
  state.xp += amount;
  let leveledUp = false;
  while (state.xp >= state.xpToNext) {
    state.xp -= state.xpToNext;
    state.level += 1;
    state.skillPoints += 1;
    state.xpToNext = xpRequiredForLevel(state.level);
    leveledUp = true;
  }
  const unlockedWorld = prevLevel < 30 && state.level >= 30;
  return { leveledUp, unlockedWorld };
}

function pickRandomRivalAttacker(state: GameState): string {
  if (state.alignment === 'black' && Math.random() < 0.65) {
    return BLACK_HAT_ATTACKERS[Math.floor(Math.random() * BLACK_HAT_ATTACKERS.length)];
  }
  const pool = RIVAL_FOUNDERS.filter((r) => r.level >= Math.max(1, state.level - 12));
  const picked =
    pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : RIVAL_FOUNDERS[Math.floor(Math.random() * RIVAL_FOUNDERS.length)];
  return `${picked.startup} (${picked.handle})`;
}

function applyGovRaidFailure(
  state: GameState,
  threat: ActiveThreat
): { title: string; detail: string; arrested: boolean; cashLost: number } & NoticeMeta {
  const gross = computeEconomy(state).totalCashPerSec;
  if (state.alignment === 'black') {
    const fine = capFine(state, Math.min(Math.floor(state.cash), Math.max(1000, Math.floor(state.cash * 0.25))), gross, 0.25);
    state.cash = Math.max(0, state.cash - fine);
    state.jailSeconds = 25;
    state.govHeat = 20;
    state.stress = Math.min(100, state.stress + 20);
    threatCooldown = 30;
    computeEconomy(state);
    return {
      title: 'PRESO PELA POLÍCIA FEDERAL!',
      icon: 'police',
      tone: 'error',
      detail: `${threat.attackerName} executou o mandado! Você ficará 25s detido e sofreu bloqueio de ${formatMoney(fine)} (o cofre protegeu parte do caixa).`,
      arrested: true,
      cashLost: fine,
    };
  }

  // Grey Hat: heavy regulatory fine without jail
  const fine = capFine(state, Math.min(Math.floor(state.cash), Math.max(1500, Math.floor(state.cash * 0.18))), gross, 0.18);
  state.cash = Math.max(0, state.cash - fine);
  state.govHeat = 25;
  state.stress = Math.min(100, state.stress + 14);
  threatCooldown = 32;
  computeEconomy(state);
  return {
    title: 'Multa Pesada da Receita & PF!',
    icon: 'scale',
    tone: 'warn',
    detail: `A auditoria de ${threat.attackerName} aplicou uma multa pesada de ${formatMoney(fine)} na sua operação Grey Hat.`,
    arrested: false,
    cashLost: fine,
  };
}

export function tickState(state: GameState, dt: number): TickEvents {
  if (!state.started) {
    return {
      leveledUp: false,
      newLevel: state.level,
      unlockedWorld: false,
      seasonChanged: false,
      newSeason: getSeasonFromMonth(state.month),
      rentPaid: false,
      rentAmount: 0,
      rentFailed: false,
      rentStrikes: state.rentStrikes,
      evicted: false,
      evictedTo: null,
      singularityCompleted: false,
      threatSpawned: null,
      threatExpiredResult: null,
      releasedFromJail: false,
    };
  }

  const clampedDt = Math.min(Math.max(dt, 0), 0.5);
  const eco = computeEconomy(state);
  const starter = getStarter(state.starterId);

  // Jailed state: decrement sentence, drastically reduce income to 10%, cool heat
  if (state.jailSeconds > 0) {
    state.jailSeconds = Math.max(0, state.jailSeconds - clampedDt);
    state.activeThreat = null;
    const jailedEarned = eco.netCashPerSec * clampedDt * 0.1;
    state.cash += jailedEarned;
    state.totalEarned += jailedEarned;
    state.govHeat = Math.max(0, state.govHeat - 1.5 * clampedDt);
    const releasedFromJail = state.jailSeconds === 0;
    if (releasedFromJail) {
      threatCooldown = 28;
    }
    return {
      leveledUp: false,
      newLevel: state.level,
      unlockedWorld: false,
      seasonChanged: false,
      newSeason: getSeasonFromMonth(state.month),
      rentPaid: false,
      rentAmount: 0,
      rentFailed: false,
      rentStrikes: state.rentStrikes,
      evicted: false,
      evictedTo: null,
      singularityCompleted: false,
      threatSpawned: null,
      threatExpiredResult: null,
      releasedFromJail,
    };
  }

  const earned = eco.netCashPerSec * clampedDt;
  state.cash += earned;
  state.totalEarned += earned;

  // Leads pipeline simulation
  const netLeads =
    (eco.leadsPerSec - Math.min(eco.leadsPerSec, eco.closeCapacityPerSec)) * clampedDt;
  state.leads = Math.max(
    0,
    Math.min(999, state.leads + netLeads + eco.leadsPerSec * clampedDt * 0.15)
  );

  // Compute PetaFLOPS accumulation
  // Treino de Foundation Model consome 80% do fluxo (systems/FoundationModel.ts).
  let modelTrained = 0;
  if (eco.computePerSec > 0) {
    const flow = tickModelTraining(state, eco.computePerSec * clampedDt);
    state.computePetaflops += flow.leftover;
    if (flow.completedGen > 0) {
      modelTrained = flow.completedGen;
      computeEconomy(state);
    }
  }

  // Energy passive regen & gradual stress creep while grinding
  const energyRegenRate = 1.8 + state.homeTier * 0.65;
  state.energy = Math.min(state.maxEnergy, state.energy + energyRegenRate * clampedDt);

  // Estresse: o time pressiona devagar; pausas, passeios e viagens aliviam (systems/Pacing.ts).
  const stressCreepRate = 0.05 + Math.min(0.35, eco.totalStaff * 0.008);
  state.stress = Math.min(
    100,
    Math.max(0, state.stress + stressCreepRate * clampedDt - stressRelief(clampedDt, state.homeTier))
  );

  const xpResult = addXp(state, eco.xpPerSec * PACING.passiveXpMult * clampedDt);

  // Calendar progression: 1 month every 14 seconds + monthly rent deduction
  const prevSeason = getSeasonFromMonth(state.month);
  state.monthProgress += clampedDt / 14;
  let seasonChanged = false;
  let newSeason: string = prevSeason;
  let rentPaid = false;
  let rentAmount = 0;
  let rentFailed = false;
  let evicted = false;
  let evictedTo: string | null = null;

  if (state.monthProgress >= 1) {
    state.monthProgress -= 1;
    state.month += 1;
    if (state.month > 12) {
      state.month = 1;
      state.year += 1;
    }

    recordMonthlyGrowth(state);
    const rent = applyMonthlyRent(state, eco.monthlyRent);
    rentAmount = rent.rentAmount;
    rentPaid = rent.rentPaid;
    rentFailed = rent.rentFailed;
    evicted = rent.evicted;
    evictedTo = rent.evictedTo;
    if (evicted) computeEconomy(state);

    const curSeason = getSeasonFromMonth(state.month);
    if (curSeason !== prevSeason) {
      seasonChanged = true;
      newSeason = curSeason;
    }
  } else {
    clearRentAlertIfSafe(state, eco.monthlyRent);
  }

  // Automatic Singularity progression once Projeto Singularidade is active
  let singularityCompleted = false;
  const singularityCoreLvl = state.verticals['singularity_core'] || 0;
  if (!state.singularityAchieved && singularityCoreLvl > 0) {
    const progressRate =
      (1.8 * singularityCoreLvl + Math.min(4.5, eco.computePerSec * 0.009)) *
      starter.computeMult *
      modelSingularityMult(state);
    state.singularityProgress = Math.min(
      100,
      state.singularityProgress + progressRate * clampedDt
    );
    if (state.singularityProgress >= 100) {
      state.singularityProgress = 100;
      state.singularityAchieved = true;
      singularityCompleted = true;
      computeEconomy(state);
    }
  }

  // ================= SECURITY, WANTED HEAT & ACTIVE THREATS =================
  let threatSpawned: ActiveThreat | null = null;
  let threatExpiredResult: TickEvents['threatExpiredResult'] = null;

  if (threatCooldown > 0 && !state.activeThreat) {
    threatCooldown = Math.max(0, threatCooldown - clampedDt);
  }

  // 1) Tick active threat countdown & handle undefended expiration
  if (state.activeThreat) {
    state.activeThreat.timeLeft -= clampedDt;
    if (state.activeThreat.timeLeft <= 0) {
      const expired = state.activeThreat;
      state.activeThreat = null;

      if (expired.kind === 'rival_hack') {
        // Defesa automática: vetor do ataque × postura + itens de segurança + cofre (systems/Security.ts).
        const secPower = getSecurityPower(state);
        const mitigation = Math.min(0.75, secPower * 0.0012);
        const auto = resolveUndefendedHack(state, expired, mitigation, eco.totalCashPerSec);
        const posture = POSTURES.find((p) => p.id === postureOf(state))?.label ?? 'Firewall';
        const vec = VECTOR_LABEL[auto.vector];
        if (auto.matchup !== 'blocked') state.stress = Math.min(100, state.stress + 6);
        threatCooldown = 32;
        computeEconomy(state);
        threatExpiredResult =
          auto.matchup === 'blocked'
            ? {
                title: `Ataque bloqueado: ${vec}`,
                icon: 'shield',
                tone: 'success',
                detail: `${expired.attackerName} tentou ${vec} e a sua postura ${posture} segurou.${auto.refund ? ` O honeypot devolveu ${formatMoney(auto.refund)}.` : ''}`,
                arrested: false,
                cashLost: 0,
              }
            : {
                title: auto.matchup === 'partial' ? `Ataque parcial: ${vec}` : `Ataque passou: ${vec}`,
                icon: 'explosion',
                tone: auto.matchup === 'partial' ? 'warn' : 'error',
                detail: `${expired.attackerName} levou ${formatMoney(auto.loss)} do caixa exposto (o cofre protegeu o resto). Postura ${posture} ${auto.matchup === 'partial' ? 'segurou metade' : 'não cobre ' + vec}: troque em Cyber [C] → Segurança.`,
                arrested: false,
                cashLost: auto.loss,
              };
      } else {
        threatExpiredResult = applyGovRaidFailure(state, expired);
      }
    }
  }

  // 2) Update Wanted Heat & spawn balanced threats
  const secPower = getSecurityPower(state);
  const heatRedPower = getHeatReductionPower(state);
  const offshoreLvl = state.security['offshore_lawyers'] || 0;
  const exposure = getExposureRisk(state);

  if (state.alignment === 'white') {
    // White Hat: Heat always decays to 0, NEVER gov_raid
    state.govHeat = Math.max(0, state.govHeat - (2.4 + heatRedPower * 0.04) * clampedDt);

    if (
      !state.activeThreat &&
      !state.singularityAchieved &&
      threatCooldown <= 0 &&
      state.valuation > 500_000 &&
      secPower === 0 &&
      state.cash > 1500
    ) {
      if (Math.random() < 0.0055 * clampedDt) {
        const probe: ActiveThreat = {
          id: `probe_${Date.now()}`,
          kind: 'rival_hack',
          attackerName: 'Scanner Oportunista',
          severity: 1,
          timeLeft: 18,
          cashAtRisk: Math.max(600, Math.round(state.cash * 0.05)),
        };
        state.activeThreat = probe;
        threatSpawned = probe;
        threatCooldown = 45;
      }
    }
  } else if (state.alignment === 'grey') {
    // Grey Hat: mild Heat decay, moderate rival hacks if exposed, rare fine raid if Heat > 80
    state.govHeat = Math.max(0, state.govHeat - (0.55 + heatRedPower * 0.025) * clampedDt);

    if (!state.activeThreat && threatCooldown <= 0) {
      if (state.govHeat > 80 && Math.random() < 0.032 * clampedDt) {
        const audit: ActiveThreat = {
          id: `gov_grey_${Date.now()}`,
          kind: 'gov_raid',
          attackerName: 'Receita Federal & Delegacia Cibernética',
          severity: 3,
          timeLeft: 16,
          cashAtRisk: Math.max(4000, Math.round(state.cash * 0.18)),
        };
        state.activeThreat = audit;
        threatSpawned = audit;
        threatCooldown = 36;
      } else if (!state.singularityAchieved && state.valuation > 250_000 && exposure > 15 && state.cash > 2000) {
        const hackProb = (0.008 + (exposure / 100) * 0.016) * clampedDt * rivalAggressionMult(state);
        if (Math.random() < hackProb) {
          const hack: ActiveThreat = {
            id: `hack_grey_${Date.now()}`,
            kind: 'rival_hack',
            attackerName: pickRandomRivalAttacker(state),
            severity: clampNum(Math.floor(state.level / 12) + 1, 1, 4),
            timeLeft: 17,
            cashAtRisk: Math.max(1500, Math.round(state.cash * 0.1 + state.mrr * 0.8)),
          };
          state.activeThreat = hack;
          threatSpawned = hack;
          threatCooldown = 34;
        }
      }
    }
  } else {
    // Black Hat: Heat slowly rises (+0.8/s offset by offshore_lawyers), frequent rival hacks, PF Raid at Heat >= 95
    const lawyerOffset =
      offshoreLvl * 0.22 + Math.max(0, heatRedPower - offshoreLvl * 28) * 0.0025;
    const netHeatRate = 0.8 - lawyerOffset;
    state.govHeat = clampNum(state.govHeat + netHeatRate * clampedDt, 0, 100);

    if (!state.activeThreat) {
      if (state.govHeat >= 95) {
        const raid: ActiveThreat = {
          id: `pf_raid_${Date.now()}`,
          kind: 'gov_raid',
          attackerName: 'Polícia Federal • Operação Black Hat',
          severity: clampNum(3 + Math.floor(state.level / 16), 3, 5),
          timeLeft: 16,
          cashAtRisk: Math.max(8000, Math.round(state.cash * 0.25)),
        };
        state.activeThreat = raid;
        threatSpawned = raid;
        threatCooldown = 28;
      } else if (!state.singularityAchieved && threatCooldown <= 0 && state.cash > 1500) {
        // (rivais absorvidos pela Singularidade não atacam mais; a PF continua existindo)
        const blackHackProb = (0.015 + (exposure / 100) * 0.02) * clampedDt * rivalAggressionMult(state);
        if (Math.random() < blackHackProb) {
          const hack: ActiveThreat = {
            id: `hack_black_${Date.now()}`,
            kind: 'rival_hack',
            attackerName: pickRandomRivalAttacker(state),
            severity: clampNum(Math.floor(state.level / 10) + 2, 2, 5),
            timeLeft: 16,
            cashAtRisk: Math.max(2500, Math.round(state.cash * 0.14 + state.mrr * 1.4)),
          };
          state.activeThreat = hack;
          threatSpawned = hack;
          threatCooldown = 28;
        }
      }
    }
  }

  return {
    leveledUp: xpResult.leveledUp,
    newLevel: state.level,
    unlockedWorld: xpResult.unlockedWorld,
    seasonChanged,
    newSeason,
    rentPaid,
    rentAmount,
    rentFailed,
    rentStrikes: state.rentStrikes,
    evicted,
    evictedTo,
    singularityCompleted,
    modelTrained,
    threatSpawned,
    threatExpiredResult,
    releasedFromJail: false,
  };
}

export function setAlignment(
  state: GameState,
  alignment: HatAlignment
): { ok: boolean; reason?: string } {
  if (state.level < 10) {
    return { ok: false, reason: 'Alinhamentos (White / Grey / Black Hat) liberam no Nível 10.' };
  }
  if (state.jailSeconds > 0) {
    return {
      ok: false,
      reason: 'Você está detido na Polícia Federal! Pague a fiança ou aguarde a liberação.',
    };
  }
  if (!VALID_ALIGNMENTS.includes(alignment)) {
    return { ok: false, reason: 'Alinhamento inválido.' };
  }
  if (state.alignment === alignment) {
    return { ok: true };
  }

  state.alignment = alignment;
  if (alignment === 'black') {
    state.govHeat = Math.max(state.govHeat, 15);
    state.guanxi = Math.max(0, state.guanxi - 3);
  } else if (alignment === 'white') {
    state.govHeat = Math.max(0, state.govHeat - 10);
  }

  computeEconomy(state);
  return { ok: true };
}

export function buySecurity(state: GameState, id: string): boolean {
  const item = SECURITY_ITEMS.find((s) => s.id === id);
  if (!item) return false;
  if (state.level < item.unlockLevel) return false;

  const currentLvl = state.security[id] || 0;
  if (currentLvl >= item.maxLevel) return false;

  const cost = getSecurityCost(state, id);
  if (state.cash < cost) return false;

  state.cash -= cost;
  state.security[id] = currentLvl + 1;
  state.clout += id === 'bodyguard' ? 12 : 8;
  state.govHeat = Math.max(0, state.govHeat - Math.round(item.heatReduction * 0.5));

  addXp(state, purchaseXp(80 + item.unlockLevel * 12));
  computeEconomy(state);
  return true;
}

const INVASION_VECTORS: Record<
  'phishing' | 'zeroday' | 'club_mole' | 'ddos',
  {
    label: string;
    baseChance: number;
    statKey: StatKey;
    lootMult: number;
    heatBase: number;
  }
> = {
  phishing: {
    label: 'Phishing Executivo',
    baseChance: 0.62,
    statKey: 'pitch',
    lootMult: 0.78,
    heatBase: 11,
  },
  zeroday: {
    label: 'Exploit Zero-Day',
    baseChance: 0.5,
    statKey: 'tech',
    lootMult: 1.48,
    heatBase: 22,
  },
  club_mole: {
    label: 'Insider na Balada',
    baseChance: 0.58,
    statKey: 'negociacao',
    lootMult: 1.08,
    heatBase: 14,
  },
  ddos: {
    label: 'DDoS + Extorsão de Compute',
    baseChance: 0.65,
    statKey: 'distribuicao',
    lootMult: 0.96,
    heatBase: 18,
  },
};

export type InvasionVector =
  | 'phishing'
  | 'zeroday'
  | 'zero_day'
  | 'club_mole'
  | 'club_spy'
  | 'ddos';

export function launchInvasion(
  state: GameState,
  rivalId: string,
  vector: InvasionVector
): {
  ok: boolean;
  success: boolean;
  title: string;
  detail: string;
  cashStolen: number;
  heatAdded: number;
  heatGained?: number;
  xpGained?: number;
} & NoticeMeta {
  if (state.jailSeconds > 0) {
    return {
      ok: false,
      success: false,
      title: 'Operação Bloqueada na Cela',
      detail:
        'Você está detido pela Polícia Federal! Pague a fiança ou aguarde a liberação antes de invadir rivais.',
      cashStolen: 0,
      heatAdded: 0,
      heatGained: 0,
      xpGained: 0,
    };
  }

  // Singularidade: todas as startups rivais foram absorvidas pela sua AGI — não há o que invadir.
  if (state.singularityAchieved) {
    return {
      ok: false,
      success: false,
      title: 'Rival já absorvido',
      icon: 'singularity',
      tone: 'singularity',
      detail: 'Depois da Singularidade, os rivais rodam dentro da sua AGI. Não existe mais alvo externo.',
      cashStolen: 0,
      heatAdded: 0,
      heatGained: 0,
      xpGained: 0,
    };
  }

  if (state.alignment === 'white') {
    return {
      ok: false,
      success: false,
      title: 'Bloqueado no Modo White Hat',
      detail:
        'Founders White Hat não executam invasões ilegais. Mude para Grey Hat ou Black Hat (Nv. 10+) para atacar startups rivais.',
      cashStolen: 0,
      heatAdded: 0,
      heatGained: 0,
      xpGained: 0,
    };
  }

  const rival = RIVAL_FOUNDERS.find((r) => r.id === rivalId);
  if (!rival) {
    return {
      ok: false,
      success: false,
      title: 'Alvo Não Encontrado',
      detail: 'Startup rival inválida ou fora de alcance.',
      cashStolen: 0,
      heatAdded: 0,
      heatGained: 0,
      xpGained: 0,
    };
  }

  if (state.energy < 12) {
    return {
      ok: false,
      success: false,
      title: 'Sem Energia Operacional',
      detail: 'Você precisa de pelo menos 12 de energia para coordenar o ataque. Descanse em Casa ou na Club Zero.',
      cashStolen: 0,
      heatAdded: 0,
      heatGained: 0,
      xpGained: 0,
    };
  }

  const normalizedVector: 'phishing' | 'zeroday' | 'club_mole' | 'ddos' =
    vector === 'zero_day' ? 'zeroday' : vector === 'club_spy' ? 'club_mole' : vector;
  const vec = INVASION_VECTORS[normalizedVector];
  const isBlack = state.alignment === 'black';
  const hasAnya = state.completedDeals.includes('russia_anya');

  state.energy = Math.max(0, state.energy - 12);
  state.stress = Math.min(100, state.stress + 6);

  const alignChanceBonus = isBlack ? 0.16 : 0.0;
  const anyaChanceBonus = hasAnya ? 0.1 : 0.0;
  const levelDiffBonus = clampNum((state.level - rival.level) * 0.012, -0.2, 0.22);
  const statBonus = (state.stats[vec.statKey] - 1) * 0.035;
  const secBonus = Math.min(0.12, getSecurityPower(state) * 0.00035);

  const successChance = clampNum(
    vec.baseChance + alignChanceBonus + anyaChanceBonus + levelDiffBonus + statBonus + secBonus,
    0.15,
    0.92
  );

  const heatMitigation = Math.max(0.38, 1 - getHeatReductionPower(state) * 0.0032);
  const heatAlignMult = isBlack ? 1.45 : 0.85;
  const baseHeatAdded = Math.max(4, Math.round(vec.heatBase * heatAlignMult * heatMitigation));

  const success = Math.random() < successChance;

  if (success) {
    const lootAlignMult = isBlack ? 1.65 : 0.85;
    const anyaLootMult = hasAnya ? 1.2 : 1.0;
    const rivalPool = Math.min(
      rival.valuation * 0.015,
      Math.max(2600, state.mrr * 4.2 + rival.level * 1250)
    );
    const cashStolen = Math.max(
      900,
      Math.round(
        rivalPool *
          vec.lootMult *
          lootAlignMult *
          anyaLootMult *
          (0.85 + Math.random() * 0.3)
      )
    );
    const xpGained = Math.round(120 + rival.level * 14);

    state.cash += cashStolen;
    state.totalEarned += cashStolen;
    state.successfulRaids += 1;
    state.govHeat = Math.min(100, state.govHeat + baseHeatAdded);
    state.clout += isBlack ? 8 : 4;
    state.guanxi = Math.max(0, state.guanxi - (isBlack ? 4 : 2));

    addXp(state, xpGained);
    computeEconomy(state);

    return {
      ok: true,
      success: true,
      title: `Invasão Bem-Sucedida • ${vec.label}`,
      icon: 'skull',
      tone: 'success',
      detail: `Você invadiu ${rival.startup} (${rival.handle}), desviou ${formatMoney(cashStolen)} em contratos/cripto e gerou +${baseHeatAdded} de Heat.`,
      cashStolen,
      heatAdded: baseHeatAdded,
      heatGained: baseHeatAdded,
      xpGained,
    };
  }

  const failHeat = Math.round(baseHeatAdded * 1.25);
  const burnedCost = Math.min(Math.floor(state.cash * 0.07), Math.round(800 + state.level * 180));
  state.cash = Math.max(0, state.cash - burnedCost);
  state.govHeat = Math.min(100, state.govHeat + failHeat);
  state.stress = Math.min(100, state.stress + 8);
  computeEconomy(state);

  return {
    ok: true,
    success: false,
    title: `Invasão Rastreada por ${rival.startup}`,
    icon: 'siren',
    tone: 'error',
    detail: `A defesa de ${rival.handle} bloqueou seu ${vec.label}! Você queimou ${formatMoney(burnedCost)} em proxies e tomou +${failHeat} de Heat policial.`,
    cashStolen: 0,
    heatAdded: failHeat,
    heatGained: failHeat,
    xpGained: 0,
  };
}

export function defendActiveThreat(
  state: GameState,
  action: 'counterhack' | 'bodyguards' | 'bribe_offshore'
): { title: string; detail: string; blocked: boolean; cashDelta: number } & NoticeMeta {
  const threat = state.activeThreat;
  if (!threat) {
    return {
      title: 'Perímetro Limpo',
      detail: 'Nenhuma invasão ou operação policial ativa no momento.',
      blocked: true,
      cashDelta: 0,
    };
  }

  const secPower = getSecurityPower(state);
  const bodyguards = state.security['bodyguard'] || 0;
  const armored = state.security['armored_kit'] || 0;
  const ciso = state.security['ciso_firewall'] || 0;
  const lawyers = state.security['offshore_lawyers'] || 0;
  const isGov = threat.kind === 'gov_raid';

  if (action === 'bribe_offshore') {
    const discount = Math.max(0.35, 1 - lawyers * 0.13);
    const settlement = Math.max(
      500,
      Math.round(threat.cashAtRisk * (isGov ? 0.55 : 0.45) * discount)
    );

    if (state.cash < settlement) {
      return {
        title: 'Caixa Insuficiente para Acordo Offshore',
        detail: `Seus advogados precisam de ${formatMoney(settlement)} para encerrar o caso agora. Tente Guarda-Costas ou Contra-Hack!`,
        blocked: false,
        cashDelta: 0,
      };
    }

    state.cash -= settlement;
    state.activeThreat = null;
    state.raidsBlocked += 1;
    state.govHeat = Math.max(
      isGov ? 10 : 0,
      state.govHeat - (isGov ? 45 + lawyers * 8 : 14)
    );
    threatCooldown = 34;
    computeEconomy(state);

    return {
      title: 'Acordo Offshore & Habeas Corpus!',
      icon: 'scale',
      tone: 'warn',
      detail: `Seus advogados encerraram a ação de ${threat.attackerName} por ${formatMoney(settlement)} e derrubaram o Heat policial!`,
      blocked: true,
      cashDelta: -settlement,
    };
  }

  if (action === 'counterhack') {
    const chance = isGov
      ? clampNum(
          0.22 + state.stats.tech * 0.05 + ciso * 0.11 - threat.severity * 0.05,
          0.12,
          0.74
        )
      : clampNum(
          0.44 +
            state.stats.tech * 0.06 +
            ciso * 0.11 +
            secPower * 0.0007 -
            threat.severity * 0.05,
          0.24,
          0.95
        );

    state.activeThreat = null;
    threatCooldown = 32;

    if (Math.random() < chance) {
      state.raidsBlocked += 1;
      if (isGov) {
        state.govHeat = Math.max(20, state.govHeat - 32);
        addXp(state, 200 + threat.severity * 50);
        computeEconomy(state);
        return {
          title: 'Mandado Digital Neutralizado!',
          icon: 'energy',
          tone: 'success',
          detail: `Seu contra-hack corrompeu os logs da ${threat.attackerName} antes da batida! Operação abortada e Heat reduzido.`,
          blocked: true,
          cashDelta: 0,
        };
      }

      const bounty = Math.max(400, Math.round(threat.cashAtRisk * 0.28));
      state.cash += bounty;
      state.totalEarned += bounty;
      addXp(state, 160 + threat.severity * 45);
      computeEconomy(state);
      return {
        title: 'Contra-Hack Letal!',
        icon: 'terminal',
        tone: 'info',
        detail: `Você virou o jogo contra ${threat.attackerName}, bloqueou o ataque e confiscou ${formatMoney(bounty)} do atacante!`,
        blocked: true,
        cashDelta: bounty,
      };
    }

    if (isGov) {
      const fail = applyGovRaidFailure(state, threat);
      return {
        title: fail.title,
        detail: fail.detail,
        blocked: false,
        cashDelta: -fail.cashLost,
      };
    }

    const mitigation = Math.min(0.7, secPower * 0.0012);
    const loss = Math.min(
      Math.floor(state.cash),
      Math.round(threat.cashAtRisk * (1 - mitigation))
    );
    state.cash = Math.max(0, state.cash - loss);
    state.stress = Math.min(100, state.stress + 10);
    computeEconomy(state);
    return {
      title: 'Contra-Hack Falhou!',
      icon: 'explosion',
      tone: 'error',
      detail: `${threat.attackerName} superou sua contra-ofensiva e levou ${formatMoney(loss)}. Invista no CISO + Firewall IA!`,
      blocked: false,
      cashDelta: -loss,
    };
  }

  // action === 'bodyguards'
  const chance = isGov
    ? clampNum(
        0.26 + bodyguards * 0.15 + armored * 0.11 + lawyers * 0.06 - threat.severity * 0.04,
        0.15,
        0.86
      )
    : clampNum(
        0.38 +
          bodyguards * 0.16 +
          armored * 0.12 +
          secPower * 0.0006 -
          threat.severity * 0.04,
        0.2,
        0.96
      );

  state.activeThreat = null;
  threatCooldown = 32;

  if (Math.random() < chance) {
    state.raidsBlocked += 1;
    state.clout += 6;
    addXp(state, 140 + threat.severity * 40);
    if (isGov) {
      state.govHeat = Math.max(25, state.govHeat - 26);
      computeEconomy(state);
      return {
        title: 'Extração Tática dos Guarda-Costas!',
        icon: 'helicopter',
        tone: 'success',
        detail:
          bodyguards > 0
            ? `Seus ${bodyguards} Guarda-Costas 3D executaram extração limpa enquanto seus servidores eram isolados!`
            : 'Sua equipe tática blindou o perímetro e garantiu sua saída segura antes da batida!',
        blocked: true,
        cashDelta: 0,
      };
    }

    computeEconomy(state);
    return {
      title: 'Escolta 3D Neutralizou a Ameaça!',
      icon: 'bodyguard',
      tone: 'success',
      detail:
        bodyguards > 0
          ? `Seus ${bodyguards} Guarda-Costas 3D interceptaram os invasores de ${threat.attackerName} sem perder um centavo!`
          : `Sua defesa física segurou o perímetro contra ${threat.attackerName}.`,
      blocked: true,
      cashDelta: 0,
    };
  }

  if (isGov) {
    const fail = applyGovRaidFailure(state, threat);
    return {
      title: fail.title,
      detail: fail.detail,
      blocked: false,
      cashDelta: -fail.cashLost,
    };
  }

  const mitigation = Math.min(0.68, secPower * 0.0014);
  const loss = Math.min(
    Math.floor(state.cash),
    Math.round(threat.cashAtRisk * (1 - mitigation))
  );
  state.cash = Math.max(0, state.cash - loss);
  state.stress = Math.min(100, state.stress + 10);
  computeEconomy(state);
  return {
    title: 'Perímetro Rompido!',
    icon: 'shield',
    tone: 'error',
    detail: `${threat.attackerName} furou o bloqueio e drenou ${formatMoney(loss)}. Contrate mais Guarda-Costas 3D e Blindagem!`,
    blocked: false,
    cashDelta: -loss,
  };
}

export function payBail(state: GameState): { ok: boolean; cost: number; detail: string } {
  if (state.jailSeconds <= 0) {
    return { ok: false, cost: 0, detail: 'Você não está detido no momento.' };
  }

  const lawyers = state.security['offshore_lawyers'] || 0;
  const baseBail = Math.max(2500, Math.round(state.cash * 0.22 + state.mrr * 2.2 + state.level * 450));
  const cost = Math.max(1000, Math.round(baseBail * Math.max(0.35, 1 - lawyers * 0.12)));

  if (state.cash < cost) {
    return {
      ok: false,
      cost,
      detail: `Fiança definida em ${formatMoney(cost)}. Aguarde ${Math.ceil(state.jailSeconds)}s pela soltura.`,
    };
  }

  state.cash -= cost;
  state.jailSeconds = 0;
  state.govHeat = Math.min(state.govHeat, 25);
  state.stress = Math.max(0, state.stress - 15);
  threatCooldown = 30;
  computeEconomy(state);

  return {
    ok: true,
    cost,
    detail: `Fiança de ${formatMoney(cost)} quitada! Seus advogados garantiram sua liberdade imediata.`,
  };
}

export interface SprintResult {
  cashGained: number;
  xpGained: number;
  mmrGained: number;
  leveledUp: boolean;
  unlockedWorld: boolean;
  exhausted: boolean;
  /** Commit crítico (×5 cash, ×2 XP). */
  critical: boolean;
  tier: FlowTier;
  /** Entrou numa faixa de flow nova neste clique. */
  tierUp: boolean;
  warning?: string;
}

export function runClaudeCodeSprint(state: GameState): SprintResult {
  const prevMmr = state.mmrScore;
  const eco = computeEconomy(state);
  const exhausted = state.energy < 5 || state.stress > 95;

  state.energy = Math.max(0, state.energy - PACING.sprintEnergyCost);
  state.stress = Math.min(100, state.stress + PACING.sprintStress);
  noteSprint();
  state.claudeCommits += 1;
  const prevTier = flowTier(state.comboCount).id;
  state.comboCount = exhausted ? 1 : Math.min(COMBO_MAX, state.comboCount + 1);

  const tier = flowTier(state.comboCount);
  const critical = rollCriticalCommit(state, exhausted);
  const comboMult = tier.mult;
  const fatigueMult = exhausted ? 0.35 : 1.0;
  const critMult = critical ? CRIT_MULT : 1;

  // Plano 4.6: depois da 1ª contratação o código sai sozinho; o commit manual vale no máximo
  // alguns segundos da renda passiva (×combo), para não competir com a base e a rua.
  const hired = Object.values(state.team).some((n) => (n || 0) > 0);
  const rawCash = eco.clickCash * comboMult * fatigueMult * critMult;
  const cap = hired && eco.totalCashPerSec > 0 ? eco.totalCashPerSec * 3 * comboMult * critMult : Infinity;
  const cashGained = Math.max(1, Math.round(Math.min(rawCash, cap)));
  const xpGained = Math.max(
    1,
    Math.round(eco.clickXp * PACING.clickXpMult * comboMult * fatigueMult * (critical ? 2 : 1))
  );

  state.cash += cashGained;
  state.totalEarned += cashGained;

  const xpRes = addXp(state, xpGained);
  computeEconomy(state);
  const mmrGained = Math.max(0, state.mmrScore - prevMmr);

  return {
    cashGained,
    xpGained,
    mmrGained,
    leveledUp: xpRes.leveledUp,
    unlockedWorld: xpRes.unlockedWorld,
    exhausted,
    critical,
    tier,
    tierUp: tier.id !== prevTier && !exhausted && tier.id !== 'warmup',
    warning: exhausted
      ? 'Burnout! Produção reduzida. Pare um pouco: dar uma volta ou dirigir alivia o estresse; café e energético (Casa, no celular) devolvem energia.'
      : undefined,
  };
}

export function restAtHome(state: GameState): {
  energyRestored: number;
  stressReduced: number;
  homeName: string;
} {
  computeEconomy(state);
  const home = HOMES[state.homeTier] || HOMES[0];
  const prevEnergy = state.energy;
  const prevStress = state.stress;

  state.energy = state.maxEnergy;
  state.stress = Math.max(0, Math.round(state.stress * 0.5));
  computeEconomy(state);

  return {
    energyRestored: Math.round(state.energy - prevEnergy),
    stressReduced: Math.round(prevStress - state.stress),
    homeName: home.name,
  };
}

export function upgradeHome(state: GameState): boolean {
  const current = HOMES[state.homeTier] || HOMES[0];
  const next = HOMES[state.homeTier + 1];
  if (!next) return false;
  if (state.level < next.unlockLevel || state.cash < next.cost) return false;

  state.cash -= next.cost;
  state.homeTier = next.tier;
  state.clout += Math.max(0, next.cloutBonus - current.cloutBonus);
  state.maxEnergy = 100 + next.maxEnergyBonus;
  state.energy = state.maxEnergy;
  state.stress = Math.max(0, state.stress - 20);
  state.rentDueAlert = false;
  state.rentStrikes = 0;

  addXp(state, purchaseXp(240 * next.tier));
  computeEconomy(state);
  return true;
}

export function buyOrEquipCar(
  state: GameState,
  carId: string
): {
  ok: boolean;
  action?: 'bought' | 'equipped';
  reason?: string;
  carName?: string;
} {
  const car = CARS.find((c) => c.id === carId);
  if (!car) return { ok: false, reason: 'Veículo não encontrado.' };

  if (state.ownedCars.includes(carId)) {
    state.equippedCar = carId;
    return { ok: true, action: 'equipped', carName: car.name };
  }

  if (state.level < car.unlockLevel) {
    return { ok: false, reason: `Requer Nível ${car.unlockLevel}` };
  }
  if (state.cash < car.cost) {
    return { ok: false, reason: 'Caixa insuficiente.' };
  }

  state.cash -= car.cost;
  state.ownedCars.push(carId);
  state.equippedCar = carId;
  state.clout += car.cloutBonus;
  addXp(state, purchaseXp(150 * car.tier));
  computeEconomy(state);

  return { ok: true, action: 'bought', carName: car.name };
}

export function openVertical(
  state: GameState,
  verticalId: string
): {
  ok: boolean;
  reason?: string;
  level?: number;
  verticalName?: string;
} {
  const v = VERTICALS.find((item) => item.id === verticalId);
  if (!v) return { ok: false, reason: 'Vertical inválida.' };

  if (v.requires && !(state.verticals[v.requires] > 0)) {
    const reqDef = VERTICALS.find((item) => item.id === v.requires);
    return {
      ok: false,
      reason: `Requer "${reqDef ? reqDef.name : v.requires}" primeiro.`,
    };
  }

  if (state.level < v.unlockLevel) {
    return { ok: false, reason: `Requer Nível ${v.unlockLevel}` };
  }
  const eraLock = verticalEraLock(state, verticalId);
  if (eraLock) return { ok: false, reason: eraLock };

  const cost = getVerticalCost(state, verticalId);
  if (state.cash < cost) {
    return { ok: false, reason: 'Caixa insuficiente.' };
  }

  state.cash -= cost;
  const nextLvl = (state.verticals[verticalId] || 0) + 1;
  state.verticals[verticalId] = nextLvl;
  state.clout += v.category === 'singularity' ? 120 : v.category === 'foundation' ? 60 : 20;

  addXp(state, purchaseXp(350 + v.unlockLevel * 35));
  computeEconomy(state);

  return { ok: true, level: nextLvl, verticalName: v.name };
}

export type ClubAction =
  | 'dance'
  | 'vip_table'
  | 'prisoner_cooperate'
  | 'prisoner_betray';

export interface ClubOutcome extends NoticeMeta {
  ok: boolean;
  /** Oponente da Mesa Secreta (Dilema do Prisioneiro). */
  opponentHandle?: string;
  title: string;
  detail: string;
  cashDelta: number;
  cloutDelta: number;
  guanxiDelta: number;
  stressDelta: number;
  energyDelta: number;
  xpDelta: number;
  rivalChoice?: 'cooperate' | 'betray';
}

export function resolveClubActivity(state: GameState, action: ClubAction): ClubOutcome {
  if (action === 'dance') {
    const fee = state.cash >= 120 ? 120 : 0;
    state.cash -= fee;
    const prevStress = state.stress;
    const prevEnergy = state.energy;
    state.stress = Math.max(0, state.stress - 45);
    state.energy = Math.min(state.maxEnergy, state.energy + 25);
    state.clout += 2;
    computeEconomy(state);

    return {
      ok: true,
      title: 'Pista da Club Zero',
      icon: 'club',
      tone: 'info',
      detail:
        fee > 0
          ? 'Som alto, networking leve e cabeça limpa para voltar a codar.'
          : 'Entrou na lista amiga da kitnet! Estresse zerando e energia voltando.',
      cashDelta: -fee,
      cloutDelta: 2,
      guanxiDelta: 0,
      stressDelta: -Math.round(prevStress - state.stress),
      energyDelta: Math.round(state.energy - prevEnergy),
      xpDelta: 0,
    };
  }

  if (action === 'vip_table') {
    const cost = 1500;
    if (state.cash < cost) {
      return {
        ok: false,
        title: 'Camarote VIP bloqueado',
        detail: 'Você precisa de pelo menos $1.5K em caixa para fechar mesa VIP na Club Zero.',
        cashDelta: 0,
        cloutDelta: 0,
        guanxiDelta: 0,
        stressDelta: 0,
        energyDelta: 0,
        xpDelta: 0,
      };
    }

    state.cash -= cost;
    const prevStress = state.stress;
    const prevEnergy = state.energy;
    state.stress = Math.max(0, state.stress - 70);
    state.energy = Math.min(state.maxEnergy, state.energy + 20);
    state.clout += 25;
    state.guanxi = Math.min(100, state.guanxi + 3);
    addXp(state, 150);

    const gotVcTip = Math.random() < 0.4;
    if (gotVcTip) {
      state.distribution = Number((state.distribution + 0.08).toFixed(2));
    }
    computeEconomy(state);

    return {
      ok: true,
      title: gotVcTip ? 'Camarote VIP + Hot VC Tip!' : 'Camarote VIP na Club Zero',
      icon: 'glass',
      tone: gotVcTip ? 'success' : 'info',
      detail: gotVcTip
        ? 'Um sócio de VC adorou sua postura na mesa e apresentou 3 clientes enterprise (+0.08x Dist)!'
        : 'Espumante, founders de elite e respeito imediato na noite de Founders City.',
      cashDelta: -cost,
      cloutDelta: 25,
      guanxiDelta: 3,
      stressDelta: -Math.round(prevStress - state.stress),
      energyDelta: Math.round(state.energy - prevEnergy),
      xpDelta: 150,
    };
  }

  // Teoria dos Jogos: Dilema do Prisioneiro na Sala Privada da Club Zero
  // Jogo repetido (Trust Ledger): o oponente é um frequentador da mesa, com estratégia e memória.
  const opponent = getNextOpponent(state);
  const rivalMove = decideRivalMove(state, opponent);
  const rivalCooperates = rivalMove === 'C';
  const rivalChoice: 'cooperate' | 'betray' = rivalCooperates ? 'cooperate' : 'betray';
  const playerCooperates = action === 'prisoner_cooperate';
  recordRound(state, opponent, playerCooperates ? 'C' : 'D', rivalMove);

  const stake = Math.max(600, Math.round(state.mrr * 0.45 + state.level * 180));

  let title = '';
  let noticeIcon = 'dice';
  let noticeTone: NoticeTone = 'info';
  let detail = '';
  let cashDelta = 0;
  let cloutDelta = 0;
  let guanxiDelta = 0;
  let stressDelta = 0;
  let xpDelta = 0;

  if (playerCooperates && rivalCooperates) {
    // (C, C) — Cooperação Mútua
    cashDelta = Math.round(stake * 1.45);
    cloutDelta = 15;
    guanxiDelta = 10;
    stressDelta = -15;
    xpDelta = 140;
    title = 'Pacto Win-Win (C, C)';
    noticeIcon = 'handshake';
    noticeTone = 'success';
    detail =
      'Ambos cooperaram e dividiram uma carteira enterprise gigante. Confiança e Network em alta!';
  } else if (!playerCooperates && rivalCooperates) {
    // (D, C) — Traição bem-sucedida (Temptation Payoff)
    cashDelta = Math.round(stake * 2.5);
    cloutDelta = -4;
    guanxiDelta = -25;
    stressDelta = 10;
    xpDelta = 90;
    title = 'Golpe de Mercado (D, C)';
    noticeIcon = 'dagger';
    noticeTone = 'info';
    detail =
      'Você roubou todos os clientes do rival enquanto ele confiava em você. Lucro imediato absurdo, mas sua reputação (Network) despencou!';
  } else if (playerCooperates && !rivalCooperates) {
    // (C, D) — Sucker's Payoff com ganho de integridade
    cashDelta = -Math.min(Math.floor(state.cash), Math.round(stake * 0.5));
    cloutDelta = 5;
    guanxiDelta = 8;
    stressDelta = 12;
    xpDelta = 80;
    title = 'Traído, mas Honrado (C, D)';
    noticeIcon = 'shield';
    noticeTone = 'success';
    detail =
      'O rival furou o acordo e levou o lote curto, mas o mercado viu sua palavra firme (+8 Network).';
  } else {
    // (D, D) — Guerra de Preços (Nash Defection)
    cashDelta = -Math.min(Math.floor(state.cash), Math.round(stake * 0.85));
    cloutDelta = -6;
    guanxiDelta = -10;
    stressDelta = 22;
    xpDelta = 40;
    title = 'Guerra de Preços (D, D)';
    noticeIcon = 'fire';
    noticeTone = 'info';
    detail =
      'Ambos tentaram passar a perna ao mesmo tempo! Guerra de descontos queimou caixa e disparou o estresse.';
  }

  state.cash = Math.max(0, state.cash + cashDelta);
  if (cashDelta > 0) {
    state.totalEarned += cashDelta;
  }
  state.clout = Math.max(0, state.clout + cloutDelta);
  state.guanxi = Math.max(0, Math.min(100, state.guanxi + guanxiDelta));
  state.stress = Math.max(0, Math.min(100, state.stress + stressDelta));
  if (xpDelta > 0) addXp(state, xpDelta);
  computeEconomy(state);

  detail = `Mesa com ${opponent.rival.handle}. ${detail}`;

  return {
    ok: true,
    title,
    icon: noticeIcon,
    tone: noticeTone,
    detail,
    cashDelta,
    cloutDelta,
    guanxiDelta,
    stressDelta,
    energyDelta: 0,
    xpDelta,
    rivalChoice,
    opponentHandle: opponent.rival.handle,
  };
}

export function acceptVCOffer(
  state: GameState,
  roundId: string,
  offerIndex: number
): {
  ok: boolean;
  reason?: string;
  vcName?: string;
  cash?: number;
  equityCost?: number;
  distBonus?: number;
} {
  const round = VC_AUCTIONS.find((r) => r.id === roundId);
  if (!round) return { ok: false, reason: 'Rodada VC não encontrada.' };
  if (state.completedAuctions.includes(roundId)) {
    return { ok: false, reason: 'Rodada já captada.' };
  }
  if (state.valuation < round.minValuation) {
    return {
      ok: false,
      reason: `Requer valuation mínimo de ${formatMoney(round.minValuation)}.`,
    };
  }

  const offer = round.offers[offerIndex];
  if (!offer) return { ok: false, reason: 'Oferta inválida.' };
  // Trust Ledger: com "Margem Predatória" ativa, os VCs cobram mais equity pelo mesmo cheque.
  const equityCost = effectiveEquityCost(state, offer.equityCost);
  if (state.equity - equityCost < 10) {
    return { ok: false, reason: 'Diluição excessiva — mantenha ao menos 10% de equity.' };
  }

  state.cash += offer.cash;
  state.totalEarned += offer.cash;
  state.equity = Math.max(10, Number((state.equity - equityCost).toFixed(1)));
  state.distribution = Number((state.distribution + offer.distBonus).toFixed(2));
  state.clout += 20;
  state.completedAuctions.push(roundId);
  state.activeContracts.push(`${round.name} — ${offer.vcName} (+${offer.distBonus}x Dist)`);

  addXp(state, purchaseXp(500 + offerIndex * 50));
  computeEconomy(state);

  return {
    ok: true,
    vcName: offer.vcName,
    cash: offer.cash,
    equityCost,
    distBonus: offer.distBonus,
  };
}

export function boostSingularity(state: GameState): {
  ok: boolean;
  reason?: string;
  singularityCompleted: boolean;
  progress: number;
  computeSpent?: number;
  cashSpent?: number;
} {
  if (state.singularityAchieved) {
    return {
      ok: false,
      reason: 'Singularidade já alcançada!',
      singularityCompleted: true,
      progress: 100,
    };
  }
  if (!(state.verticals['singularity_core'] > 0)) {
    return {
      ok: false,
      reason: 'Construa o PROJETO SINGULARIDADE (AGI) primeiro.',
      singularityCompleted: false,
      progress: state.singularityProgress,
    };
  }

  const { computeCost, cashCost } = getSingularityBoostCost(state);
  if (state.computePetaflops < computeCost) {
    return {
      ok: false,
      reason: `Precisa de ${computeCost} PetaFLOPS acumulados.`,
      singularityCompleted: false,
      progress: state.singularityProgress,
    };
  }
  if (state.cash < cashCost) {
    return {
      ok: false,
      reason: `Precisa de ${formatMoney(cashCost)} em caixa.`,
      singularityCompleted: false,
      progress: state.singularityProgress,
    };
  }

  state.computePetaflops -= computeCost;
  state.cash -= cashCost;
  state.singularityProgress = Math.min(100, state.singularityProgress + 20);

  let singularityCompleted = false;
  if (state.singularityProgress >= 100) {
    state.singularityProgress = 100;
    state.singularityAchieved = true;
    singularityCompleted = true;
  }

  computeEconomy(state);

  return {
    ok: true,
    singularityCompleted,
    progress: state.singularityProgress,
    computeSpent: computeCost,
    cashSpent: cashCost,
  };
}

export interface ExitResult {
  ok: boolean;
  reason?: string;
  lp?: number;
  convergence?: number;
  newEra?: import('./systems/Convergence').EraDef | null;
}

/** Exit (venda/IPO) da startup atual: substitui o antigo Prestige. Ver systems/Convergence.ts. */
export function exitStartup(state: GameState): ExitResult {
  const chk = canExit(state);
  if (!chk.ok) return { ok: false, reason: chk.reason };
  const lp = legacyPointsForExit(state);
  const conv = applyExitConvergence(state);
  triggerPrestigeCycle(state, true);
  return { ok: true, lp, convergence: conv.gained, newEra: conv.newEra };
}

export function triggerPrestigeCycle(state: GameState, viaExit = false): GameState {
  if (!viaExit) {
    // Chamadas antigas (botão da vitória): passam pelo Exit para contar a Convergência.
    exitStartup(state);
    return state;
  }

  const nextPrestige = state.prestigeCount + 1;
  const preservedConvergence = state.convergence;
  // Serial Founder: LP do exit + legado e reputação (Trust Ledger) atravessam o ciclo.
  const earnedLp = legacyPointsForExit(state);
  const preservedLegacy = state.legacy;
  const preservedTrust = state.trust;
  const preservedFeats = state.feats;
  const preservedChallenges = state.challenges;
  preservedLegacy.points += earnedLp;
  preservedLegacy.earnedTotal += earnedLp;
  const preservedFounder = state.founderName;
  const preservedStartup = state.startupName;
  const preservedStarter = state.starterId;
  const preservedSound = state.soundEnabled;

  const fresh = createInitialState();
  Object.assign(state, fresh);

  state.started = true;
  state.founderName = preservedFounder;
  state.startupName = preservedStartup;
  state.starterId = preservedStarter;
  state.soundEnabled = preservedSound;
  state.tutorialDismissed = true;
  state.prestigeCount = nextPrestige;
  state.legacy = preservedLegacy;
  state.trust = preservedTrust;
  state.feats = preservedFeats ?? state.feats;
  state.convergence = preservedConvergence;
  // Cenário de mercado da nova startup: 3 opções para escolher no app Carreira.
  state.scenario = { id: null, choices: rollScenarioChoices() };
  // Desafios continuam (sem pagar de novo o que já completou), medidos a partir de agora.
  if (preservedChallenges) {
    state.challenges = preservedChallenges;
    const start = challengeSnapshot(state, 0);
    if (state.challenges.daily) state.challenges.daily.start = start;
    if (state.challenges.weekly) state.challenges.weekly.start = { ...start };
  }
  state.cash += legacyStartingCash(state);
  state.guanxi = Math.min(85, 45 + nextPrestige * 10);
  state.clout = nextPrestige * 30;
  threatCooldown = 25;

  computeEconomy(state);
  saveState(state);
  return state;
}

export function hireRole(state: GameState, roleId: string): boolean {
  const role = TEAM_ROLES.find((r) => r.id === roleId);
  if (!role || state.level < role.unlockLevel) return false;
  const cost = getRoleCost(state, roleId);
  if (state.cash < cost) return false;
  state.cash -= cost;
  state.team[roleId] = (state.team[roleId] || 0) + 1;
  addXp(state, purchaseXp(25 + role.unlockLevel * 8));
  computeEconomy(state);
  return true;
}

export function upgradeProduct(state: GameState, productId: string): boolean {
  const prod = AI_PRODUCTS.find((p) => p.id === productId);
  if (!prod || state.level < prod.unlockLevel) return false;
  const cost = getProductCost(state, productId);
  if (state.cash < cost) return false;
  state.cash -= cost;
  state.products[productId] = (state.products[productId] || 0) + 1;
  addXp(state, purchaseXp(40 + prod.unlockLevel * 12));
  computeEconomy(state);
  return true;
}

export function upgradeOffice(state: GameState): boolean {
  const next = OFFICE_TIERS[state.officeTier + 1];
  if (!next) return false;
  if (state.level < next.unlockLevel || state.cash < next.cost) return false;
  state.cash -= next.cost;
  state.officeTier = next.tier;
  state.clout += 15 * next.tier;
  addXp(state, purchaseXp(400 * next.tier));
  computeEconomy(state);
  return true;
}

export function investSkillPoint(state: GameState, stat: StatKey): boolean {
  if (state.skillPoints <= 0) return false;
  state.skillPoints -= 1;
  state.stats[stat] += 1;
  computeEconomy(state);
  return true;
}

export function canTravelTo(state: GameState, zoneId: ZoneId): { ok: boolean; reason?: string } {
  if (state.jailSeconds > 0) {
    return {
      ok: false,
      reason: 'Você está detido na Polícia Federal! Pague a fiança ou aguarde a liberação.',
    };
  }
  const zone = ZONES.find((z) => z.id === zoneId);
  if (!zone) return { ok: false, reason: 'Zona inválida.' };
  if (state.level < zone.unlockLevel) {
    return { ok: false, reason: `Requer Nível ${zone.unlockLevel}` };
  }
  const eraLock = zoneEraLock(state, zoneId);
  if (eraLock) return { ok: false, reason: eraLock };
  return { ok: true };
}

export function completeDealReward(
  state: GameState,
  npcId: string,
  perfectBonus: boolean,
  /** Multiplicador da rodada de fechamento (âncora, systems/DealClose.ts). */
  closeMult = 1
): {
  cash: number;
  xp: number;
  dist: number;
  winterBoost: boolean;
  leveledUp: boolean;
} {
  const npc = DEAL_NPCS.find((n) => n.id === npcId);
  if (!npc) return { cash: 0, xp: 0, dist: 0, winterBoost: false, leveledUp: false };

  const starter = getStarter(state.starterId);
  const season = getSeasonFromMonth(state.month);
  const zoneDef = ZONES.find((z) => z.id === npc.zone);
  const winterBoost = Boolean(zoneDef?.seasonBonus && zoneDef.seasonBonus === season);
  const starterZoneBonus =
    ((npc.zone === 'trancoso' || npc.zone === 'florianopolis') && starter.id === 'outbound_fire') ||
    ((npc.zone === 'ibiza' || npc.zone === 'courchevel') && starter.id === 'vertical_water') ||
    ((npc.zone === 'silicon_valley' || npc.zone === 'russia' || npc.zone === 'china') &&
      starter.id === 'infra_electric')
      ? 1.15
      : 1.0;

  const mult =
    (winterBoost ? 1.8 : 1.0) *
    (perfectBonus ? 1.25 : 1.0) *
    starterZoneBonus *
    hatDealEffect(state).rewardMult *
    Math.max(0.5, Math.min(2, closeMult)) *
    getPrestigeMult(state);
  const isRepeat = state.completedDeals.includes(npcId);
  const repeatMult = isRepeat ? 0.35 : 1.0;

  const cash = Math.round(npc.rewardCash * mult * repeatMult);
  const xp = Math.round(npc.rewardXp * mult * repeatMult);
  const dist = Number((npc.rewardDist * (isRepeat ? 0.15 : 1.0)).toFixed(2));

  state.cash += cash;
  state.totalEarned += cash;
  state.distribution = Number((state.distribution + dist).toFixed(2));
  state.clout += isRepeat ? 5 : 22;
  state.guanxi = Math.min(100, state.guanxi + (npc.zone === 'china' ? 14 : 7));

  // Special Moscow rewards: Viktor Orlov (huge compute) & Anya Volkov (Tech + Cyber leverage)
  if (npcId === 'russia_viktor') {
    state.computePetaflops += isRepeat ? 35 : 120;
  } else if (npcId === 'russia_anya') {
    state.computePetaflops += isRepeat ? 20 : 60;
    if (!isRepeat) {
      state.stats.tech += 1;
    }
  }

  if (!isRepeat) {
    state.completedDeals.push(npcId);
    state.activeContracts.push(npc.contractName);
    state.permanentMrrMult = Number((state.permanentMrrMult + npc.rewardMrrMult).toFixed(2));
  }

  const xpRes = addXp(state, xp);
  computeEconomy(state);
  return { cash, xp, dist, winterBoost, leveledUp: xpRes.leveledUp };
}

export function skipToWinter(state: GameState): void {
  state.month = 12;
  state.monthProgress = 0.05;
}

export function fastTrackToLevel30(state: GameState): void {
  state.started = true;
  if (state.level < 30) {
    state.level = 30;
    state.xp = 0;
    state.xpToNext = xpRequiredForLevel(30);
    state.skillPoints += 8;
  }
  state.cash = Math.max(state.cash, 180_000);
  state.totalEarned = Math.max(state.totalEarned, 340_000);
  state.homeTier = Math.max(state.homeTier, 1); // Studio Pinheiros
  state.officeTier = Math.max(state.officeTier, 2);

  if (!state.ownedCars.includes('porsche_911')) {
    state.ownedCars.push('porsche_911');
  }
  state.equippedCar = 'porsche_911';

  state.clout = Math.max(state.clout, 65);
  state.guanxi = Math.max(state.guanxi, 55);
  state.rentDueAlert = false;
  state.rentStrikes = 0;
  state.stress = Math.min(state.stress, 18);

  state.team['sdr_junior'] = Math.max(state.team['sdr_junior'] || 0, 4);
  state.team['closer_pleno'] = Math.max(state.team['closer_pleno'] || 0, 3);
  state.team['dev_claude'] = Math.max(state.team['dev_claude'] || 0, 2);
  state.team['sdr_ai'] = Math.max(state.team['sdr_ai'] || 0, 2);
  state.products['claude_mvp'] = Math.max(state.products['claude_mvp'] || 0, 4);
  state.products['ai_sdr_bot'] = Math.max(state.products['ai_sdr_bot'] || 0, 3);
  state.products['copilot_saas'] = Math.max(state.products['copilot_saas'] || 0, 2);

  state.security['bodyguard'] = Math.max(state.security['bodyguard'] || 0, 1);
  state.govHeat = 0;
  state.jailSeconds = 0;
  state.activeThreat = null;
  threatCooldown = 25;

  state.month = 12; // Inverno para Courchevel!
  computeEconomy(state);
  state.energy = state.maxEnergy;
}

export function fastTrackToSingularityDemo(state: GameState): void {
  state.started = true;
  if (state.level < 42) {
    state.level = 42;
    state.xp = 0;
    state.xpToNext = xpRequiredForLevel(42);
    state.skillPoints += 14;
  }

  state.cash = Math.max(state.cash, 3_500_000);
  state.totalEarned = Math.max(state.totalEarned, 14_000_000);
  state.homeTier = Math.max(state.homeTier, 3); // Penthouse Faria Lima
  state.officeTier = Math.max(state.officeTier, 3); // Unicorn Tower Penthouse

  if (!state.ownedCars.includes('porsche_911')) {
    state.ownedCars.push('porsche_911');
  }
  if (!state.ownedCars.includes('lambo_neon')) {
    state.ownedCars.push('lambo_neon');
  }
  state.equippedCar = 'lambo_neon';

  state.verticals['fintech_ai'] = Math.max(state.verticals['fintech_ai'] || 0, 1);
  state.verticals['shenzhen_hw'] = Math.max(state.verticals['shenzhen_hw'] || 0, 1);
  state.verticals['mega_datacenter'] = Math.max(state.verticals['mega_datacenter'] || 0, 1);
  state.verticals['foundation_ai'] = Math.max(state.verticals['foundation_ai'] || 0, 1);

  state.team['sdr_ai'] = Math.max(state.team['sdr_ai'] || 0, 5);
  state.team['closer_enterprise'] = Math.max(state.team['closer_enterprise'] || 0, 4);
  state.team['dev_claude'] = Math.max(state.team['dev_claude'] || 0, 5);
  state.team['growth_hacker'] = Math.max(state.team['growth_hacker'] || 0, 3);

  state.products['claude_mvp'] = Math.max(state.products['claude_mvp'] || 0, 5);
  state.products['copilot_saas'] = Math.max(state.products['copilot_saas'] || 0, 4);
  state.products['voice_ai'] = Math.max(state.products['voice_ai'] || 0, 3);
  state.products['custom_llm'] = Math.max(state.products['custom_llm'] || 0, 3);
  state.products['global_os'] = Math.max(state.products['global_os'] || 0, 2);

  state.stats.pitch = Math.max(state.stats.pitch, 5);
  state.stats.negociacao = Math.max(state.stats.negociacao, 6);
  state.stats.tech = Math.max(state.stats.tech, 6);
  state.stats.distribuicao = Math.max(state.stats.distribuicao, 5);

  state.computePetaflops = Math.max(state.computePetaflops, 650);
  state.clout = Math.max(state.clout, 290);
  state.guanxi = Math.max(state.guanxi, 75);
  state.distribution = Math.max(state.distribution, 2.8);
  state.rentDueAlert = false;
  state.rentStrikes = 0;
  state.stress = 12;
  state.month = 12;

  state.alignment = 'grey';
  state.security['bodyguard'] = Math.max(state.security['bodyguard'] || 0, 3);
  state.security['ciso_firewall'] = Math.max(state.security['ciso_firewall'] || 0, 2);
  state.govHeat = 15;
  state.jailSeconds = 0;
  state.activeThreat = null;
  threatCooldown = 28;

  computeEconomy(state);
  state.energy = state.maxEnergy;
}

export function formatMoney(n: number): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000_000) return `${sign}$${(abs / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${Math.floor(abs)}`;
}

/** Conclui missões cumpridas e paga as recompensas (chamado pelo loop do main.ts, ~350 ms). */
export function tickQuests(state: GameState): {
  completions: QuestCompletion[];
  challenges: ChallengeCompletion[];
  leveledUp: boolean;
} {
  const gross = computeEconomy(state).totalCashPerSec;
  let leveledUp = false;
  const grant = (xp: number) => {
    if (addXp(state, xp).leveledUp) leveledUp = true;
  };
  const completions = checkQuests(state, gross, grant);
  const ch = tickChallenges(state, gross, new Date(), (r) => {
    const cash = rewardCash(r, gross);
    state.cash += cash;
    state.totalEarned += cash;
    state.clout += r.clout ?? 0;
    if (r.xp) grant(r.xp);
    return cash;
  });
  if (completions.length || ch.completions.length) computeEconomy(state);
  return { completions, challenges: ch.completions, leveledUp };
}
