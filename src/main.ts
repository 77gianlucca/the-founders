import './styles/main.css';
import './styles/theme.css';
import './styles/modals.css';
import { CARS, CITY_LANDMARKS, ZONES } from './game/data';
import { DEAL_NPCS } from './game/puzzles';
import {
  addXp,
  canTravelTo,
  completeDealReward,
  computeEconomy,
  defendActiveThreat,
  fastTrackToLevel30,
  fastTrackToSingularityDemo,
  formatMoney,
  investSkillPoint,
  loadState,
  payBail,
  resetSavedState,
  runClaudeCodeSprint,
  saveState,
  skipToWinter,
  startGameWithStarter,
  tickState,
  type ExitResult,
} from './game/state';
import { setExploring } from './game/systems/Pacing';
import { noteOnboardingEvent } from './game/systems/Onboarding';
import { checkAchievements, cosmeticById } from './game/systems/Achievements';
import { tickDilemmas } from './game/systems/Dilemmas';
import { currentEra } from './game/systems/Convergence';
import { nemesisRival, tickNemesis } from './game/systems/Nemesis';
import { tickQuests } from './game/state';
import { DealNPCDef, GameState, LandmarkId, StatKey, ZoneId } from './game/types';
import { MacroEvent, postDealToFeed } from './game/api';
import { buyPerk, LEGACY_PERKS } from './game/systems/Legacy';
import { EVICTION_STRIKES } from './game/systems/Rent';
import { WorldSync } from './game/systems/WorldSync';
import { SoundFX } from './audio/SoundFX';
import { MODEL_GENS, modelName } from './game/systems/FoundationModel';
import {
  CyberSecurityModal,
  renderJailOverlay,
  renderThreatBanner,
} from './ui/CyberSecurityModal';
import { computeEra, Hud, LANDMARK_ICON, UiEra } from './ui/Hud';
import { icon, IconName, stripEmoji } from './ui/icons';
import { LocationModals, type LocationCallbacks } from './ui/LocationModals';
import { Minimap } from './ui/Minimap';
import { NegotiationModal } from './ui/NegotiationModal';
import { StarterIntroModal } from './ui/StarterIntroModal';
import { ToastManager, ToastTone } from './ui/Toasts';
import { TravelAndRankModal } from './ui/TravelAndRankModal';
import { isZoneTransitionActive, playZoneTransition } from './ui/ZoneTransition';
import { LabelData, World3D, WorldTelemetry } from './world/World3D';
import { launchCampaign, CARGO_INFO, RARITY_INFO, BASE_RADIUS, SPOT_RADIUS, activeMission, applyOffline, distanceToActive, spotById, streetUnlocked, supervisionMult, tickStreet } from './game/systems/Street';
import type { OfflineReport } from './game/systems/Street';

const CLAUDE_COMMIT_SNIPPETS = [
  'feat: autonomous SDR swarm',
  'perf: 4x GPU token cache',
  'ship: Voice AI closer <180ms',
  'feat: fintech credit engine',
  'sec: zero-trust firewall patch',
  'train: foundation weights v2',
  'agi: singularity convergence +',
];

/** Alcance (unidades de mundo) em que cada tipo de etiqueta 3D aparece; esmaece nos últimos 25%. */
const LABEL_RANGE: Record<LabelData['kind'], number> = {
  player: Infinity,
  landmark: 70,
  car: 34,
  npc: 26,
  rival: 22,
};

