export type ZoneId =
  | 'city'
  | 'trancoso'
  | 'florianopolis'
  | 'ibiza'
  | 'courchevel'
  | 'silicon_valley'
  | 'russia'
  | 'china';

export type HatAlignment = 'white' | 'grey' | 'black';

/** Tom visual de uma notificação (cor do toast). */
export type NoticeTone = 'info' | 'success' | 'warn' | 'error' | 'winter' | 'singularity';

/**
 * Metadados visuais de uma notificação gerada pela lógica do jogo. Os títulos são texto puro
 * (sem emoji); `icon` é o nome de um ícone de `src/ui/icons.ts`.
 */
export interface NoticeMeta {
  icon?: string;
  tone?: NoticeTone;
}

export interface SecurityDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  baseCost: number;
  costMult: number;
  defensePower: number;
  heatReduction: number;
  maxLevel: number;
  unlockLevel: number;
}

export interface ActiveThreat {
  id: string;
  kind: 'rival_hack' | 'gov_raid';
  attackerName: string;
  severity: number;
  timeLeft: number;
  cashAtRisk: number;
}

export type Season = 'Primavera' | 'Verão' | 'Outono' | 'Inverno';

export type StatKey = 'pitch' | 'negociacao' | 'tech' | 'distribuicao';

export type StarterId = 'outbound_fire' | 'vertical_water' | 'infra_electric';

export type LandmarkId =
  | 'home'
  | 'hq'
  | 'dealership'
  | 'club'
  | 'airport'
  | 'datacenter';

export interface StarterDef {
  id: StarterId;
  name: string;
  element: string;
  badgeColor: string;
  icon: string;
  tagline: string;
  description: string;
  pros: string[];
  cons: string[];
  cashMult: number;
  retentionMult: number;
  computeMult: number;
  moatStart: number;
}

export interface CarDef {
  id: string;
  name: string;
  tier: number;
  cost: number;
  unlockLevel: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  cloutBonus: number;
  bodyColor: number;
  accentColor: number;
  style: 'beater' | 'sedan' | 'sports' | 'cyber' | 'hyper';
  description: string;
}

export interface HomeDef {
  id: string;
  tier: number;
  name: string;
  cost: number;
  monthlyRent: number;
  unlockLevel: number;
  maxEnergyBonus: number;
  cloutBonus: number;
  description: string;
}

export interface VerticalDef {
  id: string;
  name: string;
  icon: string;
  category: 'fintech' | 'hardware' | 'datacenter' | 'foundation' | 'singularity';
  cost: number;
  unlockLevel: number;
  mrrPerSec: number;
  computePerSec: number; // PetaFLOPS/s
  valuationBonus: number;
  description: string;
  requires?: string;
}

export interface TeamRoleDef {
  id: string;
  name: string;
  category: 'sdr' | 'closer' | 'tech' | 'growth';
  icon: string;
  description: string;
  baseCost: number;
  costMult: number;
  leadsPerSec: number;
  closeCapacityPerSec: number;
  dealValue: number;
  xpPerSec: number;
  distBonus: number;
  unlockLevel: number;
  shirtColor: number;
}

export interface AIProductDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  baseCost: number;
  costMult: number;
  mrrBonus: number;
  clickBonus: number;
  valuationMult: number;
  unlockLevel: number;
}

export interface OfficeTierDef {
  tier: number;
  name: string;
  subtitle: string;
  cost: number;
  unlockLevel: number;
  maxVisibleStaff: number;
  mrrMult: number;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  country: string;
  tagline: string;
  unlockLevel: number;
  difficulty: 'Base' | 'Médio' | 'Difícil' | 'Extremo';
  seasonBonus?: Season;
  accentColor: string;
  description: string;
}

export interface PuzzleOption {
  text: string;
  tactic: string;
  statCheck?: { stat: StatKey; min: number };
  trustDelta: number;
  patienceDelta: number;
  feedback: string;
  isBest?: boolean;
}

export interface PuzzleRound {
  npcLine: string;
  clue: string;
  options: PuzzleOption[];
}

export interface DealNPCDef {
  id: string;
  zone: ZoneId;
  name: string;
  title: string;
  company: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  winterOnly?: boolean;
  position: [number, number];
  coatColor: number;
  accentColor: number;
  greeting: string;
  rewardCash: number;
  rewardXp: number;
  rewardDist: number;
  rewardMrrMult: number;
  contractName: string;
  rounds: PuzzleRound[];
}

