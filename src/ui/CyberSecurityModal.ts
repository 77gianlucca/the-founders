import { ALIGNMENT_INFO, RIVAL_FOUNDERS, SECURITY_ITEMS, ZONES } from '../game/data';
import { POSTURES, VECTOR_LABEL, postureOf, setPosture, vectorOf, vaultAmount } from '../game/systems/Security';
import type { Posture } from '../game/systems/Security';
import { patchInPlace } from './domPatch';
import { icon, IconName, iconizeHtml } from './icons';
import type { ToastOpts } from './Toasts';
import { hatDealEffectFor } from '../game/systems/Hats';
import {
  buySecurity,
  computeEconomy,
  formatMoney,
  getExposureRisk,
  getHeatReductionPower,
  getSecurityCost,
  getSecurityPower,
  launchInvasion,
  setAlignment,
} from '../game/state';
import { GameState, HatAlignment, RivalFounder, SecurityDef, StatKey, ZoneId } from '../game/types';

export type CyberTab = 'alignment' | 'security' | 'raids';
export type ThreatDefendAction = 'counterhack' | 'bodyguards' | 'bribe_offshore';
export type InvasionVectorId = 'phishing' | 'zeroday' | 'club_mole' | 'ddos';

export interface CyberCallbacks {
  onStateMutated: () => void;
  onToast: (title: string, msg: string, opts?: ToastOpts) => void;
  onClose: () => void;
}

interface AttackVectorMeta {
  id: InvasionVectorId;
  icon: string;
  name: string;
  tagline: string;
  riskLabel: string;
  riskColor: string;
  statKey: StatKey;
  statLabel: string;
  lootMult: number;
  heatBase: number;
  baseChance: number;
  description: string;
}

interface RaidReportView {
  ok: boolean;
  success: boolean;
  title: string;
  targetName: string;
  targetHandle: string;
  vectorLabel: string;
  vectorIcon: string;
  cashStolen: number;
  heatAdded: number;
  message: string;
}

interface DoctrineExtraMeta {
  badgeIcon: IconName;
  shortTitle: string;
  subtitle: string;
  mrrPill: string;
  prisonPill: string;
  attacksPill: string;
  offensePill: string;
  accentHex: string;
  glowRgba: string;
  warningBanner?: string;
}

const DOCTRINE_EXTRA: Record<HatAlignment, DoctrineExtraMeta> = {
  white: {
    badgeIcon: 'dove',
    shortTitle: 'White Hat',
    subtitle: 'Compliance Total & Auditoria Limpa',
    mrrPill: '1.0x MRR',
    prisonPill: 'Risco de Prisão: 0%',
    attacksPill: 'Ataques quase nulos',
    offensePill: 'Invasões desativadas',
    accentHex: '#38bdf8',
    glowRgba: 'rgba(56, 189, 248, 0.22)',
  },
  grey: {
    badgeIcon: 'scale',
    shortTitle: 'Grey Hat',
    subtitle: 'Zona Cinzenta & Inteligência Tática',
    mrrPill: '1.7x MRR',
    prisonPill: 'Risco Gov: Baixo',
    attacksPill: 'Ataques defensáveis',
    offensePill: 'Invade rivais moderadamente',
    accentHex: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.24)',
  },
  black: {
    badgeIcon: 'skull',
    shortTitle: 'Black Hat',
    subtitle: 'Sindicato Sombrio & Lucro Extremo',
    mrrPill: '2.85x MRR',
    prisonPill: 'Estrelas de Procurado + PF!',
    attacksPill: 'Ataques constantes de Black Hats',
    offensePill: 'Invasões brutais de alto lucro',
    accentHex: '#ef4444',
    glowRgba: 'rgba(239, 68, 68, 0.28)',
    warningBanner:
      'ALERTA FEDERAL: Acumular Estrelas de Procurado (Heat) dispara mandados da Polícia Federal e prisão imediata!',
  },
};

const ATTACK_VECTORS: AttackVectorMeta[] = [
  {
    id: 'phishing',
    icon: 'phishing',
    name: 'Phishing de SDR',
    tagline: 'Engenharia social cirúrgica no time comercial rival',
    riskLabel: 'Risco Baixo',
    riskColor: '#34d399',
    statKey: 'pitch',
    statLabel: 'Pitch',
    lootMult: 0.78,
    heatBase: 11,
    baseChance: 0.62,
    description:
      'E-mails clonados e links falsos de CRM para drenar leads quentes e faturas do rival com baixo rastro policial.',
  },
  {
    id: 'zeroday',
    icon: 'explosion',
    name: 'Zero-Day no Cluster',
    tagline: 'Exploit brutal na infraestrutura de GPUs e cofres',
    riskLabel: 'Risco Extremo',
    riskColor: '#f43f5e',
    statKey: 'tech',
    statLabel: 'Tech',
    lootMult: 1.48,
    heatBase: 22,
    baseChance: 0.5,
    description:
      'Invasão profunda de altíssimo lucro nos servidores do alvo. Escala fortemente com Tech e doutrina Black Hat.',
  },
  {
    id: 'club_mole',
    icon: 'glass',
    name: 'Espião na Balada',
    tagline: 'Infiltração VIP em camarotes e reuniões privadas',
    riskLabel: 'Risco Moderado',
    riskColor: '#fbbf24',
    statKey: 'negociacao',
    statLabel: 'Negociação',
    lootMult: 1.08,
    heatBase: 14,
    baseChance: 0.58,
    description:
      'Planta um informante na Club Zero ou nos lounges bilionários para extrair contratos e credenciais sem alerta imediato.',
  },
  {
    id: 'ddos',
    icon: 'energy',
    name: 'Ataque DDoS',
    tagline: 'Paralisia total da API + extorsão em tempo real',
    riskLabel: 'Risco Alto',
    riskColor: '#fb923c',
    statKey: 'distribuicao',
    statLabel: 'Distribuição',
    lootMult: 0.96,
    heatBase: 18,
    baseChance: 0.65,
    description:
      'Enxame de botnets tira o produto rival do ar no pico de vendas e força resgate instantâneo em caixa.',
  },
];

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

function getZoneLabel(zoneId: ZoneId): string {
  return ZONES.find((z) => z.id === zoneId)?.name ?? zoneId;
}

function getWantedStars(govHeat: number): number {
  if (govHeat < 8) return 0;
  return Math.min(5, Math.max(1, Math.ceil(govHeat / 20)));
}

function getHeatStatus(govHeat: number): { label: string; color: string } {
  if (govHeat >= 85) return { label: 'MANDADO FEDERAL ATIVO', color: '#f43f5e' };
  if (govHeat >= 60) return { label: 'PROCURADO PELA PF', color: '#fb7185' };
  if (govHeat >= 35) return { label: 'SOB INVESTIGAÇÃO', color: '#f59e0b' };
  if (govHeat >= 12) return { label: 'MONITORADO', color: '#38bdf8' };
  return { label: 'FICHA LIMPA', color: '#34d399' };
}

function renderStarsMarkup(govHeat: number, compact = false): string {
  const activeCount = getWantedStars(govHeat);
  const critical = activeCount >= 4;
  const cls = compact ? 'cs-stars compact' : 'cs-stars';
  let stars = '';
  for (let i = 1; i <= 5; i++) {
    const isLit = i <= activeCount;
    stars += `<span class="cs-star${isLit ? ' lit' : ''}${isLit && critical ? ' siren' : ''}" aria-hidden="true">★</span>`;
  }
  return `<span class="${cls}" title="Nível de Procurado: ${activeCount}/5 (${Math.round(govHeat)}/100)">${stars}</span>`;
}

function calculateExactBailCost(state: GameState): number {
  const lawyers = state.security['offshore_lawyers'] || 0;
  const baseBail = Math.max(
    2500,
    Math.round(state.cash * 0.22 + state.mrr * 2.2 + state.level * 450)
  );
  return Math.max(1000, Math.round(baseBail * Math.max(0.35, 1 - lawyers * 0.12)));
}

function calculateOffshoreSettlement(state: GameState, cashAtRisk: number, isGov: boolean): number {
  const lawyers = state.security['offshore_lawyers'] || 0;
  const discount = Math.max(0.35, 1 - lawyers * 0.13);
  return Math.max(500, Math.round(cashAtRisk * (isGov ? 0.55 : 0.45) * discount));
}

function computeValuationExposureIndex(state: GameState): number {
  const valPressure = Math.max(0, (Math.log10(Math.max(10_000, state.valuation)) - 4.7) * 26);
  const alignFactor =
    state.alignment === 'black' ? 1.35 : state.alignment === 'grey' ? 0.95 : 0.45;
  const alignFloor = state.alignment === 'black' ? 15 : 0;
  return Math.round(valPressure * alignFactor + alignFloor);
}

function getClampedRiskPercent(state: GameState): number {
  const rawRisk = getExposureRisk(state);
  return Math.max(0, Math.min(100, Math.round(rawRisk)));
}

