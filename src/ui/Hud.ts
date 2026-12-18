import '../styles/hud.css';
import { ALIGNMENT_INFO, CARS, CITY_LANDMARKS, getSeasonFromMonth, MONTH_NAMES, ZONES } from '../game/data';
import { formatMoney, getExposureRisk } from '../game/state';
import { GameState, HatAlignment, LandmarkId } from '../game/types';
import { WorldTelemetry } from '../world/World3D';
import { icon, IconName, stripEmoji } from './icons';
import { flowTier } from '../game/systems/Flow';
import { networkEffects, networkLabel, networkOf } from '../game/systems/Network';
import { activeMain, activeSide, describeReward } from '../game/systems/Quests';
import { currentTitle } from '../game/systems/Achievements';
import { currentCoach, noteOnboardingEvent, skipCoach, uiUnlocks, UNLOCK_LABELS, type UiUnlocks } from '../game/systems/Onboarding';


/**
 * HUD PRINCIPAL — direção de arte "hacker urbano + IA" (design system v2, src/styles/theme.css).
 *
 * Regras de implementação (herdadas da v1, não quebrar):
 * - O DOM é montado UMA vez. `update()` (~350 ms) e `updateDynamic()` (todo frame) só escrevem no
 *   DOM quando o valor muda (`setText`/`setWidth`/`show`). Nunca recriar via innerHTML a cada tick.
 * - Visibilidade via atributo `hidden` (protegido por `.hud-root [hidden]`).
 *
 * Camadas (minimalista: só o essencial fica fixo):
 * 1. Superior direito: caixa (maior número da tela), MRR/s, métricas secundárias, vitais, ações.
 * 2. Superior esquerdo: identidade (nível, startup, hat, XP), local/data, procurado, Singularidade.
 * 3. Centro-baixo: prompt contextual com tecla. 4. Inferior direito: Claude Code / velocímetro.
 *
 * Também define a "era" visual no <html data-era> (raw → product → singularity), que muda o tema
 * inteiro da interface conforme o progresso.
 */

export interface HudCallbacks {
  onPhone: () => void;
  onCyber: (highExposure: boolean) => void;
  onMap: () => void;
  onRank: (hasSkillPoints: boolean) => void;
  onReset: () => void;
  onDemo30: () => void;
  onDemoAgi: () => void;
  onToggleCar: () => void;
  onClaude: () => void;
  onInteract: () => void;
  /** Campanha de lançamento [G] (systems/Street.ts). */
  onCampaign?: () => void;
  /** Algo da HUD apareceu pela primeira vez nesta sessão (onboarding progressivo). */
  onUnlock?: (label: string) => void;
}

export interface HudEconomy {
  totalCashPerSec: number;
  netCashPerSec: number;
  burnPerSec: number;
  clickCash: number;
}

export type UiEra = 'raw' | 'product' | 'singularity';

/** Era visual da interface a partir do progresso (não altera gameplay). */
export function computeEra(state: GameState): UiEra {
  if (
    state.singularityAchieved ||
    state.singularityProgress > 0 ||
    (state.verticals['singularity_core'] || 0) > 0 ||
    state.level >= 40
  ) {
    return 'singularity';
  }
  if (state.completedAuctions.length > 0 || state.level >= 14) return 'product';
  return 'raw';
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n));
}

function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

function setWidth(e: HTMLElement, pct: number): void {
  const w = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
  if (e.style.width !== w) e.style.width = w;
}

function show(e: HTMLElement, visible: boolean): void {
  if (e.hidden === visible) e.hidden = !visible;
}

/** Troca o ícone de um contêiner só quando o nome muda. */
function setIcon(holder: HTMLElement, name: IconName): void {
  if (holder.dataset.icon === name) return;
  holder.dataset.icon = name;
  holder.innerHTML = icon(name);
}

function iconSpan(name: IconName, cls = 'hx-ic'): HTMLSpanElement {
  const s = el('span', cls);
  setIcon(s, name);
  return s;
}

function kbd(key: string): HTMLSpanElement {
  return el('span', 'hx-kbd', key);
}