export interface VCAuctionRound {
  id: string;
  name: string;
  minValuation: number;
  offers: {
    vcName: string;
    cash: number;
    equityCost: number; // %
    distBonus: number;
    perk: string;
    risk: string;
  }[];
}

export interface RivalFounder {
  id: string;
  handle: string;
  startup: string;
  level: number;
  valuation: number;
  zone: ZoneId;
  color: number;
  chatLines: string[];
}

export interface WorldLandmark {
  id: LandmarkId;
  label: string;
  icon: string;
  color: string;
  x: number;
  z: number;
  radius: number;
}

export interface GameState {
  started: boolean;
  founderName: string;
  startupName: string;
  starterId: StarterId;

  cash: number;
  totalEarned: number;
  mrr: number;
  mmrScore: number; // Startup competitive MMR rating (starts 800 -> 5000+)
  leads: number;
  valuation: number;
  equity: number; // 100% down to ~20%
  distribution: number;
  clout: number; // Status / Reputation (cars, home, club)
  guanxi: number; // Network (nome na tela): contatos, confiança e favores (0..100). Campo mantém o nome antigo por causa dos saves.
  energy: number; // 0..100
  maxEnergy: number;
  stress: number; // 0..100 (recover at Club Zero or Home)

  level: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  stats: Record<StatKey, number>;

  currentZone: ZoneId;
  officeTier: number;
  homeTier: number;
  ownedCars: string[];
  equippedCar: string | null;

  month: number;
  year: number;
  monthProgress: number;
  rentDueAlert: boolean;
  /** Trust Ledger: reputação de cumprir pactos + memória dos rivais (systems/TrustLedger.ts). */
  trust: import('./systems/TrustLedger').TrustLedgerState;
  /** Serial Founder: Legacy Points e perks permanentes (systems/Legacy.ts). Sobrevive ao Prestige. */
  legacy: import('./systems/Legacy').LegacyState;
  /** Crescimento MoM do MRR para o múltiplo de valuation (systems/Valuation.ts). */
  growth: import('./systems/Valuation').GrowthState;
  /** Laboratório de Foundation Models (gerações treinadas e treino atual). */
  model: import('./systems/FoundationModel').ModelLabState;
  /** Missões principal/secundárias (systems/Quests.ts). */
  quests: import('./systems/Quests').QuestState;
  /** Conquistas, títulos e cosméticos — sobrevive ao Prestige (systems/Achievements.ts). */
  feats: import('./systems/Achievements').FeatState;
  /** Dilemas do celular (systems/Dilemmas.ts). */
  dilemmas: import('./systems/Dilemmas').DilemmaState;
  /** Rival fixo (systems/Nemesis.ts). */
  nemesis: import('./systems/Nemesis').NemesisState;
  /** Desafios diários/semanais (systems/Challenges.ts). */
  challenges: import('./systems/Challenges').ChallengeState;
  /** Carreira: Exits e Convergência AGI, nunca zera (systems/Convergence.ts). */
  convergence: import('./systems/Convergence').ConvergenceState;
  /** Loop Base ↔ Rua: supervisão, mural, carga, salas, ganho offline (systems/Street.ts). */
  street: import('./systems/Street').StreetState;
  /** Cenário de mercado da startup atual (systems/Scenario.ts). */
  scenario: import('./systems/Scenario').ScenarioState;
  /** Meses de aluguel atrasados seguidos (3 = despejo). Saves antigos: 0. */
  rentStrikes: number;

  team: Record<string, number>;
  products: Record<string, number>;
  verticals: Record<string, number>; // fintech, hardware, datacenter, foundation, singularity
  completedDeals: string[];
  completedAuctions: string[];
  activeContracts: string[];
  permanentMrrMult: number;

  // Security, Alignment & Invasion System
  alignment: HatAlignment;
  security: Record<string, number>;
  govHeat: number; // 0..100 (GTA Wanted Stars)
  jailSeconds: number; // > 0 when arrested!
  activeThreat: ActiveThreat | null;
  successfulRaids: number;
  raidsBlocked: number;

  // End-game Singularity
  computePetaflops: number;
  singularityProgress: number; // 0..100
  singularityAchieved: boolean;
  prestigeCount: number;

  claudeCommits: number;
  comboCount: number;
  /** Commits seguidos sem crítico (pity timer do micro-loop). */
  critPity: number;
  soundEnabled: boolean;
  tutorialDismissed: boolean;
}