function ensureCyberStyles(): void {
  if (document.getElementById('founders-cyber-security-styles')) return;
  const style = document.createElement('style');
  style.id = 'founders-cyber-security-styles';
  style.textContent = `
    /* ================================================================
       CYBER SECURITY, ALIGNMENT & INVASIONS MODAL (#cyber-security-modal)
       ================================================================ */
    #cyber-security-modal.cs-overlay {
      position: fixed;
      inset: 0;
      z-index: 1280;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px 16px;
      background: rgba(3, 6, 16, 0.84);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
      animation: csFadeIn 0.18s ease-out;
    }
    @keyframes csFadeIn {
      from { opacity: 0; transform: scale(0.985); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes csSirenStar {
      0%, 100% { color: #ef4444; text-shadow: 0 0 12px rgba(239, 68, 68, 0.95); }
      50% { color: #38bdf8; text-shadow: 0 0 12px rgba(56, 189, 248, 0.95); }
    }
    @keyframes csRedPulse {
      0%, 100% {
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(239, 68, 68, 0.75), 0 0 18px rgba(239, 68, 68, 0.38);
      }
      50% {
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.78), 0 0 0 2px rgba(248, 113, 113, 0.98), 0 0 28px rgba(239, 68, 68, 0.65);
      }
    }
    @keyframes csPoliceBeacon {
      0%, 100% {
        box-shadow: 0 28px 90px rgba(0, 0, 0, 0.9), -24px 0 65px rgba(239, 68, 68, 0.35), 24px 0 65px rgba(37, 99, 235, 0.35);
      }
      50% {
        box-shadow: 0 28px 90px rgba(0, 0, 0, 0.9), -24px 0 65px rgba(37, 99, 235, 0.42), 24px 0 65px rgba(239, 68, 68, 0.42);
      }
    }
    @keyframes csAlertBarPulse {
      0%, 100% { border-color: rgba(239, 68, 68, 0.55); background: rgba(127, 29, 29, 0.28); }
      50% { border-color: rgba(248, 113, 113, 0.92); background: rgba(153, 27, 27, 0.42); }
    }

    #cyber-security-modal .cs-card {
      width: 100%;
      max-width: 980px;
      max-height: calc(100vh - 24px);
      display: flex;
      flex-direction: column;
      background: linear-gradient(162deg, rgba(13, 20, 38, 0.98) 0%, rgba(6, 10, 22, 0.99) 100%);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.26);
      border-radius: 20px;
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(var(--hx-accent-rgb), 0.14) inset;
      overflow: hidden;
    }
    #cyber-security-modal .cs-card.align-white {
      border-color: rgba(56, 189, 248, 0.42);
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.78), 0 0 32px rgba(56, 189, 248, 0.15);
    }
    #cyber-security-modal .cs-card.align-grey {
      border-color: rgba(245, 158, 11, 0.48);
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.78), 0 0 34px rgba(245, 158, 11, 0.16);
    }
    #cyber-security-modal .cs-card.align-black {
      background:
        radial-gradient(circle at 12% 0%, rgba(239, 68, 68, 0.16) 0%, transparent 45%),
        linear-gradient(162deg, rgba(19, 12, 24, 0.98) 0%, rgba(7, 8, 18, 0.99) 100%);
      border-color: rgba(239, 68, 68, 0.56);
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.82), 0 0 40px rgba(239, 68, 68, 0.22);
    }

    #cyber-security-modal .cs-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 20px;
      background: rgba(var(--hx-bg-rgb), 0.9);
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.18);
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    #cyber-security-modal .cs-title-group {
      display: flex;
      align-items: center;
      gap: 11px;
    }
    #cyber-security-modal .cs-title-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.3rem;
      background: rgba(var(--hx-raised-rgb), 0.9);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.26);
    }
    #cyber-security-modal .cs-title {
      margin: 0;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 1.22rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-subtitle {
      font-size: 0.79rem;
      color: var(--hx-text-dim);
      margin-top: 2px;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    #cyber-security-modal .cs-header-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    #cyber-security-modal .cs-cash-pill {
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(52, 211, 153, 0.42);
      color: #6ee7b7;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.83rem;
      font-weight: 800;
    }
    #cyber-security-modal .cs-close-btn {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
      background: rgba(var(--hx-raised-rgb), 0.88);
      color: var(--hx-text-soft);
      font-size: 1rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s, color 0.15s, border-color 0.15s;
    }
    #cyber-security-modal .cs-close-btn:hover {
      background: rgba(244, 63, 94, 0.24);
      border-color: rgba(244, 63, 94, 0.55);
      color: #fda4af;
    }

    #cyber-security-modal .cs-tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      padding: 9px 20px;
      background: rgba(10, 16, 30, 0.92);
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
      flex-shrink: 0;
    }
    #cyber-security-modal .cs-tab-btn {
      padding: 7px 13px;
      border-radius: 9px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      background: rgba(var(--hx-raised-rgb), 0.65);
      color: var(--hx-text-soft);
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    #cyber-security-modal .cs-tab-btn:hover {
      background: rgba(var(--hx-hover-rgb), 0.85);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-tab-btn.active {
      background: linear-gradient(135deg, rgba(var(--hx-accent-rgb), 0.28), rgba(99, 102, 241, 0.32));
      border-color: rgba(var(--hx-accent-rgb), 0.7);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-tab-btn.active.danger-tab {
      background: linear-gradient(135deg, rgba(239, 68, 68, 0.32), rgba(153, 27, 27, 0.42));
      border-color: rgba(248, 113, 113, 0.78);
    }
    #cyber-security-modal .cs-badge {
      padding: 1px 7px;
      border-radius: 999px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.69rem;
      font-weight: 800;
      background: rgba(var(--hx-bg-rgb), 0.85);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.3);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-badge.danger {
      background: rgba(239, 68, 68, 0.25);
      border-color: rgba(248, 113, 113, 0.7);
      color: #fecaca;
    }
    #cyber-security-modal .cs-badge.emerald {
      background: rgba(16, 185, 129, 0.22);
      border-color: rgba(52, 211, 153, 0.55);
      color: #a7f3d0;
    }

    #cyber-security-modal .cs-body {
      padding: 14px 20px 18px;
      max-height: calc(100vh - 150px);
      overflow-y: auto;
      min-height: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* Stars & Wanted Strip */
    .cs-stars {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 1.25rem;
      line-height: 1;
    }
    .cs-stars.compact {
      font-size: 0.92rem;
      gap: 2px;
    }
    .cs-star {
      color: rgba(var(--hx-neutral-rgb), 0.26);
      transition: color 0.2s, text-shadow 0.2s;
    }
    .cs-star.lit {
      color: #facc15;
      text-shadow: 0 0 10px rgba(250, 204, 21, 0.8);
    }
    .cs-star.lit.siren {
      animation: csSirenStar 0.7s ease-in-out infinite;
    }

    #cyber-security-modal .cs-wanted-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      padding: 14px 18px;
      border-radius: 14px;
      background: rgba(var(--hx-bg-rgb), 0.76);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
    }
    #cyber-security-modal .cs-wanted-bar.hot {
      border-color: rgba(239, 68, 68, 0.58);
      background: linear-gradient(135deg, rgba(127, 29, 29, 0.28), rgba(var(--hx-bg-rgb), 0.88));
    }
    #cyber-security-modal .cs-wanted-left {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    #cyber-security-modal .cs-wanted-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    #cyber-security-modal .cs-wanted-label {
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--hx-text-dim);
    }
    #cyber-security-modal .cs-wanted-status {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 0.96rem;
      font-weight: 800;
    }
    #cyber-security-modal .cs-wanted-stats {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    #cyber-security-modal .cs-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      background: rgba(var(--hx-bg-rgb), 0.84);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.26);
      color: var(--hx-text);
      white-space: nowrap;
    }
    #cyber-security-modal .cs-pill.mono {
      font-family: 'JetBrains Mono', monospace;
    }

    #cyber-security-modal .cs-lock-banner {
      padding: 12px 16px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(var(--hx-raised-rgb), 0.78));
      border: 1px solid rgba(251, 191, 36, 0.42);
      color: #fef3c7;
      font-size: 0.84rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }

    /* Doctrine Cards */
    #cyber-security-modal .cs-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
    #cyber-security-modal .cs-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    #cyber-security-modal .cs-doctrine-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 13px;
      padding: 18px 16px;
      border-radius: 16px;
      background: rgba(20, 30, 50, 0.74);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
    }
    #cyber-security-modal .cs-doctrine-card:hover {
      transform: translateY(-2px);
    }
    #cyber-security-modal .cs-doctrine-card.selected {
      border-width: 2px;
    }
    #cyber-security-modal .cs-doctrine-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    #cyber-security-modal .cs-doctrine-icon {
      font-size: 2rem;
      line-height: 1;
    }
    #cyber-security-modal .cs-mrr-tag {
      padding: 4px 10px;
      border-radius: 999px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.82rem;
      font-weight: 900;
      letter-spacing: 0.02em;
    }
    #cyber-security-modal .cs-doctrine-name {
      margin: 6px 0 2px;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.12rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-doctrine-sub {
      font-size: 0.77rem;
      color: var(--hx-text-dim);
      margin-bottom: 8px;
    }
    #cyber-security-modal .cs-doctrine-desc {
      margin: 0;
      font-size: 0.81rem;
      line-height: 1.46;
      color: var(--hx-text-soft);
    }
    #cyber-security-modal .cs-spec-list {
      list-style: none;
      margin: 10px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 0.78rem;
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-spec-list li {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 5px 8px;
      border-radius: 8px;
      background: rgba(var(--hx-bg-rgb), 0.62);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.14);
    }
    #cyber-security-modal .cs-doctrine-warn {
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(153, 27, 27, 0.35);
      border: 1px solid rgba(248, 113, 113, 0.55);
      color: #fecaca;
      font-size: 0.75rem;
      font-weight: 700;
      line-height: 1.38;
    }

    /* Exposure Meter Hero */
    #cyber-security-modal .cs-exposure-box {
      padding: 18px 20px;
      border-radius: 16px;
      background: linear-gradient(150deg, rgba(var(--hx-bg-rgb), 0.92), rgba(11, 18, 34, 0.96));
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    #cyber-security-modal .cs-exposure-box.critical {
      animation: csAlertBarPulse 1.6s ease-in-out infinite;
    }
    #cyber-security-modal .cs-exposure-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    #cyber-security-modal .cs-exposure-metrics {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
    }
    #cyber-security-modal .cs-metric-tile {
      padding: 10px 12px;
      border-radius: 11px;
      background: rgba(var(--hx-bg-rgb), 0.75);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.18);
    }
    #cyber-security-modal .cs-metric-k {
      font-size: 0.71rem;
      color: var(--hx-text-dim);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: 700;
    }
    #cyber-security-modal .cs-metric-v {
      margin-top: 3px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.02rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-meter-track {
      width: 100%;
      height: 14px;
      border-radius: 999px;
      background: rgba(var(--hx-bg-rgb), 0.95);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      overflow: hidden;
    }
    #cyber-security-modal .cs-meter-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.3s ease;
    }
    #cyber-security-modal .cs-danger-callout {
      padding: 10px 13px;
      border-radius: 11px;
      background: rgba(239, 68, 68, 0.18);
      border: 1px solid rgba(248, 113, 113, 0.6);
      color: #fecaca;
      font-size: 0.82rem;
      font-weight: 700;
      line-height: 1.42;
    }
    #cyber-security-modal .cs-safe-callout {
      padding: 9px 13px;
      border-radius: 11px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.42);
      color: #a7f3d0;
      font-size: 0.8rem;
      font-weight: 600;
    }

    /* Security Item Cards */
    #cyber-security-modal .cs-sec-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 11px;
      padding: 16px;
      border-radius: 15px;
      background: rgba(22, 33, 55, 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
    }
    #cyber-security-modal .cs-sec-card.escort-highlight {
      border-color: rgba(var(--hx-accent-rgb), 0.45);
      background: linear-gradient(150deg, rgba(var(--hx-accent-rgb), 0.12), rgba(22, 33, 55, 0.82));
    }
    #cyber-security-modal .cs-sec-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }
    #cyber-security-modal .cs-sec-title {
      margin: 0;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1rem;
      font-weight: 800;
      color: var(--hx-text);
      display: flex;
      align-items: center;
      gap: 7px;
    }
    #cyber-security-modal .cs-sec-desc {
      margin: 4px 0 0;
      font-size: 0.8rem;
      color: var(--hx-text-soft);
      line-height: 1.42;
    }
    #cyber-security-modal .cs-pips {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 6px;
    }
    #cyber-security-modal .cs-pip {
      width: 11px;
      height: 11px;
      border-radius: 999px;
      background: rgba(var(--hx-neutral-rgb), 0.22);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.35);
    }
    #cyber-security-modal .cs-pip.on {
      background: var(--hx-accent);
      border-color: var(--hx-accent-2);
      box-shadow: 0 0 8px rgba(var(--hx-accent-rgb), 0.75);
    }
    #cyber-security-modal .cs-level-bar {
      width: 100%;
      height: 6px;
      border-radius: 999px;
      background: rgba(var(--hx-bg-rgb), 0.85);
      overflow: hidden;
    }
    #cyber-security-modal .cs-level-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--hx-accent), var(--hx-accent-2));
    }

    /* Raids Tab */
    #cyber-security-modal .cs-white-lock {
      text-align: center;
      padding: 36px 24px;
      border-radius: 18px;
      background:
        radial-gradient(circle at 50% 10%, rgba(56, 189, 248, 0.16), transparent 55%),
        rgba(var(--hx-bg-rgb), 0.78);
      border: 1px solid rgba(56, 189, 248, 0.36);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    #cyber-security-modal .cs-white-lock h3 {
      margin: 0;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 1.24rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-white-lock p {
      margin: 0;
      max-width: 560px;
      font-size: 0.87rem;
      line-height: 1.5;
      color: var(--hx-text-soft);
    }

    #cyber-security-modal .cs-section-label {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 0.88rem;
      font-weight: 800;
      color: var(--hx-text);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    #cyber-security-modal .cs-rivals-list {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      max-height: 170px;
      overflow-y: auto;
      padding-right: 4px;
    }
    #cyber-security-modal .cs-rival-card {
      text-align: left;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(18, 28, 48, 0.78);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      color: var(--hx-text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 3px;
      transition: border-color 0.14s, background 0.14s, transform 0.14s;
    }
    #cyber-security-modal .cs-rival-card:hover {
      border-color: rgba(248, 113, 113, 0.55);
      background: rgba(var(--hx-raised-rgb), 0.92);
    }
    #cyber-security-modal .cs-rival-card.active {
      border-color: #f43f5e;
      background: linear-gradient(145deg, rgba(239, 68, 68, 0.22), rgba(20, 28, 48, 0.94));
      box-shadow: 0 0 18px rgba(239, 68, 68, 0.22);
    }
    #cyber-security-modal .cs-rival-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    #cyber-security-modal .cs-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      flex-shrink: 0;
    }

    #cyber-security-modal .cs-vectors-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    #cyber-security-modal .cs-vector-card {
      text-align: left;
      padding: 9px 12px;
      border-radius: 11px;
      background: rgba(18, 28, 48, 0.78);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      color: var(--hx-text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: border-color 0.15s, background 0.15s;
    }
    #cyber-security-modal .cs-vector-card:hover {
      border-color: rgba(251, 191, 36, 0.55);
    }
    #cyber-security-modal .cs-vector-card.active {
      border-color: #f59e0b;
      background: linear-gradient(145deg, rgba(245, 158, 11, 0.2), rgba(20, 28, 48, 0.95));
      box-shadow: 0 0 18px rgba(245, 158, 11, 0.2);
    }

    #cyber-security-modal .cs-launch-panel {
      padding: 11px 14px;
      border-radius: 13px;
      background: rgba(var(--hx-bg-rgb), 0.86);
      border: 1px solid rgba(239, 68, 68, 0.35);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      flex-shrink: 0;
    }

    #cyber-security-modal .cs-raid-report {
      padding: 14px 16px;
      border-radius: 14px;
      border: 1px solid rgba(52, 211, 153, 0.55);
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(var(--hx-bg-rgb), 0.9));
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    #cyber-security-modal .cs-raid-report.failed {
      border-color: rgba(244, 63, 94, 0.62);
      background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(var(--hx-bg-rgb), 0.92));
    }

    /* Buttons */
    #cyber-security-modal .cs-btn {
      padding: 10px 16px;
      border-radius: 11px;
      border: none;
      font-size: 0.84rem;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      transition: transform 0.12s, filter 0.14s, opacity 0.14s;
    }
    #cyber-security-modal .cs-btn:hover:not(:disabled) {
      filter: brightness(1.09);
      transform: translateY(-1px);
    }
    #cyber-security-modal .cs-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    #cyber-security-modal .cs-btn.full {
      width: 100%;
    }
    #cyber-security-modal .cs-btn.sky {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-btn.amber {
      background: linear-gradient(135deg, #f59e0b, #ea580c);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-btn.danger {
      background: linear-gradient(135deg, #ef4444, #b91c1c);
      color: var(--hx-text);
      box-shadow: 0 6px 20px rgba(239, 68, 68, 0.35);
    }
    #cyber-security-modal .cs-btn.emerald {
      background: linear-gradient(135deg, #10b981, #059669);
      color: var(--hx-text);
    }
    #cyber-security-modal .cs-btn.ghost {
      background: rgba(var(--hx-raised-rgb), 0.85);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.3);
      color: var(--hx-text);
    }

    /* ================================================================
       PULSING GTA RED ALERT THREAT BANNER (.cs-threat-banner / .cyber-threat-banner)
       ================================================================ */
    .cs-threat-banner,
    .cyber-threat-banner {
      position: fixed;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1180;
      width: min(468px, calc(100vw - 680px));
      min-width: 340px;
      max-width: 480px;
      padding: 8px 12px;
      border-radius: 13px;
      background:
        linear-gradient(135deg, rgba(127, 29, 29, 0.94) 0%, rgba(28, 10, 22, 0.96) 55%, rgba(var(--hx-bg-rgb), 0.96) 100%);
      border: 1px solid rgba(248, 113, 113, 0.88);
      color: var(--hx-text);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      pointer-events: auto;
      animation: csRedPulse 1.15s ease-in-out infinite;
    }
    .cs-threat-banner.gov {
      background:
        linear-gradient(135deg, rgba(127, 29, 29, 0.95) 0%, rgba(var(--hx-bg-rgb), 0.97) 50%, rgba(30, 58, 138, 0.94) 100%);
      border-color: rgba(96, 165, 250, 0.85);
    }
    .cs-threat-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: nowrap;
    }
    .cs-threat-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(239, 68, 68, 0.34);
      border: 1px solid rgba(252, 165, 165, 0.75);
      color: #fee2e2;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .cs-threat-timer {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11.5px;
      font-weight: 900;
      color: #fef08a;
      background: rgba(0, 0, 0, 0.45);
      padding: 2px 7px;
      border-radius: 6px;
      border: 1px solid rgba(250, 204, 21, 0.55);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .cs-threat-mid {
      margin-top: 5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .cs-threat-attacker {
      font-family: 'Space Grotesk', sans-serif;
      font-size: 12px;
      font-weight: 800;
      color: var(--hx-text);
      line-height: 1.2;
    }
    .cs-threat-risk {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      font-weight: 800;
      color: #fca5a5;
      white-space: nowrap;
    }
    .cs-threat-auto { font-size: 11px; line-height: 1.35; color: var(--hx-text-dim); }
    .cs-threat-auto b { color: var(--hx-text); }
    .cs-posture { display: flex; flex-direction: column; gap: 8px; padding: 12px; margin-bottom: 12px; background: rgba(255,255,255,.03); box-shadow: inset 0 0 0 1px var(--hx-line); }
    .cs-posture-head { font-size: 12px; color: var(--hx-text-dim); }
    .cs-posture-head b { color: var(--hx-text); }
    .cs-posture-head svg { width: 14px; height: 14px; vertical-align: -2px; }
    .cs-posture-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .cs-posture-btn { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; background: rgba(255,255,255,.04); box-shadow: inset 0 0 0 1px var(--hx-line); }
    .cs-posture-btn:hover, .cs-posture-btn:focus-visible { box-shadow: inset 0 0 0 1px var(--hx-accent); }
    .cs-posture-btn.on { background: rgba(var(--hx-accent-rgb), .14); box-shadow: inset 0 0 0 1px var(--hx-accent); }
    .cs-posture-name { font: 800 12px/1.2 'JetBrains Mono', monospace; color: var(--hx-text); }
    .cs-posture-fx { font-size: 11px; color: #86efac; line-height: 1.3; }
    .cs-posture-weak { font-size: 11px; color: #fca5a5; line-height: 1.3; }
    .cs-posture-note { font-size: 11px; color: var(--hx-text-dim); line-height: 1.4; }
    @media (max-width: 560px) { .cs-posture-row { grid-template-columns: 1fr; } }
    .cs-threat-progress {
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.48);
      overflow: hidden;
      margin: 6px 0 7px;
    }
    .cs-threat-progress-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #facc15, #ef4444);
      transition: width 0.16s linear;
    }
    .cs-threat-actions {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
    }
    .cs-threat-btn {
      padding: 5px 7px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(var(--hx-bg-rgb), 0.84);
      color: var(--hx-text);
      font-size: 11px;
      font-weight: 800;
      line-height: 1.2;
      text-align: center;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 3px;
      min-width: 0;
      transition: transform 0.12s, background 0.14s, border-color 0.14s;
    }
    .cs-threat-btn:hover {
      transform: translateY(-1px);
      background: rgba(var(--hx-raised-rgb), 0.96);
      border-color: rgba(255, 255, 255, 0.52);
    }
    .cs-threat-btn.hack {
      border-color: rgba(var(--hx-accent-rgb), 0.65);
      background: linear-gradient(135deg, rgba(var(--hx-accent-rgb), 0.3), rgba(var(--hx-bg-rgb), 0.9));
    }
    .cs-threat-btn.guard {
      border-color: rgba(52, 211, 153, 0.65);
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(var(--hx-bg-rgb), 0.9));
    }
    .cs-threat-btn.offshore {
      border-color: rgba(251, 191, 36, 0.68);
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(var(--hx-bg-rgb), 0.9));
    }

    /* ================================================================
       FEDERAL PRISON OVERLAY (.cs-jail-overlay)
       ================================================================ */
    .cs-jail-overlay {
      position: fixed;
      inset: 0;
      z-index: 1350;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      pointer-events: auto;
      background:
        repeating-linear-gradient(
          90deg,
          rgba(var(--hx-bg-rgb), 0.88) 0px,
          rgba(var(--hx-bg-rgb), 0.88) 54px,
          rgba(var(--hx-hover-rgb), 0.92) 54px,
          rgba(var(--hx-raised-rgb), 0.94) 64px
        ),
        rgba(2, 6, 23, 0.9);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
    }
    .cs-jail-card {
      width: 100%;
      max-width: 560px;
      padding: 28px 26px;
      border-radius: 22px;
      background: linear-gradient(165deg, rgba(var(--hx-bg-rgb), 0.97) 0%, rgba(10, 8, 22, 0.99) 100%);
      border: 2px solid rgba(239, 68, 68, 0.72);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      animation: csPoliceBeacon 1.4s ease-in-out infinite;
    }
    .cs-jail-stamp {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 14px;
      border-radius: 999px;
      background: rgba(239, 68, 68, 0.24);
      border: 1px solid rgba(248, 113, 113, 0.75);
      color: #fecaca;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.75rem;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .cs-jail-title {
      margin: 0;
      font-family: 'Space Grotesk', sans-serif;
      font-size: clamp(1.3rem, 2.8vw, 1.65rem);
      font-weight: 900;
      line-height: 1.18;
      color: var(--hx-text);
    }
    .cs-jail-desc {
      margin: 0;
      font-size: 0.86rem;
      line-height: 1.5;
      color: var(--hx-text-soft);
      max-width: 460px;
    }
    .cs-jail-clock {
      font-family: 'JetBrains Mono', monospace;
      font-size: 2.6rem;
      font-weight: 900;
      letter-spacing: 0.04em;
      color: #fef08a;
      text-shadow: 0 0 22px rgba(250, 204, 21, 0.45);
      line-height: 1;
    }
    .cs-jail-meta {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      flex-wrap: wrap;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
      color: var(--hx-text-dim);
    }
    .cs-jail-bail-btn {
      width: 100%;
      padding: 13px 18px;
      border-radius: 13px;
      border: none;
      background: linear-gradient(135deg, #f59e0b, #ea580c);
      color: var(--hx-text);
      font-size: 0.95rem;
      font-weight: 900;
      cursor: pointer;
      box-shadow: 0 10px 28px rgba(245, 158, 11, 0.35);
      transition: transform 0.13s, filter 0.15s;
    }
    .cs-jail-bail-btn:hover {
      filter: brightness(1.08);
      transform: translateY(-1px);
    }
    /* Banner/prisão vivem fora de .cs-overlay: sem o foco global dos modais. */
    .cs-threat-btn:focus-visible,
    .cs-jail-bail-btn:focus-visible {
      outline: 2px solid var(--hx-accent);
      outline-offset: 2px;
    }

    @media (max-width: 1120px) {
      .cs-threat-banner,
      .cyber-threat-banner {
        top: auto;
        bottom: 72px;
        width: min(520px, calc(100vw - 24px));
        min-width: 0;
        max-width: 520px;
      }
    }

    @media (max-width: 820px) {
      #cyber-security-modal .cs-grid-3,
      #cyber-security-modal .cs-grid-2,
      #cyber-security-modal .cs-exposure-metrics,
      #cyber-security-modal .cs-rivals-list,
      #cyber-security-modal .cs-vectors-grid,
      .cs-threat-actions {
        grid-template-columns: 1fr;
      }
    }
  `;
  document.head.appendChild(style);
}