function escapeLabel(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Ícone de cada evento macro do servidor (ids em server/index.mjs). */
const MACRO_ICON: Record<string, IconName> = {
  ai_boom: 'mrr',
  gpu_shortage: 'datacenter',
  courchevel_summit: 'snow',
  vc_frenzy: 'coins',
};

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

  private hud!: Hud;
  private sfx = new SoundFX();
  /** Camada online (evento macro, ranking global, feed). Funciona offline sem efeito. */
  private net = new WorldSync({
    onMacroChange: (next, prev) => this.handleMacroChange(next, prev),
    onOnlineChange: () => this.hud?.setNetwork(this.net.isOnline(), this.net.snapshot().macro),
  });
  private minimapZoneEl!: HTMLElement;
  private minimapCoordsEl!: HTMLElement;
  private toasts!: ToastManager;
  private threatOverlayEl!: HTMLElement;
  private jailOverlayEl!: HTMLElement;

  private lastTime = performance.now();
  private elapsed = 0;
  private saveTimer = 0;
  private uiRefreshTimer = 0;
  private comboDecayTimer = 0;
  private lastTenxToast = -Infinity;
  private bootDone = false;
  private devFrames = 0;
  private devStatsTimer = 0;
  private worldEra: UiEra | null = null;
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
    this.sfx.setEnabled(this.state.soundEnabled);

    const canvasContainer = document.getElementById('game-canvas-container')!;
    this.world = new World3D(canvasContainer, {
      onInteractLandmark: (id) => this.openLandmark(id),
      onInteractNPC: (npc) => this.openNegotiation(npc),
      onToggleCar: (inCar) => {
        if (inCar) {
          const car = CARS.find((c) => c.id === this.state.equippedCar);
          this.pushToast(`Dirigindo ${car?.name || 'Carro'}`, 'WASD para acelerar e fazer curvas • [F] para sair do carro.', 'car');
        }
        this.renderHUD();
      },
    });
    // Só em dev: alça para inspecionar a cena pelo console (draw calls, contagem de meshes).
    if (import.meta.env.DEV) (window as unknown as { __world?: unknown }).__world = this.world;

    this.buildBaseHUD();
    this.world.syncZone(this.state, true);
    this.renderHUD();
    this.creditOffline();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.creditOffline();
      else saveState(this.state);
    });
    void this.net.pullWorld();
    this.bindGlobalShortcuts();

    if (!this.state.started) {
      this.openStarterIntro();
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private buildBaseHUD(): void {
    this.uiRoot.innerHTML = `
      <div class="minimap-wrap" id="minimap-wrap">
        <canvas id="gta-minimap" width="168" height="168"></canvas>
        <div class="minimap-meta">
          <span class="minimap-zone" id="minimap-zone">Founders City</span>
          <span class="minimap-coords" id="minimap-coords">0, 0</span>
        </div>
        <div class="minimap-legend" id="minimap-legend"></div>
        <div class="street-chip" id="street-chip" hidden></div>
      </div>

      <div id="threat-overlay-root"></div>
      <div id="jail-overlay-root"></div>
      <div class="toast-stack" id="toast-stack"></div>
    `;

    // HUD montado uma única vez; os callbacks preservam exatamente as ações dos botões antigos.
    const hudRoot = document.createElement('div');
    hudRoot.className = 'hud-root';
    this.uiRoot.prepend(hudRoot);
    this.hud = new Hud(hudRoot, {
      onPhone: () => this.openLandmark('phone'),
      onUnlock: (label) => this.pushToast('Desbloqueado', label, 'unlock', 'success'),
      onCyber: (highExposure) => this.openCyberModal(highExposure ? 'security' : 'alignment'),
      onMap: () => this.openTravelModal('travel'),
      onRank: (hasSkillPoints) => this.openTravelModal(hasSkillPoints ? 'skills' : 'rank'),
      onDemo30: () => {
        fastTrackToLevel30(this.state);
        this.world.syncZone(this.state, true);
        saveState(this.state);
        this.pushToast('Modo Nível 30 Ativado!', 'Porsche 911 estacionado [F], 1 Guarda-Costas 3D te escoltando e Trancoso/Floripa/Ibiza/Courchevel liberados!', 'bolt', 'success');
        this.renderHUD();
      },
      onDemoAgi: () => {
        fastTrackToSingularityDemo(this.state);
        this.world.syncZone(this.state, true);
        saveState(this.state);
        this.pushToast('Modo End-Game Ativado!', 'Valkyrie V12 Neon [F], 3 Guarda-Costas 3D, Moscou & Shenzhen liberados e Data Center pronto para a Singularidade!', 'agi', 'singularity');
        this.renderHUD();
      },
      onReset: () => {
        if (confirm('Reiniciar do zero na Kitnet com $150 e escolher um novo Starter?')) {
          this.state = resetSavedState();
          this.world.syncZone(this.state, true);
          this.renderHUD();
          this.openStarterIntro();
        }
      },
      onToggleCar: () => this.world.toggleCar(this.state),
      onCampaign: () => this.handleCampaign(),
      onClaude: () => this.handleClaudeSprint(),
      onInteract: () => this.world.interactNearest(this.state),
    });
    this.hud.setSound(this.state.soundEnabled);
    this.minimapZoneEl = document.getElementById('minimap-zone')!;
    this.minimapCoordsEl = document.getElementById('minimap-coords')!;
    this.toasts = new ToastManager(document.getElementById('toast-stack')!);
    this.threatOverlayEl = document.getElementById('threat-overlay-root')!;
    this.jailOverlayEl = document.getElementById('jail-overlay-root')!;

    const canvas = document.getElementById('gta-minimap') as HTMLCanvasElement;
    this.minimap = new Minimap(canvas);
  }

  private anyModalOpen(): boolean {
    return (
      isZoneTransitionActive() ||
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
      // Segurar E/F/M/R/C/N não deve repetir a ação (o ESPAÇO segue com auto-repeat de propósito).
      if (e.repeat && e.code !== 'Space') return;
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
      } else if (k === 'g') {
        this.handleCampaign();
      } else if (k === 'n') {
        this.toggleSound();
      }
    });
  }

  private toggleSound(): void {
    this.state.soundEnabled = !this.state.soundEnabled;
    this.sfx.setEnabled(this.state.soundEnabled);
    this.hud.setSound(this.state.soundEnabled);
    saveState(this.state);
    this.pushToast(
      this.state.soundEnabled ? 'Som ligado' : 'Som desligado',
      'Aperte [N] para alternar os efeitos sonoros.',
      this.state.soundEnabled ? 'volume' : 'mute',
      'info'
    );
  }

  private openStarterIntro(): void {
    this.starterModal.open((founderName, startupName, starterId) => {
      startGameWithStarter(this.state, founderName, startupName, starterId);
      saveState(this.state);
      this.world.syncZone(this.state, true);
      this.renderHUD();
      this.pushToast(
        `${startupName} fundada na Kitnet!`,
        'Você começa quebrado com $150. Aperte [ESPAÇO] para codar no Claude Code, vá até sua Empresa, compre seu 1º carro na Concessionária ou curta a Balada Club Zero!',
        'terminal',
        'success'
      );
    });
  }

  private handleClaudeSprint(): void {
    if (this.state.jailSeconds > 0) return;
    // Plano 4.6: com escritório, o Espaço lança a Campanha (você lidera, o time coda).
    if (this.state.officeTier >= 1) {
      this.handleCampaign();
      return;
    }
    const res = runClaudeCodeSprint(this.state);
    this.comboDecayTimer = 3.2;
    this.world.triggerClaudePulse();

    this.hud.pressClaude();

    const snippet = CLAUDE_COMMIT_SNIPPETS[this.state.claudeCommits % CLAUDE_COMMIT_SNIPPETS.length];
    const cx = window.innerWidth * 0.5 + (Math.random() - 0.5) * 140;
    const cy = window.innerHeight * 0.56 + (Math.random() - 0.5) * 60;
    if (res.critical) {
      this.spawnFloatingFX(`COMMIT CRÍTICO ×5  +${formatMoney(res.cashGained)}`, cx, cy - 10, 'crit');
      this.sfx.playCritical();
    } else {
      this.spawnFloatingFX(`+${formatMoney(res.cashGained)}`, cx, cy, '');
      this.sfx.playCodeClick(this.state.comboCount);
    }
    this.spawnFloatingFX(`+${res.xpGained} XP • ${snippet}`, cx, cy - 36, 'code');

    if (res.tierUp) {
      const level = res.tier.id === 'tenx' ? 3 : res.tier.id === 'hyper' ? 2 : 1;
      this.spawnFloatingFX(`${res.tier.label.toUpperCase()} · ${res.tier.mult.toFixed(1)}x`, window.innerWidth * 0.5, window.innerHeight * 0.42, 'flow');
      this.sfx.playFlowUp(level);
      if (res.tier.id === 'tenx' && this.elapsed - this.lastTenxToast > 60) {
        this.lastTenxToast = this.elapsed;
        this.pushToast('Modo 10x Engineer!', 'Combo máximo: cada commit rende 3x. Não pare de codar ou o flow esfria em 3 s.', 'bolt', 'success');
      }
    }

    if (res.exhausted) {
      this.pushToast(
        'Burnout / Energia Baixa!',
        res.warning || 'Descanse na sua Casa ou alivie o estresse na Balada Club Zero!',
        'fire',
        'warn'
      );
    }
    if (res.leveledUp) {
      this.onLevelUp(res.unlockedWorld);
    }
    this.renderHUD();
  }

  /** Missões cumpridas: paga, anuncia e salva (systems/Quests.ts). */
  private processQuests(): void {
    const dt = 0.35;
    const streetTick = tickStreet(this.state, dt, this.isAtBase(), computeEconomy(this.state).totalCashPerSec);
    if (this.lastOfficeTier === 0 && this.state.officeTier >= 1) {
      this.pushToast(
        'Agora você lidera, não coda',
        'Com escritório, o time faz o código. [ESPAÇO] passa a lançar a Campanha (+50% por 30 s). Seu tempo rende mais na Rua e supervisionando a base.',
        'rocket',
        'success'
      );
    }
    this.lastOfficeTier = this.state.officeTier;
    for (const f of streetTick.field) {
      this.pushToast(
        f.job.success ? 'Equipe de campo voltou' : 'Equipe de campo falhou',
        f.job.success
          ? `${f.job.title}: ${CARGO_INFO[f.job.kind].label} ${RARITY_INFO[f.job.rarity].label.toLowerCase()} entregue. +${formatMoney(f.cash)}.`
          : `${f.job.title}: não rolou desta vez.`,
        'team',
        f.job.success ? 'success' : 'warn'
      );
    }
    if (streetTick.field.length) saveState(this.state);
    if (streetTick.campaignEnded) this.pushToast('Campanha encerrada', 'Recarga de 4 min. [G] de novo quando estiver pronta.', 'rocket', 'info');
    if (streetTick.delivery) {
      const d = streetTick.delivery;
      const res = addXp(this.state, d.xp);
      const list = d.items.map((it) => `${CARGO_INFO[it.kind].label} ${RARITY_INFO[it.rarity].label.toLowerCase()}`).join(', ');
      this.pushToast(
        `Carga entregue (${d.items.length})`,
        `${list}. +${formatMoney(d.cash)}${d.bonus ? ' (bônus ×2)' : ''} · +${d.xp} XP. O estoque vai para as salas da base (celular → Rua).`,
        'briefcase',
        'success'
      );
      this.sfx.playBuy();
      if (res.leveledUp) this.onLevelUp(res.unlockedWorld);
      saveState(this.state);
    }
    const arrived = tickDilemmas(this.state, dt);
    if (arrived) {
      this.pushToast(`Mensagem: ${arrived.from}`, 'Uma decisão espera por você. Celular [TAB] → Mensagens.', 'bell', 'info');
      this.sfx.playGoodChoice();
      saveState(this.state);
    }
    for (const ev of tickNemesis(this.state, dt)) {
      const tone = ev.kind === 'attack' ? 'error' : ev.kind === 'overtaken' ? 'success' : ev.kind === 'passedYou' ? 'warn' : 'info';
      this.pushToast(ev.title, ev.text, ev.kind === 'attack' ? 'skull' : 'swords', tone);
      if (ev.kind === 'taunt' || ev.kind === 'intro') {
        const r = nemesisRival(this.state);
        if (r) void postDealToFeed(`${r.handle}: ${ev.text.replace(/^"|"$/g, '')}`, this.state.currentZone);
      }
      if (ev.kind !== 'taunt') saveState(this.state);
    }
    const feats = checkAchievements(this.state);
    for (const f of feats) {
      const extra = [f.title ? `Título: ${f.title}` : '', f.cosmetic ? `Cosmético: ${cosmeticById(f.cosmetic)?.name ?? ''}` : '']
        .filter(Boolean)
        .join(' · ');
      this.pushToast(`Conquista: ${f.name}`, `${f.desc}${extra ? ` ${extra}.` : ''}`, 'trophy', 'success');
      this.sfx.playLevelUp();
    }
    if (feats.length) saveState(this.state);
    const { completions, challenges, leveledUp } = tickQuests(this.state);
    for (const ch of challenges) {
      this.pushToast(
        `Desafio ${ch.def.kind === 'daily' ? 'diário' : 'semanal'}: ${ch.def.title}`,
        `Recompensa: ${[ch.cash > 0 ? formatMoney(ch.cash) : '', ch.def.reward.xp ? `${ch.def.reward.xp} XP` : '', ch.def.reward.clout ? `+${ch.def.reward.clout} clout` : ''].filter(Boolean).join(' · ')}.`,
        'target',
        'success'
      );
      this.sfx.playBuy();
    }
    if (!completions.length) {
      if (challenges.length) {
        if (leveledUp) this.onLevelUp(false);
        saveState(this.state);
      }
      return;
    }
    for (const c of completions) {
      const reward = [c.cash > 0 ? formatMoney(c.cash) : '', c.xp ? `${c.xp} XP` : '', c.clout ? `+${c.clout} clout` : '']
        .filter(Boolean)
        .join(' · ');
      this.pushToast(
        c.main ? `Objetivo concluído: ${c.quest.title}` : `Secundária: ${c.quest.title}`,
        reward ? `Recompensa: ${reward}.` : 'Concluída.',
        'check',
        'success'
      );
      if (c.main) {
        this.sfx.playDealSuccess();
        this.spawnFloatingFX('OBJETIVO CONCLUÍDO', window.innerWidth * 0.5, window.innerHeight * 0.3, 'flow');
      } else {
        this.sfx.playBuy();
      }
      if (c.newAct) {
        this.pushToast(c.newAct, 'Um novo capítulo começa. Veja o objetivo no canto superior esquerdo.', 'flag', 'info');
      }
    }
    if (leveledUp) this.onLevelUp(false);
    saveState(this.state);
  }

  private onLevelUp(unlockedWorld: boolean): void {
    this.sfx.playLevelUp();
    this.spawnFloatingFX(
      `★ LEVEL UP! NÍVEL ${this.state.level} ★`,
      window.innerWidth * 0.5,
      window.innerHeight * 0.3,
      'gold'
    );
    if (this.state.level === 10) {
      this.pushToast('Alinhamento Liberado (Nv. 10)!', 'Escolha sua doutrina: White Hat, Grey Hat ou Black Hat no botão [C] Segurança & Invasão!', 'hat', 'success');
    } else if (this.state.level === 14) {
      this.pushToast('Trancoso (Bahia) Desbloqueado!', 'Vá ao Jato Executivo ou abra o Mapa [M] para fechar negócios no Quadrado!', 'palm', 'success');
    } else if (this.state.level === 20) {
      this.pushToast('Florianópolis (Jurerê) Desbloqueado!', 'Superiates e anjos do Sul aguardam você no Mapa Mundial!', 'yacht', 'success');
    } else if (this.state.level === 26) {
      this.pushToast('Ibiza & Maiorca Desbloqueado!', 'Temporada do Mediterrâneo e baleias cripto/IA abertas!', 'sunset', 'success');
    } else if (unlockedWorld) {
      this.pushToast('Courchevel 1850 Liberado (Nv. 30)!', 'Estação de esqui dos bilionários liberada no Mapa Mundial [M]!', 'mountain', 'winter');
    } else if (this.state.level === 34) {
      this.pushToast('Vale do Silício Liberado!', 'Sand Hill Road e Big Techs de IA disponíveis!', 'rocket', 'success');
    } else if (this.state.level === 38) {
      this.pushToast('Moscou (Rússia) Liberada!', 'Negociações pesadas com oligarcas de energia/compute e cyber-AI!', 'globe', 'success');
    } else if (this.state.level === 40) {
      this.pushToast('Shenzhen (China) + Singularidade Liberadas!', 'Supply chain de GPUs extremo e Projeto Singularidade disponíveis!', 'agi', 'singularity');
    }
  }

  private openLandmark(id: LandmarkId | 'phone'): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    if (id === 'phone') noteOnboardingEvent('phone');
    if (id === 'airport') {
      this.openTravelModal('travel');
      return;
    }
    this.locationModals.open(id, this.state, this.modalCallbacks());
  }

  /** Callbacks do celular e dos locais (compartilhados por openLandmark e pela Rua). */
  private modalCallbacks(): LocationCallbacks {
    return {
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
      onOpenCyber: () => {
        this.locationModals.close();
        this.openCyberModal('alignment');
      },
      onCarEquipped: () => {
        this.world.syncZone(this.state, false);
        saveState(this.state);
        this.renderHUD();
      },
      onSingularityVictory: () => {
        this.triggerSingularityCelebration();
      },
      onPrestige: (res) => this.afterExit(res),
      onToast: (title, msg, opts) => this.pushToast(title, msg, opts?.icon, opts?.tone),
      onClose: () => this.renderHUD(),
      onXp: (amount) => {
        const res = addXp(this.state, amount);
        if (res.leveledUp) this.onLevelUp(res.unlockedWorld);
      },
      isAtBase: () => this.isAtBase(),
    };
  }

  private lastCampaignMsg = -99;
  private lastOfficeTier = -1;

  private handleCampaign(): void {
    if (!this.state.started || this.anyModalOpen()) return;
    const res = launchCampaign(this.state);
    if (res.ok) {
      this.pushToast('Campanha no ar!', 'Receita +50% por 30 s. Combine com a supervisão cheia e eventos da rede.', 'rocket', 'success');
      this.sfx.playLevelUp();
      saveState(this.state);
      this.renderHUD();
    } else if (res.reason && this.elapsed - this.lastCampaignMsg > 4) {
      // Espaço tem auto-repeat: segurar a tecla não pode empilhar avisos.
      this.lastCampaignMsg = this.elapsed;
      this.pushToast('Campanha', res.reason, 'rocket', 'info');
    }
  }

  /** Marcador da missão de rua ativa no minimapa. */
  private streetMarkers(): { x: number; z: number; color: string; tag: string }[] {
    const m = activeMission(this.state);
    if (!m || this.state.currentZone !== 'city') return [];
    const spot = spotById(m.spotId);
    return spot ? [{ x: spot.x, z: spot.z, color: RARITY_INFO[m.rarity].color, tag: 'MISSÃO' }] : [];
  }

  private streetChipKey = '';
  /** Chegada no ponto da missão abre a Rua no celular; o chip no minimapa mostra supervisão, mochila e distância. */
  private updateStreetArrival(t: WorldTelemetry): void {
    const s = this.state.street;
    const m = activeMission(this.state);
    const dist = distanceToActive(this.state, t.playerX, t.playerZ);
    if (m && dist !== null) {
      if (dist <= SPOT_RADIUS && s.arrivedId !== m.id) {
        s.arrivedId = m.id;
        // Abre a Rua no celular (ou navega até ela, se o celular já estiver aberto).
        if (!this.anyModalOpen() || this.locationModals.currentPhoneApp() !== null) {
          this.locationModals.openPhoneApp('street', this.state, this.modalCallbacks());
        }
        this.sfx.playGoodChoice();
      } else if (dist > SPOT_RADIUS + 4 && s.arrivedId === m.id && this.locationModals.currentPhoneApp() !== 'street') {
        s.arrivedId = null;
      }
    }
    const chip = document.getElementById('street-chip');
    if (!chip) return;
    if (!this.state.started || !streetUnlocked(this.state)) {
      chip.hidden = true;
      return;
    }
    const sup = Math.round(s.supervision * 100);
    const mission = m && dist !== null ? `${spotById(m.spotId)?.label ?? ''} · ${Math.round(dist)} m` : m ? 'Missão na Founders City' : 'Celular → Rua';
    const base = this.isAtBase() ? 'NA BASE' : 'FORA';
    const key = `${sup}|${s.backpack.length}|${mission}|${base}`;
    if (key === this.streetChipKey) return;
    this.streetChipKey = key;
    chip.hidden = false;
    chip.innerHTML = `<span class="sc-sup" title="Supervisão da base">${base} ${sup}%</span><span class="sc-bag" title="Mochila">${s.backpack.length} carga</span><span class="sc-msn">${mission}</span>`;
  }

  /** Na Founders City, perto da HQ ou de casa. */
  private isAtBase(): boolean {
    if (this.state.currentZone !== 'city') return false;
    const t = this.lastTelemetry;
    return CITY_LANDMARKS.some((l) => (l.id === 'hq' || l.id === 'home') && Math.hypot(l.x - t.playerX, l.z - t.playerZ) <= BASE_RADIUS);
  }

  /** Ganho offline: credita o tempo com o jogo fechado ou a aba em segundo plano. */
  private creditOffline(): void {
    if (!this.state.started) return;
    const eco = computeEconomy(this.state);
    const rep = applyOffline(this.state, eco.netCashPerSec / supervisionMult(this.state));
    if (!rep) return;
    saveState(this.state);
    this.renderHUD();
    // Espera a abertura e a enxurrada de avisos do carregamento (a pilha mostra só 4).
    if (rep.cash > 0 || rep.returnBonus || rep.field.length) window.setTimeout(() => this.showOfflineReport(rep), 2600);
  }

  private showOfflineReport(rep: OfflineReport): void {
    const h = Math.floor(rep.seconds / 3600);
    const m = Math.floor((rep.seconds % 3600) / 60);
    const away = h > 0 ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
    const capped = rep.counted < rep.seconds ? ` Contaram ${rep.capHours} h (limite; a sala Operações 24h aumenta).` : '';
    const bonus = rep.returnBonus ? ' Bônus de retorno: as próximas 3 entregas de carga pagam em dobro.' : '';
    const okField = rep.field.filter((f) => f.job.success);
    const field = rep.field.length ? ` Equipe de campo: ${okField.length}/${rep.field.length} missões, +${formatMoney(okField.reduce((x, f) => x + f.cash, 0))}.` : '';
    this.toasts.push(
      `Enquanto você esteve fora (${away})`,
      `A empresa rendeu ${formatMoney(rep.cash)} (${Math.round(rep.rate * 100)}% do ritmo normal).${field}${capped}${bonus}`,
      { icon: 'clock', tone: 'success', durationMs: 14000 }
    );
  }

  private openCyberModal(tab: 'alignment' | 'security' | 'raids'): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    this.cyberModal.open(tab, this.state, {
      onStateMutated: () => {
        this.world.syncZone(this.state, false);
        saveState(this.state);
        this.renderHUD();
      },
      onToast: (title, msg, opts) => this.pushToast(title, msg, opts?.icon, opts?.tone),
      onClose: () => this.renderHUD(),
    });
  }

  private openNegotiation(npc: DealNPCDef): void {
    if (this.anyModalOpen() || this.state.jailSeconds > 0) return;
    this.negotiationModal.open(npc, this.state, {
      onChoiceFeedback: () => {},
      onSuccess: (dealNpc, perfect, closeMult) => {
        const reward = completeDealReward(this.state, dealNpc.id, perfect, closeMult);
        if (reward.leveledUp) this.onLevelUp(false);
        this.pushToast(
          `Acordo Fechado: ${dealNpc.name}`,
          `+${formatMoney(reward.cash)} • +${reward.xp} XP • +${Math.round(reward.dist * 100)}% Distribuição`,
          'handshake',
          'success'
        );
        void postDealToFeed(
          `${this.state.founderName} (${this.state.startupName}) fechou "${dealNpc.contractName}" com ${dealNpc.name}!`,
          dealNpc.zone
        );
        saveState(this.state);
        void this.net.push(this.state);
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
    if (
      isZoneTransitionActive() ||
      this.negotiationModal.isOpen() ||
      this.starterModal.isOpen() ||
      this.state.jailSeconds > 0
    )
      return;
    if (this.locationModals.isOpen()) this.locationModals.close();
    if (this.cyberModal.isOpen()) this.cyberModal.close();

    // Ranking global: busca dados frescos da rede e re-renderiza se o modal ainda estiver aberto.
    if (tab === 'rank') {
      void this.net.pullWorld().then(() => {
        if (this.travelModal.isOpen()) this.travelModal.refresh();
      });
    }
    this.travelModal.open(tab, this.state, {
      getNetwork: () => this.net.snapshot(),
      onTravel: (zoneId: ZoneId) => {
        const check = canTravelTo(this.state, zoneId);
        if (!check.ok) {
          this.pushToast('Destino Bloqueado', check.reason || 'Suba de nível para viajar.', 'lock', 'warn');
          return;
        }
        this.travelModal.close();
        this.sfx.playTravel();
        const z = ZONES.find((item) => item.id === zoneId);
        // Cortina + glide de câmera escondem o travamento da montagem síncrona do hub.
        playZoneTransition(z?.name ?? 'Novo destino', z?.tagline ?? '', () => {
          this.state.currentZone = zoneId;
          this.world.syncZone(this.state, true);
          if (z) {
            this.pushToast(`Bem-vindo a ${z.name}`, z.tagline, 'jet');
          }
          saveState(this.state);
          this.renderHUD();
        });
      },
      onSkipWinter: () => {
        skipToWinter(this.state);
        this.world.syncZone(this.state, false);
        this.pushToast('Temporada de Inverno!', 'Courchevel e Moscou estão em alta temporada (+80% deals)!', 'snow', 'winter');
        this.renderHUD();
      },
      onBuyPerk: (id) => {
        const res = buyPerk(this.state, id);
        if (res.ok) {
          computeEconomy(this.state);
          saveState(this.state);
          const def = LEGACY_PERKS.find((p) => p.id === id);
          this.pushToast(`Legado: ${def?.name ?? 'Perk'} Nv.${res.level}`, def?.effect ?? '', 'crown', 'success');
          this.renderHUD();
        } else {
          this.pushToast('Legado', res.reason ?? 'Não foi possível comprar.', 'crown', 'warn');
        }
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
          'Demo Nível 30 Ativada!',
          'Porsche 911 estacionado [F], 1 Guarda-Costas 3D, Trancoso, Floripa, Ibiza e Courchevel (Inverno) liberados!',
          'bolt',
          'success'
        );
        saveState(this.state);
        this.renderHUD();
      },
      onSingularityDemo: () => {
        fastTrackToSingularityDemo(this.state);
        this.world.syncZone(this.state, true);
        this.travelModal.close();
        this.pushToast(
          'Demo End-Game Ativada (Nv. 42)!',
          'Todos os 8 destinos (incluindo Rússia e China), Valkyrie V12 Neon, 3 Guarda-Costas 3D e Data Center prontos para a Singularidade!',
          'agi',
          'singularity'
        );
        saveState(this.state);
        this.renderHUD();
      },
      onClose: () => this.renderHUD(),
    });
  }

  /** Depois do Exit (app Carreira ou tela da Singularidade): a startup nova já está no estado. */
  private afterExit(res?: ExitResult): void {
    saveState(this.state);
    this.world.syncZone(this.state, true);
    this.renderHUD();
    const c = this.state.convergence;
    this.pushToast(
      `Exit #${c.exits} concluído`,
      `+${(res?.lp ?? 0).toLocaleString('pt-BR')} Legacy Points e +${(res?.convergence ?? 0).toLocaleString('pt-BR')} de Convergência AGI. Nova startup na ${currentEra(this.state).name}. Escolha o cenário de mercado no celular → Carreira.`,
      'rocket',
      'success'
    );
    if (res?.newEra) {
      this.pushToast(`Nova era: ${res.newEra.name}`, res.newEra.tagline, 'agi', 'success');
      this.sfx.playGoodChoice();
    }
  }

  private triggerSingularityCelebration(): void {
    this.world.syncZone(this.state, false);
    this.spawnFloatingFX('A SINGULARIDADE FOI ALCANÇADA!', window.innerWidth * 0.5, window.innerHeight * 0.35, 'gold');
    this.locationModals.openSingularityVictory(
      this.state,
      (res) => this.afterExit(res),
      () => {
        this.renderHUD();
      }
    );
  }

  private renderHUD(): void {
    // HUD: atualização incremental (sem recriar DOM) — ver src/ui/Hud.ts.
    this.hud.update(this.state, computeEconomy(this.state), this.lastTelemetry);
    const era = computeEra(this.state);
    if (era !== this.worldEra) {
      this.worldEra = era;
      this.world.setEraAccent(era);
    }

    // Overlays de ameaça e prisão (já fazem diff interno por threatId/jailActive)
    renderThreatBanner(this.threatOverlayEl, this.state, (action) => {
      const res = defendActiveThreat(this.state, action);
      this.pushToast(res.title, res.detail, res.icon as IconName | undefined, res.tone);
      saveState(this.state);
      this.renderHUD();
    });

    renderJailOverlay(this.jailOverlayEl, this.state, () => {
      const res = payBail(this.state);
      if (res.ok) this.pushToast('Liberdade Comprada!', res.detail, 'unlock', 'success');
      else this.pushToast('Sem Saldo p/ Fiança', res.detail, 'close', 'error');
      saveState(this.state);
      this.renderHUD();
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
      // Áreas ocupadas pelos painéis do HUD v2 (hud.css: esquerdo ~272×130, direito ~288×225).
      const inTopLeftHud = l.x < 330 && l.y < 170;
      const inTopRightHud = l.x > window.innerWidth - 360 && l.y < 250;
      const inThreatZone = this.state.activeThreat !== null && l.x > window.innerWidth * 0.25 && l.x < window.innerWidth * 0.75 && l.y < 150;
      // Proximidade: cada tipo tem um alcance; perto do limite a etiqueta esmaece (sem poluir a tela).
      const range = LABEL_RANGE[l.kind];
      const d = l.dist ?? 0;
      const fade = range === Infinity ? 1 : Math.min(1, Math.max(0, (range - d) / (range * 0.25)));
      if (!l.visible || l.y < 68 || inTopLeftHud || inTopRightHud || inThreatZone || fade <= 0) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }

      if (el.style.display !== 'flex') el.style.display = 'flex';
      el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`;
      const op = fade >= 1 ? '' : fade.toFixed(2);
      if (el.style.opacity !== op) el.style.opacity = op;

      // "Mira": rival perto do centro da tela e a curta distância é escaneado (perfil expandido).
      const aimed =
        l.kind === 'rival' &&
        d < 14 &&
        Math.abs(l.x - window.innerWidth * 0.5) < 110 &&
        Math.abs(l.y - window.innerHeight * 0.45) < 150;

      const nextHtml = this.formatLabelHTML(l, aimed);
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

  /**
   * Etiquetas 3D no estilo "perfil escaneado": compactas por padrão (só nome), expandem com
   * papel/nível/status e a tecla de ação quando o jogador está perto (canInteract).
   * Texto sempre escapado e sem emoji (títulos vindos do mundo ainda podem trazer emoji).
   */
  private formatLabelHTML(l: LabelData, aimed = false): string {
    const t = (s: string | undefined) => escapeLabel(stripEmoji(s ?? ''));
    const act = (key: string, verb: string) =>
      `<span class="wl-act"><span class="hx-kbd">${key}</span>${verb}</span>`;
    if (l.kind === 'player') {
      const sub = l.subtitle ? `<span class="wl-sub">${icon('car')}${t(l.subtitle)}</span>` : '';
      return `<div class="wl wl-player"><span class="wl-tag">${t(l.badge)}</span><span class="wl-name">${t(l.title)}</span>${sub}</div>`;
    }
    if (l.kind === 'landmark') {
      const ic = l.landmarkId ? LANDMARK_ICON[l.landmarkId] : 'pin';
      const style = l.accentColor ? ` style="--wl-accent:${l.accentColor}"` : '';
      return `<div class="wl wl-place${l.canInteract ? ' near' : ''}"${style}><span class="wl-ic">${icon(ic)}</span><span class="wl-name">${t(l.title)}</span>${l.canInteract ? act('E', 'ENTRAR') : ''}</div>`;
    }
    if (l.kind === 'car') {
      return `<div class="wl wl-place wl-car${l.canInteract ? ' near' : ''}"><span class="wl-ic">${icon('car')}</span><span class="wl-name">${t(l.title)}</span>${l.canInteract ? act('F', 'DIRIGIR') : ''}</div>`;
    }
    if (l.kind === 'npc') {
      const status = l.completed
        ? `<span class="wl-status ok">${icon('check')}FECHADO</span>`
        : `<span class="wl-status">ALVO</span>`;
      if (!l.canInteract) {
        return `<div class="wl wl-npc"><span class="wl-ic">${icon('handshake')}</span><span class="wl-name">${t(l.title)}</span>${l.completed ? `<span class="wl-ic ok">${icon('check')}</span>` : ''}</div>`;
      }
      return `
        <div class="wl-scan">
          <div class="wl-scan-head"><span>PERFIL</span>${status}</div>
          <div class="wl-scan-name">${t(l.title)}</div>
          <div class="wl-scan-row"><span>EMPRESA</span><b>${t(l.subtitle)}</b></div>
          <div class="wl-scan-row"><span>DIFICULDADE</span><b class="wl-stars">${t(l.badge)}</b></div>
          ${act('E', 'NEGOCIAR')}
        </div>`;
    }
    const bubble = l.chatBubble && (l.dist ?? 0) < 16 ? `<div class="wl-bubble">${t(l.chatBubble)}</div>` : '';
    if (aimed) {
      return `${bubble}
        <div class="wl-scan wl-scan-rival">
          <div class="wl-scan-head"><span>RIVAL ESCANEADO</span><span class="wl-status">${t(l.badge)}</span></div>
          <div class="wl-scan-name">${t(l.title)}</div>
          <div class="wl-scan-row"><span>STARTUP</span><b>${t(l.subtitle)}</b></div>
          <div class="wl-scan-row"><span>STATUS</span><b>CONCORRENTE</b></div>
        </div>`;
      // (Sem distância no cartão: o texto mudaria a cada metro e reiniciaria a animação de entrada.)
    }
    return `${bubble}<div class="wl wl-rival"><span class="wl-tag">${t(l.badge)}</span><span class="wl-name">${t(l.title)}</span><span class="wl-sub">${t(l.subtitle)}</span></div>`;
  }

  private spawnFloatingFX(text: string, x: number, y: number, variant: '' | 'xp' | 'code' | 'gold' | 'crit' | 'flow'): void {
    const el = document.createElement('div');
    el.className = `float-pop ${variant}`;
    el.textContent = stripEmoji(text);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.fxRoot.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 1500);
  }

  /** Evento macro global mudou (ou a rede caiu): recalcula a economia e avisa o jogador. */
  private handleMacroChange(next: MacroEvent | null, prev: MacroEvent | null): void {
    computeEconomy(this.state);
    this.hud?.setNetwork(this.net.isOnline(), next);
    if (next) {
      this.pushToast(`Evento global: ${stripEmoji(next.title)}`, stripEmoji(next.desc), MACRO_ICON[next.id] ?? 'globe', 'info');
    } else if (prev) {
      this.pushToast('Rede offline', 'Evento global encerrado: economia de volta ao normal (modo solo).', 'globe', 'warn');
    }
    this.renderHUD();
  }

  /** Toast com ícone/tom explícitos. Sem eles (títulos vindos de state.ts/modais), o ToastManager infere. */
  private pushToast(title: string, message: string, icon?: IconName, tone?: ToastTone): void {
    this.toasts.push(title, message, { icon, tone });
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
          this.pushToast('Chegou o Inverno!', 'Temporada VIP aberta em Courchevel e Moscou (+80% deals)!', 'snow', 'winter');
        } else if (events.newSeason === 'Verão') {
          this.pushToast('Chegou o Verão!', 'Temporada de Luxo aberta em Trancoso, Floripa e Ibiza (+75-80% deals)!', 'sun', 'warn');
        }
        this.world.syncZone(this.state, false);
      }
      if (events.evicted) {
        this.pushToast(
          'DESPEJADO!',
          events.evictedTo
            ? `3 meses sem pagar o aluguel: você voltou para ${events.evictedTo}.`
            : '3 meses sem pagar: o síndico da kitnet ameaçou na frente do prédio inteiro (+estresse, -10 Clout).',
          'home',
          'error'
        );
      } else if (events.rentFailed && events.rentStrikes === 0) {
        this.pushToast('Aluguel atrasado', 'Faltou caixa para o aluguel. Ainda em carência — a partir do Nv. 3, atrasos contam para despejo.', 'alert', 'warn');
      } else if (events.rentFailed) {
        const last = events.rentStrikes >= EVICTION_STRIKES - 1;
        this.pushToast(
          last ? `Aviso de despejo (${events.rentStrikes}/${EVICTION_STRIKES})` : `Aluguel atrasado (${events.rentStrikes}/${EVICTION_STRIKES})`,
          last
            ? 'Mais um mês sem pagar e você perde a casa. O síndico espalhou a fofoca (-5 Clout).'
            : `Faltou caixa para os ${formatMoney(events.rentAmount)} do aluguel. Estresse em alta.`,
          'alert',
          last ? 'error' : 'warn'
        );
      }
      if (events.singularityCompleted) {
        this.triggerSingularityCelebration();
      }
      if (events.modelTrained) {
        const gen = events.modelTrained;
        const def = MODEL_GENS[gen - 1];
        const name = modelName(this.state, gen);
        this.sfx.playLevelUp();
        this.spawnFloatingFX(`${name.toUpperCase()} NO AR`, window.innerWidth * 0.5, window.innerHeight * 0.34, 'flow');
        this.pushToast(
          `Modelo treinado: ${name}`,
          `Bench ${def?.bench ?? '?'}/100. MRR ×${def?.mrrMult.toFixed(2) ?? '1.00'} permanente e a convergência AGI acelera. Treine a próxima geração no Data Center.`,
          'cpu',
          'singularity'
        );
        void postDealToFeed(
          `${this.state.startupName} lançou o modelo próprio ${name} (bench ${def?.bench ?? '?'}/100).`,
          this.state.currentZone
        );
        saveState(this.state);
      }
      if (events.threatSpawned) {
        const raid = events.threatSpawned.kind === 'gov_raid';
        this.pushToast(
          raid ? 'OPERAÇÃO POLICIAL FEDERAL!' : 'INVASÃO BLACK HAT DETECTADA!',
          raid
            ? `${events.threatSpawned.attackerName} está atacando sua startup! Responda no alerta vermelho no topo!`
            : `${events.threatSpawned.attackerName} está atacando. Sua defesa resolve sozinha; responder no alerta dá bônus.`,
          raid ? 'siren' : 'skull',
          'error'
        );
      }
      if (events.threatExpiredResult) {
        const r = events.threatExpiredResult;
        this.pushToast(r.title, r.detail, r.icon as IconName | undefined, r.tone);
      }
      if (events.releasedFromJail) {
        this.pushToast('Pena Cumprida!', 'Você saiu da prisão federal. Reforce seus Advogados Offshore e Guarda-Costas!', 'unlock', 'success');
      }
    }

    this.world.setInputBlocked(this.anyModalOpen());
    const { labels, telemetry } = this.world.update(dt, this.elapsed, this.state);
    this.lastTelemetry = telemetry;
    // Dirigir, passear rápido ou estar num hub internacional alivia o estresse (systems/Pacing.ts).
    setExploring(telemetry.inCar || telemetry.speedKmh > 4 || this.state.currentZone !== 'city');
    this.renderWorldLabels(labels);

    // Update GTA Radar Minimap every frame (zone-specific landmarks & legend!)
    const zoneNpcs = DEAL_NPCS.filter((n) => n.zone === this.state.currentZone).map((n) => ({
      x: n.position[0],
      z: n.position[1],
      color: '#fbbf24',
    }));
    const activeLandmarks = this.state.currentZone === 'city' ? CITY_LANDMARKS : [];
    this.minimap.render(telemetry, this.state.currentZone, activeLandmarks, zoneNpcs, this.streetMarkers());
    this.updateStreetArrival(telemetry);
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

    // Velocímetro, botão do carro e prompt contextual: atualização por frame (só escreve o que mudou).
    this.hud.updateDynamic(this.state, telemetry);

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
      if (this.state.started) this.processQuests();
      if (!this.anyModalOpen()) {
        this.renderHUD();
      } else if (this.locationModals.isOpen()) {
        this.locationModals.refresh(this.state);
      } else if (this.cyberModal.isOpen()) {
        this.cyberModal.refresh(this.state);
      }
    }

    // Primeiro frame renderizado: some com o loader do index.html (fade de 0.45 s).
    if (!this.bootDone) {
      this.bootDone = true;
      const loader = document.getElementById('boot-loader');
      if (loader) {
        loader.classList.add('done');
        window.setTimeout(() => loader.remove(), 600);
      }
    }

    this.saveTimer += dt;
    if (this.saveTimer >= 4.0) {
      this.saveTimer = 0;
      saveState(this.state);
      void this.net.push(this.state);
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

try {
  new TheFoundersApp();
} catch (err) {
  // Sem isto, um erro na montagem do mundo deixaria o loader girando para sempre sem explicação.
  console.error(err);
  const sub = document.querySelector('#boot-loader .bl-sub');
  if (sub) sub.textContent = 'Falha ao iniciar o jogo. Recarregue a página (detalhes no console).';
}
