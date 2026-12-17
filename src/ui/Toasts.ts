/**
 * Notificações (toasts) do topo da tela.
 *
 * - Máximo de MAX_VISIBLE na pilha: o mais antigo sai quando chega um novo (antes era ilimitado
 *   e eventos em rajada cobriam o mundo 3D).
 * - Toast repetido (mesmo título) dentro da janela de DEDUPE_MS não empilha: ganha um contador
 *   "×N" e o tempo reinicia.
 * - Tom (cor da borda) inferido do emoji/título — as classes .success/.warn/.error/.winter/
 *   .singularity já existiam no CSS mas nunca eram aplicadas.
 * - Texto via textContent: títulos incluem o nome da startup digitado pelo jogador.
 * - Clique fecha; passar o mouse pausa o timer (a barra de progresso também pausa).
 * - A pilha é uma região aria-live para leitores de tela.
 */

import { iconEl, IconName, leadingIcon, stripEmoji } from './icons';

export type ToastTone = 'info' | 'success' | 'warn' | 'error' | 'winter' | 'singularity';

const TONE_ICON: Record<ToastTone, IconName> = {
  info: 'info',
  success: 'check',
  warn: 'alert',
  error: 'alert',
  winter: 'snow',
  singularity: 'singularity',
};

const MAX_VISIBLE = 4;
const DEFAULT_MS = 5200;
const DEDUPE_MS = 2500;

// Ordem importa: a primeira regra que casar vence. Calibrado com os títulos reais de
// main.ts, state.ts e dos modais (ex.: "🛡️ Perímetro Rompido!" é erro, não sucesso).
const TONE_RULES: Array<{ tone: ToastTone; test: RegExp }> = [
  { tone: 'error', test: /^(❌|🚨|🚔|💥|⛓️|🚫)|falhou|rompido|preso|sem defesa|insuficiente/i },
  { tone: 'warn', test: /^(⚠️?|🥵|⚖️|⏳)|alerta|aluguel|burnout|bloquead|sem energia/i },
  { tone: 'singularity', test: /^🌌|singularidade/i },
  { tone: 'winter', test: /^❄️|inverno/i },
  { tone: 'success', test: /^(✅|🤝|💰|🔓|👑|🎉|🏆|🛡️|💀|🕶️|🚁)|desbloquead|liberad|fechado|neutraliz/i },
];

export function inferToastTone(title: string): ToastTone {
  for (const r of TONE_RULES) if (r.test.test(title)) return r.tone;
  return 'info';
}

interface ActiveToast {
  el: HTMLElement;
  title: string;
  count: number;
  countEl: HTMLElement;
  bar: HTMLElement;
  createdAt: number;
  remaining: number;
  startedAt: number;
  timer: number | null;
  closing: boolean;
}

export class ToastManager {
  private active: ActiveToast[] = [];

  constructor(private root: HTMLElement) {
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
  }

  push(title: string, message: string, tone: ToastTone = inferToastTone(title), durationMs = DEFAULT_MS): void {
    const now = performance.now();
    const dup = this.active.find((t) => !t.closing && t.title === title && now - t.createdAt < DEDUPE_MS);
    if (dup) {
      dup.count++;
      dup.countEl.textContent = `×${dup.count}`;
      dup.countEl.hidden = false;
      dup.createdAt = now;
      this.restartTimer(dup, durationMs);
      return;
    }

    const el = document.createElement('div');
    el.className = tone === 'info' ? 'toast' : `toast ${tone}`;

    // Ícone SVG no lugar do emoji: o emoji do título (legado) escolhe o ícone; sem emoji, o tom.
    const ic = document.createElement('span');
    ic.className = 'toast-ic';
    ic.appendChild(iconEl(leadingIcon(title) ?? TONE_ICON[tone]));

    const head = document.createElement('div');
    head.className = 'toast-head';
    const strong = document.createElement('strong');
    strong.textContent = stripEmoji(title);
    const countEl = document.createElement('span');
    countEl.className = 'toast-count';
    countEl.hidden = true;
    head.append(strong, countEl);

    const body = document.createElement('div');
    body.className = 'toast-msg';
    body.textContent = stripEmoji(message);

    const bar = document.createElement('div');
    bar.className = 'toast-progress';

    const main = document.createElement('div');
    main.className = 'toast-main';
    main.append(head, body);
    el.append(ic, main, bar);
    el.title = 'Clique para fechar';
    this.root.appendChild(el);

    const toast: ActiveToast = {
      el,
      title,
      count: 1,
      countEl,
      bar,
      createdAt: now,
      remaining: durationMs,
      startedAt: now,
      timer: null,
      closing: false,
    };
    this.active.push(toast);

    el.addEventListener('click', () => this.dismiss(toast));
    el.addEventListener('mouseenter', () => this.pause(toast));
    el.addEventListener('mouseleave', () => this.resume(toast));

    this.restartTimer(toast, durationMs);

    // Limite da pilha: remove os mais antigos.
    const open = this.active.filter((t) => !t.closing);
    for (let i = 0; i < open.length - MAX_VISIBLE; i++) this.dismiss(open[i]);
  }

  private restartTimer(t: ActiveToast, ms: number): void {
    if (t.timer !== null) window.clearTimeout(t.timer);
    t.remaining = ms;
    t.startedAt = performance.now();
    // Reinicia a animação da barra (remover/reler/adicionar força o reflow).
    t.bar.style.animation = 'none';
    void t.bar.offsetWidth;
    t.bar.style.animation = `toastProgress ${ms}ms linear forwards`;
    t.timer = window.setTimeout(() => this.dismiss(t), ms);
  }

  private pause(t: ActiveToast): void {
    if (t.closing || t.timer === null) return;
    window.clearTimeout(t.timer);
    t.timer = null;
    t.remaining = Math.max(400, t.remaining - (performance.now() - t.startedAt));
    t.bar.style.animationPlayState = 'paused';
  }

  private resume(t: ActiveToast): void {
    if (t.closing || t.timer !== null) return;
    t.startedAt = performance.now();
    t.bar.style.animationPlayState = 'running';
    t.timer = window.setTimeout(() => this.dismiss(t), t.remaining);
  }

  private dismiss(t: ActiveToast): void {
    if (t.closing) return;
    t.closing = true;
    if (t.timer !== null) window.clearTimeout(t.timer);
    t.el.classList.add('leaving');
    window.setTimeout(() => {
      t.el.remove();
      this.active = this.active.filter((a) => a !== t);
    }, 260);
  }
}