const threatCallbackMap = new WeakMap<HTMLElement, (action: ThreatDefendAction) => void>();
const threatInitialDurationMap = new WeakMap<HTMLElement, number>();
const jailCallbackMap = new WeakMap<HTMLElement, () => void>();

export function renderThreatBanner(
  container: HTMLElement,
  state: GameState,
  onDefend: (action: ThreatDefendAction) => void
): void {
  ensureCyberStyles();
  const threat = state.activeThreat;

  if (!threat) {
    if (container.dataset.threatId) {
      container.innerHTML = '';
      delete container.dataset.threatId;
      threatInitialDurationMap.delete(container);
    }
    return;
  }

  threatCallbackMap.set(container, onDefend);

  const isGov = threat.kind === 'gov_raid';
  const bodyguardCount = state.security['bodyguard'] || 0;
  const settlementCost = calculateOffshoreSettlement(state, threat.cashAtRisk, isGov);
  const timeDisplay = `${Math.max(0, threat.timeLeft).toFixed(1)}s`;
  const riskDisplay = formatMoney(threat.cashAtRisk);
  const settlementDisplay = formatMoney(settlementCost);

  const prevInitial = threatInitialDurationMap.get(container);
  const initialDur =
    prevInitial && container.dataset.threatId === threat.id
      ? Math.max(prevInitial, threat.timeLeft, 1)
      : Math.max(threat.timeLeft, 12);

  if (container.dataset.threatId !== threat.id || !container.querySelector('.cs-threat-banner')) {
    container.dataset.threatId = threat.id;
    threatInitialDurationMap.set(container, initialDur);

    const severityStars = '★'.repeat(Math.max(1, Math.min(5, Math.round(threat.severity))));
    const headerLabel = isGov
      ? `${icon('police')} OPERAÇÃO POLÍCIA FEDERAL — MANDADO ATIVO`
      : `${icon('siren')} ALERTA VERMELHO — INVASÃO EM ANDAMENTO`;

    container.innerHTML = iconizeHtml(`
      <div class="cs-threat-banner cyber-threat-banner${isGov ? ' gov' : ''}" role="alert" aria-live="assertive">
        <div class="cs-threat-top">
          <span class="cs-threat-badge">${headerLabel}</span>
          <span class="cs-threat-timer">${icon('clock')} <span data-role="threat-timer">${escapeHtml(timeDisplay)}</span></span>
        </div>
        <div class="cs-threat-mid">
          <div class="cs-threat-attacker">
            ${icon('target')} <span data-role="threat-attacker">${escapeHtml(threat.attackerName)}</span>
            <span style="color:#facc15; font-size:11px; margin-left:4px;">${escapeHtml(severityStars)}</span>
          </div>
          <div class="cs-threat-risk">
            Caixa em Risco: <span data-role="threat-risk">${escapeHtml(riskDisplay)}</span>
          </div>
        </div>
        ${
          isGov
            ? ''
            : `<div class="cs-threat-auto">Vetor: <b>${escapeHtml(VECTOR_LABEL[vectorOf(threat)])}</b> · sua postura: <b>${escapeHtml(POSTURES.find((p) => p.id === postureOf(state))?.label ?? '')}</b>. Se ninguém responder, a defesa resolve sozinha e o cofre protege parte do caixa. Responder dá bônus.</div>`
        }
        <div class="cs-threat-progress">
          <div class="cs-threat-progress-fill" data-role="threat-progress" style="width:100%"></div>
        </div>
        <div class="cs-threat-actions">
          <button type="button" class="cs-threat-btn hack" data-defend="counterhack">
            ${icon('terminal')} Contra-Hackear
          </button>
          <button type="button" class="cs-threat-btn guard" data-defend="bodyguards">
            ${icon('bodyguard')} Acionar Escolta 3D <span data-role="threat-bg-count">(${bodyguardCount}/4)</span>
          </button>
          <button type="button" class="cs-threat-btn offshore" data-defend="bribe_offshore">
            ${icon('scale')} Offshore / Limpar Logs <span data-role="threat-law-cost">(${escapeHtml(settlementDisplay)})</span>
          </button>
        </div>
      </div>
    `);

    container.querySelectorAll<HTMLButtonElement>('[data-defend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.defend as ThreatDefendAction | undefined;
        const cb = threatCallbackMap.get(container);
        if (action && cb) {
          cb(action);
        }
      });
    });
  }

  // Smooth incremental DOM updates while timer ticks
  const timerEl = container.querySelector<HTMLElement>('[data-role="threat-timer"]');
  if (timerEl && timerEl.textContent !== timeDisplay) timerEl.textContent = timeDisplay;

  const riskEl = container.querySelector<HTMLElement>('[data-role="threat-risk"]');
  if (riskEl) riskEl.textContent = riskDisplay;

  const progressEl = container.querySelector<HTMLElement>('[data-role="threat-progress"]');
  if (progressEl) {
    const pct = Math.max(0, Math.min(100, (threat.timeLeft / initialDur) * 100));
    progressEl.style.width = `${pct.toFixed(1)}%`;
  }

  const bgEl = container.querySelector<HTMLElement>('[data-role="threat-bg-count"]');
  if (bgEl) bgEl.textContent = `(${bodyguardCount}/4)`;

  const lawEl = container.querySelector<HTMLElement>('[data-role="threat-law-cost"]');
  if (lawEl) lawEl.textContent = `(${settlementDisplay})`;
}

