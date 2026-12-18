import { canExit } from '../game/systems/Convergence';
import { activeSide } from '../game/systems/Quests';
import { networkEffects, networkLabel, networkOf } from '../game/systems/Network';
import { viewChallenges } from '../game/systems/Challenges';
import { ACHIEVEMENTS, currentTitle, phoneTheme } from '../game/systems/Achievements';
import '../styles/phone.css';
import { MONTH_NAMES } from '../game/data';
import { computeEconomy, formatMoney } from '../game/state';
import { GameState } from '../game/types';
import { computeEra } from './Hud';
import { icon, IconName, stripEmoji } from './icons';

/**
 * SMARTPHONE [TAB] — moldura, barra de status, tela inicial com apps e dock.
 *
 * Este módulo só gera o HTML do aparelho; o conteúdo de cada app continua vindo dos renderers
 * de LocationModals (HQ, Império, Casa, Garagem, Club), que também cuida dos eventos via data-*.
 * Assim o celular reaproveita 100% da lógica de compra/ação já testada.
 *
 * Navegação: `data-phone-app="<id>"` abre um app; `data-phone-back` volta para a tela inicial;
 * atalhos externos usam `data-action="open-travel|open-rank|open-cyber"`.
 */

export type PhoneApp = 'home' | 'team' | 'products' | 'office' | 'vc' | 'empire' | 'house' | 'garage' | 'club' | 'dossier' | 'quests' | 'feats' | 'inbox' | 'career' | 'street';

interface AppTile {
  /** App interno (tela própria) ou atalho para outro painel do jogo. */
  app?: Exclude<PhoneApp, 'home'>;
  action?: 'open-travel' | 'open-rank' | 'open-cyber';
  label: string;
  title: string;
  icon: IconName;
  /** Cor do ícone do app (gradiente). */
  tint: [string, string];
  badge?: (s: GameState) => string | null;
}

export const PHONE_APP_TITLES: Record<Exclude<PhoneApp, 'home'>, string> = {
  team: 'Time',
  products: 'IA Stack',
  office: 'Prédio HQ',
  vc: 'Rodadas VC',
  empire: 'Império',
  house: 'Casa',
  garage: 'Garagem',
  club: 'Club Zero',
  dossier: 'Dossiê',
  quests: 'Missões',
  feats: 'Conquistas',
  inbox: 'Mensagens',
  career: 'Carreira',
  street: 'Rua',
};

const GRID: AppTile[] = [
  {
    app: 'quests',
    label: 'Missões',
    title: 'Objetivo atual, linha principal e secundárias',
    icon: 'quest',
    tint: ['#14532d', '#4ade80'],
    badge: (s) => {
      const n = activeSide(s).length + viewChallenges(s).daily.filter((d) => !d.done).length;
      return n > 0 ? String(n) : null;
    },
  },
  {
    app: 'street',
    label: 'Rua',
    title: 'Mural de missões, carga, supervisão e salas da base',
    icon: 'map',
    tint: ['#7c2d12', '#fdba74'],
    badge: (s) => (s.street && s.level >= 2 ? (s.street.backpack.length ? String(s.street.backpack.length) : s.street.arrivedId ? '!' : null) : null),
  },
  {
    app: 'inbox',
    label: 'Mensagens',
    title: 'Dilemas, decisões e seu Nêmesis',
    icon: 'bell',
    tint: ['#1e3a8a', '#93c5fd'],
    badge: (s) => (s.dilemmas?.pending ? '1' : null),
  },
  { app: 'career', label: 'Carreira', title: 'Eras da IA, Exit e Convergência AGI', icon: 'rocket', tint: ['#3b0764', '#e879f9'], badge: (s) => (s.scenario?.choices.length || (canExit(s).ok && s.convergence.exits === 0) ? '!' : null) },
  { app: 'products', label: 'IA Stack', title: 'Produtos de IA', icon: 'robot', tint: ['#0f766e', '#2dd4bf'] },
  { app: 'office', label: 'Prédio HQ', title: 'Evoluir o prédio da empresa', icon: 'office', tint: ['#1e3a8a', '#60a5fa'] },
  { app: 'vc', label: 'Rodadas VC', title: 'Leilões de Venture Capital', icon: 'coins', tint: ['#713f12', '#facc15'] },
  { app: 'empire', label: 'Império', title: 'Verticais, Data Center e Singularidade', icon: 'agi', tint: ['#4c1d95', '#c084fc'] },
  { app: 'house', label: 'Casa', title: 'Residência, descanso e mudança', icon: 'home', tint: ['#164e63', '#22d3ee'] },
  { app: 'garage', label: 'Garagem', title: 'Concessionária e garagem', icon: 'car', tint: ['#7c2d12', '#fb923c'] },
  { app: 'club', label: 'Club Zero', title: 'Networking e Dilema do Prisioneiro', icon: 'club', tint: ['#831843', '#f472b6'] },
  { app: 'feats', label: 'Conquistas', title: 'Conquistas, títulos e cosméticos', icon: 'medal', tint: ['#78350f', '#fbbf24'] },
  { app: 'dossier', label: 'Dossiê', title: 'Seu perfil de founder', icon: 'doc', tint: ['#334155', 'var(--hx-text-dim)'] },
];

