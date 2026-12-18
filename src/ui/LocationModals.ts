import { renderCareerApp } from './CareerApp';
import { convergenceForExit, verticalEraLock } from '../game/systems/Convergence';
import { renderInboxApp } from './InboxApp';
import { renderStreetApp } from './StreetApp';
import { SCENARIOS, chooseScenario } from '../game/systems/Scenario';
import { CARGO_INFO, RARITY_INFO, acceptMission, attemptMission, buildRoom, cancelMission, ROOMS, sendField } from '../game/systems/Street';
import type { Approach, RoomId } from '../game/systems/Street';
import { resolveDilemma } from '../game/systems/Dilemmas';
import { renderFeatsApp } from './FeatsApp';
import { equipCosmetic, equipTitle } from '../game/systems/Achievements';
import { renderQuestsApp } from './QuestsApp';
import { RECOVERY_ITEMS, buyRecovery, recoveryCost, type RecoveryId } from '../game/systems/Recovery';
import { patchInPlace } from './domPatch';
import { icon, IconName, iconizeHtml } from './icons';
import type { ToastOpts } from './Toasts';
import { managementOverheadFraction, pipelineStatus } from '../game/systems/Payroll';
import { valuationMultiple } from '../game/systems/Valuation';
import { legacyPointsForExit } from '../game/systems/Legacy';
import { getMacroMultipliers } from '../game/systems/WorldSync';
import {
  canTrainModels,
  currentBench,
  lossCurve,
  MODEL_GENS,
  modelMrrMult,
  modelName,
  modelTrainingCost,
  nextModelGen,
  startModelTraining,
  TRAINING_SHARE,
  trainingFraction,
} from '../game/systems/FoundationModel';
import {
  effectiveEquityCost,
  getNextOpponent,
  isPredatory,
  STRATEGY_HINT,
  trustLabel,
} from '../game/systems/TrustLedger';
import {
  AI_PRODUCTS,
  CARS,
  getSeasonFromMonth,
  HOMES,
  MONTH_NAMES,
  OFFICE_TIERS,
  STARTERS,
  TEAM_ROLES,
  VC_AUCTIONS,
  VERTICALS,
  ZONES,
} from '../game/data';
import {
  acceptVCOffer,
  boostSingularity,
  buyOrEquipCar,
  ClubAction,
  ClubOutcome,
  computeEconomy,
  formatMoney,
  getProductCost,
  getRoleCost,
  getSingularityBoostCost,
  getVerticalCost,
  hireRole,
  openVertical,
  resolveClubActivity,
  restAtHome,
  exitStartup,
  type ExitResult,
  upgradeHome,
  upgradeOffice,
  upgradeProduct,
} from '../game/state';
import { CarDef, GameState, LandmarkId } from '../game/types';
import {
  hidePhoneNotification,
  PhoneApp,
  renderDossier,
  renderPhoneFrame,
  showPhoneNotification,
} from './PhoneShell';

/** Teclas de movimento/ação do mundo 3D que o celular "engole" enquanto está aberto. */
const PHONE_SWALLOWED_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'z', 'e', 'f', 'shift', ' ', 'c', 'm', 'r']);
const PHONE_ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export interface LocationCallbacks {
  onStateMutated: () => void;
  onOpenTravel: () => void;
  onOpenRank: () => void;
  /** Atalho do app "Cyber" do celular. Opcional: sem ele o app não faz nada. */
  onOpenCyber?: () => void;
  onCarEquipped: () => void;
  onSingularityVictory: () => void;
  onPrestige: (res?: ExitResult) => void;
  onToast: (title: string, msg: string, opts?: ToastOpts) => void;
  onClose: () => void;
  /** XP ganho dentro do celular (missões de rua): o main aplica e trata o level up. */
  onXp?: (amount: number) => void;
  /** O jogador está na base (HQ ou casa na Founders City). */
  isAtBase?: () => boolean;
}

type ModalMode = LandmarkId | 'phone' | 'victory';
type HQSubTab = 'team' | 'products' | 'office' | 'vc';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hexNumberToCss(hex: number): string {
  return `#${Math.max(0, hex).toString(16).padStart(6, '0')}`;
}

function getCarStyleLabel(style: CarDef['style']): string {
  switch (style) {
    case 'beater':
      return 'Raiz / Street';
    case 'sedan':
      return 'Esportivo Turbo';
    case 'sports':
      return 'Grand Tourer';
    case 'cyber':
      return 'Elétrico Neural';
    case 'hyper':
      return 'Hipercarro V12';
  }
}

function ensureLocationModalStyles(): void {
  if (document.getElementById('founders-location-modals-styles')) return;
  const style = document.createElement('style');
  style.id = 'founders-location-modals-styles';
  style.textContent = `
    #location-modal.lm-overlay {
      position: fixed;
      inset: 0;
      z-index: 1250;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: rgba(4, 8, 19, 0.8);
      backdrop-filter: blur(11px);
      -webkit-backdrop-filter: blur(11px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
      animation: lmFadeIn 0.2s ease-out;
    }
    @keyframes lmFadeIn {
      from { opacity: 0; transform: scale(0.985); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes lmNeonPulse {
      0%, 100% {
        box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72), 0 0 28px rgba(236, 72, 153, 0.28), 0 0 0 1px rgba(236, 72, 153, 0.5) inset;
      }
      50% {
        box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72), 0 0 46px rgba(34, 211, 238, 0.34), 0 0 0 1px rgba(34, 211, 238, 0.55) inset;
      }
    }
    @keyframes lmCosmicGlow {
      0%, 100% {
        box-shadow: 0 28px 86px rgba(0, 0, 0, 0.78), 0 0 38px rgba(168, 85, 247, 0.32), 0 0 0 1px rgba(168, 85, 247, 0.52) inset;
      }
      50% {
        box-shadow: 0 28px 86px rgba(0, 0, 0, 0.78), 0 0 58px rgba(var(--hx-accent-rgb), 0.36), 0 0 0 1px rgba(250, 204, 21, 0.55) inset;
      }
    }
    @keyframes lmShimmer {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    #location-modal .lm-card {
      width: 100%;
      max-width: 960px;
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      background: linear-gradient(160deg, rgba(14, 22, 40, 0.98) 0%, rgba(7, 12, 24, 0.99) 100%);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      border-radius: 20px;
      box-shadow: 0 28px 84px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(var(--hx-accent-rgb), 0.12) inset;
      overflow: hidden;
    }
    #location-modal .lm-card.theme-club {
      background:
        radial-gradient(circle at 12% 10%, rgba(236, 72, 153, 0.16) 0%, transparent 42%),
        radial-gradient(circle at 88% 12%, rgba(34, 211, 238, 0.14) 0%, transparent 42%),
        linear-gradient(160deg, rgba(17, 12, 34, 0.98) 0%, rgba(8, 7, 20, 0.99) 100%);
      border-color: rgba(236, 72, 153, 0.55);
      animation: lmNeonPulse 3.4s ease-in-out infinite;
    }
    #location-modal .lm-card.theme-singularity,
    #location-modal .lm-card.theme-victory {
      background:
        radial-gradient(circle at 20% 10%, rgba(168, 85, 247, 0.2) 0%, transparent 45%),
        radial-gradient(circle at 82% 20%, rgba(var(--hx-accent-rgb), 0.16) 0%, transparent 45%),
        linear-gradient(165deg, rgba(13, 14, 34, 0.98) 0%, rgba(5, 8, 20, 0.99) 100%);
      border-color: rgba(168, 85, 247, 0.55);
      animation: lmCosmicGlow 4s ease-in-out infinite;
    }
    #location-modal .lm-card.theme-victory {
      max-width: 780px;
    }
    #location-modal .lm-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 16px 22px;
      background: rgba(var(--hx-bg-rgb), 0.88);
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.18);
      flex-wrap: wrap;
    }
    #location-modal .lm-title-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    #location-modal .lm-title-icon {
      width: 42px;
      height: 42px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.45rem;
      background: rgba(var(--hx-raised-rgb), 0.88);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
    }
    #location-modal .lm-title {
      margin: 0;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 1.24rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--hx-text);
    }
    #location-modal .lm-subtitle {
      font-size: 0.8rem;
      color: var(--hx-text-dim);
      margin-top: 2px;
    }
    #location-modal .lm-header-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    #location-modal .lm-cash-pill {
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(52, 211, 153, 0.42);
      color: #6ee7b7;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.84rem;
      font-weight: 800;
    }
    #location-modal .lm-close-btn {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
      background: rgba(var(--hx-raised-rgb), 0.88);
      color: var(--hx-text-soft);
      font-size: 1rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
    }
    #location-modal .lm-close-btn:hover {
      background: rgba(244, 63, 94, 0.22);
      border-color: rgba(244, 63, 94, 0.5);
      color: #fda4af;
    }
    #location-modal .lm-tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      padding: 12px 22px;
      background: rgba(11, 17, 32, 0.9);
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.15);
    }
    #location-modal .lm-tab-btn {
      padding: 8px 14px;
      border-radius: 10px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      background: rgba(var(--hx-raised-rgb), 0.65);
      color: var(--hx-text-soft);
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    #location-modal .lm-tab-btn:hover {
      background: rgba(var(--hx-hover-rgb), 0.85);
      color: var(--hx-text);
    }
    #location-modal .lm-tab-btn.active {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.34), rgba(var(--hx-accent-rgb), 0.32));
      border-color: rgba(var(--hx-accent-rgb), 0.7);
      color: var(--hx-text);
    }
    #location-modal .lm-body {
      padding: 20px 22px 24px;
      overflow-y: auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    #location-modal .lm-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(var(--hx-raised-rgb), 0.6);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
    }
    #location-modal .lm-banner.warn {
      background: rgba(245, 158, 11, 0.14);
      border-color: rgba(251, 191, 36, 0.45);
      color: #fef3c7;
    }
    #location-modal .lm-banner.neon {
      background: linear-gradient(135deg, rgba(236, 72, 153, 0.16), rgba(34, 211, 238, 0.14));
      border-color: rgba(236, 72, 153, 0.48);
    }
    #location-modal .lm-banner.cosmic {
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(var(--hx-accent-rgb), 0.16));
      border-color: rgba(168, 85, 247, 0.5);
    }
    #location-modal .lm-meters-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 12px;
    }
    #location-modal .lm-meter-card {
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(var(--hx-bg-rgb), 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.18);
    }
    #location-modal .lm-meter-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--hx-text-soft);
      margin-bottom: 7px;
    }
    #location-modal .lm-meter-val {
      font-family: 'JetBrains Mono', monospace;
      color: var(--hx-text);
      font-weight: 800;
    }
    #location-modal .lm-bar-track {
      width: 100%;
      height: 10px;
      border-radius: 999px;
      background: rgba(var(--hx-raised-rgb), 0.95);
      overflow: hidden;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
    }
    #location-modal .lm-bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.25s ease;
    }
    #location-modal .lm-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
    }
    #location-modal .lm-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 13px;
    }
    #location-modal .lm-item-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 11px;
      padding: 15px 16px;
      border-radius: 14px;
      background: rgba(24, 34, 56, 0.68);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      transition: border-color 0.16s, transform 0.16s;
    }
    #location-modal .lm-item-card:hover {
      border-color: rgba(var(--hx-neutral-rgb), 0.38);
    }
    #location-modal .lm-item-card.active-owned {
      border-color: rgba(52, 211, 153, 0.65);
      background: linear-gradient(155deg, rgba(16, 185, 129, 0.14), rgba(24, 34, 56, 0.8));
    }
    #location-modal .lm-item-card.equipped {
      border-color: rgba(var(--hx-accent-rgb), 0.78);
      background: linear-gradient(155deg, rgba(var(--hx-accent-rgb), 0.18), rgba(24, 34, 56, 0.85));
      box-shadow: 0 0 22px rgba(var(--hx-accent-rgb), 0.16);
    }
    #location-modal .lm-item-card.locked {
      opacity: 0.7;
    }
    #location-modal .lm-item-card.singularity-card {
      border-color: rgba(168, 85, 247, 0.65);
      background: linear-gradient(155deg, rgba(139, 92, 246, 0.2), rgba(var(--hx-accent-rgb), 0.12), rgba(var(--hx-bg-rgb), 0.9));
    }
    #location-modal .lm-item-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    #location-modal .lm-item-title {
      margin: 0;
      font-size: 0.98rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #location-modal .lm-item-sub {
      font-size: 0.76rem;
      color: var(--hx-text-dim);
      margin-top: 2px;
    }
    #location-modal .lm-item-desc {
      margin: 0;
      font-size: 0.8rem;
      line-height: 1.44;
      color: var(--hx-text-soft);
    }
    #location-modal .lm-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    #location-modal .lm-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 800;
      background: rgba(var(--hx-bg-rgb), 0.8);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
      color: var(--hx-text);
      white-space: nowrap;
    }
    #location-modal .lm-pill.pos {
      color: #6ee7b7;
      border-color: rgba(52, 211, 153, 0.42);
      background: rgba(16, 185, 129, 0.14);
    }
    #location-modal .lm-pill.amber {
      color: #fde68a;
      border-color: rgba(251, 191, 36, 0.45);
      background: rgba(245, 158, 11, 0.14);
    }
    #location-modal .lm-pill.cyan {
      color: var(--hx-accent);
      border-color: rgba(var(--hx-accent-rgb), 0.45);
      background: rgba(var(--hx-accent-rgb), 0.14);
    }
    #location-modal .lm-pill.violet {
      color: #d8b4fe;
      border-color: rgba(168, 85, 247, 0.48);
      background: rgba(139, 92, 246, 0.18);
    }
    #location-modal .lm-pill.rose {
      color: #fda4af;
      border-color: rgba(244, 63, 94, 0.45);
      background: rgba(244, 63, 94, 0.14);
    }
    #location-modal .lm-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 10px 15px;
      border-radius: 10px;
      border: none;
      font-size: 0.84rem;
      font-weight: 800;
      cursor: pointer;
      transition: transform 0.14s, filter 0.14s, box-shadow 0.14s;
    }
    #location-modal .lm-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      filter: brightness(1.08);
    }
    #location-modal .lm-btn:disabled {
      opacity: 0.44;
      cursor: not-allowed;
    }
    #location-modal .lm-btn.primary {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      color: var(--hx-text);
    }
    #location-modal .lm-btn.success {
      background: linear-gradient(135deg, #10b981, #059669);
      color: var(--hx-text);
    }
    #location-modal .lm-btn.amber {
      background: linear-gradient(135deg, #f59e0b, #ea580c);
      color: var(--hx-text);
    }
    #location-modal .lm-btn.neon {
      background: linear-gradient(135deg, #ec4899, #8b5cf6);
      color: var(--hx-text);
      box-shadow: 0 0 18px rgba(236, 72, 153, 0.3);
    }
    #location-modal .lm-btn.danger {
      background: linear-gradient(135deg, #f43f5e, #be123c);
      color: var(--hx-text);
    }
    #location-modal .lm-btn.cosmic {
      background: linear-gradient(120deg, #8b5cf6, #ec4899, #06b6d4, #eab308);
      background-size: 240% 240%;
      animation: lmShimmer 5s ease infinite;
      color: var(--hx-text);
      box-shadow: 0 8px 30px rgba(139, 92, 246, 0.45);
    }
    #location-modal .lm-btn.ghost {
      background: rgba(var(--hx-raised-rgb), 0.82);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
      color: var(--hx-text);
    }
    #location-modal .lm-btn.full {
      width: 100%;
      justify-content: space-between;
    }
    #location-modal .lm-car-swatch {
      height: 10px;
      border-radius: 999px;
      margin-bottom: 4px;
      border: 1px solid rgba(255, 255, 255, 0.16);
    }
    #location-modal .lm-payoff-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.77rem;
      margin: 10px 0 12px;
      overflow: hidden;
      border-radius: 10px;
    }
    #location-modal .lm-payoff-table th,
    #location-modal .lm-payoff-table td {
      padding: 8px 10px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      text-align: left;
      vertical-align: top;
    }
    #location-modal .lm-payoff-table th {
      background: rgba(var(--hx-bg-rgb), 0.9);
      color: var(--hx-text-soft);
      font-weight: 800;
    }
    #location-modal .lm-payoff-table td {
      background: rgba(var(--hx-bg-rgb), 0.58);
      color: var(--hx-text);
    }
    #location-modal .lm-club-result {
      padding: 14px 16px;
      border-radius: 13px;
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(99, 102, 241, 0.18));
      border: 1px solid rgba(var(--hx-accent-rgb), 0.5);
    }
    #location-modal .lm-club-result.negative {
      background: linear-gradient(135deg, rgba(244, 63, 94, 0.18), rgba(var(--hx-bg-rgb), 0.85));
      border-color: rgba(244, 63, 94, 0.55);
    }
    #location-modal .lm-singularity-box {
      padding: 18px 20px;
      border-radius: 16px;
      background:
        radial-gradient(circle at 80% 20%, rgba(168, 85, 247, 0.25) 0%, transparent 50%),
        linear-gradient(135deg, rgba(17, 24, 48, 0.95), rgba(12, 10, 32, 0.98));
      border: 1px solid rgba(168, 85, 247, 0.6);
      box-shadow: 0 0 36px rgba(139, 92, 246, 0.22);
    }
    #location-modal .lm-singularity-track {
      width: 100%;
      height: 22px;
      border-radius: 999px;
      background: rgba(var(--hx-bg-rgb), 0.95);
      border: 1px solid rgba(168, 85, 247, 0.45);
      overflow: hidden;
      margin: 12px 0;
      position: relative;
    }
    #location-modal .lm-singularity-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38bdf8, #8b5cf6, #ec4899, #facc15);
      background-size: 220% 220%;
      animation: lmShimmer 3.2s linear infinite;
      box-shadow: 0 0 24px rgba(168, 85, 247, 0.75);
      transition: width 0.3s ease;
    }
    #location-modal .lm-vc-round {
      padding: 16px;
      border-radius: 14px;
      background: rgba(var(--hx-bg-rgb), 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    #location-modal .lm-vc-offer {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 9px;
      padding: 13px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.65);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
    }
    #location-modal .lm-section-heading {
      margin: 2px 0 0;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 1rem;
      font-weight: 800;
      color: var(--hx-text);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    #location-modal .lm-victory-hero {
      text-align: center;
      padding: 10px 8px 6px;
    }
    #location-modal .lm-victory-title {
      margin: 10px 0 8px;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: clamp(1.6rem, 3.2vw, 2.25rem);
      font-weight: 900;
      line-height: 1.12;
      background: linear-gradient(95deg, #fef08a 0%, #c084fc 45%, #38bdf8 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    #location-modal .lm-victory-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin: 14px 0;
    }
    #location-modal .lm-victory-stat {
      padding: 12px;
      border-radius: 12px;
      background: rgba(var(--hx-bg-rgb), 0.78);
      border: 1px solid rgba(168, 85, 247, 0.34);
      text-align: center;
    }
    #location-modal .lm-victory-stat-label {
      font-size: 0.7rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--hx-text-dim);
      font-weight: 700;
    }
    #location-modal .lm-victory-stat-val {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.05rem;
      font-weight: 900;
      color: var(--hx-text);
      margin-top: 4px;
    }
    #location-modal .lm-victory-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
      margin-top: 8px;
    }
    @media (max-width: 780px) {
      #location-modal .lm-grid-2,
      #location-modal .lm-grid-3,
      #location-modal .lm-victory-stats {
        grid-template-columns: 1fr;
      }
    }
  `;
  document.head.appendChild(style);
}

