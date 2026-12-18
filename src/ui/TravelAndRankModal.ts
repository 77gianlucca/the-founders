import { getSeasonFromMonth, MONTH_NAMES, RIVAL_FOUNDERS, ZONES } from '../game/data';
import { DEAL_NPCS } from '../game/puzzles';
import { canTravelTo, formatMoney } from '../game/state';
import { GameState, StatKey, ZoneDef, ZoneId } from '../game/types';
import { icon, iconizeHtml, stripEmoji } from './icons';
import type { NetworkSnapshot } from '../game/systems/WorldSync';
import { LEGACY_PERKS, LegacyPerkId, perkCost, perkLevel } from '../game/systems/Legacy';

export type TravelRankTab = 'travel' | 'rank' | 'skills';

export interface TravelAndRankCallbacks {
  onTravel: (zone: ZoneId) => void;
  onSkipWinter: () => void;
  onInvestSkill: (stat: StatKey) => void;
  onSandboxBoost: () => void;
  onSingularityDemo?: () => void;
  onClose: () => void;
  /** Compra de perk permanente com Legacy Points (Serial Founder). */
  onBuyPerk?: (id: LegacyPerkId) => void;
  /** Snapshot da rede (ranking global de jogadores reais + feed). Ausente/offline = só rivais locais. */
  getNetwork?: () => NetworkSnapshot;
}

interface SkillMeta {
  key: StatKey;
  icon: string;
  label: string;
  effect: string;
}