const DOCK: AppTile[] = [
  { app: 'team', label: 'Time', title: 'Contratar SDRs e Closers', icon: 'team', tint: ['#065f46', '#34d399'] },
  { action: 'open-travel', label: 'Mapa', title: 'Mapa mundial e viagens', icon: 'globe', tint: ['#0c4a6e', '#38bdf8'] },
  {
    action: 'open-rank',
    label: 'Rank',
    title: 'Ranking global e skills',
    icon: 'trophy',
    tint: ['#78350f', '#fbbf24'],
    badge: (s) => (s.skillPoints > 0 ? String(s.skillPoints) : null),
  },
  { action: 'open-cyber', label: 'Cyber', title: 'Alinhamento, escolta e invasões', icon: 'cyber', tint: ['#7f1d1d', '#f87171'] },
];

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function tileHtml(t: AppTile, state: GameState): string {
  const attr = t.app ? `data-phone-app="${t.app}"` : `data-action="${t.action}"`;
  const badge = t.badge?.(state);
  return `
    <button type="button" class="ph-app" ${attr} title="${esc(t.title)}">
      <span class="ph-app-ic" style="--ph-a:${t.tint[0]};--ph-b:${t.tint[1]}">${icon(t.icon)}${
        badge ? `<span class="ph-app-badge">${esc(badge)}</span>` : ''
      }</span>
      <span class="ph-app-label">${esc(t.label)}</span>
    </button>`;
}

function clock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function statusBar(state: GameState): string {
  const battery = Math.round((state.energy / Math.max(1, state.maxEnergy)) * 100);
  const low = battery < 25 ? ' low' : '';
  return `
    <div class="ph-status">
      <span class="ph-time">${clock()}</span>
      <span class="ph-island" aria-hidden="true"><span class="ph-cam"></span></span>
      <span class="ph-status-r">
        <span class="ph-si" title="Sinal">${icon('signal')}</span>
        <span class="ph-si" title="Wi-Fi">${icon('wifi')}</span>
        <span class="ph-batt${low}" title="Bateria = sua energia (${battery}%)">
          <span class="ph-batt-pct">${battery}</span>
          <span class="ph-batt-body"><span class="ph-batt-fill" style="width:${battery}%"></span></span>
        </span>
      </span>
    </div>`;
}

function homeScreen(state: GameState): string {
  const eco = computeEconomy(state);
  const month = MONTH_NAMES[state.month - 1] ?? '';
  return `
    <div class="ph-home">
      <div class="ph-widget">
        <div class="ph-widget-top">
          <span class="ph-widget-kicker">${esc(state.startupName || 'Startup')}</span>
          <span class="ph-widget-date">${esc(month)} ${state.year}</span>
        </div>
        <div class="ph-widget-cash">${esc(formatMoney(state.cash))}</div>
        <div class="ph-widget-row">
          <span>${icon('mrr')} +${esc(formatMoney(eco.netCashPerSec))}/s</span>
          <span>${icon('valuation')} ${esc(formatMoney(state.valuation))}</span>
        </div>
        <div class="ph-widget-row dim">
          <span>${icon('energy')} ${Math.round(state.energy)}/${state.maxEnergy}</span>
          <span>${icon('stress')} ${Math.round(state.stress)}%</span>
          <span>${icon('mmr')} ${Math.round(state.mmrScore)}</span>
        </div>
      </div>
      <div class="ph-grid" role="group" aria-label="Apps">
        ${GRID.map((t) => tileHtml(t, state)).join('')}
      </div>
      <div class="ph-dock" role="group" aria-label="Dock">
        ${DOCK.map((t) => tileHtml(t, state)).join('')}
      </div>
    </div>`;
}

export interface PhoneFrameOpts {
  state: GameState;
  app: PhoneApp;
  /** HTML do app (ignorado na tela inicial). */
  bodyHtml: string;
  /** Animação de navegação a tocar NESTE render (só em trocas de tela, nunca no refresh). */
  anim: 'in' | 'back' | 'open' | null;
}