function hudButton(iconName: IconName, label: string, key: string, title: string, extra = ''): HTMLButtonElement {
  const b = el('button', `hx-btn${extra ? ' ' + extra : ''}`);
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.append(iconSpan(iconName), el('span', 'hx-btn-label', label));
  if (key) b.append(kbd(key));
  return b;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPARK_W = 120;
const SPARK_H = 18;
const SPARK_SAMPLES = 86;

const SEASON_ICON: Record<string, IconName> = { Inverno: 'snow', Verão: 'sun', Primavera: 'flower', Outono: 'leaf' };
const HAT_ICON: Record<HatAlignment, IconName> = { white: 'hatWhite', grey: 'hatGrey', black: 'hatBlack' };
const HAT_SHORT: Record<HatAlignment, string> = { white: 'WHITE HAT', grey: 'GREY HAT', black: 'BLACK HAT' };
/** Ícone de cada local da cidade (substitui os emojis de data.ts na interface). */
export const LANDMARK_ICON: Record<LandmarkId, IconName> = {
  home: 'home',
  hq: 'hq',
  dealership: 'car',
  club: 'club',
  airport: 'jet',
  datacenter: 'datacenter',
};

export class Hud {
  // Superior esquerdo
  private levelNum = el('span', 'hx-lvl-num');
  private startupName = el('span', 'hx-startup');
  private mmrText = el('span', 'hx-meta-item');
  private hatBox = el('span', 'hx-meta-item hx-hat');
  private hatIcon = el('span', 'hx-ic');
  private hatText = el('span');
  private titleChip = el('span', 'hx-meta-item hx-title');
  private xpFill = el('div', 'hx-xp-fill');
  private xpText = el('span', 'hx-xp-text');
  private zoneText = el('span');
  private seasonIcon = el('span', 'hx-ic');
  private seasonText = el('span');
  private wantedChip = el('span', 'hx-chip hx-chip-alert');
  /** Status da rede (servidor MMO) + evento macro global ativo. */
  private netChip = el('span', 'hx-chip hx-chip-net');
  private netText = el('span');
  private netKey = '';
  private wantedText = el('span');
  // Objetivo atual (systems/Quests.ts)
  private objBox = el('div', 'hx-obj hx-panel');
  private objAct = el('span', 'hx-obj-act');
  private objIcon = el('span', 'hx-ic');
  private objTitle = el('span', 'hx-obj-title');
  private objHint = el('div', 'hx-obj-hint');
  private objFill = el('div', 'hx-obj-fill');
  private objProg = el('span', 'hx-obj-prog');
  private objReward = el('div', 'hx-obj-reward');
  private objSide = el('div', 'hx-obj-side');
  private objKey = '';

  // Onboarding: coach + HUD progressiva (systems/Onboarding.ts)
  private coach = el('div', 'hx-coach hx-panel');
  private coachStep = el('span', 'hx-coach-step');
  private coachText = el('div', 'hx-coach-text');
  private coachSkip = el('button', 'hx-coach-skip', 'Pular tutorial');
  private coachKey = '';
  private mapBtn: HTMLButtonElement | null = null;
  private rankBtn: HTMLButtonElement | null = null;
  private extraMetricEls: HTMLElement[] = [];
  private unlocks: UiUnlocks | null = null;
  private moveOrigin: { x: number; z: number } | null = null;
  private moveOriginAt = 0;
  private lastState: GameState | null = null;
  private singularityBox = el('div', 'hx-sing');
  private singularityValue = el('span', 'hx-sing-val');
  private singularityFill = el('div', 'hx-sing-fill');

  // Superior direito
  private rentTag = el('span', 'hx-rent');
  private mrrRow = el('div', 'hx-mrr');
  private rentText = el('span', '', 'ALUGUEL');
  private cash = el('span', 'hx-cash-val');
  private mrr = el('span', 'hx-mrr-val');
  private valuation = el('span', 'hx-metric-val');
  private clout = el('span', 'hx-metric-val');
  private guanxi = el('span', 'hx-metric-val');
  private escort = el('span', 'hx-metric-val');
  private energyFill = el('div', 'hx-vital-fill energy');
  private energyText = el('span', 'hx-vital-val');
  private stressFill = el('div', 'hx-vital-fill stress');
  private stressText = el('span', 'hx-vital-val');
  private cyberBtn: HTMLButtonElement;
  private cyberIcon: HTMLSpanElement;
  private rankBadge = el('span', 'hx-badge');
  private demo30Btn: HTMLButtonElement | null = null;
  private demoAgiBtn: HTMLButtonElement | null = null;

  // Dock inferior direito
  private speedoCard = el('div', 'hx-speedo hx-panel');
  private speedoVal = el('span', 'hx-speedo-val', '0');
  private speedoCar = el('div', 'hx-speedo-car');
  private speedoFill = el('div', 'hx-speedo-fill');
  private carBtn = el('button', 'hx-dock-btn');
  private carBtnLabel = el('span');
  private claudeBtn = el('button', 'hx-claude');
  private campaignBtn = el('button', 'hx-campaign');
  private campaignLabel = el('span', 'hx-campaign-label', 'Campanha');
  private campaignFill = el('span', 'hx-campaign-fill');
  private comboBadge = el('span', 'hx-combo');
  private soundHint = el('span', '');
  private spaceHint = el('span', '', 'codar');

  // Prompt central
  private promptBtn = el('button', 'hx-prompt-btn');
  private promptKey = el('span', 'hx-kbd');
  private promptIcon = el('span', 'hx-ic');
  private promptLabel = el('span', 'hx-prompt-label');

  // Sparkline do caixa (dados "ao vivo"): 1 amostra por update (~350 ms) → ~30 s de histórico.
  private spark = document.createElementNS(SVG_NS, 'svg');
  private sparkLine = document.createElementNS(SVG_NS, 'path');
  private sparkArea = document.createElementNS(SVG_NS, 'path');
  private sparkSamples: number[] = [];
  private sparkLastAt = 0;

  private lastCash: number | null = null;
  private lastExposureHigh = false;
  private lastSkillPoints = 0;
  private promptAction: 'interact' | 'car' | null = null;
  private era: UiEra | null = null;
  private pressTimer = 0;

  constructor(
    private root: HTMLElement,
    private cb: HudCallbacks
  ) {
    this.cyberBtn = hudButton('cyber', 'Cyber', 'C', 'Cyber & Escolta: alinhamento (Hat), guarda-costas e invasões [C]');
    this.cyberIcon = this.cyberBtn.querySelector('.hx-ic') as HTMLSpanElement;
    this.root.append(this.buildTopLeft(), this.buildTopRight(), this.buildDock(), this.buildPrompt(), this.buildCoach());
  }

  private buildTopLeft(): HTMLElement {
    const wrap = el('div', 'hx-tl');
    const card = el('div', 'hx-id hx-panel');

    const head = el('div', 'hx-id-head');
    const lvl = el('div', 'hx-lvl');
    lvl.title = 'Nível do founder';
    lvl.append(el('span', 'hx-lvl-tag', 'NV'), this.levelNum);
    const names = el('div', 'hx-id-names');
    this.startupName.title = 'Sua startup';
    const meta = el('div', 'hx-meta');
    this.mmrText.title = 'MMR: rating competitivo nas mesas de negociação';
    this.hatBox.title = 'Alinhamento (Hat)';
    this.hatBox.append(this.hatIcon, this.hatText);
    this.titleChip.title = 'Título (troque no celular → Conquistas)';
    meta.append(this.mmrText, this.hatBox, this.titleChip);
    names.append(this.startupName, meta);
    head.append(lvl, names);

    const xp = el('div', 'hx-xp');
    const xpTrack = el('div', 'hx-xp-track');
    xpTrack.setAttribute('role', 'progressbar');
    xpTrack.setAttribute('aria-label', 'Experiência');
    xpTrack.append(this.xpFill);
    xp.append(xpTrack, this.xpText);

    const chips = el('div', 'hx-chips');
    const zone = el('span', 'hx-chip');
    zone.title = 'Local atual';
    zone.append(iconSpan('pin'), this.zoneText);
    const season = el('span', 'hx-chip');
    season.title = 'Data do jogo e estação';
    season.append(this.seasonIcon, this.seasonText);
    this.wantedChip.title = 'Procurado pela Polícia Federal (calor do governo)';
    this.wantedChip.append(iconSpan('siren'), this.wantedText);
    this.wantedChip.hidden = true;
    this.netChip.append(iconSpan('globe'), this.netText);
    this.netChip.dataset.state = 'offline';
    setText(this.netText, 'OFFLINE');
    this.netChip.title = 'Rede offline: jogando solo (sem evento global)';
    chips.append(zone, season, this.netChip, this.wantedChip);

    card.append(head, xp, chips);

    const singHead = el('div', 'hx-sing-head');
    singHead.append(iconSpan('singularity'), el('span', 'hx-label', 'Singularidade AGI'), this.singularityValue);
    const singBar = el('div', 'hx-sing-track');
    singBar.append(this.singularityFill);
    this.singularityBox.className = 'hx-sing hx-panel';
    this.singularityBox.append(singHead, singBar);
    this.singularityBox.hidden = true;

    const objHead = el('div', 'hx-obj-head');
    objHead.append(el('span', 'hx-obj-tag', 'OBJETIVO'), this.objAct, this.objProg);
    const objTitleRow = el('div', 'hx-obj-row');
    objTitleRow.append(this.objIcon, this.objTitle);
    const objTrack = el('div', 'hx-obj-track');
    objTrack.setAttribute('role', 'progressbar');
    objTrack.setAttribute('aria-label', 'Progresso do objetivo');
    objTrack.append(this.objFill);
    this.objBox.append(objHead, objTitleRow, this.objHint, objTrack, this.objReward, this.objSide);
    this.objBox.title = 'Missões: veja todas no celular [TAB] → Missões';
    this.objBox.addEventListener('click', () => this.cb.onPhone());

    wrap.append(card, this.objBox, this.singularityBox);
    return wrap;
  }

  private buildTopRight(): HTMLElement {
    const wrap = el('div', 'hx-tr');
    const panel = el('div', 'hx-econ hx-panel');

    const cashRow = el('div', 'hx-cash');
    cashRow.title = 'Caixa disponível';
    this.rentTag.append(iconSpan('alert'), this.rentText);
    this.rentTag.title = 'Aluguel apertado: o caixa não cobre o próximo aluguel';
    this.rentTag.hidden = true;
    cashRow.append(this.rentTag, this.cash);

    const mrrRow = this.mrrRow;
    mrrRow.title = 'Receita por segundo de todos os seus negócios · gráfico: caixa nos últimos ~30 s';
    this.spark.setAttribute('class', 'hx-spark');
    this.spark.setAttribute('viewBox', `0 0 ${SPARK_W} ${SPARK_H}`);
    this.spark.setAttribute('preserveAspectRatio', 'none');
    this.spark.setAttribute('aria-hidden', 'true');
    this.sparkArea.setAttribute('class', 'hx-spark-area');
    this.sparkLine.setAttribute('class', 'hx-spark-line');
    this.spark.append(this.sparkArea, this.sparkLine);
    mrrRow.append(this.spark, iconSpan('mrr'), this.mrr);

    const metric = (name: IconName, label: string, value: HTMLElement, tip: string, cls: string) => {
      const m = el('div', `hx-metric ${cls}`);
      m.title = tip;
      m.append(iconSpan(name), el('span', 'hx-metric-label', label), value);
      return m;
    };
    const grid = el('div', 'hx-metrics');
    grid.append(
      metric('valuation', 'VAL', this.valuation, 'Valuation: quanto sua startup vale no mercado', 'm-val'),
      metric('clout', 'CLOUT', this.clout, 'Clout: fama e influência no ecossistema', 'm-clout'),
      ...(this.extraMetricEls = [
        metric('guanxi', 'NETWORK', this.guanxi, 'Network: sua rede de contatos, confiança e favores', 'm-guanxi'),
        metric('bodyguard', 'ESCOLTA', this.escort, 'Guarda-costas 3D contratados', 'm-escort'),
      ])
    );

    const vital = (name: IconName, label: string, fill: HTMLElement, value: HTMLElement, tip: string) => {
      const g = el('div', 'hx-vital');
      g.title = tip;
      const h = el('div', 'hx-vital-head');
      h.append(iconSpan(name), el('span', 'hx-label', label), value);
      const t = el('div', 'hx-vital-track');
      t.setAttribute('role', 'progressbar');
      t.setAttribute('aria-label', label);
      t.append(fill);
      g.append(h, t);
      return g;
    };
    const vitals = el('div', 'hx-vitals');
    vitals.append(
      vital('energy', 'Energia', this.energyFill, this.energyText, 'Energia: gasta ao codar. Descanse na Casa ou tome um café (celular → Casa).'),
      vital('stress', 'Estresse', this.stressFill, this.stressText, 'Estresse: alto demais leva ao burnout. Pare de codar um pouco, ande, dirija ou viaje para aliviar.')
    );

    panel.append(cashRow, mrrRow, grid, vitals);

    const actions = el('div', 'hx-actions');
    const phone = hudButton('phone', 'Celular', 'TAB', 'Abrir o celular [TAB]', 'primary');
    phone.addEventListener('click', () => this.cb.onPhone());
    this.cyberBtn.addEventListener('click', () => this.cb.onCyber(this.lastExposureHigh));
    const map = hudButton('globe', 'Mapa', 'M', 'Mapa mundial e viagens [M]');
    map.addEventListener('click', () => this.cb.onMap());
    this.mapBtn = map;
    const rank = hudButton('trophy', 'Rank', 'R', 'Ranking global e skills [R]');
    this.rankBadge.hidden = true;
    rank.append(this.rankBadge);
    rank.addEventListener('click', () => this.cb.onRank(this.lastSkillPoints > 0));
    this.rankBtn = rank;
    actions.append(phone, this.cyberBtn, map, rank);

    // Atalhos de teste: só existem no build de desenvolvimento.
    if (import.meta.env.DEV) {
      this.demo30Btn = hudButton('bolt', 'Nv.30', '', '[DEV] Pular para Nv.30 com Porsche, Guarda-Costas e Courchevel', 'dev');
      this.demo30Btn.addEventListener('click', () => this.cb.onDemo30());
      this.demoAgiBtn = hudButton('agi', 'AGI', '', '[DEV] Testar End-Game: Rússia, China, Valkyrie Neon e Singularidade', 'dev');
      this.demoAgiBtn.addEventListener('click', () => this.cb.onDemoAgi());
      actions.append(this.demo30Btn, this.demoAgiBtn);
    }
    const reset = hudButton('reset', '', '', 'Reiniciar do zero', 'danger icon-only');
    reset.addEventListener('click', () => this.cb.onReset());
    actions.append(reset);

    wrap.append(panel, actions);
    return wrap;
  }

  private buildDock(): HTMLElement {
    const wrap = el('div', 'hx-dock');
    const top = el('div', 'hx-speedo-top');
    top.append(this.speedoVal, el('span', 'hx-label', 'KM/H'));
    const bar = el('div', 'hx-speedo-track');
    bar.append(this.speedoFill);
    const carLine = el('div', 'hx-speedo-car-line');
    carLine.append(iconSpan('car'), this.speedoCar);
    this.speedoCard.append(top, carLine, bar);
    this.speedoCard.hidden = true;

    this.carBtn.type = 'button';
    this.carBtn.append(kbd('F'), iconSpan('car'), this.carBtnLabel);
    this.carBtn.addEventListener('click', () => this.cb.onToggleCar());
    this.carBtn.hidden = true;

    this.claudeBtn.type = 'button';
    this.claudeBtn.id = 'claude-code-btn';
    this.claudeBtn.title = 'Codar no Claude Code [Espaço]';
    const claudeMain = el('span', 'hx-claude-main');
    claudeMain.append(iconSpan('code'), el('span', 'hx-claude-label', 'Claude Code'), kbd('ESPAÇO'));
    this.claudeBtn.append(claudeMain, this.comboBadge);
    this.claudeBtn.addEventListener('click', () => this.cb.onClaude());

    this.campaignBtn.type = 'button';
    this.campaignBtn.title = 'Campanha de lançamento [G]: +50% de receita por 30 s, recarga de 4 min';
    this.campaignBtn.append(this.campaignFill, iconSpan('rocket'), this.campaignLabel, kbd('G'));
    this.campaignBtn.addEventListener('click', () => this.cb.onCampaign?.());
    this.campaignBtn.hidden = true;

    wrap.append(this.speedoCard, this.carBtn, this.campaignBtn, this.claudeBtn);
    return wrap;
  }

  private buildCoach(): HTMLElement {
    const head = el('div', 'hx-coach-head');
    head.append(el('span', 'hx-coach-tag', 'TUTORIAL'), this.coachStep, this.coachSkip);
    this.coachSkip.type = 'button';
    this.coachSkip.addEventListener('click', () => {
      if (this.lastState) skipCoach(this.lastState);
      this.coach.hidden = true;
    });
    this.coach.append(head, this.coachText);
    this.coach.hidden = true;
    this.coach.setAttribute('role', 'status');
    this.coach.setAttribute('aria-live', 'polite');
    return this.coach;
  }

  /** Texto do coach com [TECLA] vira keycap (DOM, sem innerHTML de texto). */
  private setCoachText(text: string): void {
    this.coachText.replaceChildren();
    const parts = text.split(/(\[[^\]]+\])/);
    for (const part of parts) {
      if (!part) continue;
      const m = /^\[([^\]]+)\]$/.exec(part);
      this.coachText.append(m ? kbd(m[1]) : document.createTextNode(part));
    }
  }

  private updateCoach(state: GameState, t: WorldTelemetry): void {
    this.lastState = state;
    const c = currentCoach(state, performance.now() / 1000);
    // Movimento só conta depois que a dica de andar já está na tela há 1 s (o spawn teleporta).
    if (c?.id === 'walk') {
      const now = performance.now();
      if (!this.moveOrigin || now - this.moveOriginAt < 1000) {
        if (!this.moveOrigin) this.moveOriginAt = now;
        this.moveOrigin = { x: t.playerX, z: t.playerZ };
      } else if (Math.hypot(t.playerX - this.moveOrigin.x, t.playerZ - this.moveOrigin.z) > 2.5) {
        noteOnboardingEvent('moved');
      }
    }
    if (!c) {
      this.coach.hidden = true;
      this.coachKey = '';
      return;
    }
    this.coach.hidden = false;
    if (c.id !== this.coachKey) {
      this.coachKey = c.id;
      this.setCoachText(c.text);
      setText(this.coachStep, c.total ? `${c.index}/${c.total}` : 'DICA');
      this.coachSkip.hidden = c.total === 0;
      this.coach.classList.remove('hx-obj-new');
      void this.coach.offsetWidth;
      this.coach.classList.add('hx-obj-new');
    }
  }

  private applyUnlocks(state: GameState): void {
    const u = uiUnlocks(state);
    if (this.mapBtn) this.mapBtn.hidden = !u.map;
    if (this.rankBtn) this.rankBtn.hidden = !u.rank;
    this.cyberBtn.hidden = !u.cyber;
    for (const m of this.extraMetricEls) m.hidden = !u.extraMetrics;
    if (this.unlocks) {
      for (const k of Object.keys(u) as Array<keyof UiUnlocks>) {
        if (u[k] && !this.unlocks[k]) {
          this.cb.onUnlock?.(UNLOCK_LABELS[k]);
          const target = k === 'map' ? this.mapBtn : k === 'rank' ? this.rankBtn : k === 'cyber' ? this.cyberBtn : null;
          target?.classList.add('hx-unlocked');
          window.setTimeout(() => target?.classList.remove('hx-unlocked'), 6000);
        }
      }
    }
    this.unlocks = u;
  }

  private buildPrompt(): HTMLElement {
    const wrap = el('div', 'hx-prompt');
    this.promptBtn.type = 'button';
    this.promptBtn.append(this.promptKey, this.promptIcon, this.promptLabel);
    this.promptBtn.hidden = true;
    this.promptBtn.addEventListener('click', () => {
      if (this.promptAction === 'interact') this.cb.onInteract();
      else if (this.promptAction === 'car') this.cb.onToggleCar();
    });
    const hint = el('div', 'hx-hint');
    const hints: Array<[string, string]> = [
      ['WASD', 'mover'],
      ['E', 'interagir'],
      ['F', 'carro'],
      ['ESPAÇO', 'codar'],
      ['TAB', 'celular'],
      ['C', 'cyber'],
      ['M', 'mapa'],
      ['N', 'som'],
    ];
    for (const [k, label] of hints) {
      const item = el('span', 'hx-hint-item');
      const labelEl = k === 'N' ? this.soundHint : k === 'ESPAÇO' ? this.spaceHint : el('span', '', label);
      if (k === 'N' || k === 'ESPAÇO') labelEl.textContent = label;
      item.append(kbd(k), labelEl);
      hint.append(item);
    }
    wrap.append(this.promptBtn, hint);
    return wrap;
  }

  /** Atualização completa (barata: só escreve no DOM o que mudou). Chamada a cada ~350 ms. */
  private updateObjective(state: GameState, eco: HudEconomy): void {
    const q = activeMain(state);
    if (!q) {
      this.objBox.hidden = true;
      return;
    }
    this.objBox.hidden = false;
    const p = q.progress(state);
    const pct = p.target > 0 ? (p.cur / p.target) * 100 : 0;
    if (this.objKey !== q.id) {
      this.objKey = q.id;
      this.objBox.classList.remove('hx-obj-new');
      void this.objBox.offsetWidth;
      this.objBox.classList.add('hx-obj-new');
    }
    setText(this.objAct, q.act);
    setIcon(this.objIcon, q.icon);
    setText(this.objTitle, q.title);
    setText(this.objHint, q.hint);
    setWidth(this.objFill, pct);
    setText(this.objProg, p.target > 1 ? `${formatCompact(p.cur)}/${formatCompact(p.target)}` : '');
    setText(this.objReward, `Recompensa: ${describeReward(q.reward, eco.totalCashPerSec, formatMoney)}`);
    const side = activeSide(state);
    setText(this.objSide, side.length ? `+${side.length} secundária${side.length > 1 ? 's' : ''} · ${side[0].title}` : '');
    this.objSide.hidden = side.length === 0;
  }

  update(state: GameState, eco: HudEconomy, t: WorldTelemetry): void {
    const season = getSeasonFromMonth(state.month);
    const zoneDef = ZONES.find((z) => z.id === state.currentZone) ?? ZONES[0];
    const align = ALIGNMENT_INFO[state.alignment];
    const stars = Math.min(5, Math.ceil(state.govHeat / 20));
    const exposure = getExposureRisk(state);

    // --- Era visual da interface ---
    const era = computeEra(state);
    if (era !== this.era) {
      this.era = era;
      document.documentElement.dataset.era = era;
    }

    this.updateObjective(state, eco);
    this.applyUnlocks(state);

    // --- Identidade ---
    setText(this.levelNum, String(state.level));
    setText(this.startupName, state.startupName || 'Sem nome');
    setText(this.mmrText, `MMR ${Math.round(state.mmrScore)}`);
    setIcon(this.hatIcon, HAT_ICON[state.alignment]);
    setText(this.hatText, HAT_SHORT[state.alignment]);
    const title = currentTitle(state);
    this.titleChip.hidden = !title;
    setText(this.titleChip, title ?? '');
    if (this.hatBox.style.color !== align.color) this.hatBox.style.color = align.color;
    const hatTip = `Alinhamento: ${align.name}`;
    if (this.hatBox.title !== hatTip) this.hatBox.title = hatTip;
    setWidth(this.xpFill, (state.xp / Math.max(1, state.xpToNext)) * 100);
    setText(this.xpText, `${Math.floor(state.xp)}/${state.xpToNext} XP`);

    setText(this.zoneText, zoneDef.name);
    setIcon(this.seasonIcon, SEASON_ICON[season] ?? 'leaf');
    setText(this.seasonText, `${MONTH_NAMES[state.month - 1]} ${state.year}`);
    show(this.wantedChip, stars > 0);
    if (stars > 0) setText(this.wantedText, `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`);

    const showSing =
      (state.verticals['singularity_core'] || 0) > 0 || state.singularityProgress > 0 || state.singularityAchieved;
    show(this.singularityBox, showSing);
    if (showSing) {
      setText(this.singularityValue, state.singularityAchieved ? 'COMPLETA' : `${state.singularityProgress.toFixed(1)}%`);
      setWidth(this.singularityFill, state.singularityProgress);
    }

    // --- Economia ---
    show(this.rentTag, state.rentDueAlert);
    // Atrasos seguidos (3 = despejo): "ALUGUEL 2/3".
    setText(this.rentText, state.rentStrikes > 0 ? `ALUGUEL ${state.rentStrikes}/3` : 'ALUGUEL');
    this.cash.classList.toggle('rent-alert', state.rentDueAlert);
    setText(this.cash, formatMoney(state.cash));
    this.detectCashJump(state.cash, eco.netCashPerSec);
    this.pushSpark(state.cash);
    // Mostra o que de fato entra no caixa (líquido); bruto e burn ficam no tooltip.
    setText(this.mrr, `+${formatMoney(eco.netCashPerSec)}/s`);
    const mrrTip =
      eco.burnPerSec > 0.005
        ? `Entra no caixa por segundo (líquido). Bruto ${formatMoney(eco.totalCashPerSec)}/s − burn do time ${formatMoney(eco.burnPerSec)}/s · gráfico: caixa nos últimos ~30 s`
        : 'Receita por segundo de todos os seus negócios · gráfico: caixa nos últimos ~30 s';
    if (this.mrrRow.title !== mrrTip) this.mrrRow.title = mrrTip;
    setText(this.valuation, formatMoney(state.valuation));
    setText(this.clout, String(Math.floor(state.clout)));
    setText(this.guanxi, String(Math.floor(state.guanxi)));
    const netTip = `Network ${networkLabel(networkOf(state))}: ${networkEffects(state).join(' · ')}. Sobe com acordos, entregas da Rua e equipe de campo; cai ao trair parceiros.`;
    const netEl = this.extraMetricEls?.[0];
    if (netEl && netEl.title !== netTip) netEl.title = netTip;
    setText(this.escort, `${state.security['bodyguard'] || 0}/4`);

    // --- Vitais ---
    const energyPct = Math.round((state.energy / Math.max(1, state.maxEnergy)) * 100);
    const stressPct = Math.round(state.stress);
    setWidth(this.energyFill, energyPct);
    setText(this.energyText, `${energyPct}%`);
    this.energyFill.classList.toggle('low', energyPct < 25);
    setWidth(this.stressFill, stressPct);
    setText(this.stressText, `${stressPct}%`);
    this.stressFill.classList.toggle('high', stressPct > 70);

    // --- Ações ---
    this.lastExposureHigh = exposure >= 60;
    this.cyberBtn.classList.toggle('alert', this.lastExposureHigh);
    setIcon(this.cyberIcon, this.lastExposureHigh ? 'alert' : HAT_ICON[state.alignment]);
    this.lastSkillPoints = state.skillPoints;
    show(this.rankBadge, state.skillPoints > 0);
    if (state.skillPoints > 0) setText(this.rankBadge, String(state.skillPoints));
    if (this.demo30Btn) show(this.demo30Btn, state.level < 30);
    if (this.demoAgiBtn) show(this.demoAgiBtn, !state.singularityAchieved);

    const tier = flowTier(state.comboCount);
    setText(
      this.comboBadge,
      tier.id === 'warmup'
        ? `+${formatMoney(eco.clickCash)} · ${tier.mult.toFixed(2)}x`
        : `${tier.label} · ${tier.mult.toFixed(1)}x`
    );
    if (this.comboBadge.dataset.tier !== tier.id) this.comboBadge.dataset.tier = tier.id;
    this.updateDynamic(state, t);
  }

  /** Parte barata e sensível à posição (velocímetro, botão do carro, prompt). Chamada todo frame. */
  updateDynamic(state: GameState, t: WorldTelemetry): void {
    this.updateCoach(state, t);
    const carDef = CARS.find((c) => c.id === state.equippedCar);

    // Velocímetro / dock
    const driving = t.inCar && !!carDef;
    show(this.speedoCard, driving);
    const st = state.street;
    // Plano 4.6: depois do 1º escritório o Espaço deixa de codar e vira a Campanha.
    const campaignEra = !!st && state.officeTier >= 1;
    show(this.claudeBtn, !driving && !campaignEra);
    setText(this.spaceHint, campaignEra ? 'campanha' : 'codar');
    const camp = campaignEra && !driving;
    show(this.campaignBtn, camp);
    if (camp && st) {
      const live = st.campaignLeft > 0;
      const cd = st.campaignCooldown;
      setText(this.campaignLabel, live ? `No ar · ${Math.ceil(st.campaignLeft)} s` : cd > 0 ? `Recarga · ${Math.ceil(cd)} s` : 'Campanha +50%');
      this.campaignBtn.classList.toggle('live', live);
      this.campaignBtn.classList.toggle('ready', !live && cd <= 0);
      setWidth(this.campaignFill, live ? (st.campaignLeft / 30) * 100 : cd > 0 ? (1 - cd / 240) * 100 : 100);
    }
    if (driving && carDef) {
      setText(this.speedoVal, String(Math.round(t.speedKmh)));
      setText(this.speedoCar, carDef.name);
      setWidth(this.speedoFill, (t.speedKmh / 240) * 100);
      setText(this.carBtnLabel, 'Sair do carro');
      show(this.carBtn, true);
    } else {
      const canCallCar = state.currentZone === 'city' && !!state.equippedCar;
      show(this.carBtn, canCallCar);
      if (canCallCar) setText(this.carBtnLabel, t.nearCar && carDef ? `Dirigir ${carDef.name}` : 'Chamar / entrar no carro');
    }

    // Prompt contextual (NPC > landmark > carro)
    let key = '';
    let label = '';
    let ic: IconName = 'handshake';
    let tone = '';
    let action: 'interact' | 'car' | null = null;
    if (t.nearNPC) {
      key = 'E';
      label = `Negociar com ${t.nearNPC.name} · ${t.nearNPC.company}`;
      ic = 'handshake';
      tone = 'deal';
      action = 'interact';
    } else if (t.nearLandmark) {
      const lm = CITY_LANDMARKS.find((l) => l.id === t.nearLandmark);
      if (lm) {
        key = 'E';
        label = `Entrar em ${lm.label}`;
        ic = LANDMARK_ICON[lm.id] ?? 'pin';
        tone = 'place';
        action = 'interact';
      }
    } else if (t.nearCar && !t.inCar && carDef) {
      key = 'F';
      label = `Entrar em ${carDef.name}`;
      ic = 'car';
      tone = 'car';
      action = 'car';
    }
    this.promptAction = action;
    show(this.promptBtn, action !== null);
    if (action) {
      setText(this.promptKey, key);
      setIcon(this.promptIcon, ic);
      setText(this.promptLabel, label);
      if (this.promptBtn.dataset.tone !== tone) this.promptBtn.dataset.tone = tone;
    }
  }

  /**
   * Pulso no caixa quando há um ganho/gasto "discreto" (sprint, deal, compra, aluguel).
   * A renda passiva entre duas atualizações (~0.35 s × MRR/s) fica abaixo do limiar e não pulsa,
   * senão o número pulsaria o tempo todo.
   */
  private detectCashJump(cash: number, perSec: number): void {
    const prev = this.lastCash;
    this.lastCash = cash;
    if (prev === null) return;
    const delta = cash - prev;
    const threshold = Math.max(1, perSec * 0.6);
    if (Math.abs(delta) <= threshold) return;
    const cls = delta > 0 ? 'cash-up' : 'cash-down';
    this.cash.classList.remove('cash-up', 'cash-down');
    void this.cash.offsetWidth; // reinicia a animação se dois pulsos vierem em sequência
    this.cash.classList.add(cls);
  }

  /** Acrescenta uma amostra e redesenha o sparkline (2 atributos `d`; custo desprezível). */
  private pushSpark(cash: number): void {
    const s = this.sparkSamples;
    // renderHUD também roda a cada ação (Espaço, compra…): sem este limite, spam de cliques
    // encurtaria a janela de ~30 s. Entre amostras, só atualiza o ponto mais recente.
    const now = performance.now();
    if (s.length > 0 && now - this.sparkLastAt < 300) {
      s[s.length - 1] = cash;
    } else {
      this.sparkLastAt = now;
      s.push(cash);
      if (s.length > SPARK_SAMPLES) s.shift();
    }
    if (s.length < 2) return;
    let min = Infinity;
    let max = -Infinity;
    for (const v of s) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const span = max - min || 1;
    const step = SPARK_W / (SPARK_SAMPLES - 1);
    const x0 = SPARK_W - (s.length - 1) * step; // ancorado à direita: o "agora" fica colado ao número
    let d = '';
    for (let i = 0; i < s.length; i++) {
      const x = x0 + i * step;
      const y = SPARK_H - 1.5 - ((s[i] - min) / span) * (SPARK_H - 3);
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    this.sparkLine.setAttribute('d', d);
    this.sparkArea.setAttribute('d', `${d}L${SPARK_W} ${SPARK_H}L${x0.toFixed(1)} ${SPARK_H}Z`);
  }

  /**
   * Chip de rede: OFFLINE (solo) ou REDE + efeito do evento macro global. Só reescreve o DOM
   * quando algo muda.
   */
  /** Reflete o estado do som (tecla [N]) na dica de atalhos. */
  setSound(enabled: boolean): void {
    setText(this.soundHint, enabled ? 'som' : 'mudo');
  }

  setNetwork(
    online: boolean,
    macro: { id: string; title: string; desc: string; mrrMult: number; gpuCostMult: number; valuationMult?: number } | null
  ): void {
    const key = `${online}|${macro?.id ?? ''}`;
    if (key === this.netKey) return;
    this.netKey = key;
    this.netChip.dataset.state = !online ? 'offline' : macro ? 'event' : 'online';
    if (!online) {
      setText(this.netText, 'OFFLINE');
      this.netChip.title = 'Rede offline: jogando solo (sem evento global)';
      return;
    }
    if (!macro) {
      setText(this.netText, 'REDE');
      this.netChip.title = 'Conectado à rede global de founders';
      return;
    }
    const parts: string[] = [];
    if (macro.mrrMult !== 1) parts.push(`MRR ${macro.mrrMult > 1 ? '+' : ''}${Math.round((macro.mrrMult - 1) * 100)}%`);
    if (macro.gpuCostMult !== 1) parts.push(`GPU ${macro.gpuCostMult > 1 ? '+' : ''}${Math.round((macro.gpuCostMult - 1) * 100)}%`);
    const vm = macro.valuationMult ?? 1;
    if (vm !== 1 && parts.length < 2) parts.push(`VAL ${vm > 1 ? '+' : ''}${Math.round((vm - 1) * 100)}%`);
    setText(this.netText, parts.length ? `REDE · ${parts.join(' · ')}` : 'REDE');
    this.netChip.title = `Evento global: ${stripEmoji(macro.title)} — ${stripEmoji(macro.desc)}`;
  }

  /** Feedback tátil do botão do Claude Code (tecla Espaço). */
  pressClaude(): void {
    this.claudeBtn.classList.add('pressed');
    // Auto-repeat do Espaço: um timeout antigo não pode tirar o "pressed" do toque mais novo.
    window.clearTimeout(this.pressTimer);
    this.pressTimer = window.setTimeout(() => this.claudeBtn.classList.remove('pressed'), 95);
  }
}
