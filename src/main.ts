import './styles/main.css';
import {
  ALIGNMENT_INFO,
  CARS,
  CITY_LANDMARKS,
  getSeasonFromMonth,
  MONTH_NAMES,
  ZONES,
} from './game/data';
import { DEAL_NPCS } from './game/puzzles';
import {
  canTravelTo,
  completeDealReward,
  computeEconomy,
  defendActiveThreat,
  fastTrackToLevel30,
  fastTrackToSingularityDemo,
  formatMoney,
  getExposureRisk,
  investSkillPoint,
  loadState,
  payBail,
  resetSavedState,
  runClaudeCodeSprint,
  saveState,
  skipToWinter,
  startGameWithStarter,
  tickState,
  triggerPrestigeCycle,
} from './game/state';
import { DealNPCDef, GameState, LandmarkId, StatKey, ZoneId } from './game/types';
import { postDealToFeed, syncStateToBackend } from './game/api';
import {
  CyberSecurityModal,
  renderJailOverlay,
  renderThreatBanner,
} from './ui/CyberSecurityModal';
import { LocationModals } from './ui/LocationModals';
import { Minimap } from './ui/Minimap';
import { NegotiationModal } from './ui/NegotiationModal';
import { StarterIntroModal } from './ui/StarterIntroModal';
import { TravelAndRankModal } from './ui/TravelAndRankModal';
import { LabelData, World3D, WorldTelemetry } from './world/World3D';

const CLAUDE_COMMIT_SNIPPETS = [
  'feat: autonomous SDR swarm',
  'perf: 4x GPU token cache',
  'ship: Voice AI closer <180ms',
  'feat: fintech credit engine',
  'sec: zero-trust firewall patch',
  'train: foundation weights v2',
  'agi: singularity convergence +',
];

class TheFoundersApp {
  private state: GameState;
  private world: World3D;
  private minimap!: Minimap;

  private starterModal = new StarterIntroModal();
  private locationModals = new LocationModals();
  private cyberModal = new CyberSecurityModal();
  private negotiationModal = new NegotiationModal();
  private travelModal = new TravelAndRankModal();

  private uiRoot = document.getElementById('ui-root')!;
  private labelsRoot = document.getElementById('world-labels')!;
  private fxRoot = document.getElementById('floating-fx')!;
  private labelEls = new Map<string, HTMLElement>();

  private topLeftEl!: HTMLElement;
  private topRightEl!: HTMLElement;
  private speedoEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private minimapZoneEl!: HTMLElement;
  private minimapCoordsEl!: HTMLElement;
  private toastStack!: HTMLElement;
  private threatOverlayEl!: HTMLElement;
  private jailOverlayEl!: HTMLElement;

  private lastTime = performance.now();
  private elapsed = 0;
  private saveTimer = 0;
  private uiRefreshTimer = 0;
  private comboDecayTimer = 0;
  private devFrames = 0;
  private devStatsTimer = 0;
  private lastTelemetry: WorldTelemetry = {
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    inCar: false,
    speedKmh: 0,
    carX: null,
    carZ: null,
    nearLandmark: null,
    nearCar: false,
    nearNPC: null,
    worldRadius: 45,
  };