const SKILLS_META: SkillMeta[] = [
  {
    key: 'pitch',
    icon: 'mic',
    label: 'Pitch & Vendas',
    effect: '+10% receita de fechamento/pt e bônus de confiança em pitches para VCs.',
  },
  {
    key: 'negociacao',
    icon: 'handshake',
    label: 'Negociação',
    effect: 'Desbloqueia bônus críticos (+12% Confiança) em mesas difíceis como Shenzhen.',
  },
  {
    key: 'tech',
    icon: 'robot',
    label: 'Engenharia AI',
    effect: '+15% MRR dos produtos, mais XP/caixa no Claude Code e bônus técnicos.',
  },
  {
    key: 'distribuicao',
    icon: 'globe',
    label: 'Distribuição Global',
    effect: '+12% multiplicador global de distribuição em todas as fontes de receita.',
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

function getZoneName(zoneId: ZoneId): string {
  return ZONES.find((z) => z.id === zoneId)?.name ?? zoneId;
}

function getDifficultyColor(diff: ZoneDef['difficulty']): string {
  switch (diff) {
    case 'Base':
      return '#38bdf8';
    case 'Médio':
      return '#60a5fa';
    case 'Difícil':
      return '#f59e0b';
    case 'Extremo':
      return '#f43f5e';
  }
}

function ensureTravelRankStyles(): void {
  if (document.getElementById('founders-travel-rank-styles')) return;
  const style = document.createElement('style');
  style.id = 'founders-travel-rank-styles';
  style.textContent = `
    #travel-rank-modal.tr-overlay {
      position: fixed;
      inset: 0;
      z-index: 1150;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(4, 9, 20, 0.78);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
      animation: trFadeIn 0.2s ease-out;
    }
    @keyframes trFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    #travel-rank-modal .tr-card {
      width: 100%;
      max-width: 860px;
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      background: linear-gradient(160deg, rgba(var(--hx-bg-rgb), 0.98) 0%, rgba(9, 14, 28, 0.99) 100%);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
      border-radius: 18px;
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(var(--hx-accent-rgb), 0.1) inset;
      overflow: hidden;
    }
    #travel-rank-modal .tr-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 22px;
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
      background: rgba(var(--hx-bg-rgb), 0.9);
      flex-wrap: wrap;
    }
    #travel-rank-modal .tr-tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    #travel-rank-modal .tr-tab-btn {
      padding: 9px 15px;
      border-radius: 10px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      background: rgba(var(--hx-raised-rgb), 0.65);
      color: var(--hx-text-soft);
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    #travel-rank-modal .tr-tab-btn:hover {
      background: rgba(var(--hx-hover-rgb), 0.8);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-tab-btn.active {
      background: linear-gradient(135deg, rgba(var(--hx-accent-rgb), 0.28), rgba(37, 99, 235, 0.32));
      border-color: rgba(var(--hx-accent-rgb), 0.65);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-tab-badge {
      background: #f59e0b;
      color: #0f172a;
      font-size: 0.7rem;
      font-weight: 900;
      padding: 1px 6px;
      border-radius: 999px;
    }
    #travel-rank-modal .tr-close-btn {
      background: rgba(var(--hx-raised-rgb), 0.85);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      color: var(--hx-text-soft);
      width: 34px;
      height: 34px;
      border-radius: 10px;
      cursor: pointer;
      font-size: 1rem;
      font-weight: 700;
      transition: background 0.15s, color 0.15s;
    }
    #travel-rank-modal .tr-close-btn:hover {
      background: rgba(244, 63, 94, 0.22);
      color: #fda4af;
      border-color: rgba(244, 63, 94, 0.45);
    }
    #travel-rank-modal .tr-body {
      padding: 20px 22px 24px;
      overflow-y: auto;
      flex: 1;
    }
    #travel-rank-modal .tr-season-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.65);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      margin-bottom: 16px;
      font-size: 0.88rem;
    }
    #travel-rank-modal .tr-helper-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(var(--hx-accent-rgb), 0.12));
      border: 1px solid rgba(251, 191, 36, 0.38);
      margin-bottom: 16px;
      font-size: 0.85rem;
      color: #fef3c7;
    }
    #travel-rank-modal .tr-zones-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
    }
    #travel-rank-modal .tr-zone-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
      padding: 16px;
      border-radius: 14px;
      background: rgba(var(--hx-raised-rgb), 0.55);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      transition: border-color 0.18s, transform 0.18s;
    }
    #travel-rank-modal .tr-zone-card.current {
      border-color: rgba(var(--hx-accent-rgb), 0.72);
      background: linear-gradient(155deg, rgba(var(--hx-accent-rgb), 0.16), rgba(var(--hx-raised-rgb), 0.75));
      box-shadow: 0 0 24px rgba(var(--hx-accent-rgb), 0.14);
    }
    #travel-rank-modal .tr-zone-card.locked {
      opacity: 0.76;
    }
    #travel-rank-modal .tr-zone-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    #travel-rank-modal .tr-zone-title {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-zone-country {
      font-size: 0.78rem;
      color: var(--hx-text-dim);
      margin-top: 2px;
    }
    #travel-rank-modal .tr-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 800;
      white-space: nowrap;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      background: rgba(var(--hx-bg-rgb), 0.75);
    }
    #travel-rank-modal .tr-pill.winter-active {
      color: #fef08a;
      background: linear-gradient(90deg, rgba(234, 179, 8, 0.25), rgba(var(--hx-accent-rgb), 0.25));
      border-color: rgba(250, 204, 21, 0.65);
    }
    #travel-rank-modal .tr-pill.winter-off {
      color: #93c5fd;
      background: rgba(30, 58, 138, 0.35);
      border-color: rgba(96, 165, 250, 0.35);
    }
    #travel-rank-modal .tr-zone-desc {
      margin: 0;
      font-size: 0.83rem;
      line-height: 1.44;
      color: var(--hx-text-soft);
    }
    #travel-rank-modal .tr-zone-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    #travel-rank-modal .tr-zone-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding-top: 10px;
      border-top: 1px solid rgba(var(--hx-neutral-rgb), 0.14);
    }
    #travel-rank-modal .tr-btn {
      padding: 8px 14px;
      border-radius: 9px;
      border: none;
      font-size: 0.82rem;
      font-weight: 800;
      cursor: pointer;
      transition: transform 0.14s, filter 0.14s;
    }
    #travel-rank-modal .tr-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      filter: brightness(1.08);
    }
    #travel-rank-modal .tr-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    #travel-rank-modal .tr-btn.primary {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-btn.winter {
      background: linear-gradient(135deg, #38bdf8, #6366f1);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-btn.demo {
      background: linear-gradient(135deg, #f59e0b, #ea580c);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-btn.singularity {
      background: linear-gradient(135deg, #8b5cf6, #ec4899, #06b6d4);
      color: var(--hx-text);
      box-shadow: 0 0 18px rgba(139, 92, 246, 0.35);
    }
    #travel-rank-modal .tr-btn.success {
      background: linear-gradient(135deg, #10b981, #059669);
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-demo-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    #travel-rank-modal .tr-pill.singularity-crown {
      color: #fef08a;
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.36), rgba(234, 179, 8, 0.3));
      border-color: rgba(250, 204, 21, 0.72);
      box-shadow: 0 0 14px rgba(168, 85, 247, 0.28);
    }
    #travel-rank-modal .tr-pill.mmr-pill {
      color: #c4b5fd;
      background: rgba(99, 102, 241, 0.2);
      border-color: rgba(139, 92, 246, 0.5);
    }
    #travel-rank-modal .rank-row.singularity-winner {
      background: linear-gradient(135deg, rgba(139, 92, 246, 0.26), rgba(234, 179, 8, 0.18), rgba(var(--hx-accent-rgb), 0.22));
      border-color: rgba(250, 204, 21, 0.8);
      box-shadow: 0 0 28px rgba(168, 85, 247, 0.26);
    }
    #travel-rank-modal .tr-rank-list {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    /* Rede global (servidor MMO) */
    #travel-rank-modal .tr-net-pill {
      color: var(--hx-accent);
      border-color: rgba(var(--hx-accent-rgb), 0.45);
      font-size: 0.72rem;
    }
    #travel-rank-modal .tr-net-feed {
      margin-top: 16px;
      padding: 12px 14px;
      background: rgba(var(--hx-raised-rgb), 0.6);
      box-shadow: inset 0 0 0 1px var(--hx-line);
      clip-path: var(--hx-chamfer-sm);
      font-size: 0.82rem;
      color: var(--hx-text-soft);
    }
    #travel-rank-modal .tr-net-feed.offline {
      color: var(--hx-text-dim);
    }
    #travel-rank-modal .tr-net-feed code {
      font-family: var(--hx-font-mono);
      color: var(--hx-accent);
    }
    #travel-rank-modal .tr-net-feed h3 {
      margin: 0 0 8px;
      font: 700 0.82rem/1.2 var(--hx-font-title);
      letter-spacing: var(--hx-track-title);
      text-transform: uppercase;
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-net-macro {
      margin-bottom: 8px;
      color: var(--hx-accent);
    }
    #travel-rank-modal .tr-net-feed ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    #travel-rank-modal .tr-net-feed li {
      display: grid;
      grid-template-columns: 52px 1fr auto;
      gap: 10px;
      align-items: baseline;
    }
    #travel-rank-modal .tr-net-time,
    #travel-rank-modal .tr-net-zone {
      font-family: var(--hx-font-mono);
      font-size: 0.74rem;
      color: var(--hx-text-dim);
      white-space: nowrap;
    }
    #travel-rank-modal .rank-row {
      display: grid;
      grid-template-columns: 54px 1.4fr 1fr 0.7fr 1fr;
      align-items: center;
      gap: 12px;
      padding: 13px 16px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.58);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.18);
      font-size: 0.88rem;
    }
    #travel-rank-modal .rank-row.me {
      background: linear-gradient(135deg, rgba(var(--hx-accent-rgb), 0.22), rgba(16, 185, 129, 0.18));
      border-color: rgba(var(--hx-accent-rgb), 0.75);
      box-shadow: 0 0 22px rgba(var(--hx-accent-rgb), 0.16);
    }
    #travel-rank-modal .rank-pos {
      font-size: 1rem;
      font-weight: 900;
      color: #fbbf24;
    }
    #travel-rank-modal .rank-val {
      text-align: right;
      font-weight: 800;
      color: #4ade80;
    }
    #travel-rank-modal .tr-skills-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 14px 16px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.65);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      margin-bottom: 16px;
    }
    #travel-rank-modal .tr-skills-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin-bottom: 22px;
    }
    #travel-rank-modal .tr-skill-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.55);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
    }
    #travel-rank-modal .tr-skill-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    #travel-rank-modal .tr-skill-name {
      font-weight: 800;
      font-size: 0.95rem;
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-skill-lvl {
      font-size: 0.85rem;
      font-weight: 800;
      color: var(--hx-accent);
      background: rgba(var(--hx-accent-rgb), 0.14);
      border: 1px solid rgba(var(--hx-accent-rgb), 0.35);
      padding: 2px 9px;
      border-radius: 999px;
    }
    #travel-rank-modal .tr-contracts-section h3 {
      margin: 0 0 10px;
      font-size: 0.98rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #travel-rank-modal .tr-contract-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #travel-rank-modal .tr-contract-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 11px 14px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(52, 211, 153, 0.35);
      color: #d1fae5;
      font-size: 0.86rem;
      font-weight: 600;
    }
    #travel-rank-modal .tr-empty {
      padding: 16px;
      border-radius: 10px;
      background: rgba(var(--hx-raised-rgb), 0.45);
      border: 1px dashed rgba(var(--hx-neutral-rgb), 0.28);
      color: var(--hx-text-dim);
      font-size: 0.85rem;
      text-align: center;
    }
    @media (max-width: 680px) {
      #travel-rank-modal .tr-zones-grid,
      #travel-rank-modal .tr-skills-grid {
        grid-template-columns: 1fr;
      }
      #travel-rank-modal .rank-row {
        grid-template-columns: 44px 1fr 0.9fr;
      }
      #travel-rank-modal .rank-hide-sm {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);
}

export class TravelAndRankModal {
  private overlay: HTMLDivElement | null = null;
  private activeTab: TravelRankTab = 'travel';
  private state: GameState | null = null;
  private callbacks: TravelAndRankCallbacks | null = null;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.isOpen()) {
      this.close();
    }
  };

  public open(
    tab: TravelRankTab,
    state: GameState,
    callbacks: TravelAndRankCallbacks
  ): void {
    ensureTravelRankStyles();
    this.teardownDom();

    this.activeTab = tab;
    this.state = state;
    this.callbacks = callbacks;

    const overlay = document.createElement('div');
    overlay.id = 'travel-rank-modal';
    overlay.className = 'tr-overlay';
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

  private renderTravelTab(state: GameState): string {
    const season = getSeasonFromMonth(state.month);
    const monthLabel = MONTH_NAMES[state.month - 1] ?? `Mês ${state.month}`;
    const isWinter = season === 'Inverno';

    const seasonBarHtml = `
      <div class="tr-season-bar">
        <div>
          ${icon('calendar')} <strong>${escapeHtml(monthLabel)} ${state.year}</strong> • Estação Atual:
          <strong style="color:${isWinter ? '#7dd3fc' : '#fbbf24'}">${isWinter ? `${icon('snow')}` : `${icon('sun')}`} ${escapeHtml(season)}</strong>
        </div>
        ${
          !isWinter
            ? `<button type="button" class="tr-btn winter" data-action="skip-winter">${icon('snow')} Avançar Calendário p/ Inverno</button>`
            : `<span class="tr-pill winter-active">${icon('snow')} Temporada de Inverno Ativa em Courchevel (+80%)</span>`
        }
      </div>
    `;

    // Atalhos de teste (pular para Nv.30 / End-Game) só existem em `npm run dev`.
    const devTools = import.meta.env.DEV;
    const hasSingularityDemo = devTools && Boolean(this.callbacks?.onSingularityDemo);
    const showSandboxBanner = state.level < 30 || (hasSingularityDemo && !state.singularityAchieved);
    const currentIsCity = state.currentZone === 'city';

    const helperBannerHtml = showSandboxBanner
      ? `
        <div class="tr-helper-banner">
          <div>
            ${
              state.level < 30
                ? `${icon('globe')} <strong>Viagens Internacionais desbloqueiam conforme seu nível</strong> (Você está no Nível ${state.level}${currentIsCity ? ' em Founders City' : ''}).${devTools ? ' [DEV] Teste Courchevel ou o End-Game agora:' : ''}`
                : `${icon('singularity')} <strong>[DEV] Modo Demo & End-Game</strong>: Acelere direto para o Projeto Singularidade para testar a convergência AGI e o Prestige!`
            }
          </div>
          ${
            devTools
              ? `<div class="tr-demo-actions">
                  ${
                    state.level < 30
                      ? `<button type="button" class="tr-btn demo" data-action="sandbox-boost">${icon('energy')} Pular p/ Nv.30 (Courchevel)</button>`
                      : ''
                  }
                  ${
                    hasSingularityDemo
                      ? `<button type="button" class="tr-btn singularity" data-action="singularity-demo">${icon('singularity')} Testar End-Game (Singularidade)</button>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      `
      : '';

    const zonesHtml = ZONES.map((zone) => {
      const travelCheck = canTravelTo(state, zone.id);
      const isCurrent = state.currentZone === zone.id;
      const isCityHub = zone.id === 'city';
      const diffColor = getDifficultyColor(zone.difficulty);

      const zoneDeals = DEAL_NPCS.filter((n) => n.zone === zone.id);
      const completedCount = zoneDeals.filter((n) => state.completedDeals.includes(n.id)).length;
      const dealsBadge =
        zoneDeals.length > 0
          ? `<span class="tr-pill">${icon('contract')} Deals: ${completedCount}/${zoneDeals.length}</span>`
          : isCityHub
            ? `<span class="tr-pill" style="color:var(--hx-accent);">${icon('city')} Hub Aberto • Carros, Balada & Data Center</span>`
            : '';

      let seasonBadge = '';
      if (zone.id === 'courchevel') {
        seasonBadge = isWinter
          ? `<span class="tr-pill winter-active">${icon('snow')} Inverno Ativo: +80% Retorno</span>`
          : `<span class="tr-pill winter-off">${icon('snow')} Bônus no Inverno (Atual: ${escapeHtml(season)})</span>`;
      }

      let actionHtml = '';
      if (isCurrent) {
        actionHtml = `<span class="tr-pill" style="color:var(--hx-accent); border-color:rgba(var(--hx-accent-rgb),0.5)">${icon('pin')} ${isCityHub ? 'Você está em Founders City' : 'Localização Atual'}</span>`;
      } else if (!travelCheck.ok) {
        actionHtml = `<button type="button" class="tr-btn primary" disabled>${icon('lock')} ${escapeHtml(travelCheck.reason ?? `Nível ${zone.unlockLevel}`)}</button>`;
      } else {
        actionHtml = `<button type="button" class="tr-btn primary" data-travel-zone="${zone.id}">${isCityHub ? `${icon('city')} Voltar p/ Founders City` : `${icon('jet')} Viajar Agora`}</button>`;
      }

      return `
        <div class="tr-zone-card${isCurrent ? ' current' : ''}${!travelCheck.ok ? ' locked' : ''}">
          <div>
            <div class="tr-zone-head">
              <div>
                <h3 class="tr-zone-title">${escapeHtml(zone.name)}</h3>
                <div class="tr-zone-country">${escapeHtml(zone.country)} • ${escapeHtml(zone.tagline)}</div>
              </div>
              <span class="tr-pill" style="color:${diffColor}; border-color:${diffColor}55">${escapeHtml(zone.difficulty)}</span>
            </div>
            <div class="tr-zone-meta" style="margin: 10px 0;">
              <span class="tr-pill">${icon('target')} Nível ${zone.unlockLevel}+</span>
              ${dealsBadge}
              ${seasonBadge}
            </div>
            <p class="tr-zone-desc">${escapeHtml(zone.description)}</p>
          </div>
          <div class="tr-zone-footer">
            ${
              zone.id === 'courchevel' && !isWinter
                ? `<button type="button" class="tr-btn winter" data-action="skip-winter">${icon('snow')} Ir p/ Inverno</button>`
                : '<span></span>'
            }
            ${actionHtml}
          </div>
        </div>
      `;
    }).join('');

    return `
      ${seasonBarHtml}
      ${helperBannerHtml}
      <div class="tr-zones-grid">${zonesHtml}</div>
    `;
  }

  private renderRankTab(state: GameState): string {
    interface RankEntry {
      id: string;
      handle: string;
      startup: string;
      level: number;
      valuation: number;
      mmr: number;
      zone: ZoneId;
      isMe: boolean;
      crowned: boolean;
      /** Jogador real vindo do servidor (ranking global online). */
      net?: boolean;
    }

    const network = this.callbacks?.getNetwork?.() ?? null;
    const netEntries: RankEntry[] =
      network && network.online
        ? network.leaderboard
            .filter((p) => p.id !== network.playerId)
            .slice(0, 12)
            .map((p) => ({
              id: `net_${p.id}`,
              handle: stripEmoji(String(p.handle ?? '')),
              startup: stripEmoji(String(p.startupName ?? 'Startup')),
              level: Math.max(1, Math.floor(Number(p.level) || 1)),
              valuation: Math.max(0, Number(p.valuation) || 0),
              mmr: Math.round(900 + (Number(p.level) || 1) * 58 + Math.log10(Math.max(10, Number(p.valuation) || 10)) * 120),
              zone: (ZONES.some((z) => z.id === p.zone) ? p.zone : 'city') as ZoneId,
              isMe: false,
              crowned: false,
              net: true,
            }))
        : [];

    const entries: RankEntry[] = [
      ...netEntries,
      ...RIVAL_FOUNDERS.map((r) => ({
        id: r.id,
        handle: r.handle,
        startup: r.startup,
        level: r.level,
        valuation: r.valuation,
        mmr: Math.round(900 + r.level * 58 + Math.log10(Math.max(10, r.valuation)) * 120),
        zone: r.zone,
        isMe: false,
        crowned: false,
      })),
      {
        id: 'player',
        handle: state.founderName,
        startup: state.startupName,
        level: state.level,
        valuation: state.valuation,
        mmr: Math.round(state.mmrScore),
        zone: state.currentZone,
        isMe: true,
        crowned: state.singularityAchieved,
      },
    ];

    entries.sort((a, b) => {
      if (a.crowned !== b.crowned) return a.crowned ? -1 : 1;
      return b.valuation - a.valuation;
    });

    const rowsHtml = entries
      .map((entry, index) => {
        const rank = index + 1;
        const medal = entry.crowned ? `${icon('crown')}` : rank === 1 ? `${icon('medal')}` : rank === 2 ? `${icon('medal')}` : rank === 3 ? `${icon('medal')}` : '';
        const rowClass = `rank-row${entry.isMe ? ' me' : ''}${entry.crowned ? ' singularity-winner' : ''}`;
        return `
          <div class="${rowClass}">
            <div class="rank-pos">#${rank} ${medal}</div>
            <div>
              <strong>${escapeHtml(entry.startup)}</strong>
              ${entry.isMe ? '<span class="tr-pill" style="margin-left:6px; color:#7dd3fc;">VOCÊ</span>' : ''}
              ${entry.net ? `<span class="tr-pill tr-net-pill" style="margin-left:6px;" title="Jogador real conectado à rede">${icon('globe')} REDE</span>` : ''}
              ${
                entry.crowned
                  ? `<span class="tr-pill singularity-crown" style="margin-left:6px;">${icon('crown')}${icon('singularity')} SINGULARIDADE</span>`
                  : state.singularityAchieved && !entry.isMe
                    ? '<span class="tr-pill" style="margin-left:6px; color:var(--hx-text-dim); font-size:0.74rem;">Absorvida</span>'
                    : ''
              }
              <div style="font-size:0.78rem; color:var(--hx-text-dim);">
                ${escapeHtml(entry.handle)} • <span style="color:#c4b5fd; font-weight:700;">MMR ${entry.mmr}</span>
              </div>
            </div>
            <div class="rank-hide-sm" style="color:var(--hx-text-soft);">${icon('pin')} ${escapeHtml(getZoneName(entry.zone))}</div>
            <div class="rank-hide-sm" style="color:#93c5fd; font-weight:700;">Nv. ${entry.level}</div>
            <div class="rank-val">${escapeHtml(formatMoney(entry.valuation))}</div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="tr-season-bar">
        <div>
          ${icon('trophy')} <strong>Leaderboard Global de Startups AI</strong>
          ${
            state.singularityAchieved
              ? ` — <span style="color:#fde047; font-weight:800;">${icon('crown')} Singularidade Alcançada (#1 Absoluto)</span>`
              : ' — Classificação por Valuation & MMR'
          }
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          ${
            state.singularityAchieved
              ? `<span class="tr-pill singularity-crown">${icon('crown')} Coroa da Singularidade</span>`
              : ''
          }
          <span class="tr-pill mmr-pill">${icon('energy')} MMR: ${Math.round(state.mmrScore)}</span>
          <span class="tr-pill" style="color:#4ade80;">Valuation: ${escapeHtml(formatMoney(state.valuation))}</span>
          ${
            state.prestigeCount > 0
              ? `<span class="tr-pill" style="color:#fbbf24;">${icon('star')} Prestige x${state.prestigeCount}</span>`
              : ''
          }
        </div>
      </div>
      <div class="tr-rank-list">${rowsHtml}</div>
      ${this.renderNetworkFeed(network)}
    `;
  }

  /** Legado do Serial Founder: Legacy Points e perks permanentes (systems/Legacy.ts). */
  private renderLegacy(state: GameState): string {
    const lp = state.legacy.points;
    if (state.legacy.earnedTotal <= 0 && state.prestigeCount <= 0) {
      return `<div class="tr-net-feed offline">${icon('crown')} <strong>Legado do Serial Founder</strong> — faça o Exit de uma startup (celular → Carreira, a partir do nível 20) para ganhar <strong>Legacy Points</strong> e comprar perks permanentes.</div>`;
    }
    const cards = LEGACY_PERKS.map((p) => {
      const lvl = perkLevel(state, p.id);
      const maxed = lvl >= p.maxLevel;
      const cost = perkCost(p, lvl);
      const can = !maxed && lp >= cost;
      return `
        <div class="tr-skill-card">
          <div>
            <div class="tr-skill-top">
              <span class="tr-skill-name">${icon(p.icon)} ${escapeHtml(p.name)}</span>
              <span class="tr-skill-lvl">${lvl}/${p.maxLevel}</span>
            </div>
            <p class="tr-zone-desc" style="margin-top:8px;">${escapeHtml(p.effect)}</p>
          </div>
          <div style="display:flex; justify-content:flex-end;">
            <button type="button" class="tr-btn success" data-buy-perk="${p.id}" ${can ? '' : 'disabled'}>
              ${maxed ? 'Máximo' : `${cost.toLocaleString('pt-BR')} LP`}
            </button>
          </div>
        </div>`;
    }).join('');
    return `
      <div class="tr-contracts-section">
        <h3>${icon('crown')} Legado do Serial Founder — <span style="color:var(--hx-accent);">${lp.toLocaleString('pt-BR')} LP</span> disponíveis</h3>
        <p class="tr-zone-desc">Perks permanentes: valem em todos os ciclos de Prestige. Total já ganho: ${state.legacy.earnedTotal.toLocaleString('pt-BR')} LP.</p>
        <div class="tr-skills-grid">${cards}</div>
      </div>`;
  }

  /** Feed da rede (deals fechados por outros founders). Offline: aviso discreto. */
  private renderNetworkFeed(network: NetworkSnapshot | null): string {
    if (!network || !network.online) {
      return `<div class="tr-net-feed offline">${icon('globe')} Rede offline — ranking só com os rivais locais. Inicie o servidor (<code>npm run server</code>) para ver founders reais e o feed global.</div>`;
    }
    const macro = network.macro
      ? `<div class="tr-net-macro">${icon('alert')} <strong>Evento global:</strong> ${escapeHtml(stripEmoji(network.macro.title))} — ${escapeHtml(stripEmoji(network.macro.desc))}</div>`
      : '';
    const now = Date.now();
    const ago = (ts: number): string => {
      const s = Math.max(0, Math.round((now - ts) / 1000));
      if (s < 60) return `${s}s`;
      if (s < 3600) return `${Math.round(s / 60)} min`;
      return `${Math.round(s / 3600)} h`;
    };
    const items = network.feed.length
      ? network.feed
          .map(
            (f) => `<li><span class="tr-net-time">${escapeHtml(ago(Number(f.ts) || now))}</span>
              <span>${escapeHtml(stripEmoji(String(f.text ?? '')))}</span>
              <span class="tr-net-zone">${icon('pin')} ${escapeHtml(getZoneName((ZONES.some((z) => z.id === f.zone) ? f.zone : 'city') as ZoneId))}</span></li>`
          )
          .join('')
      : '<li><span>Nenhuma atividade recente na rede.</span></li>';
    return `
      <div class="tr-net-feed">
        <h3>${icon('globe')} Feed da Rede</h3>
        ${macro}
        <ul>${items}</ul>
      </div>`;
  }

  /** Re-renderiza (ex.: quando chegam dados novos da rede com o modal aberto). */
  public refresh(): void {
    if (this.overlay) this.render();
  }

  private renderSkillsTab(state: GameState): string {
    const hasPoints = state.skillPoints > 0;
    const permBonusPct = Math.round((state.permanentMrrMult - 1) * 100);

    const skillsHtml = SKILLS_META.map((skill) => {
      const value = state.stats[skill.key];
      return `
        <div class="tr-skill-card">
          <div>
            <div class="tr-skill-top">
              <span class="tr-skill-name">${icon(skill.icon)} ${escapeHtml(skill.label)}</span>
              <span class="tr-skill-lvl">Nv. ${value}</span>
            </div>
            <p class="tr-zone-desc" style="margin-top:8px;">${escapeHtml(skill.effect)}</p>
          </div>
          <div style="display:flex; justify-content:flex-end;">
            <button
              type="button"
              class="tr-btn success"
              data-invest-stat="${skill.key}"
              ${hasPoints ? '' : 'disabled'}
            >
              +1 Ponto
            </button>
          </div>
        </div>
      `;
    }).join('');

    const contractsHtml =
      state.activeContracts.length > 0
        ? `<div class="tr-contract-list">
            ${state.activeContracts
              .map(
                (contract) => `
                  <div class="tr-contract-item">
                    <span>${icon('contract')} ${escapeHtml(contract)}</span>
                    <span class="tr-pill" style="color:#4ade80; border-color:rgba(74,222,128,0.4)">ATIVO</span>
                  </div>
                `
              )
              .join('')}
          </div>`
        : `<div class="tr-empty">
            Nenhum contrato global assinado ainda. Chegue ao Nível 30, viaje para Courchevel, Vale do Silício ou Shenzhen e negocie com executivos VIP!
          </div>`;

    return `
      <div class="tr-skills-header">
        <div>
          ${icon('energy')} <strong>Pontos de Skill Disponíveis:</strong>
          <span style="font-size:1.15rem; font-weight:900; color:${hasPoints ? '#fbbf24' : 'var(--hx-text-dim)'}; margin-left:6px;">
            ${state.skillPoints}
          </span>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <span class="tr-pill mmr-pill">${icon('energy')} MMR: ${Math.round(state.mmrScore)}</span>
          <span class="tr-pill" style="color:#4ade80;">MRR Permanente: +${permBonusPct}%</span>
          <span class="tr-pill" style="color:var(--hx-accent);">Distribuição Base: ${state.distribution.toFixed(2)}x</span>
        </div>
      </div>

      <div class="tr-skills-grid">${skillsHtml}</div>

      ${this.renderLegacy(state)}

      <div class="tr-contracts-section">
        <h3>${icon('contract')} Contratos Globais Assinados (${state.activeContracts.length})</h3>
        ${contractsHtml}
      </div>
    `;
  }

  private render(): void {
    if (!this.overlay || !this.state) return;

    const state = this.state;
    let tabBody = '';
    if (this.activeTab === 'travel') {
      tabBody = this.renderTravelTab(state);
    } else if (this.activeTab === 'rank') {
      tabBody = this.renderRankTab(state);
    } else {
      tabBody = this.renderSkillsTab(state);
    }

    this.overlay.innerHTML = iconizeHtml(`
      <div class="tr-card" role="dialog" aria-modal="true" aria-label="Mapa Mundial, Ranking e Skills">
        <div class="tr-topbar">
          <div class="tr-tabs">
            <button type="button" class="tr-tab-btn${this.activeTab === 'travel' ? ' active' : ''}" data-tab="travel">
              ${icon('globe')} Mapa Mundial
            </button>
            <button type="button" class="tr-tab-btn${this.activeTab === 'rank' ? ' active' : ''}" data-tab="rank">
              ${icon('trophy')} Ranking Global
            </button>
            <button type="button" class="tr-tab-btn${this.activeTab === 'skills' ? ' active' : ''}" data-tab="skills">
              ${icon('energy')} Skills & Contratos
              ${state.skillPoints > 0 ? `<span class="tr-tab-badge">${state.skillPoints}</span>` : ''}
            </button>
          </div>
          <button type="button" class="tr-close-btn" data-action="close" aria-label="Fechar">${icon('close')}</button>
        </div>
        <div class="tr-body">
          ${tabBody}
        </div>
      </div>
    `);

    // Bind events
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as TravelRankTab | undefined;
        if (nextTab && nextTab !== this.activeTab) {
          this.activeTab = nextTab;
          this.render();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-travel-zone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zone = btn.dataset.travelZone as ZoneId | undefined;
        if (zone && this.callbacks) {
          this.callbacks.onTravel(zone);
          this.close();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="skip-winter"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.callbacks) return;
        this.callbacks.onSkipWinter();
        this.render();
      });
    });

    const boostBtn = this.overlay.querySelector<HTMLButtonElement>('[data-action="sandbox-boost"]');
    if (boostBtn) {
      boostBtn.addEventListener('click', () => {
        if (!this.callbacks) return;
        this.callbacks.onSandboxBoost();
        this.render();
      });
    }

    const singularityBtn = this.overlay.querySelector<HTMLButtonElement>('[data-action="singularity-demo"]');
    if (singularityBtn) {
      singularityBtn.addEventListener('click', () => {
        if (!this.callbacks?.onSingularityDemo) return;
        this.callbacks.onSingularityDemo();
        this.render();
      });
    }

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-buy-perk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyPerk as LegacyPerkId | undefined;
        if (id && this.callbacks?.onBuyPerk) {
          this.callbacks.onBuyPerk(id);
          this.render();
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-invest-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stat = btn.dataset.investStat as StatKey | undefined;
        if (stat && this.callbacks) {
          this.callbacks.onInvestSkill(stat);
          this.render();
        }
      });
    });
  }
}