export function renderPhoneFrame(o: PhoneFrameOpts): string {
  const era = computeEra(o.state);
  const animCls = o.anim ? ` anim-${o.anim}` : '';
  const content =
    o.app === 'home'
      ? homeScreen(o.state)
      : `
        <div class="ph-appbar">
          <button type="button" class="ph-back" data-phone-back aria-label="Voltar para o início">${icon('back')}<span>Início</span></button>
          <span class="ph-appbar-title">${esc(PHONE_APP_TITLES[o.app])}</span>
          <span class="ph-appbar-cash">${esc(formatMoney(o.state.cash))}</span>
        </div>
        <div class="ph-app-body lm-body">${o.bodyHtml}</div>`;
  return `
    <div class="ph-device${o.anim === 'open' ? ' opening' : ''}" role="dialog" aria-modal="true" aria-label="Celular de ${esc(o.state.founderName || 'founder')}">
      <span class="ph-btn-side ph-btn-power" aria-hidden="true"></span>
      <span class="ph-btn-side ph-btn-vol" aria-hidden="true"></span>
      <div class="ph-screen" data-era="${era}" data-app="${o.app}"${phoneTheme(o.state) ? ` data-theme="${phoneTheme(o.state)}"` : ''}>
        ${statusBar(o.state)}
        <div class="ph-content${animCls}">${content}</div>
        <div class="ph-homebar" aria-hidden="true"></div>
      </div>
    </div>`;
}

/** Corpo do app Dossiê (perfil do founder). */
export function renderDossier(state: GameState, starterName: string, starterElement: string): string {
  const eco = computeEconomy(state);
  const row = (ic: IconName, label: string, value: string) =>
    `<div class="ph-dos-row"><span>${icon(ic)}${esc(label)}</span><b>${esc(value)}</b></div>`;
  return `
    <div class="ph-dossier">
      <div class="ph-dos-head">
        <div class="ph-dos-avatar">${icon('user')}</div>
        <div>
          <div class="ph-dos-name">${esc(state.founderName || 'Founder')}</div>
          <div class="ph-dos-sub">${esc(stripEmoji(starterName))} · ${esc(stripEmoji(starterElement))}</div>
          ${currentTitle(state) ? `<div class="ph-dos-title">${icon('medal')} ${esc(currentTitle(state) as string)}</div>` : ''}
        </div>
      </div>
      ${row('level', 'Nível', String(state.level))}
      ${row('mmr', 'MMR', String(Math.round(state.mmrScore)))}
      ${row('equity', 'Equity', `${state.equity.toFixed(1)}%`)}
      ${row('guanxi', 'Network', `${Math.round(state.guanxi)}/100 · ${networkLabel(networkOf(state))}`)}
      <div class="ph-dos-net">${networkEffects(state).map((e) => `<span>${esc(e)}</span>`).join('')}</div>
      ${row('clout', 'Clout', String(Math.floor(state.clout)))}
      ${row('crown', 'Prestige', `x${eco.prestigeMult}`)}
      ${row('handshake', 'Deals fechados', String(state.completedDeals.length))}
      ${row('coins', 'Rodadas VC', `${state.completedAuctions.length}/3`)}
      ${row('trophy', 'Conquistas', `${state.feats?.unlocked.length ?? 0}/${ACHIEVEMENTS.length}`)}
    </div>`;
}

// ---------------------------------------------------------------------------
// Notificação que cai do topo da tela do celular (fora do ciclo de render do modal,
// para não ser apagada pelo refresh de 350 ms).
// ---------------------------------------------------------------------------
let notifEl: HTMLDivElement | null = null;
let notifTimer = 0;

export function showPhoneNotification(
  device: HTMLElement | null,
  title: string,
  msg: string,
  ic: IconName = 'bell'
): void {
  if (!device) return;
  const screen = device.querySelector<HTMLElement>('.ph-screen');
  if (!screen) return;
  const r = screen.getBoundingClientRect();
  if (!notifEl) {
    notifEl = document.createElement('div');
    notifEl.className = 'ph-notif';
    notifEl.setAttribute('role', 'status');
    notifEl.setAttribute('aria-live', 'polite');
    notifEl.addEventListener('click', () => hidePhoneNotification());
    document.body.appendChild(notifEl);
  }
  notifEl.style.left = `${r.left + 8}px`;
  notifEl.style.top = `${r.top + 44}px`;
  notifEl.style.width = `${r.width - 16}px`;
  notifEl.innerHTML = `
    <span class="ph-notif-ic">${icon(ic)}</span>
    <span class="ph-notif-txt"><b>${esc(stripEmoji(title))}</b><span>${esc(stripEmoji(msg))}</span></span>`;
  notifEl.classList.remove('show');
  void notifEl.offsetWidth; // reinicia a animação de queda
  notifEl.classList.add('show');
  window.clearTimeout(notifTimer);
  notifTimer = window.setTimeout(() => hidePhoneNotification(), 3200);
}

export function hidePhoneNotification(): void {
  window.clearTimeout(notifTimer);
  if (notifEl) {
    notifEl.remove();
    notifEl = null;
  }
}