export class LocationModals {
  private overlay: HTMLDivElement | null = null;
  private mode: ModalMode | null = null;
  private state: GameState | null = null;
  private callbacks: LocationCallbacks | null = null;

  private hqTab: HQSubTab = 'team';
  /** Celular: app aberto ('home' = tela inicial) e animação a tocar no próximo render. */
  private phoneApp: PhoneApp = 'home';
  private phoneAnim: 'in' | 'back' | 'open' | null = null;
  private lastClubOutcome: ClubOutcome | null = null;

  // Victory modal direct callbacks
  private victoryOnPrestige: ((res?: ExitResult) => void) | null = null;
  /** Exit armado (primeiro clique) no app Carreira; o segundo clique confirma. */
  private careerExitArmed = false;
  private victoryOnContinue: (() => void) | null = null;

  /**
   * Registrado em fase de CAPTURA no window: roda antes do main.ts e do World3D.
   * - Esc: no celular, dentro de um app, volta para a tela inicial; senão fecha.
   * - Celular aberto: setas navegam pela grade de apps e as teclas de movimento/ação não chegam
   *   ao mundo 3D (o personagem não anda enquanto você mexe no celular). Tab segue para o main.ts
   *   (que fecha o celular).
   */
  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen()) return;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      if (this.mode === 'phone' && this.phoneApp !== 'home') {
        this.navigatePhone('home');
      } else {
        this.close();
      }
      return;
    }
    if (this.mode !== 'phone') return;
    if (PHONE_ARROWS.has(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.moveAppFocus(e.key);
      return;
    }
    if (PHONE_SWALLOWED_KEYS.has(e.key.toLowerCase())) {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      // Espaço/Enter continuam ativando o botão focado; só não chegam ao jogo.
      if (e.key === ' ' && tag === 'BUTTON') {
        e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };

  /** Notificações de ações feitas pelo celular caem do topo da tela do aparelho. */
  private toast(title: string, msg: string, opts?: ToastOpts): void {
    if (this.mode === 'phone' && this.overlay) {
      showPhoneNotification(this.overlay.querySelector<HTMLElement>('.ph-device'), title, msg, opts?.icon);
      return;
    }
    this.callbacks?.onToast(title, msg, opts);
  }

  private navigatePhone(app: PhoneApp): void {
    if (app === this.phoneApp) return;
    this.setPhoneAnim(app === 'home' ? 'back' : 'in');
    this.phoneApp = app;
    if (app === 'team' || app === 'products' || app === 'office' || app === 'vc') this.hqTab = app;
    if (app !== 'club') this.lastClubOutcome = null;
    this.render();
    // Foco inicial: primeiro app (home) ou botão Voltar (dentro de um app) — navegação por teclado.
    const target = this.overlay?.querySelector<HTMLElement>(app === 'home' ? '.ph-app' : '.ph-back');
    target?.focus({ preventScroll: true });
  }

  private moveAppFocus(key: string): void {
    if (!this.overlay || this.phoneApp !== 'home') return;
    const tiles = Array.from(this.overlay.querySelectorAll<HTMLElement>('.ph-app'));
    if (tiles.length === 0) return;
    const cur = tiles.indexOf(document.activeElement as HTMLElement);
    const cols = 4;
    let next = cur < 0 ? 0 : cur;
    if (cur >= 0) {
      if (key === 'ArrowRight') next = cur + 1;
      else if (key === 'ArrowLeft') next = cur - 1;
      else if (key === 'ArrowDown') next = cur + cols;
      else if (key === 'ArrowUp') next = cur - cols;
    }
    next = Math.max(0, Math.min(tiles.length - 1, next));
    tiles[next].focus();
  }

  public open(
    landmark: LandmarkId | 'phone',
    state: GameState,
    callbacks: LocationCallbacks
  ): void {
    ensureLocationModalStyles();
    this.teardownDom();

    this.mode = landmark;
    this.state = state;
    this.callbacks = callbacks;
    this.victoryOnPrestige = null;
    this.victoryOnContinue = null;
    if (landmark !== 'club') {
      this.lastClubOutcome = null;
    }
    if (landmark === 'phone') {
      this.phoneApp = 'home';
      this.setPhoneAnim('open');
    }

    this.mountOverlay();
    this.render();
    if (landmark === 'phone') {
      this.overlay?.querySelector<HTMLElement>('.ph-app')?.focus({ preventScroll: true });
    }
  }

  private phoneAnimUntil = 0;
  /** A classe de animação sobrevive aos refreshes até a animação terminar (senão o patch a cortaria). */
  private setPhoneAnim(anim: 'in' | 'back' | 'open'): void {
    this.phoneAnim = anim;
    this.phoneAnimUntil = performance.now() + 450;
  }

  /** Abre o celular direto num app (ex.: a Rua, ao chegar no ponto de uma missão). */
  public openPhoneApp(app: PhoneApp, state: GameState, callbacks: LocationCallbacks): void {
    if (this.isOpen() && this.mode === 'phone') {
      this.state = state;
      this.navigatePhone(app);
      return;
    }
    this.open('phone', state, callbacks);
    this.phoneApp = app;
    this.render();
  }

  public currentPhoneApp(): PhoneApp | null {
    return this.isOpen() && this.mode === 'phone' ? this.phoneApp : null;
  }

  public openSingularityVictory(
    state: GameState,
    onPrestige: (res?: ExitResult) => void,
    onContinue: () => void
  ): void {
    ensureLocationModalStyles();
    this.teardownDom();

    this.mode = 'victory';
    this.state = state;
    this.victoryOnPrestige = onPrestige;
    this.victoryOnContinue = onContinue;

    this.mountOverlay();
    this.render();
  }

  public refresh(state: GameState): void {
    if (!this.isOpen() || !this.overlay) return;
    this.state = state;
    const prevScroll = this.overlay.querySelector<HTMLElement>('.lm-body')?.scrollTop ?? 0;
    this.render(true);
    const body = this.overlay.querySelector<HTMLElement>('.lm-body');
    if (body) {
      body.scrollTop = prevScroll;
    }
  }

  public close(): void {
    this.careerExitArmed = false;
    if (!this.overlay) return;
    const wasVictory = this.mode === 'victory';
    const wasPhone = this.mode === 'phone';
    const onClose = this.callbacks?.onClose;
    const onContinue = this.victoryOnContinue;

    let ghost: HTMLDivElement | null = null;
    if (wasPhone && this.overlay) {
      // Animação de descida: um "fantasma" sem eventos anima a saída; o modal real some na hora
      // (isOpen() já fica false, então o jogo volta a receber input imediatamente).
      const device = this.overlay.querySelector('.ph-device');
      if (device) {
        // O fantasma não recebe ponteiro, mas o foco de teclado iria junto com o aparelho:
        // Enter/Espaço nos 260 ms da saída ainda "clicariam" um app do celular já fechado.
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && device.contains(focused)) focused.blur();
        const g = document.createElement('div');
        g.className = 'ph-overlay-leaving';
        g.setAttribute('aria-hidden', 'true');
        device.classList.remove('opening');
        g.appendChild(device);
        document.body.appendChild(g);
        window.setTimeout(() => g.remove(), 260);
        ghost = g;
      }
      hidePhoneNotification();
    }

    this.teardownDom();
    // Mesmo id do overlay para os estilos #location-modal .lm-* continuarem valendo na saída.
    if (ghost) ghost.id = 'location-modal';
    this.mode = null;
    this.state = null;
    this.callbacks = null;
    this.victoryOnPrestige = null;
    this.victoryOnContinue = null;

    if (wasVictory) {
      onContinue?.();
    } else {
      onClose?.();
    }
  }

  public isOpen(): boolean {
    return this.overlay !== null;
  }

  private mountOverlay(): void {
    const overlay = document.createElement('div');
    overlay.id = 'location-modal';
    overlay.className = this.mode === 'phone' ? 'lm-overlay ph-overlay' : 'lm-overlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.close();
      }
    });

    this.overlay = overlay;
    document.body.appendChild(overlay);
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  private teardownDom(): void {
    window.removeEventListener('keydown', this.handleKeyDown, true);
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  private getHeaderMeta(mode: ModalMode, state: GameState): {
    icon: string;
    title: string;
    subtitle: string;
    themeClass: string;
  } {
    switch (mode) {
      case 'home': {
        const home = HOMES[state.homeTier] ?? HOMES[0];
        return {
          icon: 'home',
          title: 'Sua Casa / Residência',
          subtitle: `${home.name} • Aluguel: ${formatMoney(home.monthlyRent)}/mês`,
          themeClass: '',
        };
      }
      case 'dealership':
        return {
          icon: 'car',
          title: 'Concessionária Founders Motors',
          subtitle: 'Compre, equipe e dirija por Founders City pressionando [F] perto do carro!',
          themeClass: '',
        };
      case 'club':
        return {
          icon: 'club',
          title: 'Balada Club Zero — Networking & Teoria dos Jogos',
          subtitle: 'Recupere estresse, faça Clout VIP e jogue o Dilema do Prisioneiro com rivais!',
          themeClass: 'theme-club',
        };
      case 'hq':
        return {
          icon: 'hq',
          title: `HQ — ${state.startupName}`,
          subtitle: `Time, IA Stack, Prédio 3D & Leilões de VC • Equity do Founder: ${state.equity.toFixed(1)}%`,
          themeClass: '',
        };
      case 'datacenter':
        return {
          icon: 'singularity',
          title: 'Império, Fintech & Projeto Singularidade',
          subtitle: 'Verticais bilionárias, Compute em PetaFLOPS e convergência AGI',
          themeClass: 'theme-singularity',
        };
      case 'airport':
        return {
          icon: 'jet',
          title: 'Hangar Executivo — Viagens Globais',
          subtitle: 'Courchevel (Alpes), Vale do Silício e Shenzhen Tech Hub',
          themeClass: '',
        };
      case 'phone':
        return {
          icon: 'phone',
          title: `Smartphone de ${state.founderName}`,
          subtitle: `${state.startupName} • Nv.${state.level} • MMR ${Math.round(state.mmrScore)} • [TAB]`,
          themeClass: '',
        };
      case 'victory':
        return {
          icon: 'crown',
          title: 'PROJETO SINGULARIDADE — CONVERGÊNCIA COMPLETA',
          subtitle: `${state.startupName} atingiu o topo absoluto da civilização humana`,
          themeClass: 'theme-victory',
        };
    }
  }

  /** Atalhos de recuperação pagos (systems/Recovery.ts). */
  private renderRecoveryRow(state: GameState): string {
    const gross = computeEconomy(state).totalCashPerSec;
    const items = RECOVERY_ITEMS.map((r) => {
      const cost = recoveryCost(r, gross);
      const can = state.cash >= cost && !(r.energy < 0 && state.energy < -r.energy);
      return `<button type="button" class="lm-btn ${can ? '' : 'disabled'}" data-recovery="${r.id}" ${can ? '' : 'disabled'} title="${escapeHtml(r.desc)}">
          ${icon(r.icon)} ${escapeHtml(r.name)} <span style="opacity:.75;">• ${escapeHtml(formatMoney(cost))}</span>
          <span style="display:block;font-size:.72rem;opacity:.7;">${escapeHtml(r.desc)}</span>
        </button>`;
    }).join('');
    return `<div class="lm-recovery" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0;">${items}</div>`;
  }

  private renderHomeContent(state: GameState): string {
    const currentHome = HOMES[state.homeTier] ?? HOMES[0];
    const energyPct = Math.min(100, Math.round((state.energy / Math.max(1, state.maxEnergy)) * 100));
    const stressPct = Math.min(100, Math.round(state.stress));
    const stressColor =
      stressPct >= 85 ? '#f43f5e' : stressPct >= 60 ? '#f59e0b' : '#22d3ee';

    const rentBanner = state.rentDueAlert
      ? `
        <div class="lm-banner warn">
          <div>${icon('alert')} <strong>Aluguel apertado!</strong> Sua residência custa <strong>${escapeHtml(formatMoney(currentHome.monthlyRent))}/mês</strong>. Faça sprints no Claude Code ou escale sua receita!${state.rentStrikes > 0 ? ` <strong>Atrasos seguidos: ${state.rentStrikes}/3</strong> — no 3º, despejo.` : ''}</div>
        </div>
      `
      : '';

    const homesHtml = HOMES.map((h) => {
      const isCurrent = state.homeTier === h.tier;
      const isPassed = state.homeTier > h.tier;
      const isNext = state.homeTier + 1 === h.tier;
      const locked = state.level < h.unlockLevel;
      const canBuy = isNext && !locked && state.cash >= h.cost;

      let buttonHtml = '';
      if (isCurrent) {
        buttonHtml = `<span class="lm-pill pos">${icon('home')} Residência Atual</span>`;
      } else if (isPassed) {
        buttonHtml = `<span class="lm-pill cyan">${icon('check')} Superada</span>`;
      } else if (!isNext) {
        buttonHtml = `<button type="button" class="lm-btn ghost full" disabled><span>Mude para o nível anterior primeiro</span><span>${escapeHtml(formatMoney(h.cost))}</span></button>`;
      } else {
        buttonHtml = `
          <button type="button" class="lm-btn primary full" data-action="upgrade-home" ${canBuy ? '' : 'disabled'}>
            <span>${locked ? `${icon('lock')} Requer Nível ${h.unlockLevel}` : `${icon('key')} Mudar de Casa Agora`}</span>
            <span>${escapeHtml(formatMoney(h.cost))}</span>
          </button>
        `;
      }

      return `
        <div class="lm-item-card${isCurrent ? ' active-owned' : locked && !isPassed ? ' locked' : ''}">
          <div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${h.tier === 0 ? `${icon('home')}` : h.tier === 1 ? `${icon('sofa')}` : h.tier === 2 ? `${icon('city')}` : h.tier === 3 ? `${icon('tower')}` : `${icon('castle')}`} ${escapeHtml(h.name)}</h4>
                <div class="lm-item-sub">Tier ${h.tier + 1} • Aluguel: ${escapeHtml(formatMoney(h.monthlyRent))}/mês</div>
              </div>
              <span class="lm-pill">Nv.${h.unlockLevel}+</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">${escapeHtml(h.description)}</p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill cyan">${icon('energy')} +${h.maxEnergyBonus} Energia Máx</span>
              <span class="lm-pill amber">${icon('sparkle')} +${h.cloutBonus} Clout</span>
            </div>
          </div>
          <div>${buttonHtml}</div>
        </div>
      `;
    }).join('');

    return `
      ${rentBanner}
      <div class="lm-banner">
        <div>
          <div style="font-size:1rem; font-weight:800; color:var(--hx-text);">${icon('home')} ${escapeHtml(currentHome.name)}</div>
          <div style="font-size:0.8rem; color:var(--hx-text-dim); margin-top:3px;">
            Aluguel mensal: <strong style="color:#fde68a;">${escapeHtml(formatMoney(currentHome.monthlyRent))}</strong> •
            Energia Máx: <strong style="color:var(--hx-accent);">${state.maxEnergy}</strong> •
            Clout: <strong style="color:#c4b5fd;">${state.clout}</strong>
          </div>
        </div>
        <button type="button" class="lm-btn success" data-action="rest-home">
          ${icon('bed')} Dormir &amp; Recuperar Energia
        </button>
      </div>

      ${this.renderRecoveryRow(state)}

      <div class="lm-meters-grid">
        <div class="lm-meter-card">
          <div class="lm-meter-head">
            <span>${icon('energy')} Energia do Founder</span>
            <span class="lm-meter-val">${Math.round(state.energy)} / ${state.maxEnergy}</span>
          </div>
          <div class="lm-bar-track">
            <div class="lm-bar-fill" style="width:${energyPct}%; background:linear-gradient(90deg, #0ea5e9, #34d399);"></div>
          </div>
        </div>
        <div class="lm-meter-card">
          <div class="lm-meter-head">
            <span>${icon('brain')} Estresse / Burnout</span>
            <span class="lm-meter-val">${stressPct}%</span>
          </div>
          <div class="lm-bar-track">
            <div class="lm-bar-fill" style="width:${stressPct}%; background:${stressColor};"></div>
          </div>
        </div>
      </div>

      <div class="lm-section-heading">
        <span>${icon('key')} Evolução Imobiliária (Da Kitnet à Mansão Inteligente)</span>
      </div>
      <div class="lm-grid-2">${homesHtml}</div>
    `;
  }

  private renderDealershipContent(state: GameState): string {
    const eco = computeEconomy(state);
    const equippedDef = CARS.find((c) => c.id === state.equippedCar);

    const carsHtml = CARS.map((car) => {
      const owned = state.ownedCars.includes(car.id);
      const equipped = state.equippedCar === car.id;
      const locked = !owned && state.level < car.unlockLevel;
      const canBuy = !owned && !locked && state.cash >= car.cost;
      const bodyCss = hexNumberToCss(car.bodyColor);
      const accentCss = hexNumberToCss(car.accentColor);
      const displayKmh = Math.round(car.maxSpeed * 8.5);

      let btnHtml = '';
      if (equipped) {
        btnHtml = `<button type="button" class="lm-btn ghost full" disabled><span>${icon('check')} Equipado na Rua (Pressione [F])</span><span>ATIVO</span></button>`;
      } else if (owned) {
        btnHtml = `<button type="button" class="lm-btn primary full" data-car-id="${escapeHtml(car.id)}"><span>${icon('key')} Dirigir Agora (Equipar)</span><span>NA GARAGEM</span></button>`;
      } else {
        btnHtml = `
          <button type="button" class="lm-btn amber full" data-car-id="${escapeHtml(car.id)}" ${canBuy ? '' : 'disabled'}>
            <span>${locked ? `${icon('lock')} Requer Nível ${car.unlockLevel}` : `${icon('car')} Comprar &amp; Equipar`}</span>
            <span>${escapeHtml(formatMoney(car.cost))}</span>
          </button>
        `;
      }

      return `
        <div class="lm-item-card${equipped ? ' equipped' : owned ? ' active-owned' : locked ? ' locked' : ''}">
          <div>
            <div class="lm-car-swatch" style="background:linear-gradient(90deg, ${bodyCss} 0%, ${bodyCss} 68%, ${accentCss} 68%, ${accentCss} 100%);"></div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${escapeHtml(car.name)}</h4>
                <div class="lm-item-sub">Tier ${car.tier} • ${escapeHtml(getCarStyleLabel(car.style))}</div>
              </div>
              <span class="lm-pill">${owned ? `${icon('check')} SEU` : `Nv.${car.unlockLevel}+`}</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">${escapeHtml(car.description)}</p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill cyan">${icon('car')} ${displayKmh} km/h</span>
              <span class="lm-pill pos">${icon('energy')} Acel ${car.accel}</span>
              <span class="lm-pill amber">${icon('sparkle')} +${car.cloutBonus} Clout</span>
            </div>
          </div>
          <div>${btnHtml}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="lm-banner">
        <div>
          <div style="font-size:0.95rem; font-weight:800; color:var(--hx-text);">
            ${icon('car')} Garagem Atual: <span style="color:var(--hx-accent);">${equippedDef ? escapeHtml(equippedDef.name) : 'A pé (Nenhum carro equipado)'}</span>
          </div>
          <div style="font-size:0.8rem; color:var(--hx-text-soft); margin-top:4px;">
            ${icon('idea')} <strong>Dica:</strong> Aproxime-se do seu carro estacionado em Founders City e pressione <strong>[F]</strong> para entrar e dirigir pela cidade!
          </div>
        </div>
        <div class="lm-tags">
          <span class="lm-pill amber">${icon('sparkle')} Clout: ${state.clout}</span>
          <span class="lm-pill pos">Mult. Clout: ${eco.cloutMult.toFixed(2)}x</span>
        </div>
      </div>

      <div class="lm-grid-2">${carsHtml}</div>
    `;
  }

  private renderClubContent(state: GameState): string {
    const stressPct = Math.min(100, Math.round(state.stress));
    const energyPct = Math.min(100, Math.round((state.energy / Math.max(1, state.maxEnergy)) * 100));
    const guanxiPct = Math.min(100, Math.round(state.guanxi));
    const opponent = getNextOpponent(state);
    const ledger = state.trust;
    const predatory = isPredatory(state);
    const stake = Math.max(600, Math.round(state.mrr * 0.45 + state.level * 180));

    let outcomeHtml = '';
    if (this.lastClubOutcome) {
      const o = this.lastClubOutcome;
      const isNeg = !o.ok || o.cashDelta < 0 || o.guanxiDelta < 0;
      const rivalBadge = o.rivalChoice
        ? `<span class="lm-pill ${o.rivalChoice === 'cooperate' ? 'pos' : 'rose'}">${
            o.rivalChoice === 'cooperate'
              ? `${icon('handshake')} ${escapeHtml(o.opponentHandle ?? 'Rival')} cooperou`
              : `${icon('dagger')} ${escapeHtml(o.opponentHandle ?? 'Rival')} traiu`
          }</span>`
        : '';

      const deltas: string[] = [];
      if (o.cashDelta !== 0) {
        deltas.push(
          `<span class="lm-pill ${o.cashDelta > 0 ? 'pos' : 'rose'}">${o.cashDelta > 0 ? '+' : ''}${escapeHtml(formatMoney(o.cashDelta))}</span>`
        );
      }
      if (o.cloutDelta !== 0) {
        deltas.push(
          `<span class="lm-pill ${o.cloutDelta > 0 ? 'amber' : 'rose'}">${o.cloutDelta > 0 ? '+' : ''}${o.cloutDelta} Clout</span>`
        );
      }
      if (o.guanxiDelta !== 0) {
        deltas.push(
          `<span class="lm-pill ${o.guanxiDelta > 0 ? 'cyan' : 'rose'}">${o.guanxiDelta > 0 ? '+' : ''}${o.guanxiDelta} Network</span>`
        );
      }
      if (o.stressDelta !== 0) {
        deltas.push(
          `<span class="lm-pill ${o.stressDelta < 0 ? 'pos' : 'rose'}">${o.stressDelta > 0 ? '+' : ''}${o.stressDelta} Estresse</span>`
        );
      }
      if (o.energyDelta !== 0) {
        deltas.push(`<span class="lm-pill cyan">+${o.energyDelta} Energia</span>`);
      }
      if (o.xpDelta > 0) {
        deltas.push(`<span class="lm-pill violet">+${o.xpDelta} XP</span>`);
      }

      outcomeHtml = `
        <div class="lm-club-result${isNeg ? ' negative' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <strong style="font-size:0.98rem; color:var(--hx-text);">${o.icon ? icon(o.icon) : ''} ${escapeHtml(o.title)}</strong>
            ${rivalBadge}
          </div>
          <p style="margin:6px 0 9px; font-size:0.84rem; color:var(--hx-text); line-height:1.45;">${escapeHtml(o.detail)}</p>
          <div class="lm-tags">${deltas.join('')}</div>
        </div>
      `;
    }

    return `
      <div class="lm-meters-grid">
        <div class="lm-meter-card">
          <div class="lm-meter-head">
            <span>${icon('fire')} Estresse</span>
            <span class="lm-meter-val">${stressPct}%</span>
          </div>
          <div class="lm-bar-track">
            <div class="lm-bar-fill" style="width:${stressPct}%; background:linear-gradient(90deg, #ec4899, #f43f5e);"></div>
          </div>
        </div>
        <div class="lm-meter-card">
          <div class="lm-meter-head">
            <span>${icon('handshake')} Network (Reputação)</span>
            <span class="lm-meter-val">${guanxiPct}/100</span>
          </div>
          <div class="lm-bar-track">
            <div class="lm-bar-fill" style="width:${guanxiPct}%; background:linear-gradient(90deg, #06b6d4, #10b981);"></div>
          </div>
        </div>
        <div class="lm-meter-card">
          <div class="lm-meter-head">
            <span>${icon('energy')} Energia • ${icon('sparkle')} Clout</span>
            <span class="lm-meter-val">${Math.round(state.energy)}/${state.maxEnergy} • ${state.clout}</span>
          </div>
          <div class="lm-bar-track">
            <div class="lm-bar-fill" style="width:${energyPct}%; background:linear-gradient(90deg, #8b5cf6, #38bdf8);"></div>
          </div>
        </div>
      </div>

      ${outcomeHtml}

      <div class="lm-grid-2">
        <div class="lm-item-card">
          <div>
            <div class="lm-item-head">
              <h4 class="lm-item-title">${icon('club')} 1. Curtir a Pista</h4>
              <span class="lm-pill cyan">${state.cash >= 120 ? '$120' : 'Grátis (Kitnet)'}</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">
              Limpe a mente do burnout, troque ideia com devs na pista e volte zerado pro Claude Code.
            </p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill pos">-45 Estresse</span>
              <span class="lm-pill cyan">+25 Energia</span>
              <span class="lm-pill amber">+2 Clout</span>
            </div>
          </div>
          <button type="button" class="lm-btn neon full" data-club-action="dance">
            <span>${icon('headphones')} Curtir a Pista</span>
            <span>${state.cash >= 120 ? '$120' : 'Lista Amiga'}</span>
          </button>
        </div>

        <div class="lm-item-card">
          <div>
            <div class="lm-item-head">
              <h4 class="lm-item-title">${icon('glass')} 2. Camarote VIP + Garrafa</h4>
              <span class="lm-pill amber">$1.5K</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">
              Sente ao lado de sócios de VC e unicórnios. 40% de chance de Hot VC Tip (+0.08x Distribuição)!
            </p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill amber">+25 Clout</span>
              <span class="lm-pill pos">-70 Estresse</span>
              <span class="lm-pill violet">+150 XP</span>
              <span class="lm-pill cyan">+3 Network</span>
            </div>
          </div>
          <button type="button" class="lm-btn amber full" data-club-action="vip_table" ${state.cash >= 1500 ? '' : 'disabled'}>
            <span>${icon('bottle')} Fechar Camarote VIP</span>
            <span>$1.5K</span>
          </button>
        </div>
      </div>

      <div class="lm-banner neon" style="flex-direction:column; align-items:stretch;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <h4 class="lm-item-title" style="font-size:1.05rem;">${icon('chess')} 3. Mesa Secreta — Dilema do Prisioneiro (Teoria dos Jogos)</h4>
            <div style="font-size:0.81rem; color:var(--hx-text); margin-top:3px;">
              Um founder rival na Club Zero propõe um pacto de mercado / co-selling valendo <strong>~${escapeHtml(formatMoney(stake))}</strong>!
            </div>
          </div>
          <span class="lm-pill ${ledger.score >= 50 ? 'pos' : ledger.score >= 30 ? 'amber' : 'rose'}" title="Trust Ledger: reputação pública de cumprir pactos. Afeta negociações, VCs e a agressividade dos rivais.">
            ${icon('scale')} Trust ${Math.round(ledger.score)}/100 • ${escapeHtml(trustLabel(ledger.score))}
          </span>
        </div>

        <div class="lm-ledger">
          <div class="lm-ledger-opp">
            <span class="lm-ledger-k">Na mesa</span>
            <strong>${escapeHtml(opponent.rival.handle)}</strong>
            <span class="lm-ledger-sub">${escapeHtml(opponent.rival.startup)}</span>
          </div>
          <div class="lm-ledger-mem">
            <span class="lm-ledger-k">Perfil</span>
            <span>${escapeHtml(STRATEGY_HINT[opponent.strategy])}</span>
            <span class="lm-ledger-k">Memória</span>
            <span>${
              opponent.memory
                ? opponent.memory.lastYou === 'C'
                  ? `${icon('handshake')} Da última vez você <strong>cooperou</strong> com ele.`
                  : `${icon('dagger')} Da última vez você <strong>traiu</strong> ele${opponent.memory.betrayals > 1 ? ` (${opponent.memory.betrayals}× no total)` : ''}.`
                : 'Primeiro encontro — ele só conhece sua reputação.'
            }</span>
          </div>
          <div class="lm-ledger-hist" aria-label="Últimas rodadas (você/rival)">
            ${
              ledger.history.length
                ? ledger.history
                    .slice(-8)
                    .map(
                      (h) =>
                        `<span class="lm-ledger-chip ${h.you === 'C' ? 'c' : 'd'}" title="Você ${h.you === 'C' ? 'cooperou' : 'traiu'} • rival ${h.them === 'C' ? 'cooperou' : 'traiu'}">${h.you}${h.them}</span>`
                    )
                    .join('')
                : '<span class="lm-ledger-sub">Sem histórico ainda.</span>'
            }
          </div>
          ${
            predatory
              ? `<div class="lm-ledger-warn">${icon('alert')} <strong>Margem Predatória</strong> ativa: você traiu um parceiro. VCs cobram +2% de equity nos Term Sheets por alguns minutos.</div>`
              : ''
          }
        </div>

        <table class="lm-payoff-table">
          <thead>
            <tr>
              <th>Sua Jogada \\ Jogada do Rival</th>
              <th>${icon('handshake')} Rival Coopera</th>
              <th>${icon('dagger')} Rival Trai (Dumping)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${icon('handshake')} Você Coopera</strong></td>
              <td><strong style="color:#6ee7b7;">Win-Win:</strong> +${escapeHtml(formatMoney(Math.round(stake * 1.45)))} • +15 Clout • +10 Network • -15 Estresse</td>
              <td><strong style="color:#fde68a;">Honrado:</strong> -${escapeHtml(formatMoney(Math.round(stake * 0.5)))} • +5 Clout • +8 Network</td>
            </tr>
            <tr>
              <td><strong>${icon('dagger')} Você Trai / Dumping</strong></td>
              <td><strong style="color:#fbbf24;">Golpe:</strong> +${escapeHtml(formatMoney(Math.round(stake * 2.5)))} • -25 Network • -4 Clout</td>
              <td><strong style="color:#fda4af;">Guerra (Nash):</strong> -${escapeHtml(formatMoney(Math.round(stake * 0.85)))} • -10 Network • +22 Estresse</td>
            </tr>
          </tbody>
        </table>

        <div class="lm-grid-2">
          <button type="button" class="lm-btn success" data-club-action="prisoner_cooperate">
            ${icon('handshake')} Cooperar (Dividir Margem &amp; Ganhar Network)
          </button>
          <button type="button" class="lm-btn danger" data-club-action="prisoner_betray">
            ${icon('dagger')} Trair / Fazer Dumping (Roubar Caixa Agora)
          </button>
        </div>
      </div>
    `;
  }

  /** Múltiplo dinâmico do valuation: crescimento MoM e ciclo de mercado (systems/Valuation.ts). */
  private renderValuationMultiple(state: GameState): string {
    if (state.singularityAchieved) return '';
    const m = valuationMultiple(state);
    const growthPct = (m.growth * 100).toFixed(1);
    const growthBonus = Math.round((m.growthMult - 1) * 100);
    const macroPct = Math.round((m.macroMult - 1) * 100);
    return `<span class="lm-pill ${growthBonus > 0 ? 'cyan' : ''}" title="Crescimento do MRR mês a mês (média, teto 8%/mês) aumenta o múltiplo do valuation em até +24%.">${icon('mrr')} Crescimento ${growthPct}%/mês${growthBonus > 0 ? ` (+${growthBonus}% no múltiplo)` : ''}</span>${
      macroPct !== 0
        ? `<span class="lm-pill ${macroPct > 0 ? 'pos' : 'rose'}" title="Ciclo de mercado (evento global da rede).">${icon('globe')} Mercado ${macroPct > 0 ? '+' : ''}${macroPct}%</span>`
        : ''
    }`;
  }

  /** Funil SDR → Closer + burn de gestão (systems/Payroll.ts). */
  private renderPipeline(eco: ReturnType<typeof computeEconomy>): string {
    const p = pipelineStatus(eco.leadsPerSec, eco.closeCapacityPerSec);
    const overheadPct = Math.round(managementOverheadFraction(eco.totalStaff) * 1000) / 10;
    const hint =
      p.bottleneck === 'closers'
        ? `${icon('alert')} Gargalo nos <strong>Closers</strong>: ${p.lostLeadsPerSec.toFixed(1)} leads/s escapam sem fechamento. Contrate Closers.`
        : p.bottleneck === 'leads'
          ? `${icon('alert')} Gargalo nos <strong>SDRs</strong>: Closers ociosos (${p.idleClosePerSec.toFixed(1)}/s de capacidade sobrando). Contrate SDRs.`
          : `${icon('check')} Funil equilibrado: leads e fechamento no mesmo ritmo.`;
    return `
      <div class="lm-pipeline">
        <div class="lm-pipe-flow">
          <div class="lm-pipe-node"><span class="lm-ledger-k">SDRs · leads/s</span><strong>${eco.leadsPerSec.toFixed(1)}</strong></div>
          <div class="lm-pipe-bar" title="Uso da capacidade de fechamento: ${Math.round(p.utilization * 100)}%">
            <div class="lm-pipe-fill${p.bottleneck === 'closers' ? ' over' : ''}" style="width:${Math.round(p.utilization * 100)}%"></div>
          </div>
          <div class="lm-pipe-node"><span class="lm-ledger-k">Closers · cap/s</span><strong>${eco.closeCapacityPerSec.toFixed(1)}</strong></div>
        </div>
        <div class="lm-pipe-hint${p.bottleneck !== 'none' ? ' warn' : ''}">${hint}</div>
        <div class="lm-tags">
          <span class="lm-pill pos">Vendas: +${escapeHtml(formatMoney(eco.salesMrrPerSec))}/s</span>
          <span class="lm-pill cyan">Staff: ${eco.totalStaff}</span>
          ${
            eco.burnPerSec > 0.005
              ? `<span class="lm-pill rose" title="Overhead de gestão (RH, comunicação, infra) cresce mais rápido que o time: ~N^1.18. Produtos de IA não pagam overhead.">Burn do time: -${escapeHtml(formatMoney(eco.burnPerSec))}/s (${overheadPct}% das vendas)</span>`
              : ''
          }
        </div>
      </div>`;
  }

  private renderHQTeamTab(state: GameState): string {
    const eco = computeEconomy(state);
    const rolesHtml = TEAM_ROLES.map((r) => {
      const count = state.team[r.id] || 0;
      const cost = getRoleCost(state, r.id);
      const locked = state.level < r.unlockLevel;
      const canAfford = !locked && state.cash >= cost;
      return `
        <div class="lm-item-card${locked ? ' locked' : ''}">
          <div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${icon(r.icon)} ${escapeHtml(r.name)}</h4>
                <div class="lm-item-sub">${locked ? `${icon('lock')} Requer Nível ${r.unlockLevel}` : `No time: ${count}`}</div>
              </div>
              <span class="lm-pill cyan">x${count}</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">${escapeHtml(r.description)}</p>
            <div class="lm-tags" style="margin-top:10px;">
              ${r.leadsPerSec > 0 ? `<span class="lm-pill amber">+${r.leadsPerSec} leads/s</span>` : ''}
              ${r.closeCapacityPerSec > 0 ? `<span class="lm-pill pos">Fecha ${r.closeCapacityPerSec}/s ($${r.dealValue})</span>` : ''}
              <span class="lm-pill violet">+${r.xpPerSec} XP/s</span>
              ${r.distBonus > 0 ? `<span class="lm-pill cyan">+${Math.round(r.distBonus * 100)}% Dist</span>` : ''}
            </div>
          </div>
          <button type="button" class="lm-btn primary full" data-hire-role="${escapeHtml(r.id)}" ${canAfford ? '' : 'disabled'}>
            <span>${locked ? `Bloqueado (Nv.${r.unlockLevel})` : 'Contratar'}</span>
            <span>${escapeHtml(formatMoney(cost))}</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      ${this.renderPipeline(eco)}
      <div class="lm-grid-2">${rolesHtml}</div>
    `;
  }

  private renderHQProductsTab(state: GameState): string {
    const eco = computeEconomy(state);
    const productsHtml = AI_PRODUCTS.map((p) => {
      const lvl = state.products[p.id] || 0;
      const cost = getProductCost(state, p.id);
      const locked = state.level < p.unlockLevel;
      const canAfford = !locked && state.cash >= cost;
      return `
        <div class="lm-item-card${locked ? ' locked' : lvl > 0 ? ' active-owned' : ''}">
          <div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${icon(p.icon)} ${escapeHtml(p.name)}</h4>
                <div class="lm-item-sub">${locked ? `${icon('lock')} Requer Nível ${p.unlockLevel}` : `Versão v${lvl}.0`}</div>
              </div>
              <span class="lm-pill violet">v${lvl}</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">${escapeHtml(p.description)}</p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill pos">+${escapeHtml(formatMoney(p.mrrBonus))} MRR base</span>
              <span class="lm-pill amber">+${escapeHtml(formatMoney(p.clickBonus))}/code</span>
              <span class="lm-pill cyan">+${Math.round(p.valuationMult * 100)}% Val</span>
            </div>
          </div>
          <button type="button" class="lm-btn success full" data-upgrade-product="${escapeHtml(p.id)}" ${canAfford ? '' : 'disabled'}>
            <span>${locked ? `Bloqueado (Nv.${p.unlockLevel})` : lvl === 0 ? 'Lançar Produto IA' : 'Evoluir Produto'}</span>
            <span>${escapeHtml(formatMoney(cost))}</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="lm-banner">
        <div>
          <strong>IA Stack &amp; Produtos:</strong> Ganho por Claude Code: <strong style="color:#fde68a;">+${escapeHtml(formatMoney(eco.clickCash))}</strong>
        </div>
        <span class="lm-pill pos">Produtos: +${escapeHtml(formatMoney(eco.productMrrPerSec))}/s</span>
      </div>
      <div class="lm-grid-2">${productsHtml}</div>
    `;
  }

  private renderHQOfficeTab(state: GameState): string {
    const officesHtml = OFFICE_TIERS.map((o) => {
      const owned = state.officeTier >= o.tier;
      const isNext = state.officeTier + 1 === o.tier;
      const locked = state.level < o.unlockLevel;
      const canBuy = isNext && !locked && state.cash >= o.cost;
      const tierIcon = o.tier === 0 ? `${icon('terminal')}` : o.tier === 1 ? `${icon('hq')}` : o.tier === 2 ? `${icon('city')}` : `${icon('crown')}`;

      return `
        <div class="lm-item-card${owned ? ' active-owned' : locked ? ' locked' : ''}">
          <div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${tierIcon} ${escapeHtml(o.name)}</h4>
                <div class="lm-item-sub">${escapeHtml(o.subtitle)}</div>
              </div>
              <span class="lm-pill ${owned ? 'pos' : 'cyan'}">${owned ? 'ATIVO' : `Nv.${o.unlockLevel}+`}</span>
            </div>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill pos">${o.mrrMult}x Receita Global</span>
              <span class="lm-pill cyan">Até ${o.maxVisibleStaff} mesas 3D</span>
              ${o.tier > 0 ? `<span class="lm-pill amber">+${15 * o.tier} Clout</span>` : ''}
            </div>
          </div>
          ${
            owned
              ? `<span class="lm-pill pos">${icon('check')} Sede Conquistada</span>`
              : `<button type="button" class="lm-btn primary full" data-action="upgrade-office" ${canBuy ? '' : 'disabled'}>
                  <span>${!isNext ? 'Evolua o anterior primeiro' : locked ? `Requer Nível ${o.unlockLevel}` : 'Expandir Prédio HQ'}</span>
                  <span>${escapeHtml(formatMoney(o.cost))}</span>
                </button>`
          }
        </div>
      `;
    }).join('');

    return `
      <div class="lm-banner">
        <div>${icon('hq')} <strong>Sede Corporativa em Founders City</strong> — Cada upgrade multiplica toda a receita da empresa!</div>
        <span class="lm-pill cyan">Tier Atual: ${state.officeTier + 1}/${OFFICE_TIERS.length}</span>
      </div>
      <div class="lm-grid-2">${officesHtml}</div>
    `;
  }

  private renderHQVCAuctionsTab(state: GameState): string {
    const roundsHtml = VC_AUCTIONS.map((round) => {
      const completed = state.completedAuctions.includes(round.id);
      const unlocked = state.valuation >= round.minValuation;

      const statusBadge = completed
        ? `<span class="lm-pill pos">${icon('check')} Rodada Captada</span>`
        : unlocked
          ? `<span class="lm-pill amber">${icon('fire')} Leilão Aberto • 3 VCs Disputando!</span>`
          : `<span class="lm-pill">${icon('lock')} Requer Valuation ${escapeHtml(formatMoney(round.minValuation))}</span>`;

      const offersHtml = round.offers
        .map((offer, idx) => {
          // Trust Ledger: "Margem Predatória" encarece o Term Sheet (+equity pelo mesmo cheque).
          const equityCost = effectiveEquityCost(state, offer.equityCost);
          const tooDilutive = state.equity - equityCost < 10;
          const canSign = !completed && unlocked && !tooDilutive;
          const impliedPostMoney = offer.cash / (equityCost / 100);
          return `
            <div class="lm-vc-offer">
              <div>
                <div style="font-weight:800; font-size:0.93rem; color:var(--hx-text);">${icon('bank')} ${escapeHtml(offer.vcName)}</div>
                <div class="lm-tags" style="margin:8px 0;">
                  <span class="lm-pill pos">+${escapeHtml(formatMoney(offer.cash))}</span>
                  <span class="lm-pill rose"${equityCost !== offer.equityCost ? ' title="Margem Predatória: VCs cobram mais equity de quem trai pactos"' : ''}>-${equityCost}% Equity${equityCost !== offer.equityCost ? ` (+${equityCost - offer.equityCost} reputação)` : ''}</span>
                  <span class="lm-pill cyan">+${offer.distBonus}x Dist</span>
                </div>
                <div style="font-size:0.74rem; color:var(--hx-text-dim); margin-bottom:6px;">
                  Post-Money implícito: <strong style="color:var(--hx-text);">${escapeHtml(formatMoney(impliedPostMoney))}</strong>
                </div>
                <div style="font-size:0.77rem; color:#6ee7b7; margin-bottom:4px;">${icon('check')} ${escapeHtml(offer.perk)}</div>
                <div style="font-size:0.76rem; color:#fda4af;">${icon('alert')} ${escapeHtml(offer.risk)}</div>
              </div>
              <button
                type="button"
                class="lm-btn ${idx === 0 ? 'success' : idx === 1 ? 'primary' : 'amber'}"
                data-vc-round="${escapeHtml(round.id)}"
                data-vc-offer="${idx}"
                ${canSign ? '' : 'disabled'}
              >
                ${
                  completed
                    ? 'Rodada Encerrada'
                    : !unlocked
                      ? 'Valuation Insuficiente'
                      : tooDilutive
                        ? 'Equity Mínimo (10%)'
                        : `${icon('pen')} Assinar Term Sheet`
                }
              </button>
            </div>
          `;
        })
        .join('');

      return `
        <div class="lm-vc-round">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
              <h4 class="lm-item-title">${icon('coins')} ${escapeHtml(round.name)}</h4>
              <div class="lm-item-sub">Teoria dos Leilões: compare diluição vs cheque imediato vs Smart Money (Distribuição)</div>
            </div>
            ${statusBadge}
          </div>
          <div class="lm-grid-3">${offersHtml}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="lm-banner">
        <div>
          ${icon('chart')} <strong>Leilões de Venture Capital</strong> — Use a concorrência entre fundos a seu favor sem perder controle acionário!
        </div>
        <div class="lm-tags">
          <span class="lm-pill pos">Valuation: ${escapeHtml(formatMoney(state.valuation))}</span>
          ${this.renderValuationMultiple(state)}
          <span class="lm-pill amber">Seu Equity: ${state.equity.toFixed(1)}%</span>
        </div>
      </div>
      ${roundsHtml}
    `;
  }

  private renderHQSubTabsBar(): string {
    return `
      <div class="lm-tabs" style="padding:0 0 12px; background:transparent;">
        <button type="button" class="lm-tab-btn${this.hqTab === 'team' ? ' active' : ''}" data-hq-tab="team">${icon('team')} Time (SDRs &amp; Closers)</button>
        <button type="button" class="lm-tab-btn${this.hqTab === 'products' ? ' active' : ''}" data-hq-tab="products">${icon('robot')} IA Stack (Produtos)</button>
        <button type="button" class="lm-tab-btn${this.hqTab === 'office' ? ' active' : ''}" data-hq-tab="office">${icon('hq')} Evoluir Prédio HQ</button>
        <button type="button" class="lm-tab-btn${this.hqTab === 'vc' ? ' active' : ''}" data-hq-tab="vc">${icon('coins')} Leilões de VC</button>
      </div>
    `;
  }

  private renderHQActiveBody(state: GameState): string {
    if (this.hqTab === 'team') return this.renderHQTeamTab(state);
    if (this.hqTab === 'products') return this.renderHQProductsTab(state);
    if (this.hqTab === 'office') return this.renderHQOfficeTab(state);
    return this.renderHQVCAuctionsTab(state);
  }

  private renderDataCenterContent(state: GameState): string {
    const eco = computeEconomy(state);
    const hasSingularityCore = (state.verticals['singularity_core'] || 0) > 0;
    const progress = Math.min(100, Math.max(0, state.singularityProgress));
    const boostCost = getSingularityBoostCost(state);
    const canBoost =
      hasSingularityCore &&
      !state.singularityAchieved &&
      state.computePetaflops >= boostCost.computeCost &&
      state.cash >= boostCost.cashCost;

    let singularityActionHtml = '';
    if (state.singularityAchieved) {
      singularityActionHtml = `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
          <span class="lm-pill amber">${icon('crown')}${icon('singularity')} SINGULARIDADE ALCANÇADA — RANKING GLOBAL #1!</span>
          <button type="button" class="lm-btn cosmic" data-action="open-victory">
            ${icon('trophy')} Abrir Tela da Singularidade / Exit
          </button>
        </div>
      `;
    } else if (hasSingularityCore) {
      singularityActionHtml = `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
          <div style="font-size:0.8rem; color:var(--hx-text-soft);">
            A convergência avança automaticamente — ou injete Compute &amp; Capital para saltar <strong>+20%</strong> agora!
          </div>
          <button type="button" class="lm-btn cosmic" data-action="boost-singularity" ${canBoost ? '' : 'disabled'}>
            ${icon('energy')} Acelerar Convergência da Singularidade (${boostCost.computeCost} PF + ${escapeHtml(formatMoney(boostCost.cashCost))})
          </button>
        </div>
      `;
    } else {
      singularityActionHtml = `
        <div style="font-size:0.81rem; color:#c4b5fd;">
          ${icon('compass')} <strong>Rota End-Game:</strong> Mega Data Center Próprio → Criar IA do Zero (Foundation Model) → <strong>PROJETO SINGULARIDADE (AGI)</strong>.
        </div>
      `;
    }

    const verticalsHtml = VERTICALS.map((v) => {
      const lvl = state.verticals[v.id] || 0;
      const cost = getVerticalCost(state, v.id);
      const reqDef = v.requires ? VERTICALS.find((x) => x.id === v.requires) : undefined;
      const reqMet = !v.requires || (state.verticals[v.requires] || 0) > 0;
      const eraLock = verticalEraLock(state, v.id);
      const levelMet = state.level >= v.unlockLevel && !eraLock;
      const canAfford = reqMet && levelMet && state.cash >= cost;
      const isSingularity = v.category === 'singularity';

      let btnLabel = lvl === 0 ? `${icon('rocket')} Lançar Vertical` : `${icon('arrowUp')} Expandir (Nv.${lvl + 1})`;
      if (!reqMet) {
        btnLabel = `${icon('lock')} Requer ${escapeHtml(reqDef ? reqDef.name : v.requires ?? '')}`;
      } else if (eraLock) {
        btnLabel = `${icon('lock')} ${escapeHtml(eraLock)}`;
      } else if (!levelMet) {
        btnLabel = `${icon('lock')} Requer Nível ${v.unlockLevel}`;
      } else if (isSingularity && lvl === 0) {
        btnLabel = `${icon('singularity')} INICIAR PROJETO SINGULARIDADE`;
      }

      return `
        <div class="lm-item-card${isSingularity ? ' singularity-card' : lvl > 0 ? ' active-owned' : !reqMet || !levelMet ? ' locked' : ''}">
          <div>
            <div class="lm-item-head">
              <div>
                <h4 class="lm-item-title">${icon(v.icon)} ${escapeHtml(v.name)}</h4>
                <div class="lm-item-sub">${lvl > 0 ? `Operacional • Nível ${lvl}` : `Requer Nível ${v.unlockLevel}`}</div>
              </div>
              <span class="lm-pill ${lvl > 0 ? 'pos' : 'violet'}">${lvl > 0 ? `Nv.${lvl}` : 'NOVO'}</span>
            </div>
            <p class="lm-item-desc" style="margin-top:8px;">${escapeHtml(v.description)}</p>
            <div class="lm-tags" style="margin-top:10px;">
              <span class="lm-pill pos">+${escapeHtml(formatMoney(v.mrrPerSec))} MRR base/s</span>
              ${v.computePerSec > 0 ? `<span class="lm-pill cyan">+${v.computePerSec} PF/s</span>` : ''}
              <span class="lm-pill amber">+${escapeHtml(formatMoney(v.valuationBonus))} Val</span>
              ${reqDef ? `<span class="lm-pill ${reqMet ? 'pos' : 'rose'}">${reqMet ? `${icon('check')}` : `${icon('lock')}`} ${escapeHtml(reqDef.name)}</span>` : ''}
            </div>
          </div>
          <button
            type="button"
            class="lm-btn ${isSingularity ? 'cosmic' : 'primary'} full"
            data-vertical-id="${escapeHtml(v.id)}"
            ${canAfford ? '' : 'disabled'}
          >
            <span>${btnLabel}</span>
            <span>${escapeHtml(formatMoney(cost))}</span>
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="lm-singularity-box">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <div style="font-size:0.74rem; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; color:#c4b5fd;">
              PROJETO SINGULARIDADE • CONVERGÊNCIA AGI
            </div>
            <div style="font-family:'Space Grotesk', sans-serif; font-size:1.3rem; font-weight:900; color:var(--hx-text); margin-top:2px;">
              ${icon('singularity')} SINGULARIDADE: ${progress.toFixed(1)}%
            </div>
          </div>
          <div class="lm-tags">
            <span class="lm-pill cyan">${icon('energy')} Compute: ${state.computePetaflops.toFixed(1)} PetaFLOPS (+${eco.computePerSec.toFixed(2)}/s)</span>
            <span class="lm-pill pos">Verticais: +${escapeHtml(formatMoney(eco.verticalMrrPerSec))}/s</span>
          </div>
        </div>

        <div class="lm-singularity-track">
          <div class="lm-singularity-fill" style="width:${progress}%;"></div>
        </div>

        ${singularityActionHtml}
      </div>

      ${this.renderModelLab(state, eco.computePerSec)}

      <div class="lm-section-heading">
        <span>${icon('valuation')} Verticais do Império (Fintech, Chips, Data Center, Foundation Model &amp; AGI)</span>
      </div>
      <div class="lm-grid-2">${verticalsHtml}</div>
    `;
  }

  /** Cluster de GPUs + Laboratório de Foundation Models (systems/FoundationModel.ts). */
  private renderModelLab(state: GameState, computePerSec: number): string {
    const v = state.verticals;
    const racks = Math.min(
      48,
      (v['shenzhen_hw'] || 0) * 2 + (v['mega_datacenter'] || 0) * 8 + (v['foundation_ai'] || 0) * 8 + (v['singularity_core'] || 0) * 12
    );
    const training = state.model.training;
    const cells = Array.from({ length: 48 }, (_, i) => {
      const cls = i < racks ? (training && i % 5 !== 4 ? 'on hot' : 'on') : '';
      return `<i class="lm-rack${cls ? ` ${cls}` : ''}" style="--d:${((i * 37) % 11) / 10}s"></i>`;
    }).join('');

    const cluster = `
      <div class="lm-cluster">
        <div class="lm-cluster-grid" aria-hidden="true">${cells}</div>
        <div class="lm-cluster-meta">
          <div class="lm-cluster-k">Cluster</div>
          <div class="lm-cluster-v">${racks} racks · ${computePerSec.toFixed(1)} PF/s</div>
          <div class="lm-cluster-k">${training ? `${Math.round(TRAINING_SHARE * 100)}% do fluxo no treino` : racks > 0 ? 'Fluxo indo para o estoque' : 'Sem cluster próprio'}</div>
        </div>
      </div>`;

    const ladder = MODEL_GENS.map((g, i) => {
      const n = i + 1;
      const st = n <= state.model.gen ? 'done' : training && n === state.model.gen + 1 ? 'run' : 'todo';
      return `<span class="lm-gen ${st}" title="${escapeHtml(modelName(state, n))} · bench ${g.bench}">G${n}</span>`;
    }).join('');

    const current = state.model.gen > 0
      ? `<strong>${escapeHtml(modelName(state, state.model.gen))}</strong> em produção · bench ${currentBench(state)}/100 · MRR ×${modelMrrMult(state).toFixed(2)}`
      : 'Nenhum modelo próprio: seu produto ainda roda em APIs de terceiros.';

    let action = '';
    const next = nextModelGen(state);
    if (!canTrainModels(state)) {
      action = `<div class="lm-lab-hint">${icon('lock')} Lance a vertical <strong>Criar IA do Zero (Foundation Model)</strong> para treinar pesos próprios.</div>`;
    } else if (training && next) {
      const frac = trainingFraction(state);
      const rate = computePerSec * TRAINING_SHARE;
      const eta = rate > 0 ? Math.ceil((next.flops - state.model.progress) / rate) : Infinity;
      const pts = lossCurve(frac, state.model.gen + 1)
        .map((p) => `${(p.x * 200).toFixed(1)},${(4 + p.y * 52).toFixed(1)}`)
        .join(' ');
      const lastLoss = 0.9 + 2.6 * Math.exp(-3.4 * frac);
      action = `
        <div class="lm-train">
          <div class="lm-train-head">
            <span>${icon('cpu')} Treinando <strong>${escapeHtml(modelName(state, state.model.gen + 1))}</strong></span>
            <span class="lm-pill cyan">${Math.floor(frac * 100)}% · ETA ${Number.isFinite(eta) ? `${eta}s` : '—'}</span>
          </div>
          <svg class="lm-loss" viewBox="0 0 200 60" preserveAspectRatio="none" aria-label="Curva de loss do treino">
            <polyline points="${pts}" />
          </svg>
          <div class="lm-train-foot">
            <span>loss ${lastLoss.toFixed(3)}</span>
            <span>${Math.floor(state.model.progress).toLocaleString('pt-BR')} / ${next.flops.toLocaleString('pt-BR')} PF</span>
          </div>
          <div class="lm-singularity-track"><div class="lm-singularity-fill" style="width:${(frac * 100).toFixed(1)}%;"></div></div>
        </div>`;
    } else if (next) {
      const cost = modelTrainingCost(state, getMacroMultipliers().gpuCostMult);
      const can = state.cash >= cost;
      const nextName = modelName(state, state.model.gen + 1);
      action = `
        <div class="lm-lab-next">
          <div class="lm-tags">
            <span class="lm-pill cyan">${next.flops.toLocaleString('pt-BR')} PF de treino</span>
            <span class="lm-pill pos">MRR ×${next.mrrMult.toFixed(2)}</span>
            <span class="lm-pill amber">+${escapeHtml(formatMoney(next.valuation))} Val</span>
            <span class="lm-pill violet">Convergência AGI +12%</span>
          </div>
          <button type="button" class="lm-btn cosmic full" data-action="train-model" ${can ? '' : 'disabled'}>
            <span>${icon('cpu')} Treinar ${escapeHtml(nextName)}</span>
            <span>${escapeHtml(formatMoney(cost))}</span>
          </button>
        </div>`;
    } else {
      action = `<div class="lm-lab-hint">${icon('crown')} Modelo de fronteira treinado. Bench máximo alcançado.</div>`;
    }

    return `
      <div class="lm-section-heading">
        <span>${icon('cpu')} Laboratório de Foundation Models</span>
        <span class="lm-gens">${ladder}</span>
      </div>
      <div class="lm-lab">
        ${cluster}
        <div class="lm-lab-main">
          <div class="lm-lab-current">${current}</div>
          ${action}
        </div>
      </div>`;
  }

  private renderAirportContent(state: GameState): string {
    const season = getSeasonFromMonth(state.month);
    const monthName = MONTH_NAMES[state.month - 1] ?? `Mês ${state.month}`;
    const zoneDef = ZONES.find((z) => z.id === state.currentZone) ?? ZONES[0];

    return `
      <div class="lm-banner cosmic">
        <div>
          <h4 class="lm-item-title" style="font-size:1.08rem;">${icon('jet')} Terminal do Jato Executivo — ${escapeHtml(zoneDef.name)}</h4>
          <p class="lm-item-desc" style="margin-top:6px;">
            Estação atual: <strong>${escapeHtml(monthName)} ${state.year} (${escapeHtml(season)})</strong>.
            No Nível 30+, voe direto para <strong>Courchevel 1850</strong> (Alpes), <strong>Vale do Silício</strong> (Nv.35) e <strong>Shenzhen</strong> (Nv.40) para negociações milionárias!
          </p>
        </div>
        <button type="button" class="lm-btn primary" data-action="open-travel">
          ${icon('globe')} Abrir Mapa Mundial
        </button>
      </div>
      <div class="lm-grid-2">
        <div class="lm-item-card">
          <div>
            <h4 class="lm-item-title">${icon('globe')} Destinos Internacionais</h4>
            <p class="lm-item-desc" style="margin-top:6px;">
              Acesse o Mapa Mundial completo, e avance estações para o Inverno em Courchevel (+80% retorno).
            </p>
          </div>
          <button type="button" class="lm-btn primary" data-action="open-travel">${icon('jet')} Escolher Destino</button>
        </div>
        <div class="lm-item-card">
          <div>
            <h4 class="lm-item-title">${icon('trophy')} Ranking Global &amp; Skills</h4>
            <p class="lm-item-desc" style="margin-top:6px;">
              Veja sua posição no leaderboard mundial (MMR ${Math.round(state.mmrScore)}) e distribua pontos de skill antes das mesas VIP.
            </p>
          </div>
          <button type="button" class="lm-btn success" data-action="open-rank">${icon('trophy')} Ver Ranking &amp; Skills</button>
        </div>
      </div>
    `;
  }

  /** Corpo do app aberto no celular (reaproveita os renderers dos locais). */
  private renderPhoneApp(state: GameState): string {
    switch (this.phoneApp) {
      case 'home':
        return '';
      case 'team':
      case 'products':
      case 'office':
      case 'vc':
        return this.renderHQActiveBody(state);
      case 'empire':
        return this.renderDataCenterContent(state);
      case 'house':
        return this.renderHomeContent(state);
      case 'garage':
        return this.renderDealershipContent(state);
      case 'club':
        return this.renderClubContent(state);
      case 'quests':
        return renderQuestsApp(state, computeEconomy(state).totalCashPerSec);
      case 'feats':
        return renderFeatsApp(state);
      case 'inbox':
        return renderInboxApp(state, computeEconomy(state).totalCashPerSec);
      case 'career':
        return renderCareerApp(state, this.careerExitArmed);
      case 'street':
        return renderStreetApp(state, computeEconomy(state).totalCashPerSec, this.callbacks?.isAtBase?.() ?? false);
      case 'dossier': {
        const starter = STARTERS.find((s) => s.id === state.starterId) ?? STARTERS[0];
        return renderDossier(state, starter.name, starter.element);
      }
    }
  }

  private renderVictoryContent(state: GameState): string {
    const nextConv = convergenceForExit(state);
    return `
      <div class="lm-victory-hero">
        <div style="font-size:3.2rem; line-height:1;">${icon('crown')}${icon('singularity')}</div>
        <h2 class="lm-victory-title">${icon('singularity')} A SINGULARIDADE FOI ALCANÇADA</h2>
        <p style="margin:0 auto; max-width:620px; font-size:0.98rem; line-height:1.55; color:var(--hx-text);">
          <strong>Todas as startups rivais foram absorvidas! Você venceu o Ranking Global #1!</strong><br/>
          Da kitnet com $150 e o Claude Code aberto até comandar uma inteligência artificial geral de escala trilionária com a <strong>${escapeHtml(state.startupName)}</strong>.
        </p>

        <div class="lm-victory-stats">
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">Valuation Final</div>
            <div class="lm-victory-stat-val" style="color:#4ade80;">${escapeHtml(formatMoney(state.valuation))}</div>
          </div>
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">MMR Competitivo</div>
            <div class="lm-victory-stat-val" style="color:#c4b5fd;">${icon('energy')} ${Math.round(state.mmrScore)}</div>
          </div>
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">Compute Acumulado</div>
            <div class="lm-victory-stat-val" style="color:var(--hx-accent);">${state.computePetaflops.toFixed(0)} PF</div>
          </div>
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">Nível do Founder</div>
            <div class="lm-victory-stat-val">Nv. ${state.level}</div>
          </div>
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">Equity Preservado</div>
            <div class="lm-victory-stat-val" style="color:#fde68a;">${state.equity.toFixed(1)}%</div>
          </div>
          <div class="lm-victory-stat">
            <div class="lm-victory-stat-label">Convergência no Exit</div>
            <div class="lm-victory-stat-val" style="color:#f472b6;">+${nextConv.toLocaleString('pt-BR')}</div>
          </div>
          <div class="lm-victory-stat" title="Legacy Points = ((Valuation × Equity) / 10^7)^0.65 × (1 + 0.2 · ciclo). Gaste em perks permanentes na aba Skills.">
            <div class="lm-victory-stat-label">Legacy Points no Exit</div>
            <div class="lm-victory-stat-val" style="color:var(--hx-accent);">+${legacyPointsForExit(state).toLocaleString('pt-BR')} LP</div>
          </div>
        </div>

        <div class="lm-victory-actions">
          <button type="button" class="lm-btn cosmic" style="padding:13px 22px; font-size:0.95rem;" data-action="victory-prestige">
            ${icon('refresh')} Fazer Exit e fundar a próxima startup
          </button>
          <button type="button" class="lm-btn ghost" style="padding:13px 22px; font-size:0.92rem;" data-action="victory-continue">
            ${icon('car')} Continuar Explorando a Cidade
          </button>
        </div>
      </div>
    `;
  }

  /**
   * @param patch true no refresh periódico: tenta atualizar o DOM no lugar (domPatch) para não
   *              recriar botões a cada 350 ms. Ações do jogador usam render completo.
   */
  private render(patch = false): void {
    if (!this.overlay || !this.state || !this.mode) return;

    const state = this.state;
    const mode = this.mode;
    const meta = this.getHeaderMeta(mode, state);

    let topTabsHtml = '';
    if (mode === 'hq') {
      topTabsHtml = `
        <div class="lm-tabs">
          <button type="button" class="lm-tab-btn${this.hqTab === 'team' ? ' active' : ''}" data-hq-tab="team">${icon('team')} Time (SDRs &amp; Closers)</button>
          <button type="button" class="lm-tab-btn${this.hqTab === 'products' ? ' active' : ''}" data-hq-tab="products">${icon('robot')} IA Stack (Produtos)</button>
          <button type="button" class="lm-tab-btn${this.hqTab === 'office' ? ' active' : ''}" data-hq-tab="office">${icon('hq')} Evoluir Prédio HQ</button>
          <button type="button" class="lm-tab-btn${this.hqTab === 'vc' ? ' active' : ''}" data-hq-tab="vc">${icon('coins')} Leilões de VC</button>
        </div>
      `;
    }

    // Celular: moldura própria (PhoneShell); o conteúdo dos apps vem dos mesmos renderers.
    if (mode === 'phone') {
      const anim = this.phoneAnim && performance.now() < this.phoneAnimUntil ? this.phoneAnim : null;
      if (!anim) this.phoneAnim = null;
      const phoneHtml = iconizeHtml(
        renderPhoneFrame({ state, app: this.phoneApp, bodyHtml: this.renderPhoneApp(state), anim })
      );
      if (patch && patchInPlace(this.overlay, phoneHtml)) return;
      this.overlay.innerHTML = phoneHtml;
      this.bindEvents();
      return;
    }

    let bodyHtml = '';
    switch (mode) {
      case 'home':
        bodyHtml = this.renderHomeContent(state);
        break;
      case 'dealership':
        bodyHtml = this.renderDealershipContent(state);
        break;
      case 'club':
        bodyHtml = this.renderClubContent(state);
        break;
      case 'hq':
        bodyHtml = this.renderHQActiveBody(state);
        break;
      case 'datacenter':
        bodyHtml = this.renderDataCenterContent(state);
        break;
      case 'airport':
        bodyHtml = this.renderAirportContent(state);
        break;
      case 'victory':
        bodyHtml = this.renderVictoryContent(state);
        break;
    }

    const html = `
      <div class="lm-card ${meta.themeClass}" role="dialog" aria-modal="true" aria-label="${escapeHtml(meta.title)}">
        <div class="lm-header">
          <div class="lm-title-group">
            <div class="lm-title-icon">${icon(meta.icon)}</div>
            <div>
              <h3 class="lm-title">${escapeHtml(meta.title)}</h3>
              <div class="lm-subtitle">${escapeHtml(meta.subtitle)}</div>
            </div>
          </div>
          <div class="lm-header-right">
            <span class="lm-cash-pill">${icon('cash')} ${escapeHtml(formatMoney(state.cash))}</span>
            <button type="button" class="lm-close-btn" data-action="close" aria-label="Fechar">${icon('close')}</button>
          </div>
        </div>
        ${topTabsHtml}
        <div class="lm-body">${bodyHtml}</div>
      </div>
    `;

    const finalHtml = iconizeHtml(html);
    if (patch && patchInPlace(this.overlay, finalHtml)) return;
    this.overlay.innerHTML = finalHtml;
    this.bindEvents();
  }

  private bindEvents(): void {
    if (!this.overlay || !this.state) return;
    const state = this.state;

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    // Sub-tabs
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-hq-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.hqTab as HQSubTab | undefined;
        if (next && next !== this.hqTab) {
          this.hqTab = next;
          this.render();
        }
      });
    });

    // Celular: abrir app / voltar / atalho do Cyber
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-phone-app]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.phoneApp as PhoneApp | undefined;
        if (next) this.navigatePhone(next);
      });
    });
    this.overlay.querySelector<HTMLButtonElement>('[data-phone-back]')?.addEventListener('click', () => {
      this.navigatePhone('home');
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="open-cyber"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cb = this.callbacks;
        this.close();
        cb?.onOpenCyber?.();
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-switch-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.switchMode as LandmarkId | undefined;
        if (next) {
          this.mode = next;
          this.lastClubOutcome = null;
          this.render();
        }
      });
    });

    // Carreira: Exit em duas etapas (systems/Convergence.ts)
    this.overlay.querySelector<HTMLButtonElement>('[data-action="career-exit"]')?.addEventListener('click', () => {
      this.careerExitArmed = true;
      this.render();
    });
    this.overlay.querySelector<HTMLButtonElement>('[data-action="career-exit-confirm"]')?.addEventListener('click', () => {
      this.careerExitArmed = false;
      const cb = this.callbacks;
      const res = exitStartup(state);
      if (!res.ok) {
        this.toast('Exit indisponível', res.reason ?? '', { icon: 'lock', tone: 'warn' });
        this.render();
        return;
      }
      this.close();
      cb?.onPrestige(res);
    });

    // Cenário de mercado (systems/Scenario.ts)
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.scenario ?? '';
        if (chooseScenario(state, id)) {
          const sc = SCENARIOS.find((x) => x.id === id);
          this.toast(`Cenário: ${sc?.name ?? ''}`, sc?.desc ?? '', { icon: 'chart' });
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });

    // Rua (systems/Street.ts)
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-street-accept]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (acceptMission(state, btn.dataset.streetAccept ?? '')) {
          this.toast('Missão aceita', 'O ponto está marcado no minimapa. Vá até lá.', { icon: 'pin' });
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-street-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = sendField(state, btn.dataset.streetField ?? '');
        if (res.ok) this.toast('Equipe em campo', 'Ela volta sozinha, mesmo com o jogo fechado.', { icon: 'team' });
        else this.toast('Não deu', res.reason ?? '', { icon: 'alert' });
        this.callbacks?.onStateMutated();
        this.render();
      });
    });
    this.overlay.querySelector<HTMLButtonElement>('[data-street-cancel]')?.addEventListener('click', () => {
      cancelMission(state);
      this.callbacks?.onStateMutated();
      this.render();
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-street-approach]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = attemptMission(state, (btn.dataset.streetApproach ?? 'safe') as Approach);
        if (!res.ok) {
          this.toast('Não deu', res.reason ?? '', { icon: 'alert' });
          return;
        }
        if (res.xp) this.callbacks?.onXp?.(res.xp);
        if (res.success && res.item) {
          const r = RARITY_INFO[res.item.rarity];
          this.toast(`Carga: ${CARGO_INFO[res.item.kind].label} ${r.label}`, 'Leve até a HQ ou sua casa para valer.', { icon: 'briefcase' });
        } else {
          this.toast('A missão falhou', 'Não rolou desta vez. O mural tem outras.', { icon: 'close' });
        }
        this.callbacks?.onStateMutated();
        this.render();
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-street-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.streetRoom as RoomId;
        const res = buildRoom(state, id, computeEconomy(state).totalCashPerSec);
        const def = ROOMS.find((r) => r.id === id);
        if (res.ok && def) {
          this.toast(`${def.name} nível ${state.street.rooms[id]}`, def.desc(state.street.rooms[id]), { icon: 'upgrade' });
          this.callbacks?.onStateMutated();
          this.render();
        } else if (res.reason) {
          this.toast('Não deu', res.reason, { icon: 'alert' });
        }
      });
    });

    // Dilemas (systems/Dilemmas.ts)
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-dilemma-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.dilemmaChoice === '1' ? 1 : 0;
        const res = resolveDilemma(state, choice, computeEconomy(state).totalCashPerSec);
        if (res.ok && res.option) {
          this.toast(res.option.label, res.option.outcome, { icon: 'check' });
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });

    // Conquistas: título e cosméticos (systems/Achievements.ts)
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-feat-title]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (equipTitle(state, btn.dataset.featTitle || null)) {
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-feat-cosmetic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (equipCosmetic(state, btn.dataset.featCosmetic || '', btn.dataset.on === '1')) {
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });

    // Home actions
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-recovery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = buyRecovery(state, btn.dataset.recovery as RecoveryId, computeEconomy(state).totalCashPerSec);
        if (res.ok && res.def) {
          this.toast(res.def.name, `${res.def.desc} (${formatMoney(res.cost ?? 0)}).`, { icon: res.def.icon });
          this.callbacks?.onStateMutated();
          this.render();
        } else if (res.reason) {
          this.toast('Não deu', res.reason, { icon: 'alert' });
        }
      });
    });
    this.overlay.querySelector<HTMLButtonElement>('[data-action="rest-home"]')?.addEventListener('click', () => {
      const res = restAtHome(state);
      this.toast(
        'Descanso Revigorante!',
        `Energia +${res.energyRestored} • Estresse -${res.stressReduced}% (${res.homeName}).`,
        { icon: 'bed' }
      );
      this.callbacks?.onStateMutated();
      this.render();
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="upgrade-home"]')?.addEventListener('click', () => {
      if (upgradeHome(state)) {
        const home = HOMES[state.homeTier] ?? HOMES[0];
        this.toast('Nova Residência!', `Você se mudou para ${home.name}!`, { icon: 'home' });
        this.callbacks?.onStateMutated();
        this.render();
      }
    });

    // Dealership actions
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-car-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const carId = btn.dataset.carId;
        if (!carId) return;
        const res = buyOrEquipCar(state, carId);
        if (res.ok) {
          this.callbacks?.onCarEquipped();
          this.toast(
            res.action === 'bought' ? 'Carro Comprado!' : 'Carro Equipado!',
            `${res.carName ?? carId} pronto na rua! Pressione [F] perto dele para dirigir.`,
            { icon: res.action === 'bought' ? 'car' : 'key', tone: 'success' }
          );
          this.callbacks?.onStateMutated();
          this.render();
        } else if (res.reason) {
          this.toast('Concessionária', res.reason, { icon: 'car' });
        }
      });
    });

    // Club Zero actions
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-club-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.clubAction as ClubAction | undefined;
        if (!act) return;
        const outcome = resolveClubActivity(state, act);
        this.lastClubOutcome = outcome;
        this.toast(outcome.title, outcome.detail, { icon: outcome.icon as IconName | undefined, tone: outcome.tone });
        this.callbacks?.onStateMutated();
        this.render();
      });
    });

    // HQ actions
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-hire-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roleId = btn.dataset.hireRole;
        if (roleId && hireRole(state, roleId)) {
          const role = TEAM_ROLES.find((r) => r.id === roleId);
          this.toast('Novo Talento!', `${role?.name ?? roleId} entrou para o time.`, { icon: 'team' });
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-upgrade-product]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prodId = btn.dataset.upgradeProduct;
        if (prodId && upgradeProduct(state, prodId)) {
          const prod = AI_PRODUCTS.find((p) => p.id === prodId);
          this.toast('IA Stack Evoluída!', `${prod?.name ?? prodId} atualizado.`, { icon: 'robot' });
          this.callbacks?.onStateMutated();
          this.render();
        }
      });
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="upgrade-office"]')?.addEventListener('click', () => {
      if (upgradeOffice(state)) {
        const office = OFFICE_TIERS[state.officeTier] ?? OFFICE_TIERS[0];
        this.toast('Novo Prédio HQ!', `Sua empresa agora opera em ${office.name}!`, { icon: 'hq' });
        this.callbacks?.onStateMutated();
        this.render();
      }
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-vc-round]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roundId = btn.dataset.vcRound;
        const offerIdx = Number(btn.dataset.vcOffer);
        if (!roundId || Number.isNaN(offerIdx)) return;
        const res = acceptVCOffer(state, roundId, offerIdx);
        if (res.ok) {
          this.toast(
            `Term Sheet Assinado — ${res.vcName ?? 'VC'}`,
            `+${formatMoney(res.cash ?? 0)} • -${res.equityCost ?? 0}% Equity • +${res.distBonus ?? 0}x Distribuição!`,
            { icon: 'coins', tone: 'success' }
          );
          this.callbacks?.onStateMutated();
          this.render();
        } else if (res.reason) {
          this.toast('Leilão VC', res.reason, { icon: 'coins', tone: 'warn' });
        }
      });
    });

    // Data Center / Verticals / Singularity
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-vertical-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vId = btn.dataset.verticalId;
        if (!vId) return;
        const res = openVertical(state, vId);
        if (res.ok) {
          this.toast(
            'Vertical Expandida!',
            `${res.verticalName ?? vId} agora está no Nível ${res.level ?? 1}!`,
            { icon: 'valuation' }
          );
          this.callbacks?.onStateMutated();
          this.render();
        } else if (res.reason) {
          this.toast('Império', res.reason, { icon: 'valuation' });
        }
      });
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="train-model"]')?.addEventListener('click', () => {
      const res = startModelTraining(state, getMacroMultipliers().gpuCostMult);
      if (res.ok) {
        this.toast('Treino iniciado', `${res.name ?? 'Novo modelo'} entrou no cluster. 80% do compute vai para o treino até terminar.`, { icon: 'cpu', tone: 'info' });
        this.callbacks?.onStateMutated();
        this.render();
      } else if (res.reason) {
        this.toast('Laboratório', res.reason, { icon: 'cpu', tone: 'warn' });
      }
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="boost-singularity"]')?.addEventListener('click', () => {
      const res = boostSingularity(state);
      if (res.ok) {
        this.callbacks?.onStateMutated();
        if (res.singularityCompleted) {
          this.toast(
            'SINGULARIDADE ALCANÇADA!',
            'Todas as startups rivais foram absorvidas! Você venceu o Ranking Global #1!',
            { icon: 'singularity' }
          );
          this.callbacks?.onSingularityVictory();
        } else {
          this.toast(
            'Convergência Acelerada!',
            `Projeto Singularidade avançou para ${res.progress.toFixed(0)}%!`,
            { icon: 'energy' }
          );
          this.render();
        }
      } else if (res.reason) {
        this.toast('Singularidade', res.reason, { icon: 'singularity' });
      }
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="open-victory"]')?.addEventListener('click', () => {
      const cb = this.callbacks;
      if (cb) {
        this.openSingularityVictory(
          state,
          () => cb.onPrestige(),
          () => cb.onClose()
        );
      }
    });

    // Travel / Rank quick launchers
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="open-travel"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cb = this.callbacks;
        this.close();
        cb?.onOpenTravel();
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="open-rank"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cb = this.callbacks;
        this.close();
        cb?.onOpenRank();
      });
    });

    // Victory screen actions
    this.overlay.querySelector<HTMLButtonElement>('[data-action="victory-prestige"]')?.addEventListener('click', () => {
      const onPrestige = this.victoryOnPrestige ?? this.callbacks?.onPrestige ?? null;
      const res = exitStartup(state);
      this.teardownDom();
      this.mode = null;
      this.state = null;
      this.callbacks = null;
      this.victoryOnPrestige = null;
      this.victoryOnContinue = null;
      onPrestige?.(res);
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="victory-continue"]')?.addEventListener('click', () => {
      this.close();
    });
  }
}