export function renderJailOverlay(
  container: HTMLElement,
  state: GameState,
  onPayBail: () => void
): void {
  ensureCyberStyles();

  if (state.jailSeconds <= 0) {
    if (container.dataset.jailActive) {
      container.innerHTML = '';
      delete container.dataset.jailActive;
    }
    return;
  }

  jailCallbackMap.set(container, onPayBail);

  const secsLeft = Math.max(1, Math.ceil(state.jailSeconds));
  const bailCost = calculateExactBailCost(state);
  const canAffordBail = state.cash >= bailCost;
  const lawyerLvl = state.security['offshore_lawyers'] || 0;

  if (!container.dataset.jailActive || !container.querySelector('.cs-jail-overlay')) {
    container.dataset.jailActive = '1';

    container.innerHTML = iconizeHtml(`
      <div class="cs-jail-overlay" role="dialog" aria-modal="true" aria-label="Prisão Federal">
        <div class="cs-jail-card">
          <span class="cs-jail-stamp">${icon('siren')} MANDADO CUMPRIDO • OPERAÇÃO BLACK HAT</span>
          <h2 class="cs-jail-title">${icon('police')} PRESO PELA POLÍCIA FEDERAL — Operação Black Hat</h2>
          <p class="cs-jail-desc">
            A Receita e a Polícia Federal congelaram suas operações após suas Estrelas de Procurado dispararem.
            Aguarde a pena terminar ou acione imediatamente sua banca de advogados offshore para pagar fiança!
          </p>
          <div class="cs-jail-clock" data-role="jail-clock">${secsLeft}s</div>
          <div class="cs-jail-meta">
            <span>Caixa Atual: <strong style="color:#6ee7b7;" data-role="jail-cash">${escapeHtml(formatMoney(state.cash))}</strong></span>
            <span>•</span>
            <span>Fiança: <strong style="color:#fcd34d;" data-role="jail-bail">${escapeHtml(formatMoney(bailCost))}</strong></span>
            ${lawyerLvl > 0 ? `<span>• ${icon('scale')} Desconto Offshore Nv.${lawyerLvl}</span>` : ''}
          </div>
          <button type="button" class="cs-jail-bail-btn" data-action="pay-bail">
            ${icon('moneyOut')} <span data-role="bail-label">Pagar Fiança &amp; Advogados Offshore (${escapeHtml(formatMoney(bailCost))})</span>
          </button>
        </div>
      </div>
    `);

    container.querySelector<HTMLButtonElement>('[data-action="pay-bail"]')?.addEventListener('click', () => {
      const cb = jailCallbackMap.get(container);
      cb?.();
    });
  }

  const clockEl = container.querySelector<HTMLElement>('[data-role="jail-clock"]');
  if (clockEl) clockEl.textContent = `${secsLeft}s`;

  const cashEl = container.querySelector<HTMLElement>('[data-role="jail-cash"]');
  if (cashEl) cashEl.textContent = formatMoney(state.cash);

  const bailEl = container.querySelector<HTMLElement>('[data-role="jail-bail"]');
  if (bailEl) bailEl.textContent = formatMoney(bailCost);

  const bailBtn = container.querySelector<HTMLButtonElement>('[data-action="pay-bail"]');
  const bailLabel = container.querySelector<HTMLElement>('[data-role="bail-label"]');
  if (bailBtn && bailLabel) {
    const label = canAffordBail
      ? `Pagar Fiança & Advogados Offshore (${formatMoney(bailCost)})`
      : `Caixa insuficiente para Fiança (${formatMoney(bailCost)})`;
    if (bailLabel.textContent !== label) bailLabel.textContent = label;
    bailBtn.style.opacity = canAffordBail ? '1' : '0.68';
  }
}

