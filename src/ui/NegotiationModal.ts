import { getSeasonFromMonth, ZONES } from '../game/data';
import { formatMoney } from '../game/state';
import { DealNPCDef, GameState, PuzzleOption, StatKey } from '../game/types';
import { icon, iconizeHtml } from './icons';
import { negotiationTrustBonus } from '../game/systems/TrustLedger';
import { networkNegotiationBonus } from '../game/systems/Network';
import { legacyNegotiationBonus } from '../game/systems/Legacy';
import { hatDealEffect } from '../game/systems/Hats';
import {
  AnchorId,
  AnchorResult,
  ANCHORS,
  anchorAcceptChance,
  anchorRepLabel,
  applyAnchorReputation,
  resolveAnchor,
} from '../game/systems/DealClose';

export interface NegotiationCallbacks {
  onSuccess: (
    npc: DealNPCDef,
    perfect: boolean,
    closeMult: number
  ) => { cash: number; xp: number; dist: number; winterBoost: boolean };
  onFail: (npc: DealNPCDef) => void;
  onChoiceFeedback: (good: boolean) => void;
  onClose: () => void;
}

const STAT_LABELS: Record<StatKey, string> = {
  pitch: 'Pitch',
  negociacao: 'Negociação',
  tech: 'Engenharia AI',
  distribuicao: 'Distribuição',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function shuffleOptions(options: PuzzleOption[]): PuzzleOption[] {
  const copy = [...options];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function ensureNegotiationStyles(): void {
  if (document.getElementById('founders-negotiation-styles')) return;
  const style = document.createElement('style');
  style.id = 'founders-negotiation-styles';
  style.textContent = `
    #negotiation-modal.neg-overlay {
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(4, 9, 20, 0.78);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
      animation: negFadeIn 0.2s ease-out;
    }
    @keyframes negFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    #negotiation-modal .neg-card {
      width: 100%;
      max-width: 720px;
      max-height: 92vh;
      overflow-y: auto;
      background: linear-gradient(160deg, rgba(var(--hx-bg-rgb), 0.98) 0%, rgba(10, 15, 30, 0.99) 100%);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
      border-radius: 18px;
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(var(--hx-accent-rgb), 0.12) inset;
      padding: 24px 26px;
      position: relative;
    }
    #negotiation-modal .neg-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      padding-bottom: 16px;
      border-bottom: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
    }
    #negotiation-modal .neg-npc-name {
      margin: 0;
      font-size: 1.35rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--hx-text);
    }
    #negotiation-modal .neg-npc-sub {
      margin: 4px 0 0;
      font-size: 0.86rem;
      color: var(--hx-text-dim);
    }
    #negotiation-modal .neg-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
      align-items: center;
    }
    #negotiation-modal .neg-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      background: rgba(var(--hx-hover-rgb), 0.7);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.22);
      color: var(--hx-text);
    }
    #negotiation-modal .neg-pill.stars {
      color: #fbbf24;
      background: rgba(251, 191, 36, 0.12);
      border-color: rgba(251, 191, 36, 0.35);
    }
    #negotiation-modal .neg-pill.winter {
      color: #fef08a;
      background: linear-gradient(90deg, rgba(234, 179, 8, 0.28), rgba(var(--hx-accent-rgb), 0.25));
      border-color: rgba(250, 204, 21, 0.65);
      box-shadow: 0 0 16px rgba(250, 204, 21, 0.22);
    }
    #negotiation-modal .neg-close-btn {
      background: rgba(var(--hx-raised-rgb), 0.85);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      color: var(--hx-text-soft);
      width: 34px;
      height: 34px;
      border-radius: 10px;
      cursor: pointer;
      font-size: 1rem;
      font-weight: 700;
      flex-shrink: 0;
      transition: background 0.15s, color 0.15s;
    }
    #negotiation-modal .neg-close-btn:hover {
      background: rgba(244, 63, 94, 0.22);
      color: #fda4af;
      border-color: rgba(244, 63, 94, 0.45);
    }
    #negotiation-modal .neg-meters {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin: 18px 0;
    }
    #negotiation-modal .neg-meter {
      background: rgba(var(--hx-bg-rgb), 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
      border-radius: 12px;
      padding: 10px 12px;
    }
    #negotiation-modal .neg-meter-head {
      display: flex;
      justify-content: space-between;
      font-size: 0.8rem;
      font-weight: 700;
      margin-bottom: 7px;
      color: var(--hx-text-soft);
    }
    #negotiation-modal .neg-bar-track {
      height: 10px;
      border-radius: 999px;
      background: rgba(var(--hx-raised-rgb), 0.95);
      overflow: hidden;
      position: relative;
    }
    #negotiation-modal .neg-bar-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.3s ease;
    }
    #negotiation-modal .neg-bar-fill.trust {
      background: linear-gradient(90deg, #38bdf8, #22c55e);
    }
    #negotiation-modal .neg-bar-fill.patience {
      background: linear-gradient(90deg, #f59e0b, #fbbf24);
    }
    #negotiation-modal .neg-bar-fill.patience.danger {
      background: linear-gradient(90deg, #e11d48, #fb7185);
    }
    #negotiation-modal .neg-round-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--hx-accent);
    }
    #negotiation-modal .neg-greeting {
      font-size: 0.83rem;
      color: var(--hx-text-dim);
      font-style: italic;
      margin: 0 0 12px;
      padding: 8px 12px;
      border-left: 2px solid rgba(var(--hx-accent-rgb), 0.45);
      background: rgba(var(--hx-raised-rgb), 0.35);
      border-radius: 0 8px 8px 0;
    }
    #negotiation-modal .neg-dialogue {
      background: rgba(var(--hx-raised-rgb), 0.6);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 12px;
      font-size: 1rem;
      line-height: 1.5;
      color: var(--hx-text);
    }
    #negotiation-modal .neg-clue {
      background: rgba(251, 191, 36, 0.09);
      border: 1px solid rgba(251, 191, 36, 0.28);
      color: #fde68a;
      border-radius: 10px;
      padding: 9px 13px;
      font-size: 0.83rem;
      line-height: 1.4;
      margin-bottom: 16px;
    }
    #negotiation-modal .neg-options {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    #negotiation-modal .neg-option-btn {
      text-align: left;
      width: 100%;
      padding: 13px 15px;
      border-radius: 12px;
      background: rgba(var(--hx-raised-rgb), 0.75);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
      color: var(--hx-text);
      cursor: pointer;
      transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    #negotiation-modal .neg-option-btn:hover:not(:disabled) {
      transform: translateY(-1px);
      border-color: rgba(var(--hx-accent-rgb), 0.75);
      background: rgba(30, 58, 95, 0.55);
    }
    #negotiation-modal .neg-option-btn:disabled {
      cursor: default;
      opacity: 0.62;
    }
    #negotiation-modal .neg-option-btn.chosen-good {
      opacity: 1;
      border-color: #22c55e;
      background: rgba(34, 197, 94, 0.16);
    }
    #negotiation-modal .neg-option-btn.chosen-bad {
      opacity: 1;
      border-color: #f43f5e;
      background: rgba(244, 63, 94, 0.16);
    }
    #negotiation-modal .neg-option-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    #negotiation-modal .tactic-tag {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 0.72rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: rgba(var(--hx-accent-rgb), 0.16);
      color: var(--hx-accent);
      border: 1px solid rgba(var(--hx-accent-rgb), 0.35);
    }
    #negotiation-modal .neg-stat-badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 0.72rem;
      font-weight: 700;
      background: rgba(var(--hx-neutral-rgb), 0.15);
      color: var(--hx-text-soft);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
    }
    #negotiation-modal .neg-stat-badge.met {
      background: rgba(34, 197, 94, 0.18);
      color: #86efac;
      border-color: rgba(34, 197, 94, 0.48);
    }
    #negotiation-modal .neg-option-text {
      font-size: 0.92rem;
      line-height: 1.42;
      color: var(--hx-text);
    }
    #negotiation-modal .feedback-box {
      margin-top: 16px;
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.25);
      background: rgba(var(--hx-bg-rgb), 0.85);
      font-size: 0.92rem;
      line-height: 1.48;
      animation: negFadeIn 0.2s ease-out;
    }
    #negotiation-modal .feedback-box.good {
      border-color: rgba(34, 197, 94, 0.55);
      background: rgba(20, 83, 45, 0.26);
      color: #dcfce7;
    }
    #negotiation-modal .feedback-box.bad {
      border-color: rgba(244, 63, 94, 0.55);
      background: rgba(136, 19, 55, 0.26);
      color: #ffe4e6;
    }
    #negotiation-modal .neg-delta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
      font-size: 0.78rem;
      font-weight: 700;
    }
    #negotiation-modal .neg-delta-pill {
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(var(--hx-bg-rgb), 0.65);
    }
    #negotiation-modal .neg-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 18px;
    }
    #negotiation-modal .neg-btn {
      padding: 11px 20px;
      border-radius: 10px;
      border: none;
      font-size: 0.9rem;
      font-weight: 800;
      cursor: pointer;
      transition: transform 0.14s ease, filter 0.14s ease;
    }
    #negotiation-modal .neg-btn:hover {
      transform: translateY(-1px);
      filter: brightness(1.08);
    }
    #negotiation-modal .neg-btn.primary {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      color: var(--hx-text);
    }
    #negotiation-modal .neg-btn.success {
      background: linear-gradient(135deg, #10b981, #059669);
      color: var(--hx-text);
    }
    #negotiation-modal .neg-btn.secondary {
      background: rgba(var(--hx-hover-rgb), 0.85);
      color: var(--hx-text);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
    }
    #negotiation-modal .neg-result-box {
      text-align: center;
      padding: 18px 12px 6px;
    }
    #negotiation-modal .neg-result-icon {
      font-size: 2.8rem;
      margin-bottom: 8px;
    }
    #negotiation-modal .neg-result-title {
      margin: 0 0 6px;
      font-size: 1.5rem;
      font-weight: 900;
    }
    #negotiation-modal .neg-result-title.win {
      color: #4ade80;
    }
    #negotiation-modal .neg-result-title.lose {
      color: #fb7185;
    }
    #negotiation-modal .neg-reward-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin: 18px 0;
    }
    #negotiation-modal .neg-reward-card {
      background: rgba(var(--hx-raised-rgb), 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      border-radius: 12px;
      padding: 12px 10px;
    }
    #negotiation-modal .neg-reward-label {
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--hx-text-dim);
      margin-bottom: 4px;
    }
    #negotiation-modal .neg-reward-value {
      font-size: 1.15rem;
      font-weight: 800;
      color: var(--hx-text);
    }
    #negotiation-modal .neg-contract-banner {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.18), rgba(var(--hx-accent-rgb), 0.16));
      border: 1px solid rgba(52, 211, 153, 0.45);
      border-radius: 12px;
      padding: 12px 16px;
      margin: 14px 0 6px;
      font-weight: 700;
      color: #a7f3d0;
    }
    @media (max-width: 560px) {
      #negotiation-modal .neg-meters,
      #negotiation-modal .neg-reward-grid {
        grid-template-columns: 1fr;
      }
    }
      #negotiation-modal .neg-ledger {
      margin-left: 6px;
      padding: 1px 6px;
      font: 700 0.7rem/1.4 var(--hx-font-mono);
      box-shadow: inset 0 0 0 1px currentColor;
    }
    #negotiation-modal .neg-ledger.pos { color: var(--hx-money); }
    #negotiation-modal .tactic-tag kbd {
      font: 700 0.68rem/1 var(--hx-font-mono);
      padding: 2px 5px;
      margin-right: 4px;
      color: var(--hx-text-soft);
      box-shadow: inset 0 0 0 1px rgba(var(--hx-neutral-rgb), 0.35);
      border-radius: 3px;
    }
    #negotiation-modal .neg-anchor-mult {
      font: 800 0.95rem/1 var(--hx-font-mono);
      color: var(--hx-money);
    }
    #negotiation-modal .neg-anchor-odds {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.76rem;
      color: var(--hx-text-soft);
    }
    #negotiation-modal .neg-anchor-bar {
      flex: 0 0 90px;
      height: 6px;
      background: rgba(var(--hx-neutral-rgb), 0.18);
      overflow: hidden;
    }
    #negotiation-modal .neg-anchor-bar i {
      display: block;
      height: 100%;
      background: var(--hx-money);
    }
    #negotiation-modal .neg-anchor.mid .neg-anchor-bar i { background: var(--hx-warn); }
    #negotiation-modal .neg-anchor.high .neg-anchor-bar i { background: var(--hx-alert); }
    #negotiation-modal .neg-pill.counter {
      color: var(--hx-warn);
      box-shadow: inset 0 0 0 1px currentColor;
    }
    #negotiation-modal .neg-ledger.neg { color: var(--hx-alert); }
  `;
  document.head.appendChild(style);
}

interface RewardSummary {
  cash: number;
  xp: number;
  dist: number;
  winterBoost: boolean;
  perfect: boolean;
}

export class NegotiationModal {
  private overlay: HTMLDivElement | null = null;
  private npc: DealNPCDef | null = null;
  private state: GameState | null = null;
  private callbacks: NegotiationCallbacks | null = null;

  private trust = 25;
  private patience = 100;
  private displayedTrust = 25;
  private displayedPatience = 100;
  private roundIndex = 0;
  private currentOptions: PuzzleOption[] = [];
  private selectedOption: PuzzleOption | null = null;
  private statBonusTriggered = false;
  private lastTrustDelta = 0;
  private lastPatienceDelta = 0;
  private phase: 'playing' | 'closing' | 'success' | 'failed' = 'playing';
  private anchorResult: AnchorResult | null = null;
  private failReason = '';
  private lastFeedback = '';
  private rewardSummary: RewardSummary | null = null;
  /** rAF da animação das barras; cancelado no fechamento/re-render para não vazar entre partidas. */
  private barsRaf = 0;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen()) return;
    if (e.key === 'Escape') {
      this.close();
      return;
    }
    if (e.repeat) return;
    // Atalhos: 1/2/3 escolhem a opção (ou a âncora no fechamento); Enter avança.
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= 3) {
      if (this.phase === 'playing' && !this.selectedOption) {
        const opt = this.currentOptions[n - 1];
        if (opt) {
          e.preventDefault();
          this.handleSelectOption(opt);
        }
      } else if (this.phase === 'closing') {
        const a = ANCHORS[n - 1];
        if (a) {
          e.preventDefault();
          this.handleAnchor(a.id);
        }
      }
    } else if (e.key === 'Enter' && this.phase === 'playing' && this.selectedOption) {
      e.preventDefault();
      this.handleAdvanceRound();
    }
  };

  public open(
    npc: DealNPCDef,
    state: GameState,
    callbacks: NegotiationCallbacks
  ): void {
    ensureNegotiationStyles();
    this.teardownDom();

    this.npc = npc;
    this.state = state;
    this.callbacks = callbacks;
    this.resetRun();

    const overlay = document.createElement('div');
    overlay.id = 'negotiation-modal';
    overlay.className = 'neg-overlay';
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
    // Confiança já conquistada: sair no fechamento assina a proposta segura em vez de perder o deal.
    if (this.phase === 'closing') this.handleAnchor('safe');
    const onClose = this.callbacks?.onClose;
    this.teardownDom();
    this.npc = null;
    this.state = null;
    this.callbacks = null;
    onClose?.();
  }

  public isOpen(): boolean {
    return this.overlay !== null;
  }

  private teardownDom(): void {
    cancelAnimationFrame(this.barsRaf);
    this.barsRaf = 0;
    window.removeEventListener('keydown', this.handleKeyDown);
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  /** Confiança inicial extra: Trust Ledger + Legado (Warm Intros) + doutrina (Hat). */
  private startTrustBonus(state: GameState): number {
    return negotiationTrustBonus(state) + networkNegotiationBonus(state) + legacyNegotiationBonus(state) + hatDealEffect(state).trust;
  }

  /** Pílula com o efeito do Trust Ledger na confiança inicial (some quando é 0). */
  private renderLedgerHint(): string {
    if (!this.state) return '';
    const b = this.startTrustBonus(this.state);
    if (b === 0) return '';
    return ` <span class="neg-ledger ${b > 0 ? 'pos' : 'neg'}" title="Confiança inicial: reputação (Trust ${Math.round(this.state.trust.score)}/100), Legado (Warm Intros) e ${escapeHtml(hatDealEffect(this.state).label)}">Reputação ${b > 0 ? '+' : ''}${b}</span>`;
  }

  private resetRun(): void {
    // Trust Ledger: reputação pública de cumprir pactos ajusta a confiança inicial (±10).
    // Legado (Warm Intros) também soma confiança inicial.
    const start = clamp(
      25 + (this.state ? this.startTrustBonus(this.state) : 0),
      5,
      60
    );
    this.trust = start;
    this.patience = 100;
    this.displayedTrust = start;
    this.displayedPatience = 100;
    this.roundIndex = 0;
    this.selectedOption = null;
    this.statBonusTriggered = false;
    this.lastTrustDelta = 0;
    this.lastPatienceDelta = 0;
    this.phase = 'playing';
    this.failReason = '';
    this.lastFeedback = '';
    this.rewardSummary = null;
    this.anchorResult = null;
    if (this.npc && this.npc.rounds.length > 0) {
      this.currentOptions = shuffleOptions(this.npc.rounds[0].options);
    } else {
      this.currentOptions = [];
    }
  }

  private handleSelectOption(opt: PuzzleOption): void {
    if (!this.npc || !this.state || !this.callbacks || this.selectedOption || this.phase !== 'playing') {
      return;
    }

    const metStatCheck =
      opt.statCheck !== undefined &&
      this.state.stats[opt.statCheck.stat] >= opt.statCheck.min;

    const effectiveTrustDelta = opt.trustDelta + (metStatCheck ? 12 : 0);
    const effectivePatienceDelta = opt.patienceDelta;

    this.selectedOption = opt;
    this.statBonusTriggered = metStatCheck;
    this.lastTrustDelta = effectiveTrustDelta;
    this.lastPatienceDelta = effectivePatienceDelta;
    this.lastFeedback = opt.feedback;

    this.trust = clamp(this.trust + effectiveTrustDelta, 0, 100);
    this.patience = clamp(this.patience + effectivePatienceDelta, 0, 100);

    this.callbacks.onChoiceFeedback(opt.trustDelta > 0);

    if (this.patience <= 0) {
      this.phase = 'failed';
      this.failReason =
        'A paciência do executivo chegou a zero e a reunião foi encerrada antes da assinatura.';
      this.callbacks.onFail(this.npc);
      this.render();
      return;
    }

    this.render();
  }

  private handleAdvanceRound(): void {
    if (!this.npc || !this.callbacks || this.phase !== 'playing') return;

    const nextIdx = this.roundIndex + 1;
    if (nextIdx < this.npc.rounds.length) {
      this.roundIndex = nextIdx;
      this.selectedOption = null;
      this.statBonusTriggered = false;
      this.currentOptions = shuffleOptions(this.npc.rounds[nextIdx].options);
      this.render();
      return;
    }

    // End of all rounds
    const succeeded = this.trust >= 70 || (this.patience > 0 && this.trust >= 65);
    if (succeeded) {
      // Confiança conquistada: agora o founder escolhe quanto pedir (systems/DealClose.ts).
      this.phase = 'closing';
    } else {
      this.phase = 'failed';
      this.failReason = `Confiança final de ${this.trust}% ficou abaixo do mínimo (65%) para fechar o contrato.`;
      this.callbacks.onFail(this.npc);
    }
    this.render();
  }

  private handleAnchor(id: AnchorId): void {
    if (!this.npc || !this.callbacks || this.phase !== 'closing') return;
    const res = resolveAnchor(id, this.trust, this.patience, this.npc.difficulty);
    this.anchorResult = res;
    // Reputação só no 1º fechamento com este NPC (repetir deal não pode farmar Trust).
    if (this.state && !this.state.completedDeals.includes(this.npc.id)) applyAnchorReputation(this.state, res);
    const perfect = this.patience === 100 && res.accepted;
    this.callbacks.onChoiceFeedback(res.accepted);
    const result = this.callbacks.onSuccess(this.npc, perfect, res.mult);
    this.rewardSummary = { ...result, perfect };
    this.phase = 'success';
    this.render();
  }

  private renderClosingBody(npc: DealNPCDef): string {
    const repeat = !!this.state?.completedDeals.includes(npc.id);
    const buttons = ANCHORS.map((a, idx) => {
      const chance = anchorAcceptChance(a.id, this.trust, this.patience, npc.difficulty);
      const pct = Math.round(chance * 100);
      const risk = pct >= 90 ? 'low' : pct >= 55 ? 'mid' : 'high';
      return `
        <button type="button" class="neg-option-btn neg-anchor ${risk}" data-anchor="${a.id}">
          <div class="neg-option-top">
            <span class="tactic-tag"><kbd>${idx + 1}</kbd> ${escapeHtml(a.tactic)}</span>
            <span class="neg-anchor-mult">${a.mult.toFixed(2)}x</span>
          </div>
          <div class="neg-option-text"><strong>${escapeHtml(a.label)}:</strong> “${escapeHtml(a.line)}”</div>
          <div class="neg-anchor-odds">
            <div class="neg-anchor-bar"><i style="width:${pct}%"></i></div>
            <span>${pct}% de aceite${a.id === 'safe' ? '' : ` · se recusar: contraproposta ${a.counterMult.toFixed(2)}x`}${anchorRepLabel(a) && !repeat ? ` · ${escapeHtml(anchorRepLabel(a))}` : ''}</span>
          </div>
        </button>`;
    }).join('');
    return `
      <div class="neg-round-meta">
        <span>Fechamento</span>
        <span>Contrato: ${escapeHtml(npc.contractName)}</span>
      </div>
      <div class="neg-dialogue">“Ok, você me convenceu. Qual é o número?”</div>
      <div class="neg-clue">${icon('idea')} Quem ancora primeiro define a ZOPA. Confiança alta e paciência sobrando tornam a âncora alta mais crível; recusa vira contraproposta (o contrato nunca se perde aqui).</div>
      <div class="neg-options">${buttons}</div>
    `;
  }

  private renderHeader(npc: DealNPCDef, state: GameState): string {
    const zone = ZONES.find((z) => z.id === npc.zone);
    const season = getSeasonFromMonth(state.month);
    const isWinterBonus = npc.zone === 'courchevel' && season === 'Inverno';
    const stars = '★'.repeat(npc.difficulty) + '☆'.repeat(5 - npc.difficulty);
    const zoneName = zone ? zone.name : npc.zone;

    return `
      <div class="neg-header">
        <div>
          <h2 class="neg-npc-name">${escapeHtml(npc.name)}</h2>
          <p class="neg-npc-sub">${escapeHtml(npc.title)} • <strong>${escapeHtml(npc.company)}</strong></p>
          <div class="neg-badges">
            <span class="neg-pill stars" title="Dificuldade ${npc.difficulty}/5">${stars}</span>
            <span class="neg-pill">${icon('pin')} ${escapeHtml(zoneName)}</span>
            ${
              isWinterBonus
                ? `<span class="neg-pill winter">${icon('snow')} BÔNUS TEMPORADA DE INVERNO (+80%)</span>`
                : ''
            }
          </div>
        </div>
        <button type="button" class="neg-close-btn" data-action="close" aria-label="Fechar">${icon('close')}</button>
      </div>
    `;
  }

  private renderMeters(): string {
    const patienceDanger = this.patience <= 35 ? ' danger' : '';
    return `
      <div class="neg-meters">
        <div class="neg-meter">
          <div class="neg-meter-head">
            <span>${icon('handshake')} Confiança (Meta: 65%+)${this.renderLedgerHint()}</span>
            <span>${this.trust}%</span>
          </div>
          <div class="neg-bar-track">
            <div class="neg-bar-fill trust" data-bar="trust" style="width: ${this.displayedTrust}%"></div>
          </div>
        </div>
        <div class="neg-meter">
          <div class="neg-meter-head">
            <span>${icon('clock')} Paciência</span>
            <span>${this.patience}%</span>
          </div>
          <div class="neg-bar-track">
            <div class="neg-bar-fill patience${patienceDanger}" data-bar="patience" style="width: ${this.displayedPatience}%"></div>
          </div>
        </div>
      </div>
    `;
  }

  private renderPlayingBody(npc: DealNPCDef, state: GameState): string {
    const round = npc.rounds[this.roundIndex];
    const totalRounds = npc.rounds.length;
    const isLastRound = this.roundIndex === totalRounds - 1;
    const canCloseDeal = this.trust >= 70 || (this.patience > 0 && this.trust >= 65);

    const optionsHtml = this.currentOptions
      .map((opt, idx) => {
        const statCheck = opt.statCheck;
        let statBadgeHtml = '';
        if (statCheck) {
          const currentVal = state.stats[statCheck.stat];
          const met = currentVal >= statCheck.min;
          const label = STAT_LABELS[statCheck.stat];
          statBadgeHtml = `<span class="neg-stat-badge${met ? ' met' : ''}">
            ${met ? `${icon('check')}` : `${icon('lock')}`} Bônus ${escapeHtml(label)} ≥ ${statCheck.min} ${met ? '(+12 Confiança)' : `(Você: ${currentVal})`}
          </span>`;
        }

        let chosenClass = '';
        if (this.selectedOption === opt) {
          chosenClass = opt.trustDelta > 0 ? ' chosen-good' : ' chosen-bad';
        }

        return `
          <button
            type="button"
            class="neg-option-btn${chosenClass}"
            data-option-idx="${idx}"
            ${this.selectedOption ? 'disabled' : ''}
          >
            <div class="neg-option-top">
              <span class="tactic-tag"><kbd>${idx + 1}</kbd> ${escapeHtml(opt.tactic)}</span>
              ${statBadgeHtml}
            </div>
            <div class="neg-option-text">${escapeHtml(opt.text)}</div>
          </button>
        `;
      })
      .join('');

    let feedbackHtml = '';
    let actionHtml = '';
    if (this.selectedOption) {
      const isGood = this.selectedOption.trustDelta > 0;
      const trustSign = this.lastTrustDelta >= 0 ? `+${this.lastTrustDelta}` : `${this.lastTrustDelta}`;
      const patienceSign =
        this.lastPatienceDelta >= 0 ? `+${this.lastPatienceDelta}` : `${this.lastPatienceDelta}`;

      feedbackHtml = `
        <div class="feedback-box ${isGood ? 'good' : 'bad'}">
          <div>${escapeHtml(this.selectedOption.feedback)}</div>
          <div class="neg-delta-row">
            <span class="neg-delta-pill">${icon('handshake')} Confiança: ${trustSign}%</span>
            <span class="neg-delta-pill">${icon('clock')} Paciência: ${patienceSign}%</span>
            ${
              this.statBonusTriggered
                ? `<span class="neg-delta-pill">${icon('sparkle')} Bônus de Atributo: +12% Confiança!</span>`
                : ''
            }
          </div>
        </div>
      `;

      const nextLabel = isLastRound
        ? canCloseDeal
          ? 'Ir para o Fechamento →'
          : 'Ver Resultado →'
        : 'Próxima Rodada →';

      actionHtml = `
        <div class="neg-actions">
          <button type="button" class="neg-btn ${isLastRound && canCloseDeal ? 'success' : 'primary'}" data-action="next">
            ${nextLabel}
          </button>
        </div>
      `;
    }

    return `
      <div class="neg-round-meta">
        <span>Rodada ${this.roundIndex + 1} / ${totalRounds}</span>
        <span>Contrato: ${escapeHtml(npc.contractName)}</span>
      </div>
      ${
        this.roundIndex === 0
          ? `<p class="neg-greeting">“${escapeHtml(npc.greeting)}”</p>`
          : ''
      }
      <div class="neg-dialogue">“${escapeHtml(round.npcLine)}”</div>
      <div class="neg-clue">${icon('idea')} ${escapeHtml(round.clue)}</div>
      <div class="neg-options">${optionsHtml}</div>
      ${feedbackHtml}
      ${actionHtml}
    `;
  }

  private renderSuccessBody(npc: DealNPCDef): string {
    const reward = this.rewardSummary;
    if (!reward) return '';

    const distPct = Math.round(reward.dist * 100);
    return `
      <div class="neg-result-box">
        <div class="neg-result-icon">${icon('trophy')}</div>
        <h3 class="neg-result-title win">Contrato Assinado!</h3>
        <p class="neg-npc-sub">
          Você conquistou <strong>${escapeHtml(npc.name)}</strong> (${escapeHtml(npc.company)}) com ${this.trust}% de confiança.
        </p>

        <div class="neg-badges" style="justify-content:center; margin-top: 12px;">
          ${
            reward.perfect
              ? `<span class="neg-pill stars">${icon('sparkle')} NEGOCIAÇÃO PERFEITA (+25%)</span>`
              : ''
          }
          ${
            this.anchorResult
              ? `<span class="neg-pill ${this.anchorResult.accepted ? 'stars' : 'counter'}">${icon('contract')} ${
                  this.anchorResult.accepted
                    ? `${escapeHtml(this.anchorResult.anchor.label)} aceita (${this.anchorResult.mult.toFixed(2)}x)`
                    : `Âncora recusada: contraproposta ${this.anchorResult.mult.toFixed(2)}x`
                }</span>`
              : ''
          }
          ${
            reward.winterBoost
              ? `<span class="neg-pill winter">${icon('snow')} BÔNUS INVERNO COURCHEVEL (+80%)</span>`
              : ''
          }
        </div>

        <div class="neg-reward-grid">
          <div class="neg-reward-card">
            <div class="neg-reward-label">Caixa Recebido</div>
            <div class="neg-reward-value" style="color:#4ade80">+${escapeHtml(formatMoney(reward.cash))}</div>
          </div>
          <div class="neg-reward-card">
            <div class="neg-reward-label">Experiência</div>
            <div class="neg-reward-value" style="color:var(--hx-accent)">+${reward.xp.toLocaleString('pt-BR')} XP</div>
          </div>
          <div class="neg-reward-card">
            <div class="neg-reward-label">Distribuição Global</div>
            <div class="neg-reward-value" style="color:#fbbf24">+${distPct}%</div>
          </div>
        </div>

        <div class="neg-contract-banner">
          ${icon('contract')} Contrato Permanente Desbloqueado: ${escapeHtml(npc.contractName)}
        </div>

        <div class="neg-actions" style="justify-content:center;">
          <button type="button" class="neg-btn success" data-action="close">Continuar Jornada</button>
        </div>
      </div>
    `;
  }

  private renderFailedBody(npc: DealNPCDef): string {
    return `
      <div class="neg-result-box">
        <div class="neg-result-icon">${icon('briefcase')}</div>
        <h3 class="neg-result-title lose">Negociação Perdida</h3>
        <p class="neg-npc-sub">${escapeHtml(this.failReason)}</p>

        ${
          this.lastFeedback
            ? `<div class="feedback-box bad" style="text-align:left; margin-top:14px;">
                <strong>Última reação de ${escapeHtml(npc.name)}:</strong><br />
                ${escapeHtml(this.lastFeedback)}
              </div>`
            : ''
        }

        <div class="neg-clue" style="text-align:left; margin-top:14px;">
          ${icon('idea')} <strong>Dica Estratégica:</strong> Leia atentamente as dicas culturais de cada rodada, evite respostas impacientes ou genéricas e invista pontos de Skill em <strong>Pitch</strong>, <strong>Negociação</strong> e <strong>Engenharia AI</strong> para ganhar +12% de Confiança extra!
        </div>

        <div class="neg-actions" style="justify-content:center;">
          <button type="button" class="neg-btn secondary" data-action="close">Voltar</button>
          <button type="button" class="neg-btn primary" data-action="retry">${icon('refresh')} Tentar Novamente</button>
        </div>
      </div>
    `;
  }

  private render(): void {
    if (!this.overlay || !this.npc || !this.state) return;

    let bodyHtml = '';
    if (this.phase === 'playing') {
      bodyHtml = this.renderPlayingBody(this.npc, this.state);
    } else if (this.phase === 'closing') {
      bodyHtml = this.renderClosingBody(this.npc);
    } else if (this.phase === 'success') {
      bodyHtml = this.renderSuccessBody(this.npc);
    } else {
      bodyHtml = this.renderFailedBody(this.npc);
    }

    this.overlay.innerHTML = iconizeHtml(`
      <div class="neg-card" role="dialog" aria-modal="true" aria-label="Negociação com ${escapeHtml(this.npc.name)}">
        ${this.renderHeader(this.npc, this.state)}
        ${this.renderMeters()}
        ${bodyHtml}
      </div>
    `);

    // Animate Trust & Patience bars smoothly from previous values
    const targetTrust = this.trust;
    const targetPatience = this.patience;
    cancelAnimationFrame(this.barsRaf);
    this.barsRaf = 0;
    if (this.displayedTrust !== targetTrust || this.displayedPatience !== targetPatience) {
      this.barsRaf = requestAnimationFrame(() => {
        this.barsRaf = 0;
        if (!this.overlay) return;
        const trustBar = this.overlay.querySelector<HTMLElement>('[data-bar="trust"]');
        const patienceBar = this.overlay.querySelector<HTMLElement>('[data-bar="patience"]');
        if (trustBar) trustBar.style.width = `${targetTrust}%`;
        if (patienceBar) patienceBar.style.width = `${targetPatience}%`;
        this.displayedTrust = targetTrust;
        this.displayedPatience = targetPatience;
      });
    }

    // Bind events
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    const nextBtn = this.overlay.querySelector<HTMLButtonElement>('[data-action="next"]');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => this.handleAdvanceRound());
    }

    const retryBtn = this.overlay.querySelector<HTMLButtonElement>('[data-action="retry"]');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        this.resetRun();
        this.render();
      });
    }

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-anchor]').forEach((btn) => {
      btn.addEventListener('click', () => this.handleAnchor(btn.dataset.anchor as AnchorId));
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-option-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.optionIdx);
        const opt = this.currentOptions[idx];
        if (opt) {
          this.handleSelectOption(opt);
        }
      });
    });
  }
}