  constructor() {
    this.state = loadState();

    const canvasContainer = document.getElementById('game-canvas-container')!;
    this.world = new World3D(canvasContainer, {
      onInteractLandmark: (id) => this.openLandmark(id),
      onInteractNPC: (npc) => this.openNegotiation(npc),
      onToggleCar: (inCar) => {
        if (inCar) {
          const car = CARS.find((c) => c.id === this.state.equippedCar);
          this.pushToast(`🚗 Dirigindo ${car?.name || 'Carro'}`, 'WASD para acelerar e fazer curvas • [F] para sair do carro.');
        }
        this.renderHUD();
      },
    });

    this.buildBaseHUD();
    this.world.syncZone(this.state, true);
    this.renderHUD();
    this.bindGlobalShortcuts();

    if (!this.state.started) {
      this.openStarterIntro();
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private buildBaseHUD(): void {
    this.uiRoot.innerHTML = `
      <div class="gta-top-left" id="gta-top-left"></div>
      <div class="gta-top-right" id="gta-top-right"></div>

      <div class="minimap-wrap" id="minimap-wrap">
        <canvas id="gta-minimap" width="168" height="168"></canvas>
        <div class="minimap-meta">
          <span class="minimap-zone" id="minimap-zone">Founders City</span>
          <span class="minimap-coords" id="minimap-coords">0, 0</span>
        </div>
        <div class="minimap-legend" id="minimap-legend"></div>
      </div>

      <div class="speedo-wrap" id="speedo-wrap"></div>
      <div class="gta-prompt" id="gta-prompt"></div>
      <div id="threat-overlay-root"></div>
      <div id="jail-overlay-root"></div>
      <div class="toast-stack" id="toast-stack"></div>
    `;

    this.topLeftEl = document.getElementById('gta-top-left')!;
    this.topRightEl = document.getElementById('gta-top-right')!;
    this.speedoEl = document.getElementById('speedo-wrap')!;
    this.promptEl = document.getElementById('gta-prompt')!;
    this.minimapZoneEl = document.getElementById('minimap-zone')!;
    this.minimapCoordsEl = document.getElementById('minimap-coords')!;
    this.toastStack = document.getElementById('toast-stack')!;
    this.threatOverlayEl = document.getElementById('threat-overlay-root')!;
    this.jailOverlayEl = document.getElementById('jail-overlay-root')!;

    const canvas = document.getElementById('gta-minimap') as HTMLCanvasElement;
    this.minimap = new Minimap(canvas);
  }

  private anyModalOpen(): boolean {
    return (
      this.starterModal.isOpen() ||
      this.locationModals.isOpen() ||
      this.cyberModal.isOpen() ||
      this.negotiationModal.isOpen() ||
      this.travelModal.isOpen()
    );
  }

  private bindGlobalShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

      if (e.key === 'Escape') {
        if (this.locationModals.isOpen()) this.locationModals.close();
        if (this.cyberModal.isOpen()) this.cyberModal.close();
        if (this.negotiationModal.isOpen()) this.negotiationModal.close();
        if (this.travelModal.isOpen()) this.travelModal.close();
        return;
      }

      if (this.starterModal.isOpen() || this.state.jailSeconds > 0) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        if (this.locationModals.isOpen()) {
          this.locationModals.close();
        } else if (!this.anyModalOpen()) {
          this.openLandmark('phone');
        }
        return;
      }

      if (this.anyModalOpen()) return;

      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        this.handleClaudeSprint();
      } else if (k === 'e') {
        this.world.interactNearest(this.state);
      } else if (k === 'f') {
        this.world.toggleCar(this.state);
      } else if (k === 'm') {
        this.openTravelModal('travel');
      } else if (k === 'r') {
        this.openTravelModal('rank');
      } else if (k === 'c') {
        this.openCyberModal('alignment');
      }
    });
  }

  private openStarterIntro(): void {
    this.starterModal.open((founderName, startupName, starterId) => {
      startGameWithStarter(this.state, founderName, startupName, starterId);
      saveState(this.state);
      this.world.syncZone(this.state, true);
      this.renderHUD();
      this.pushToast(
        `💻 ${startupName} fundada na Kitnet!`,
        'Você começa quebrado com $150. Aperte [ESPAÇO] para codar no Claude Code, vá até sua Empresa, compre seu 1º carro na Concessionária ou curta a Balada Club Zero!'
      );
    });
  }

  private handleClaudeSprint(): void {
    if (this.state.jailSeconds > 0) return;
    const res = runClaudeCodeSprint(this.state);
    this.comboDecayTimer = 3.2;
    this.world.triggerClaudePulse();

    const btn = document.getElementById('claude-code-btn');
    if (btn) {
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 95);
    }

    const snippet = CLAUDE_COMMIT_SNIPPETS[this.state.claudeCommits % CLAUDE_COMMIT_SNIPPETS.length];
    const cx = window.innerWidth * 0.5 + (Math.random() - 0.5) * 140;
    const cy = window.innerHeight * 0.56 + (Math.random() - 0.5) * 60;
    this.spawnFloatingFX(`+${formatMoney(res.cashGained)}`, cx, cy, '');
    this.spawnFloatingFX(`+${res.xpGained} XP • ${snippet}`, cx, cy - 26, 'code');

    if (res.exhausted) {
      this.pushToast('🥵 Burnout / Energia Baixa!', res.warning || 'Descanse na sua Casa (🏠) ou alivie o estresse na Balada Club Zero (🪩)!');
    }
    if (res.leveledUp) {
      this.onLevelUp(res.unlockedWorld);
    }
    this.renderHUD();
  }

  private onLevelUp(unlockedWorld: boolean): void {
    this.spawnFloatingFX(
      `★ LEVEL UP! NÍVEL ${this.state.level} ★`,
      window.innerWidth * 0.5,
      window.innerHeight * 0.3,
      'gold'
    );
    if (this.state.level === 10) {
      this.pushToast('🕶️ Alinhamento Liberado (Nv. 10)!', 'Escolha sua doutrina: White Hat, Grey Hat ou Black Hat no botão [C] Segurança & Invasão!');
    } else if (this.state.level === 14) {
      this.pushToast('🌴 Trancoso (Bahia) Desbloqueado!', 'Vá ao Jato Executivo ou abra o Mapa [M] para fechar negócios no Quadrado!');
    } else if (this.state.level === 20) {
      this.pushToast('🛥️ Florianópolis (Jurerê) Desbloqueado!', 'Superiates e anjos do Sul aguardam você no Mapa Mundial!');
    } else if (this.state.level === 26) {
      this.pushToast('🌅 Ibiza & Maiorca Desbloqueado!', 'Temporada do Mediterrâneo e baleias cripto/IA abertas!');
    } else if (unlockedWorld) {
      this.pushToast('❄️ Courchevel 1850 Liberado (Nv. 30)!', 'Estação de esqui dos bilionários liberada no Mapa Mundial [M]!');
    } else if (this.state.level === 34) {
      this.pushToast('🇺🇸 Vale do Silício Liberado!', 'Sand Hill Road e Big Techs de IA disponíveis!');
    } else if (this.state.level === 38) {
      this.pushToast('🇷🇺 Moscou (Rússia) Liberada!', 'Negociações pesadas com oligarcas de energia/compute e cyber-AI!');
    } else if (this.state.level === 40) {
      this.pushToast('🇨🇳 Shenzhen (China) + Singularidade Liberadas!', 'Supply chain de GPUs extremo e Projeto Singularidade disponíveis!');
    }
  }

  private openLandmark(id: LandmarkId | 'phone'): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    if (id === 'airport') {
      this.openTravelModal('travel');
      return;
    }
    this.locationModals.open(id, this.state, {
      onStateMutated: () => {
        this.world.syncZone(this.state, false);
        saveState(this.state);
        this.renderHUD();
      },
      onOpenTravel: () => {
        this.locationModals.close();
        this.openTravelModal('travel');
      },
      onOpenRank: () => {
        this.locationModals.close();
        this.openTravelModal('rank');
      },
      onCarEquipped: () => {
        this.world.syncZone(this.state, false);
        saveState(this.state);
        this.renderHUD();
      },
      onSingularityVictory: () => {
        this.triggerSingularityCelebration();
      },
      onPrestige: () => {
        triggerPrestigeCycle(this.state);
        saveState(this.state);
        this.world.syncZone(this.state, true);
        this.renderHUD();
        this.pushToast(
          `👑 Ciclo Serial Founder #${this.state.prestigeCount}!`,
          'Você renasceu com multiplicador permanente dobrado. Domine o mundo ainda mais rápido!'
        );
      },
      onToast: (title, msg) => this.pushToast(title, msg),
      onClose: () => this.renderHUD(),
    });
  }

  private openCyberModal(tab: 'alignment' | 'security' | 'raids'): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    this.cyberModal.open(tab, this.state, {
      onStateMutated: () => {
        this.world.syncZone(this.state, false);
        saveState(this.state);
        this.renderHUD();
      },
      onToast: (title, msg) => this.pushToast(title, msg),
      onClose: () => this.renderHUD(),
    });
  }

  private openNegotiation(npc: DealNPCDef): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    this.negotiationModal.open(npc, this.state, {
      onChoiceFeedback: () => {},
      onSuccess: (dealNpc, perfect) => {
        const reward = completeDealReward(this.state, dealNpc.id, perfect);
        if (reward.leveledUp) this.onLevelUp(false);
        this.pushToast(
          `🤝 Acordo Fechado: ${dealNpc.name}`,
          `+${formatMoney(reward.cash)} • +${reward.xp} XP • +${Math.round(reward.dist * 100)}% Distribuição`
        );
        void postDealToFeed(
          `${this.state.founderName} (${this.state.startupName}) fechou "${dealNpc.contractName}" com ${dealNpc.name}!`,
          dealNpc.zone
        );
        saveState(this.state);
        void syncStateToBackend(this.state);
        this.renderHUD();
        return {
          cash: reward.cash,
          xp: reward.xp,
          dist: reward.dist,
          winterBoost: reward.winterBoost,
        };
      },
      onFail: () => {},
      onClose: () => this.renderHUD(),
    });
  }

  private openTravelModal(tab: 'travel' | 'rank' | 'skills'): void {
    if (this.negotiationModal.isOpen() || this.starterModal.isOpen() || this.state.jailSeconds > 0) return;
    if (this.locationModals.isOpen()) this.locationModals.close();
    if (this.cyberModal.isOpen()) this.cyberModal.close();

    this.travelModal.open(tab, this.state, {
      onTravel: (zoneId: ZoneId) => {
        const check = canTravelTo(this.state, zoneId);
        if (!check.ok) {
          this.pushToast('🔒 Destino Bloqueado', check.reason || 'Suba de nível para viajar.');
          return;
        }
        this.state.currentZone = zoneId;
        this.world.syncZone(this.state, true);
        this.travelModal.close();
        const z = ZONES.find((item) => item.id === zoneId);
        if (z) {
          this.pushToast(`✈️ Bem-vindo a ${z.name}`, z.tagline);
        }
        saveState(this.state);
        this.renderHUD();
      },
      onSkipWinter: () => {
        skipToWinter(this.state);
        this.world.syncZone(this.state, false);
        this.pushToast('❄️ Temporada de Inverno!', 'Courchevel e Moscou estão em alta temporada (+80% deals)!');
        this.renderHUD();
      },
      onInvestSkill: (stat: StatKey) => {
        if (investSkillPoint(this.state, stat)) {
          saveState(this.state);
          this.renderHUD();
        }
      },
      onSandboxBoost: () => {
        fastTrackToLevel30(this.state);
        this.world.syncZone(this.state, true);
        this.pushToast(
          '⚡ Demo Nível 30 Ativada!',
          'Porsche 911 estacionado [F], 1 Guarda-Costas 3D, Trancoso, Floripa, Ibiza e Courchevel (Inverno) liberados!'
        );
        saveState(this.state);
        this.renderHUD();
      },
      onSingularityDemo: () => {
        fastTrackToSingularityDemo(this.state);
        this.world.syncZone(this.state, true);
        this.travelModal.close();
        this.pushToast(
          '🌌 Demo End-Game Ativada (Nv. 42)!',
          'Todos os 8 destinos (incluindo Rússia e China), Valkyrie V12 Neon, 3 Guarda-Costas 3D e Data Center prontos para a Singularidade!'
        );
        saveState(this.state);
        this.renderHUD();
      },
      onClose: () => this.renderHUD(),
    });
  }

  private triggerSingularityCelebration(): void {
    this.world.syncZone(this.state, false);
    this.spawnFloatingFX('🌌 A SINGULARIDADE FOI ALCANÇADA! 🌌', window.innerWidth * 0.5, window.innerHeight * 0.35, 'gold');
    this.locationModals.openSingularityVictory(
      this.state,
      () => {
        triggerPrestigeCycle(this.state);
        saveState(this.state);
        this.world.syncZone(this.state, true);
        this.renderHUD();
        this.pushToast(`👑 Serial Founder #${this.state.prestigeCount}`, 'Novo ciclo iniciado com bônus permanente 2x!');
      },
      () => {
        this.renderHUD();
      }
    );
  }

  private renderHUD(): void {
    const eco = computeEconomy(this.state);
    const season = getSeasonFromMonth(this.state.month);
    const isWinter = season === 'Inverno';
    const xpPct = Math.min(100, Math.round((this.state.xp / this.state.xpToNext) * 100));
    const currentZoneDef = ZONES.find((z) => z.id === this.state.currentZone) || ZONES[0];
    const align = ALIGNMENT_INFO[this.state.alignment];
    const stars = Math.min(5, Math.ceil(this.state.govHeat / 20));
    const bodyguards = this.state.security['bodyguard'] || 0;
    const exposure = getExposureRisk(this.state);

    // 1. Top-Left Compact Brand, Zone, Season, Wanted Stars & Singularity Bar
    const showSingularity =
      (this.state.verticals['singularity_core'] || 0) > 0 ||
      this.state.singularityProgress > 0 ||
      this.state.singularityAchieved;

    const wantedStarsHtml =
      stars > 0
        ? `<span class="zone-pill" style="border-color:rgba(244,63,94,0.7);color:#fda4af;">🚨 ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span>`
        : '';

    this.topLeftEl.innerHTML = `
      <div class="gta-brand-pill">
        <div class="brand-row">
          <span class="startup-name">${this.state.startupName}</span>
          <span class="level-pill">NV.${this.state.level}</span>
          <span class="mmr-badge">MMR ${this.state.mmrScore}</span>
          <span class="level-pill" style="border-color:${align.color};color:#fff;background:rgba(15,23,42,0.8);">${align.icon} ${align.name}</span>
        </div>
        <div class="xp-bar-wrap">
          <div class="xp-bar"><div class="xp-fill" style="width:${xpPct}%"></div></div>
          <span class="xp-text">${Math.floor(this.state.xp)}/${this.state.xpToNext} XP</span>
        </div>
      </div>

      <div class="gta-zone-row">
        <span class="zone-pill">📍 ${currentZoneDef.name}</span>
        <span class="season-pill ${isWinter ? 'season-winter' : ''}">
          ${isWinter ? '❄️' : season === 'Verão' ? '☀️' : season === 'Primavera' ? '🌸' : '🍂'}
          ${MONTH_NAMES[this.state.month - 1]} ${this.state.year} • ${season}
        </span>
        ${wantedStarsHtml}
      </div>

      ${
        showSingularity
          ? `<div class="singularity-mini">
              <div class="singularity-mini-head">
                <span>🌌 SINGULARIDADE AGI</span>
                <span>${this.state.singularityAchieved ? '100% COMPLETA 👑' : `${this.state.singularityProgress.toFixed(1)}%`}</span>
              </div>
              <div class="singularity-mini-bar">
                <div class="singularity-mini-fill" style="width:${Math.min(100, this.state.singularityProgress)}%"></div>
              </div>
            </div>`
          : ''
      }
    `;

    // 2. Top-Right GTA Stat Stack + Compact Action Row
    const energyPct = Math.round((this.state.energy / Math.max(1, this.state.maxEnergy)) * 100);
    const stressPct = Math.round(this.state.stress);

    this.topRightEl.innerHTML = `
      <div class="gta-stat-panel">
        <div class="gta-cash-row">
          ${this.state.rentDueAlert ? `<span class="rent-alert-tag">⚠ ALUGUEL</span>` : ''}
          <span class="gta-cash ${this.state.rentDueAlert ? 'rent-alert' : ''}">${formatMoney(this.state.cash)}</span>
        </div>
        <div class="gta-substats">
          <span class="stat-pill mrr">+${formatMoney(eco.totalCashPerSec)}/s</span>
          <span class="stat-pill valuation">VAL ${formatMoney(this.state.valuation)}</span>
          <span class="stat-pill clout">CLOUT ${Math.floor(this.state.clout)}</span>
          <span class="stat-pill guanxi">GUANXI ${Math.floor(this.state.guanxi)}</span>
          <span class="stat-pill equity">🕶️ ${bodyguards}/4</span>
        </div>
        <div class="gta-bars">
          <div class="vital-bar-group">
            <div class="vital-head"><span>⚡ Energia</span><span>${energyPct}%</span></div>
            <div class="vital-track"><div class="vital-fill energy ${energyPct < 25 ? 'low' : ''}" style="width:${energyPct}%"></div></div>
          </div>
          <div class="vital-bar-group">
            <div class="vital-head"><span>🧠 Estresse</span><span>${stressPct}%</span></div>
            <div class="vital-track"><div class="vital-fill stress ${stressPct > 70 ? 'high' : ''}" style="width:${stressPct}%"></div></div>
          </div>
        </div>
      </div>

      <div class="gta-actions">
        <button class="gta-btn primary" id="btn-phone">📱 Celular [TAB]</button>
        <button class="gta-btn ${exposure >= 60 ? 'danger' : ''}" id="btn-cyber" title="Alinhamento White/Grey/Black Hat, Guarda-Costas 3D e Invasões">
          ${align.icon} Cyber & Escolta [C]
        </button>
        <button class="gta-btn" id="btn-map">🌍 Mapa [M]</button>
        <button class="gta-btn" id="btn-rank">
          🏆 Rank
          ${this.state.skillPoints > 0 ? `<span class="badge-dot">${this.state.skillPoints}</span>` : ''}
        </button>
        ${
          import.meta.env.DEV && this.state.level < 30
            ? `<button class="gta-btn gold" id="btn-demo-30" title="[DEV] Pular para Nv.30 com Porsche, Guarda-Costas e Courchevel">⚡ Nv.30</button>`
            : ''
        }
        ${
          import.meta.env.DEV && !this.state.singularityAchieved
            ? `<button class="gta-btn violet" id="btn-demo-agi" title="[DEV] Testar End-Game: Rússia, China, 3 Guarda-Costas, Valkyrie Neon e Singularidade">🌌 AGI</button>`
            : ''
        }
        <button class="gta-btn danger" id="btn-reset" title="Reiniciar do Zero">↺</button>
      </div>
    `;

    document.getElementById('btn-phone')?.addEventListener('click', () => this.openLandmark('phone'));
    document.getElementById('btn-cyber')?.addEventListener('click', () => this.openCyberModal(exposure >= 60 ? 'security' : 'alignment'));
    document.getElementById('btn-map')?.addEventListener('click', () => this.openTravelModal('travel'));
    document.getElementById('btn-rank')?.addEventListener('click', () =>
      this.openTravelModal(this.state.skillPoints > 0 ? 'skills' : 'rank')
    );
    document.getElementById('btn-demo-30')?.addEventListener('click', () => {
      fastTrackToLevel30(this.state);
      this.world.syncZone(this.state, true);
      saveState(this.state);
      this.pushToast('⚡ Modo Nível 30 Ativado!', 'Porsche 911 estacionado [F], 1 Guarda-Costas 3D te escoltando e Trancoso/Floripa/Ibiza/Courchevel liberados!');
      this.renderHUD();
    });
    document.getElementById('btn-demo-agi')?.addEventListener('click', () => {
      fastTrackToSingularityDemo(this.state);
      this.world.syncZone(this.state, true);
      saveState(this.state);
      this.pushToast('🌌 Modo End-Game Ativado!', 'Valkyrie V12 Neon [F], 3 Guarda-Costas 3D, Moscou & Shenzhen liberados e Data Center pronto para a Singularidade!');
      this.renderHUD();
    });
    document.getElementById('btn-reset')?.addEventListener('click', () => {
      if (confirm('Reiniciar do zero na Kitnet com $150 e escolher um novo Starter?')) {
        this.state = resetSavedState();
        this.world.syncZone(this.state, true);
        this.renderHUD();
        this.openStarterIntro();
      }
    });

    // 3. Bottom-Right Speedometer + Car Toggle + Compact Claude Code Button
    this.renderSpeedoAndPrompt(eco.clickCash);

    // 4. Live Threat & Jail Overlays
    renderThreatBanner(this.threatOverlayEl, this.state, (action) => {
      const res = defendActiveThreat(this.state, action);
      this.pushToast(res.title, res.detail);
      saveState(this.state);
      this.renderHUD();
    });

    renderJailOverlay(this.jailOverlayEl, this.state, () => {
      const res = payBail(this.state);
      this.pushToast(res.ok ? '🔓 Liberdade Comprada!' : '❌ Sem Saldo p/ Fiança', res.detail);
      saveState(this.state);
      this.renderHUD();
    });
  }

  private renderSpeedoAndPrompt(clickCash?: number): void {
    const t = this.lastTelemetry;
    const ecoClick = clickCash ?? computeEconomy(this.state).clickCash;
    const carDef = CARS.find((c) => c.id === this.state.equippedCar);
    const comboMult = (1 + this.state.comboCount * 0.04).toFixed(2);

    if (t.inCar && carDef) {
      const pct = Math.min(100, Math.round((t.speedKmh / 240) * 100));
      this.speedoEl.innerHTML = `
        <div class="speedo-card">
          <div class="speedo-top">
            <span class="speedo-val">${Math.round(t.speedKmh)}</span>
            <span class="speedo-unit">KM/H</span>
          </div>
          <div class="speedo-car-name">🚗 ${carDef.name}</div>
          <div class="speedo-bar"><div class="speedo-fill" style="width:${pct}%"></div></div>
        </div>
        <button class="car-toggle-btn" id="btn-car-toggle">
          <span class="keycap">F</span> Sair do Carro
        </button>
      `;
    } else {
      const carBtn =
        this.state.currentZone === 'city' && this.state.equippedCar
          ? `<button class="car-toggle-btn" id="btn-car-toggle"><span class="keycap">F</span> ${t.nearCar ? `Dirigir ${carDef?.name}` : 'Chamar / Entrar no Carro'}</button>`
          : '';
      this.speedoEl.innerHTML = `
        ${carBtn}
        <button class="claude-quick-btn" id="claude-code-btn">
          <span>⚡ Claude Code</span>
          <span class="combo-badge">+${formatMoney(ecoClick)} • ${comboMult}x</span>
        </button>
      `;
    }

    document.getElementById('btn-car-toggle')?.addEventListener('click', () => {
      this.world.toggleCar(this.state);
    });
    document.getElementById('claude-code-btn')?.addEventListener('click', () => {
      this.handleClaudeSprint();
    });

    // Contextual GTA Prompt at Bottom-Center
    let promptHtml = '';
    if (t.nearNPC) {
      promptHtml = `
        <button class="zone-quick-pill" id="btn-ctx-interact" style="border-color:rgba(251,191,36,0.75);color:#fef3c7;">
          <span class="keycap">E</span> Negociar com ${t.nearNPC.name} (${t.nearNPC.company})
        </button>
      `;
    } else if (t.nearLandmark) {
      const lm = CITY_LANDMARKS.find((l) => l.id === t.nearLandmark);
      if (lm) {
        promptHtml = `
          <button class="zone-quick-pill" id="btn-ctx-interact" style="border-color:${lm.color};">
            <span class="keycap">E</span> ${lm.icon} Entrar em ${lm.label}
          </button>
        `;
      }
    } else if (t.nearCar && !t.inCar && carDef) {
      promptHtml = `
        <button class="zone-quick-pill" id="btn-ctx-car">
          <span class="keycap">F</span> Entrar em ${carDef.name}
        </button>
      `;
    }

    this.promptEl.innerHTML = `
      ${promptHtml}
      <div class="movement-hint" style="margin-top:4px;">
        WASD Andar/Dirigir • Arraste Mouse: Câmera GTA • [E] Interagir • [F] Carro • [TAB] Celular • [C] Cyber/Escolta • [M] Mapa
      </div>
    `;

    document.getElementById('btn-ctx-interact')?.addEventListener('click', () => {
      this.world.interactNearest(this.state);
    });
    document.getElementById('btn-ctx-car')?.addEventListener('click', () => {
      this.world.toggleCar(this.state);
    });
  }

  private renderWorldLabels(labels: LabelData[]): void {
    const activeIds = new Set<string>();
    for (const l of labels) {
      activeIds.add(l.id);
      let el = this.labelEls.get(l.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-label';
        this.labelsRoot.appendChild(el);
        this.labelEls.set(l.id, el);
      }

      // Hide labels that clip underneath top HUD corners or are off-screen
      const inTopLeftHud = l.x < 340 && l.y < 155;
      const inTopRightHud = l.x > window.innerWidth - 405 && l.y < 180;
      const inThreatZone = this.state.activeThreat !== null && l.x > window.innerWidth * 0.25 && l.x < window.innerWidth * 0.75 && l.y < 150;
      if (!l.visible || l.y < 68 || inTopLeftHud || inTopRightHud || inThreatZone) {
        el.style.display = 'none';
        continue;
      }

      el.style.display = 'flex';
      el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`;

      const nextHtml = this.formatLabelHTML(l);
      if (el.dataset.lastHtml !== nextHtml) {
        el.innerHTML = nextHtml;
        el.dataset.lastHtml = nextHtml;
      }
    }

    for (const [id, el] of this.labelEls.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    }
  }

  private formatLabelHTML(l: LabelData): string {
    if (l.kind === 'player') {
      return `<div class="label-player">${l.badge || ''} • ${l.title}</div>`;
    }
    if (l.kind === 'landmark') {
      const interact = l.canInteract ? `<div class="interact-pill">⚡ [E] Entrar</div>` : '';
      return `${interact}<div class="label-landmark">${l.title}</div>`;
    }
    if (l.kind === 'car') {
      const interact = l.canInteract ? `<div class="interact-pill">🚗 [F] Dirigir</div>` : '';
      return `${interact}<div class="label-car">${l.title}</div>`;
    }
    if (l.kind === 'npc') {
      const doneTag = l.completed ? ' ✅' : '';
      const interact = l.canInteract ? `<div class="interact-pill">⚡ [E] Negociar</div>` : '';
      return `
        ${interact}
        <div class="label-npc">
          ${l.title}${doneTag} <span style="color:#fbbf24">${l.badge || ''}</span>
          <small>${l.subtitle || ''}</small>
        </div>
      `;
    }
    const bubble = l.chatBubble ? `<div class="chat-bubble">${l.chatBubble}</div>` : '';
    return `
      ${bubble}
      <div class="label-rival">${l.badge || ''} ${l.title} • <span style="color:#94a3b8">${l.subtitle || ''}</span></div>
    `;
  }

  private spawnFloatingFX(text: string, x: number, y: number, variant: '' | 'xp' | 'code' | 'gold'): void {
    const el = document.createElement('div');
    el.className = `float-pop ${variant}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.fxRoot.appendChild(el);
    setTimeout(() => el.remove(), 1050);
  }

  private pushToast(title: string, message: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<strong>${title}</strong><div>${message}</div>`;
    this.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s ease';
      setTimeout(() => el.remove(), 320);
    }, 5200);
  }

  private loop(now: number): void {
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0 && this.state.comboCount > 0) {
        this.state.comboCount = 0;
      }
    }

    if (this.state.started) {
      const events = tickState(this.state, dt);
      if (events.leveledUp) {
        this.onLevelUp(events.unlockedWorld);
      }
      if (events.seasonChanged) {
        if (events.newSeason === 'Inverno') {
          this.pushToast('❄️ Chegou o Inverno!', 'Temporada VIP aberta em Courchevel e Moscou (+80% deals)!');
        } else if (events.newSeason === 'Verão') {
          this.pushToast('☀️ Chegou o Verão!', 'Temporada de Luxo aberta em Trancoso, Floripa e Ibiza (+75-80% deals)!');
        }
        this.world.syncZone(this.state, false);
      }
      if (events.singularityCompleted) {
        this.triggerSingularityCelebration();
      }
      if (events.threatSpawned) {
        this.pushToast(
          events.threatSpawned.kind === 'gov_raid' ? '🚨 OPERAÇÃO POLICIAL FEDERAL!' : '💀 INVASÃO BLACK HAT DETECTADA!',
          `${events.threatSpawned.attackerName} está atacando sua startup! Responda no alerta vermelho no topo!`
        );
      }
      if (events.threatExpiredResult) {
        this.pushToast(events.threatExpiredResult.title, events.threatExpiredResult.detail);
      }
      if (events.releasedFromJail) {
        this.pushToast('🔓 Pena Cumprida!', 'Você saiu da prisão federal. Reforce seus Advogados Offshore e Guarda-Costas!');
      }
    }

    const { labels, telemetry } = this.world.update(dt, this.elapsed, this.state);
    this.lastTelemetry = telemetry;
    this.renderWorldLabels(labels);

    // Update GTA Radar Minimap every frame (zone-specific landmarks & legend!)
    const zoneNpcs = DEAL_NPCS.filter((n) => n.zone === this.state.currentZone).map((n) => ({
      x: n.position[0],
      z: n.position[1],
      color: '#fbbf24',
    }));
    const activeLandmarks = this.state.currentZone === 'city' ? CITY_LANDMARKS : [];
    this.minimap.render(telemetry, this.state.currentZone, activeLandmarks, zoneNpcs);
    const curZoneDef = ZONES.find((z) => z.id === this.state.currentZone);
    this.minimapZoneEl.textContent = curZoneDef?.name || 'Founders City';
    this.minimapCoordsEl.textContent = `${Math.round(telemetry.playerX)}, ${Math.round(telemetry.playerZ)}`;
    const legendEl = document.getElementById('minimap-legend');
    if (legendEl && legendEl.dataset.zone !== this.state.currentZone) {
      legendEl.dataset.zone = this.state.currentZone;
      legendEl.innerHTML =
        this.state.currentZone === 'city'
          ? `<span class="legend-item"><span class="legend-dot" style="background:#38bdf8"></span>Casa</span>
             <span class="legend-item"><span class="legend-dot" style="background:#818cf8"></span>HQ</span>
             <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>Carros</span>
             <span class="legend-item"><span class="legend-dot" style="background:#ec4899"></span>Balada</span>
             <span class="legend-item"><span class="legend-dot" style="background:#22d3ee"></span>Jato</span>
             <span class="legend-item"><span class="legend-dot" style="background:#a855f7"></span>AGI</span>`
          : `<span class="legend-item"><span class="legend-dot" style="background:#fbbf24"></span>Deals VIP</span>
             <span class="legend-item"><span class="legend-dot" style="background:#22d3ee"></span>Você</span>`;
    }

    // Fast speedometer update when driving
    if (telemetry.inCar) {
      const speedVal = document.querySelector('.speedo-val');
      const speedFill = document.querySelector('.speedo-fill') as HTMLElement | null;
      if (speedVal) speedVal.textContent = String(Math.round(telemetry.speedKmh));
      if (speedFill) speedFill.style.width = `${Math.min(100, Math.round((telemetry.speedKmh / 240) * 100))}%`;
    }

    // Overlay de dev: FPS, draw calls e triângulos (orçamento de performance). Some no build de produção.
    if (import.meta.env.DEV) {
      this.devFrames++;
      this.devStatsTimer += dt;
      if (this.devStatsTimer >= 1) {
        const s = this.world.getRenderStats();
        let el = document.getElementById('dev-stats');
        if (!el) {
          el = document.createElement('div');
          el.id = 'dev-stats';
          el.className = 'dev-stats';
          document.body.appendChild(el);
        }
        el.textContent = `${Math.round(this.devFrames / this.devStatsTimer)} FPS • ${s.calls} draw calls • ${(s.triangles / 1000).toFixed(1)}k tris • ${s.geometries} geo • ${s.textures} tex • ${s.lights} luzes`;
        this.devFrames = 0;
        this.devStatsTimer = 0;
      }
    }

    // Periodic HUD + Threat/Jail overlay refresh
    this.uiRefreshTimer += dt;
    if (this.uiRefreshTimer >= 0.35) {
      this.uiRefreshTimer = 0;
      if (!this.anyModalOpen()) {
        this.renderHUD();
      } else if (this.locationModals.isOpen()) {
        this.locationModals.refresh(this.state);
      } else if (this.cyberModal.isOpen()) {
        this.cyberModal.refresh(this.state);
      }
    }

    this.saveTimer += dt;
    if (this.saveTimer >= 4.0) {
      this.saveTimer = 0;
      saveState(this.state);
      void syncStateToBackend(this.state);
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

new TheFoundersApp();