export class CyberSecurityModal {
  public static readonly renderThreatBanner = renderThreatBanner;
  public static readonly renderJailOverlay = renderJailOverlay;

  private overlay: HTMLDivElement | null = null;
  private activeTab: CyberTab = 'alignment';
  private state: GameState | null = null;
  private callbacks: CyberCallbacks | null = null;

  private selectedRivalId: string = RIVAL_FOUNDERS[0]?.id ?? '';
  private selectedVectorId: InvasionVectorId = 'phishing';
  private lastRaidReport: RaidReportView | null = null;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen()) {
      this.close();
    }
  };

  public open(
    initialTab: CyberTab,
    state: GameState,
    callbacks: CyberCallbacks
  ): void {
    ensureCyberStyles();
    this.teardownDom();

    this.activeTab = initialTab;
    this.state = state;
    this.callbacks = callbacks;

    if (!this.selectedRivalId && RIVAL_FOUNDERS.length > 0) {
      this.selectedRivalId = RIVAL_FOUNDERS[0].id;
    }

    const overlay = document.createElement('div');
    overlay.id = 'cyber-security-modal';
    overlay.className = 'cs-overlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.close();
      }
    });

    this.overlay = overlay;
    document.body.appendChild(overlay);
    window.addEventListener('keydown', this.handleKeyDown);
    this.render();
  }

  public refresh(state: GameState): void {
    if (!this.isOpen() || !this.overlay) return;
    this.state = state;
    const prevBodyScroll = this.overlay.querySelector<HTMLElement>('.cs-body')?.scrollTop ?? 0;
    const prevRivalsScroll = this.overlay.querySelector<HTMLElement>('.cs-rivals-list')?.scrollTop ?? 0;
    this.render(true);
    const body = this.overlay.querySelector<HTMLElement>('.cs-body');
    if (body) body.scrollTop = prevBodyScroll;
    const rivalsList = this.overlay.querySelector<HTMLElement>('.cs-rivals-list');
    if (rivalsList) rivalsList.scrollTop = prevRivalsScroll;
  }

  public close(): void {
    if (!this.overlay) return;
    const onClose = this.callbacks?.onClose;
    this.teardownDom();
    this.state = null;
    this.callbacks = null;
    onClose?.();
  }

  public isOpen(): boolean {
    return this.overlay !== null;
  }

  private teardownDom(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  private renderAlignmentTab(state: GameState): string {
    const heat = Math.max(0, Math.min(100, Math.round(state.govHeat)));
    const heatStatus = getHeatStatus(heat);
    const canSwitch = state.level >= 10;
    const hats: HatAlignment[] = ['white', 'grey', 'black'];

    const cardsHtml = hats
      .map((hat) => {
        const info = ALIGNMENT_INFO[hat];
        const extra = DOCTRINE_EXTRA[hat];
        const isActive = state.alignment === hat;
        const mrrMultText = `${info.mrrMult.toFixed(hat === 'black' ? 2 : 1)}x MRR`;

        let btnClass = 'sky';
        if (hat === 'grey') btnClass = 'amber';
        if (hat === 'black') btnClass = 'danger';

        const btnLabel = isActive
          ? `${icon('check')} Doutrina Ativa (${extra.shortTitle})`
          : !canSwitch
            ? `${icon('lock')} Desbloqueia no Nível 10`
            : hat === 'black'
              ? `${icon('skull')} Assumir Black Hat`
              : `Adotar ${extra.shortTitle}`;

        return `
          <article
            class="cs-doctrine-card${isActive ? ' selected' : ''}"
            style="border-color:${isActive ? extra.accentHex : 'rgba(var(--hx-neutral-rgb), 0.22)'}; box-shadow:${isActive ? `0 0 26px ${extra.glowRgba}` : 'none'};"
          >
            <div>
              <div class="cs-doctrine-top">
                <span class="cs-doctrine-icon">${icon(extra.badgeIcon)}</span>
                <span
                  class="cs-mrr-tag"
                  style="background:${extra.glowRgba}; color:${extra.accentHex}; border:1px solid ${extra.accentHex};"
                >
                  ${escapeHtml(mrrMultText)}
                </span>
              </div>

              <h3 class="cs-doctrine-name">${escapeHtml(extra.shortTitle)}</h3>
              <div class="cs-doctrine-sub">${escapeHtml(extra.subtitle)}</div>
              <p class="cs-doctrine-desc">${escapeHtml(info.description)}</p>

              <ul class="cs-spec-list">
                <li>${icon('mrr')} <strong>Receita:</strong> ${escapeHtml(extra.mrrPill)}</li>
                <li>${icon('police')} <strong>Prisão:</strong> ${escapeHtml(extra.prisonPill)}</li>
                <li>${icon('swords')} <strong>Defesa:</strong> ${escapeHtml(extra.attacksPill)}</li>
                <li>${icon('target')} <strong>Ofensiva:</strong> ${escapeHtml(extra.offensePill)}</li>
                <li>${icon('handshake')} <strong>Negociações:</strong> ${escapeHtml(hatDealEffectFor(hat).label.replace(/^[^:]+:\s*/, ''))}</li>
              </ul>

              ${
                extra.warningBanner
                  ? `<div class="cs-doctrine-warn" style="margin-top:10px;">${icon('alert')} ${escapeHtml(extra.warningBanner)}</div>`
                  : ''
              }
            </div>

            <button
              type="button"
              class="cs-btn full ${isActive ? 'ghost' : btnClass}"
              data-select-alignment="${hat}"
              ${isActive || !canSwitch ? 'disabled' : ''}
            >
              ${btnLabel}
            </button>
          </article>
        `;
      })
      .join('');

    return `
      <div class="cs-wanted-bar${heat >= 50 ? ' hot' : ''}">
        <div class="cs-wanted-left">
          <div>
            <div class="cs-wanted-label">Nível de Procurado (Wanted Heat)</div>
            <div style="margin-top:4px;">${renderStarsMarkup(heat, false)}</div>
          </div>
          <div class="cs-wanted-meta">
            <span class="cs-wanted-status" style="color:${heatStatus.color};">${escapeHtml(heatStatus.label)}</span>
            <span style="font-size:0.78rem; color:var(--hx-text-dim); font-family:'JetBrains Mono',monospace;">
              Heat Federal: ${heat}/100
            </span>
          </div>
        </div>
        <div class="cs-wanted-stats">
          <span class="cs-pill mono" style="color:#6ee7b7;">${icon('shield')} Bloqueados: ${state.raidsBlocked}</span>
          <span class="cs-pill mono" style="color:#fca5a5;">${icon('skull')} Invasões: ${state.successfulRaids}</span>
        </div>
      </div>

      ${
        !canSwitch
          ? `
            <div class="cs-lock-banner">
              <span>${icon('lock')} <strong>Troca de Doutrina bloqueada:</strong> Alcance o <strong>Nível 10</strong> para escolher entre White Hat, Grey Hat ou Black Hat.</span>
              <span class="cs-pill mono" style="color:#fde68a;">Nível Atual: ${state.level}/10</span>
            </div>
          `
          : ''
      }

      <div class="cs-grid-3">${cardsHtml}</div>
    `;
  }

  private renderPostureCard(state: GameState): string {
    const cur = postureOf(state);
    const vault = vaultAmount(computeEconomy(state).totalCashPerSec);
    return `
      <div class="cs-posture">
        <div class="cs-posture-head">${icon('shield')} <b>Postura de defesa</b> · ataques sem resposta se resolvem sozinhos</div>
        <div class="cs-posture-row">
          ${POSTURES.map(
            (p) => `<button type="button" class="cs-posture-btn${p.id === cur ? ' on' : ''}" data-posture="${p.id}">
              <span class="cs-posture-name">${escapeHtml(p.label)}</span>
              <span class="cs-posture-fx">${escapeHtml(p.blocks)}</span>
              <span class="cs-posture-weak">${escapeHtml(p.weak)}</span>
            </button>`
          ).join('')}
        </div>
        <div class="cs-posture-note">Nenhuma postura cobre tudo: varie para os rivais não aprenderem. Cofre: ${escapeHtml(formatMoney(vault))} do caixa nunca é roubado; cada ataque leva no máximo 10% do que passar disso.</div>
      </div>`;
  }

  private renderSecurityTab(state: GameState): string {
    const secPower = Math.round(getSecurityPower(state));
    const exposureRiskPct = getClampedRiskPercent(state);
    const valExposure = computeValuationExposureIndex(state);
    const bodyguards = state.security['bodyguard'] || 0;
    const bodyguardDef = SECURITY_ITEMS.find((s) => s.id === 'bodyguard');
    const maxBodyguards = bodyguardDef?.maxLevel ?? 4;

    const totalHeatReduction = getHeatReductionPower(state);

    const isCritical = exposureRiskPct >= 60 || (valExposure > secPower + 25 && state.valuation >= 300_000);
    const isWarning = !isCritical && exposureRiskPct >= 32;

    const riskColor = isCritical ? '#f43f5e' : isWarning ? '#f59e0b' : '#34d399';
    const riskLabel = isCritical ? 'EXPOSIÇÃO CRÍTICA' : isWarning ? 'ATENÇÃO MODERADA' : 'PERÍMETRO BLINDADO';

    const itemsHtml = SECURITY_ITEMS.map((item: SecurityDef) => {
      const lvl = state.security[item.id] || 0;
      const isMax = lvl >= item.maxLevel;
      const isLocked = state.level < item.unlockLevel;
      const cost = getSecurityCost(state, item.id);
      const canAfford = state.cash >= cost;
      const isBodyguard = item.id === 'bodyguard';
      const pct = Math.min(100, Math.round((lvl / Math.max(1, item.maxLevel)) * 100));

      let pipsHtml = '';
      if (isBodyguard) {
        const dots = Array.from({ length: item.maxLevel }, (_, idx) => {
          const active = idx < lvl;
          return `<span class="cs-pip${active ? ' on' : ''}"></span>`;
        }).join('');
        pipsHtml = `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <span class="cs-pill mono" style="color:#67e8f9; border-color:rgba(34,211,238,0.48);">
              ${icon('bodyguard')} ${lvl}/${item.maxLevel} no mundo 3D!
            </span>
            <span class="cs-pips" aria-label="Escolta ativa">${dots}</span>
          </div>
        `;
      }

      const btnDisabled = isMax || isLocked || !canAfford;
      let btnText = `Contratar / Evoluir • ${formatMoney(cost)}`;
      if (isMax) btnText = `${icon('check')} NÍVEL MÁXIMO ATINGIDO`;
      else if (isLocked) btnText = `${icon('lock')} Requer Nível ${item.unlockLevel}`;
      else if (!canAfford) btnText = `Caixa insuficiente (${formatMoney(cost)})`;

      return `
        <article class="cs-sec-card${isBodyguard ? ' escort-highlight' : ''}">
          <div>
            <div class="cs-sec-head">
              <div>
                <h3 class="cs-sec-title">${icon(item.icon)} ${escapeHtml(item.name)}</h3>
                <p class="cs-sec-desc">${escapeHtml(item.description)}</p>
              </div>
              <span class="cs-pill mono" style="color:var(--hx-accent);">Nv. ${lvl}/${item.maxLevel}</span>
            </div>

            ${pipsHtml ? `<div style="margin-top:10px;">${pipsHtml}</div>` : ''}

            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
              <span class="cs-pill mono" style="color:#6ee7b7;">${icon('shield')} +${item.defensePower} Poder/nv</span>
              <span class="cs-pill mono" style="color:#fcd34d;">${icon('snow')} -${item.heatReduction} Heat/nv</span>
              <span class="cs-pill mono" style="color:var(--hx-text-soft);">Nv. Min ${item.unlockLevel}</span>
            </div>

            <div class="cs-level-bar" style="margin-top:10px;">
              <div class="cs-level-fill" style="width:${pct}%;"></div>
            </div>
          </div>

          <button
            type="button"
            class="cs-btn full ${isMax ? 'ghost' : canAfford && !isLocked ? 'emerald' : 'ghost'}"
            data-buy-security="${escapeHtml(item.id)}"
            ${btnDisabled ? 'disabled' : ''}
          >
            ${btnText}
          </button>
        </article>
      `;
    }).join('');

    return `
      ${this.renderPostureCard(state)}
      <section class="cs-exposure-box${isCritical ? ' critical' : ''}">
        <div class="cs-exposure-head">
          <div>
            <div style="font-size:0.74rem; text-transform:uppercase; letter-spacing:0.08em; color:var(--hx-text-dim); font-weight:800;">
              Medidor de Exposição vs. Defesa Corporativa
            </div>
            <div style="font-family:'Space Grotesk',sans-serif; font-size:1.1rem; font-weight:800; color:${riskColor}; margin-top:2px;">
              ${escapeHtml(riskLabel)} • Risco Atual: ${exposureRiskPct}%
            </div>
          </div>
          <span class="cs-pill mono" style="color:#67e8f9; border-color:rgba(34,211,238,0.45);">
            ${icon('bodyguard')} Escolta 3D: ${bodyguards}/${maxBodyguards} ativos
          </span>
        </div>

        <div class="cs-exposure-metrics">
          <div class="cs-metric-tile">
            <div class="cs-metric-k">Valuation Exposure</div>
            <div class="cs-metric-v" style="color:#fca5a5;">${valExposure} pts</div>
            <div style="font-size:0.72rem; color:var(--hx-text-dim); margin-top:2px;">${escapeHtml(formatMoney(state.valuation))}</div>
          </div>
          <div class="cs-metric-tile">
            <div class="cs-metric-k">Poder de Segurança</div>
            <div class="cs-metric-v" style="color:#6ee7b7;">${secPower} pts</div>
            <div style="font-size:0.72rem; color:var(--hx-text-dim); margin-top:2px;">Defesa Total</div>
          </div>
          <div class="cs-metric-tile">
            <div class="cs-metric-k">Escolta 3D</div>
            <div class="cs-metric-v" style="color:#38bdf8;">${bodyguards}/${maxBodyguards}</div>
            <div style="font-size:0.72rem; color:var(--hx-text-dim); margin-top:2px;">No mundo 3D</div>
          </div>
          <div class="cs-metric-tile">
            <div class="cs-metric-k">Blindagem Jurídica</div>
            <div class="cs-metric-v" style="color:#fcd34d;">-${totalHeatReduction}</div>
            <div style="font-size:0.72rem; color:var(--hx-text-dim); margin-top:2px;">Redução de Heat</div>
          </div>
        </div>

        <div>
          <div style="display:flex; justify-content:space-between; font-size:0.74rem; color:var(--hx-text-soft); margin-bottom:5px; font-weight:700;">
            <span>Índice de Exposição a Invasões &amp; Raids</span>
            <span style="color:${riskColor}; font-family:'JetBrains Mono',monospace;">${exposureRiskPct}%</span>
          </div>
          <div class="cs-meter-track">
            <div
              class="cs-meter-fill"
              style="width:${Math.max(4, exposureRiskPct)}%; background:${
                isCritical
                  ? 'linear-gradient(90deg, #f59e0b, #ef4444, #dc2626)'
                  : isWarning
                    ? 'linear-gradient(90deg, #38bdf8, #f59e0b)'
                    : 'linear-gradient(90deg, #10b981, #22d3ee)'
              };"
            ></div>
          </div>
        </div>

        ${
          isCritical
            ? `
              <div class="cs-danger-callout">
                ${icon('siren')} ALERTA VERMELHO: Sua startup cresceu demais (${escapeHtml(formatMoney(state.valuation))}) sem Guarda-Costas 3D e CISO Firewall IA suficientes!
                Contrate escolta e segurança agora antes que Black Hats drenem seu caixa!
              </div>
            `
            : `
              <div class="cs-safe-callout">
                ${icon('shield')} Sua postura defensiva está segurando o tamanho do seu valuation. Evolua Guarda-Costas 3D e Advogados Offshore conforme escalar para hubs globais.
              </div>
            `
        }
      </section>

      <div class="cs-grid-2">${itemsHtml}</div>
    `;
  }

  private renderRaidsTab(state: GameState): string {
    if (state.alignment === 'white') {
      return `
        <div class="cs-white-lock">
          <div style="font-size:2.7rem; line-height:1;">${icon('dove')}${icon('lock')}</div>
          <h3>Operações Ofensivas Bloqueadas (White Hat)</h3>
          <p>
            Startups <strong>White Hat</strong> operam em 100% de Compliance e não executam invasões, phishing ou ataques DDoS contra rivais.
            Para desbloquear a Central de Invasões e roubar caixa de startups concorrentes, mude sua doutrina para
            <strong style="color:#fbbf24;">Grey Hat</strong> ou <strong style="color:#f87171;">Black Hat</strong>.
          </p>
          <button type="button" class="cs-btn amber" data-jump-tab="alignment" style="margin-top:6px;">
            ${icon('mask')} Ir para Alinhamento (Grey / Black Hat) →
          </button>
        </div>
      `;
    }

    const selectedRival: RivalFounder =
      RIVAL_FOUNDERS.find((r) => r.id === this.selectedRivalId) ?? RIVAL_FOUNDERS[0];
    const selectedVector: AttackVectorMeta =
      ATTACK_VECTORS.find((v) => v.id === this.selectedVectorId) ?? ATTACK_VECTORS[0];

    const isBlack = state.alignment === 'black';
    const hasAnya = state.completedDeals.includes('russia_anya');
    const lootAlignMult = isBlack ? 1.65 : 0.85;
    const anyaLootMult = hasAnya ? 1.2 : 1.0;
    const rivalPool = Math.min(
      selectedRival.valuation * 0.015,
      Math.max(2600, state.mrr * 4.2 + selectedRival.level * 1250)
    );
    const estLoot = Math.max(
      900,
      Math.round(rivalPool * selectedVector.lootMult * lootAlignMult * anyaLootMult)
    );

    const alignChanceBonus = isBlack ? 0.16 : 0.0;
    const anyaChanceBonus = hasAnya ? 0.1 : 0.0;
    const levelDiffBonus = Math.max(-0.2, Math.min(0.22, (state.level - selectedRival.level) * 0.012));
    const statBonus = (state.stats[selectedVector.statKey] - 1) * 0.035;
    const secBonus = Math.min(0.12, getSecurityPower(state) * 0.00035);
    const estSuccess = Math.round(
      Math.max(
        0.15,
        Math.min(
          0.92,
          selectedVector.baseChance +
            alignChanceBonus +
            anyaChanceBonus +
            levelDiffBonus +
            statBonus +
            secBonus
        )
      ) * 100
    );

    const heatMitigation = Math.max(0.38, 1 - getHeatReductionPower(state) * 0.0032);
    const heatAlignMult = isBlack ? 1.45 : 0.85;
    const estHeat = Math.max(4, Math.round(selectedVector.heatBase * heatAlignMult * heatMitigation));

    const rivalsHtml = RIVAL_FOUNDERS.map((rival) => {
      const isSelected = rival.id === selectedRival.id;
      const swatch = hexNumberToCss(rival.color);
      return `
        <button
          type="button"
          class="cs-rival-card${isSelected ? ' active' : ''}"
          data-select-rival="${escapeHtml(rival.id)}"
        >
          <div class="cs-rival-row">
            <span style="display:inline-flex; align-items:center; gap:6px; font-weight:800; font-size:0.84rem;">
              <span class="cs-dot" style="background:${swatch};"></span>
              ${escapeHtml(rival.startup)}
            </span>
            <span style="font-family:'JetBrains Mono',monospace; font-size:0.72rem; color:var(--hx-text-dim);">
              Nv.${rival.level}
            </span>
          </div>
          <div class="cs-rival-row" style="font-size:0.74rem; color:var(--hx-text-dim);">
            <span>${escapeHtml(rival.handle)}</span>
            <span style="color:#6ee7b7; font-family:'JetBrains Mono',monospace; font-weight:700;">
              ${escapeHtml(formatMoney(rival.valuation))}
            </span>
          </div>
          <div style="font-size:0.7rem; color:#7dd3fc;">${icon('pin')} ${escapeHtml(getZoneLabel(rival.zone))}</div>
        </button>
      `;
    }).join('');

    const vectorsHtml = ATTACK_VECTORS.map((vec) => {
      const isSelected = vec.id === selectedVector.id;
      const vecHeat = Math.max(4, Math.round(vec.heatBase * heatAlignMult * heatMitigation));
      return `
        <button
          type="button"
          class="cs-vector-card${isSelected ? ' active' : ''}"
          data-select-vector="${vec.id}"
        >
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <span style="font-family:'Space Grotesk',sans-serif; font-weight:800; font-size:0.9rem;">
              ${icon(vec.icon)} ${escapeHtml(vec.name)}
            </span>
            <span class="cs-pill" style="color:${vec.riskColor}; border-color:${vec.riskColor}66; padding:2px 8px; font-size:0.7rem;">
              ${escapeHtml(vec.riskLabel)}
            </span>
          </div>
          <div style="font-size:0.75rem; color:var(--hx-text-soft); line-height:1.35;">${escapeHtml(vec.description)}</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:2px; font-family:'JetBrains Mono',monospace; font-size:0.71rem;">
            <span style="color:#6ee7b7;">${icon('coins')} Loot: ${vec.lootMult.toFixed(2)}x</span>
            <span style="color:var(--hx-accent);">${icon('energy')} Stat: ${escapeHtml(vec.statLabel)}</span>
            <span style="color:#fca5a5;">${icon('fire')} ~+${vecHeat} Heat</span>
          </div>
        </button>
      `;
    }).join('');

    const reportHtml = this.lastRaidReport
      ? `
        <div class="cs-raid-report${this.lastRaidReport.success ? '' : ' failed'}">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
            <strong style="font-family:'Space Grotesk',sans-serif; font-size:0.98rem; color:${this.lastRaidReport.success ? '#6ee7b7' : '#fda4af'};">
              ${escapeHtml(this.lastRaidReport.title)}
            </strong>
            <span class="cs-pill mono">${icon(this.lastRaidReport.vectorIcon)} ${escapeHtml(this.lastRaidReport.vectorLabel)}</span>
          </div>
          <div style="font-size:0.82rem; color:var(--hx-text); line-height:1.45;">
            ${escapeHtml(this.lastRaidReport.message)}
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${
              this.lastRaidReport.cashStolen > 0
                ? `<span class="cs-pill mono" style="color:#6ee7b7;">${icon('coins')} Roubado: +${escapeHtml(formatMoney(this.lastRaidReport.cashStolen))}</span>`
                : `<span class="cs-pill mono" style="color:#fda4af;">${icon('coins')} Lucro: $0</span>`
            }
            <span class="cs-pill mono" style="color:#fcd34d;">★ Heat: +${Math.round(this.lastRaidReport.heatAdded)}</span>
            <span class="cs-pill mono" style="color:var(--hx-text-soft);">${icon('target')} ${escapeHtml(this.lastRaidReport.targetName)} (${escapeHtml(this.lastRaidReport.targetHandle)})</span>
          </div>
        </div>
      `
      : '';

    const isJailed = state.jailSeconds > 0;
    const lowEnergy = state.energy < 12;
    // Singularidade: rivais viraram parte da AGI do jogador (launchInvasion também bloqueia).
    const absorbed = state.singularityAchieved;

    return `
      ${reportHtml}

      <div>
        <div class="cs-section-label">
          <span>1. Selecione a Startup Alvo (${RIVAL_FOUNDERS.length} rivais online)</span>
          <span class="cs-pill mono" style="color:#fca5a5;">Alvo: ${escapeHtml(selectedRival.startup)}</span>
        </div>
        <div class="cs-rivals-list">${rivalsHtml}</div>
      </div>

      <div>
        <div class="cs-section-label">
          <span>2. Escolha o Vetor de Ataque</span>
          <span class="cs-pill mono" style="color:#fcd34d;">${icon(selectedVector.icon)} ${escapeHtml(selectedVector.name)}</span>
        </div>
        <div class="cs-vectors-grid">${vectorsHtml}</div>
      </div>

      <div class="cs-launch-panel">
        <div style="display:flex; flex-direction:column; gap:5px;">
          <div style="font-family:'Space Grotesk',sans-serif; font-weight:800; font-size:0.96rem;">
            ${icon('target')} ${escapeHtml(selectedRival.startup)} (${escapeHtml(selectedRival.handle)}) via ${icon(selectedVector.icon)} ${escapeHtml(selectedVector.name)}
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <span class="cs-pill mono" style="color:#6ee7b7;">${icon('coins')} Retorno Est.: ~${escapeHtml(formatMoney(estLoot))}</span>
            <span class="cs-pill mono" style="color:var(--hx-accent);">${icon('dice')} Chance: ${estSuccess}%</span>
            <span class="cs-pill mono" style="color:#fca5a5;">${icon('fire')} +${estHeat} Heat</span>
            <span class="cs-pill mono" style="color:${lowEnergy ? '#fda4af' : '#fde68a'};">${icon('energy')} Custo: 12 Energia (${Math.floor(state.energy)})</span>
          </div>
        </div>

        <button
          type="button"
          class="cs-btn danger"
          data-action="launch-invasion"
          ${isJailed || lowEnergy || absorbed ? 'disabled' : ''}
        >
          ${absorbed ? `${icon('singularity')} Rivais absorvidos pela sua AGI` : isJailed ? `${icon('police')} Preso pela PF` : lowEnergy ? `${icon('energy')} Energia Insuficiente` : `${icon('skull')} EXECUTAR INVASÃO`}
        </button>
      </div>
    `;
  }

  /** @param patch true no refresh periódico: atualiza o DOM no lugar quando possível (domPatch). */
  private render(patch = false): void {
    if (!this.overlay || !this.state) return;
    const state = this.state;

    const alignInfo = ALIGNMENT_INFO[state.alignment];
    const alignExtra = DOCTRINE_EXTRA[state.alignment];
    const exposureRiskPct = getClampedRiskPercent(state);

    let bodyHtml = '';
    if (this.activeTab === 'alignment') {
      bodyHtml = this.renderAlignmentTab(state);
    } else if (this.activeTab === 'security') {
      bodyHtml = this.renderSecurityTab(state);
    } else {
      bodyHtml = this.renderRaidsTab(state);
    }

    const html = `
      <div class="cs-card align-${state.alignment}" role="dialog" aria-modal="true" aria-label="Central Cyber, Segurança e Invasões">
        <div class="cs-header">
          <div class="cs-title-group">
            <div class="cs-title-icon">${icon(alignExtra.badgeIcon)}</div>
            <div>
              <h2 class="cs-title">Central Cyber, Segurança &amp; Submundo</h2>
              <div class="cs-subtitle">
                <span style="color:${alignExtra.accentHex}; font-weight:800;">${escapeHtml(alignInfo.name)}</span>
                <span>•</span>
                ${renderStarsMarkup(state.govHeat, true)}
              </div>
            </div>
          </div>

          <div class="cs-header-right">
            <span class="cs-cash-pill">${icon('coins')} ${escapeHtml(formatMoney(state.cash))}</span>
            <button type="button" class="cs-close-btn" data-action="close" aria-label="Fechar">${icon('close')}</button>
          </div>
        </div>

        <div class="cs-tabs">
          <button
            type="button"
            class="cs-tab-btn${this.activeTab === 'alignment' ? ' active' : ''}"
            data-tab="alignment"
          >
            ${icon('mask')} Alinhamento
            <span class="cs-badge">${escapeHtml(alignExtra.shortTitle)}</span>
          </button>

          <button
            type="button"
            class="cs-tab-btn${this.activeTab === 'security' ? ' active' : ''}"
            data-tab="security"
          >
            ${icon('bodyguard')} Segurança &amp; Escolta 3D
            ${
              exposureRiskPct >= 60
                ? `<span class="cs-badge danger">! ${exposureRiskPct}%</span>`
                : `<span class="cs-badge emerald">${state.security['bodyguard'] || 0}/4 3D</span>`
            }
          </button>

          <button
            type="button"
            class="cs-tab-btn${this.activeTab === 'raids' ? ' active danger-tab' : ''}"
            data-tab="raids"
          >
            ${icon('skull')} Central de Invasões
            ${
              state.alignment === 'white'
                ? `<span class="cs-badge">${icon('lock')} White</span>`
                : `<span class="cs-badge danger">${state.successfulRaids} raids</span>`
            }
          </button>
        </div>

        <div class="cs-body">
          ${bodyHtml}
        </div>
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

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as CyberTab | undefined;
        if (nextTab && nextTab !== this.activeTab) {
          this.activeTab = nextTab;
          this.render();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-jump-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.jumpTab as CyberTab | undefined;
        if (nextTab) {
          this.activeTab = nextTab;
          this.render();
        }
      });
    });

    // Tab 1: Switch Alignment
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-select-alignment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hat = btn.dataset.selectAlignment as HatAlignment | undefined;
        if (!hat || hat === state.alignment) return;

        const res = setAlignment(state, hat);
        if (res.ok) {
          const info = ALIGNMENT_INFO[hat];
          const extra = DOCTRINE_EXTRA[hat];
          this.callbacks?.onToast(
            `Doutrina Alterada: ${extra.shortTitle}`,
            `${info.mrrMult.toFixed(hat === 'black' ? 2 : 1)}x MRR ativo — ${extra.subtitle}`,
            { icon: extra.badgeIcon }
          );
          this.callbacks?.onStateMutated();
          this.render();
        } else {
          this.callbacks?.onToast(
            'Alinhamento Bloqueado',
            res.reason || 'Alcance o Nível 10 para alterar sua doutrina.',
            { icon: 'lock' }
          );
        }
      });
    });

    // Tab 2: Buy Security Item
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-posture]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPosture(state, btn.dataset.posture as Posture);
        const p = POSTURES.find((x) => x.id === btn.dataset.posture);
        this.callbacks?.onToast(`Postura: ${p?.label ?? ''}`, `${p?.blocks ?? ''}. ${p?.weak ?? ''}.`, { icon: 'shield', tone: 'info' });
        this.callbacks?.onStateMutated();
        this.render();
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-buy-security]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const secId = btn.dataset.buySecurity;
        if (!secId) return;

        const item = SECURITY_ITEMS.find((s) => s.id === secId);
        if (buySecurity(state, secId)) {
          const newLvl = state.security[secId] || 1;
          const extraMsg =
            secId === 'bodyguard'
              ? `Agora ${newLvl}/${item?.maxLevel ?? 4} Guarda-Costas 3D escoltam você em tempo real!`
              : `${item?.name ?? secId} evoluído para Nível ${newLvl}!`;
          this.callbacks?.onToast('Segurança Reforçada!', extraMsg, { icon: 'shield', tone: 'success' });
          this.callbacks?.onStateMutated();
          this.render();
        } else {
          this.callbacks?.onToast('Segurança', 'Nível ou caixa insuficiente para evoluir este item.', { icon: 'shield', tone: 'warn' });
        }
      });
    });

    // Tab 3: Select Rival & Vector + Execute Invasion
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-select-rival]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rivalId = btn.dataset.selectRival;
        if (rivalId && rivalId !== this.selectedRivalId) {
          this.selectedRivalId = rivalId;
          this.render();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-select-vector]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vectorId = btn.dataset.selectVector as InvasionVectorId | undefined;
        if (vectorId && vectorId !== this.selectedVectorId) {
          this.selectedVectorId = vectorId;
          this.render();
        }
      });
    });

    this.overlay.querySelector<HTMLButtonElement>('[data-action="launch-invasion"]')?.addEventListener('click', () => {
      const rival = RIVAL_FOUNDERS.find((r) => r.id === this.selectedRivalId) ?? RIVAL_FOUNDERS[0];
      const vector = ATTACK_VECTORS.find((v) => v.id === this.selectedVectorId) ?? ATTACK_VECTORS[0];
      if (!rival) return;

      const res = launchInvasion(state, rival.id, vector.id);
      this.lastRaidReport = {
        ok: res.ok,
        success: res.success,
        title: res.title,
        targetName: rival.startup,
        targetHandle: rival.handle,
        vectorLabel: vector.name,
        vectorIcon: vector.icon,
        cashStolen: res.cashStolen,
        heatAdded: res.heatAdded,
        message: res.detail,
      };

      this.callbacks?.onToast(
        res.title,
        res.success
          ? `+${formatMoney(res.cashStolen)} roubados • +${Math.round(res.heatAdded)} Heat`
          : res.detail,
        { icon: res.icon as IconName | undefined, tone: res.tone }
      );
      if (res.ok) {
        this.callbacks?.onStateMutated();
      }
      this.render();
    });
  }
}
