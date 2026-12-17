import { ALIGNMENT_INFO, CARS, CITY_LANDMARKS, getSeasonFromMonth, MONTH_NAMES, ZONES } from '../game/data';
import { formatMoney, getExposureRisk } from '../game/state';
import { GameState } from '../game/types';
import { WorldTelemetry } from '../world/World3D';

/**
 * HUD PRINCIPAL (canto superior esquerdo/direito, dock inferior direito e prompt central).
 *
 * Antes: `main.ts#renderHUD` recriava todo o HTML via innerHTML a cada 350 ms. Isso recriava
 * listeners, "piscava" o hover e podia engolir cliques (o botão era trocado entre mousedown e
 * mouseup). Agora o DOM é montado UMA vez e `update()` só troca texto/largura/classes quando o
 * valor muda (`setText` compara antes de escrever).
 *
 * Hierarquia visual:
 * 1. Caixa (maior número da tela, canto superior direito) + alerta de aluguel.
 * 2. Identidade (startup, nível, XP) no canto superior esquerdo.
 * 3. Métricas secundárias (MRR/s, valuation, clout, guanxi, escolta) em chips menores.
 * 4. Vitais (energia/estresse) em barras finas.
 * 5. Ações em botões compactos com tecla de atalho visível.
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
}

export interface HudEconomy {
  totalCashPerSec: number;
  clickCash: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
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

function button(className: string, html: string, title = ''): HTMLButtonElement {
  const b = el('button', className);
  b.type = 'button';
  b.innerHTML = html;
  if (title) b.title = title;
  return b;
}

const SEASON_ICON: Record<string, string> = { Inverno: '❄️', Verão: '☀️', Primavera: '🌸', Outono: '🍂' };

export class Hud {
  // Superior esquerdo
  private startupName = el('span', 'startup-name');
  private levelPill = el('span', 'level-pill');
  private mmrPill = el('span', 'mmr-badge');
  private alignPill = el('span', 'level-pill align-pill');
  private xpFill = el('div', 'xp-fill');
  private xpText = el('span', 'xp-text');
  private zonePill = el('span', 'zone-pill');
  private seasonPill = el('span', 'season-pill');
  private wantedPill = el('span', 'zone-pill wanted-pill');
  private singularityBox = el('div', 'singularity-mini');
  private singularityValue = el('span');
  private singularityFill = el('div', 'singularity-mini-fill');

  // Superior direito
  private rentTag = el('span', 'rent-alert-tag', '⚠ ALUGUEL');
  private cash = el('span', 'gta-cash');
  private mrr = el('span', 'stat-pill mrr');
  private valuation = el('span', 'stat-pill valuation');
  private clout = el('span', 'stat-pill clout');
  private guanxi = el('span', 'stat-pill guanxi');
  private escort = el('span', 'stat-pill equity');
  private energyFill = el('div', 'vital-fill energy');
  private energyText = el('span');
  private stressFill = el('div', 'vital-fill stress');
  private stressText = el('span');
  private cyberBtn = button('gta-btn', '', 'Alinhamento White/Grey/Black Hat, Guarda-Costas 3D e Invasões');
  private rankBadge = el('span', 'badge-dot');
  private demo30Btn: HTMLButtonElement | null = null;
  private demoAgiBtn: HTMLButtonElement | null = null;

  // Dock inferior direito
  private speedoCard = el('div', 'speedo-card');
  private speedoVal = el('span', 'speedo-val', '0');
  private speedoCar = el('div', 'speedo-car-name');
  private speedoFill = el('div', 'speedo-fill');
  private carBtn = button('car-toggle-btn', '');
  private carBtnLabel = el('span');
  private claudeBtn = button('claude-quick-btn', '<span>⚡ Claude Code</span>', 'Codar no Claude Code [Espaço]');
  private comboBadge = el('span', 'combo-badge');

  // Prompt central
  private promptBtn = button('zone-quick-pill prompt-action', '');
  private promptKey = el('span', 'keycap');
  private promptLabel = el('span');

  private lastCash: number | null = null;
  private lastExposureHigh = false;
  private lastSkillPoints = 0;
  private promptAction: 'interact' | 'car' | null = null;

  constructor(
    private root: HTMLElement,
    private cb: HudCallbacks
  ) {
    this.root.append(this.buildTopLeft(), this.buildTopRight(), this.buildDock(), this.buildPrompt());
  }

  private buildTopLeft(): HTMLElement {
    const wrap = el('div', 'gta-top-left');
    const brand = el('div', 'gta-brand-pill');
    const row = el('div', 'brand-row');
    row.append(this.startupName, this.levelPill, this.mmrPill, this.alignPill);
    const xp = el('div', 'xp-bar-wrap');
    const xpBar = el('div', 'xp-bar');
    xpBar.append(this.xpFill);
    xpBar.setAttribute('role', 'progressbar');
    xpBar.setAttribute('aria-label', 'Experiência');
    xp.append(xpBar, this.xpText);
    brand.append(row, xp);

    const zoneRow = el('div', 'gta-zone-row');
    zoneRow.append(this.zonePill, this.seasonPill, this.wantedPill);

    const head = el('div', 'singularity-mini-head');
    head.append(el('span', '', '🌌 SINGULARIDADE AGI'), this.singularityValue);
    const bar = el('div', 'singularity-mini-bar');
    bar.append(this.singularityFill);
    this.singularityBox.append(head, bar);
    this.singularityBox.hidden = true;
    this.wantedPill.hidden = true;

    wrap.append(brand, zoneRow, this.singularityBox);
    return wrap;
  }

  private buildTopRight(): HTMLElement {
    const wrap = el('div', 'gta-top-right');
    const panel = el('div', 'gta-stat-panel');
    const cashRow = el('div', 'gta-cash-row');
    this.rentTag.hidden = true;
    cashRow.append(this.rentTag, this.cash);
    const subs = el('div', 'gta-substats');
    // Tooltips nativos (title): explicam cada métrica sem ocupar espaço na tela.
    this.cash.title = 'Caixa disponível';
    this.mrr.title = 'Receita por segundo de todos os seus negócios';
    this.valuation.title = 'Valuation: quanto sua startup vale no mercado';
    this.clout.title = 'Clout: fama e influência no ecossistema';
    this.guanxi.title = 'Guanxi: rede de relacionamentos e favores';
    this.escort.title = 'Guarda-costas 3D contratados';
    subs.append(this.mrr, this.valuation, this.clout, this.guanxi, this.escort);

    const bars = el('div', 'gta-bars');
    const vital = (label: string, fill: HTMLElement, value: HTMLElement, aria: string, tip: string) => {
      const g = el('div', 'vital-bar-group');
      g.title = tip;
      const h = el('div', 'vital-head');
      h.append(el('span', '', label), value);
      const t = el('div', 'vital-track');
      t.setAttribute('role', 'progressbar');
      t.setAttribute('aria-label', aria);
      t.append(fill);
      g.append(h, t);
      return g;
    };
    bars.append(
      vital('⚡ Energia', this.energyFill, this.energyText, 'Energia', 'Energia: gasta ao codar. Descanse na sua Casa (🏠)'),
      vital('🧠 Estresse', this.stressFill, this.stressText, 'Estresse', 'Estresse: alto demais leva ao burnout. Alivie na Balada Club Zero (🪩)')
    );
    panel.append(cashRow, subs, bars);

    const actions = el('div', 'gta-actions');
    const phone = button('gta-btn primary', '📱 Celular <span class="keycap">TAB</span>');
    phone.addEventListener('click', () => this.cb.onPhone());
    this.cyberBtn.addEventListener('click', () => this.cb.onCyber(this.lastExposureHigh));
    const map = button('gta-btn', '🌍 Mapa <span class="keycap">M</span>');
    map.addEventListener('click', () => this.cb.onMap());
    const rank = button('gta-btn', '🏆 Rank <span class="keycap">R</span>');
    this.rankBadge.hidden = true;
    rank.append(this.rankBadge);
    rank.addEventListener('click', () => this.cb.onRank(this.lastSkillPoints > 0));
    actions.append(phone, this.cyberBtn, map, rank);

    // Atalhos de teste: só existem no build de desenvolvimento.
    if (import.meta.env.DEV) {
      this.demo30Btn = button('gta-btn gold', '⚡ Nv.30', '[DEV] Pular para Nv.30 com Porsche, Guarda-Costas e Courchevel');
      this.demo30Btn.addEventListener('click', () => this.cb.onDemo30());
      this.demoAgiBtn = button('gta-btn violet', '🌌 AGI', '[DEV] Testar End-Game: Rússia, China, Valkyrie Neon e Singularidade');
      this.demoAgiBtn.addEventListener('click', () => this.cb.onDemoAgi());
      actions.append(this.demo30Btn, this.demoAgiBtn);
    }
    const reset = button('gta-btn danger icon-only', '↺', 'Reiniciar do zero');
    reset.setAttribute('aria-label', 'Reiniciar do zero');
    reset.addEventListener('click', () => this.cb.onReset());
    actions.append(reset);

    wrap.append(panel, actions);
    return wrap;
  }

  private buildDock(): HTMLElement {
    const wrap = el('div', 'speedo-wrap');
    const top = el('div', 'speedo-top');
    top.append(this.speedoVal, el('span', 'speedo-unit', 'KM/H'));
    const bar = el('div', 'speedo-bar');
    bar.append(this.speedoFill);
    this.speedoCard.append(top, this.speedoCar, bar);
    this.speedoCard.hidden = true;

    this.carBtn.append(el('span', 'keycap', 'F'), this.carBtnLabel);
    this.carBtn.addEventListener('click', () => this.cb.onToggleCar());
    this.carBtn.hidden = true;

    this.claudeBtn.id = 'claude-code-btn';
    this.claudeBtn.append(this.comboBadge);
    this.claudeBtn.addEventListener('click', () => this.cb.onClaude());

    wrap.append(this.speedoCard, this.carBtn, this.claudeBtn);
    return wrap;
  }

  private buildPrompt(): HTMLElement {
    const wrap = el('div', 'gta-prompt');
    this.promptBtn.append(this.promptKey, this.promptLabel);
    this.promptBtn.hidden = true;
    this.promptBtn.addEventListener('click', () => {
      if (this.promptAction === 'interact') this.cb.onInteract();
      else if (this.promptAction === 'car') this.cb.onToggleCar();
    });
    const hint = el(
      'div',
      'movement-hint',
      'WASD andar/dirigir • Arraste: câmera • [E] interagir • [F] carro • [ESPAÇO] codar • [TAB] celular • [C] cyber • [M] mapa'
    );
    wrap.append(this.promptBtn, hint);
    return wrap;
  }

  /** Atualização completa (barata: só escreve no DOM o que mudou). Chamada a cada ~350 ms. */
  update(state: GameState, eco: HudEconomy, t: WorldTelemetry): void {
    const season = getSeasonFromMonth(state.month);
    const isWinter = season === 'Inverno';
    const zoneDef = ZONES.find((z) => z.id === state.currentZone) ?? ZONES[0];
    const align = ALIGNMENT_INFO[state.alignment];
    const stars = Math.min(5, Math.ceil(state.govHeat / 20));
    const exposure = getExposureRisk(state);

    // --- Identidade ---
    setText(this.startupName, state.startupName);
    setText(this.levelPill, `NV.${state.level}`);
    setText(this.mmrPill, `MMR ${state.mmrScore}`);
    setText(this.alignPill, `${align.icon} ${align.name}`);
    if (this.alignPill.style.borderColor !== align.color) this.alignPill.style.borderColor = align.color;
    setWidth(this.xpFill, (state.xp / Math.max(1, state.xpToNext)) * 100);
    setText(this.xpText, `${Math.floor(state.xp)}/${state.xpToNext} XP`);

    setText(this.zonePill, `📍 ${zoneDef.name}`);
    setText(this.seasonPill, `${SEASON_ICON[season] ?? '🍂'} ${MONTH_NAMES[state.month - 1]} ${state.year} • ${season}`);
    this.seasonPill.classList.toggle('season-winter', isWinter);
    show(this.wantedPill, stars > 0);
    if (stars > 0) setText(this.wantedPill, `🚨 ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`);

    const showSing =
      (state.verticals['singularity_core'] || 0) > 0 || state.singularityProgress > 0 || state.singularityAchieved;
    show(this.singularityBox, showSing);
    if (showSing) {
      setText(this.singularityValue, state.singularityAchieved ? '100% COMPLETA 👑' : `${state.singularityProgress.toFixed(1)}%`);
      setWidth(this.singularityFill, state.singularityProgress);
    }

    // --- Economia ---
    show(this.rentTag, state.rentDueAlert);
    this.cash.classList.toggle('rent-alert', state.rentDueAlert);
    setText(this.cash, formatMoney(state.cash));
    this.detectCashJump(state.cash, eco.totalCashPerSec);
    setText(this.mrr, `+${formatMoney(eco.totalCashPerSec)}/s`);
    setText(this.valuation, `VAL ${formatMoney(state.valuation)}`);
    setText(this.clout, `CLOUT ${Math.floor(state.clout)}`);
    setText(this.guanxi, `GUANXI ${Math.floor(state.guanxi)}`);
    setText(this.escort, `🕶️ ${state.security['bodyguard'] || 0}/4`);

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
    this.cyberBtn.classList.toggle('danger', this.lastExposureHigh);
    const cyberHtml = `${align.icon} Cyber &amp; Escolta <span class="keycap">C</span>`;
    if (this.cyberBtn.dataset.html !== cyberHtml) {
      this.cyberBtn.innerHTML = cyberHtml;
      this.cyberBtn.dataset.html = cyberHtml;
    }
    this.lastSkillPoints = state.skillPoints;
    show(this.rankBadge, state.skillPoints > 0);
    if (state.skillPoints > 0) setText(this.rankBadge, String(state.skillPoints));
    if (this.demo30Btn) show(this.demo30Btn, state.level < 30);
    if (this.demoAgiBtn) show(this.demoAgiBtn, !state.singularityAchieved);

    setText(this.comboBadge, `+${formatMoney(eco.clickCash)} • ${(1 + state.comboCount * 0.04).toFixed(2)}x`);
    this.updateDynamic(state, t);
  }

  /** Parte barata e sensível à posição (velocímetro, botão do carro, prompt). Chamada todo frame. */
  updateDynamic(state: GameState, t: WorldTelemetry): void {
    const carDef = CARS.find((c) => c.id === state.equippedCar);

    // Velocímetro / dock
    const driving = t.inCar && !!carDef;
    show(this.speedoCard, driving);
    show(this.claudeBtn, !driving);
    if (driving && carDef) {
      setText(this.speedoVal, String(Math.round(t.speedKmh)));
      setText(this.speedoCar, `🚗 ${carDef.name}`);
      setWidth(this.speedoFill, (t.speedKmh / 240) * 100);
      setText(this.carBtnLabel, 'Sair do Carro');
      show(this.carBtn, true);
    } else {
      const canCallCar = state.currentZone === 'city' && !!state.equippedCar;
      show(this.carBtn, canCallCar);
      if (canCallCar) setText(this.carBtnLabel, t.nearCar && carDef ? `Dirigir ${carDef.name}` : 'Chamar / Entrar no Carro');
    }

    // Prompt contextual (NPC > landmark > carro)
    let key = '';
    let label = '';
    let accent = '';
    let action: 'interact' | 'car' | null = null;
    if (t.nearNPC) {
      key = 'E';
      label = `Negociar com ${t.nearNPC.name} (${t.nearNPC.company})`;
      accent = 'rgba(251,191,36,0.75)';
      action = 'interact';
    } else if (t.nearLandmark) {
      const lm = CITY_LANDMARKS.find((l) => l.id === t.nearLandmark);
      if (lm) {
        key = 'E';
        label = `${lm.icon} Entrar em ${lm.label}`;
        accent = lm.color;
        action = 'interact';
      }
    } else if (t.nearCar && !t.inCar && carDef) {
      key = 'F';
      label = `Entrar em ${carDef.name}`;
      accent = 'rgba(56,189,248,0.6)';
      action = 'car';
    }
    this.promptAction = action;
    show(this.promptBtn, action !== null);
    if (action) {
      setText(this.promptKey, key);
      setText(this.promptLabel, label);
      if (this.promptBtn.style.borderColor !== accent) this.promptBtn.style.borderColor = accent;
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

  /** Feedback tátil do botão do Claude Code (tecla Espaço). */
  pressClaude(): void {
    this.claudeBtn.classList.add('pressed');
    window.setTimeout(() => this.claudeBtn.classList.remove('pressed'), 95);
  }
}
