import { STARTERS } from '../game/data';
import { StarterDef, StarterId } from '../game/types';
import { icon, iconizeHtml } from './icons';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const GAME_THEORY_STYLES: Record<StarterId, { badge: string; detail: string }> = {
  outbound_fire: {
    badge: 'Teoria dos Jogos: Blitzscaling & Primeiro Movimento',
    detail: 'Pressiona rivais cedo com caixa rápido e captura de mercado agressiva.',
  },
  vertical_water: {
    badge: 'Teoria dos Jogos: Equilíbrio Cooperativo & Moat',
    detail: 'Constrói retenção defensável, contratos recorrentes e confiança institucional.',
  },
  infra_electric: {
    badge: 'Teoria dos Jogos: Dominância de Plataforma',
    detail: 'Aposta em efeitos de rede open-source e escala brutal de compute rumo à AGI.',
  },
};

function ensureStarterIntroStyles(): void {
  if (document.getElementById('founders-starter-intro-styles')) return;
  const style = document.createElement('style');
  style.id = 'founders-starter-intro-styles';
  style.textContent = `
    #starter-intro-modal.si-overlay {
      position: fixed;
      inset: 0;
      z-index: 1500;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px 16px;
      background:
        radial-gradient(circle at 18% 18%, rgba(249, 115, 22, 0.16) 0%, transparent 40%),
        radial-gradient(circle at 82% 22%, rgba(var(--hx-accent-rgb), 0.16) 0%, transparent 42%),
        radial-gradient(circle at 50% 88%, rgba(168, 85, 247, 0.18) 0%, transparent 45%),
        linear-gradient(165deg, #040711 0%, #091022 55%, #060916 100%);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: var(--hx-text);
      overflow-y: auto;
      animation: siFadeIn 0.28s ease-out;
    }
    @keyframes siFadeIn {
      from { opacity: 0; transform: scale(1.015); }
      to { opacity: 1; transform: scale(1); }
    }
    #starter-intro-modal .si-shell {
      width: 100%;
      max-width: 1080px;
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      background: linear-gradient(160deg, rgba(13, 20, 38, 0.96) 0%, rgba(7, 11, 24, 0.98) 100%);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.24);
      border-radius: 18px;
      box-shadow:
        0 32px 96px rgba(0, 0, 0, 0.78),
        0 0 0 1px rgba(99, 102, 241, 0.18) inset,
        0 0 60px rgba(var(--hx-accent-rgb), 0.1);
      padding: 14px 22px 14px;
      position: relative;
    }
    #starter-intro-modal .si-header {
      text-align: center;
      margin-bottom: 10px;
    }
    #starter-intro-modal .si-kicker {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 11px;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.16);
      border: 1px solid rgba(129, 140, 248, 0.42);
      color: #c7d2fe;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      margin-bottom: 5px;
    }
    #starter-intro-modal .si-title {
      margin: 0;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: -0.025em;
      line-height: 1.15;
      background: linear-gradient(100deg, #ffffff 0%, #7dd3fc 42%, #c084fc 72%, #fbbf24 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    #starter-intro-modal .si-story-box {
      margin: 7px auto 0;
      max-width: 880px;
      padding: 7px 14px;
      border-radius: 10px;
      background: rgba(var(--hx-bg-rgb), 0.78);
      border: 1px solid rgba(251, 191, 36, 0.34);
      box-shadow: 0 0 28px rgba(251, 191, 36, 0.08) inset;
      color: var(--hx-text);
      font-size: 12px;
      line-height: 1.38;
    }
    #starter-intro-modal .si-story-box strong {
      color: #fde68a;
    }
    #starter-intro-modal .si-identity-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      max-width: 680px;
      margin: 10px auto 10px;
    }
    #starter-intro-modal .si-field {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    #starter-intro-modal .si-field label {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--hx-text-dim);
    }
    #starter-intro-modal .si-input {
      width: 100%;
      padding: 7px 11px;
      border-radius: 9px;
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.28);
      background: rgba(var(--hx-bg-rgb), 0.92);
      color: var(--hx-text);
      font-family: 'Inter', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      outline: none;
      user-select: text;
      -webkit-user-select: text;
      transition: border-color 0.16s, box-shadow 0.16s;
    }
    #starter-intro-modal .si-input:focus {
      border-color: var(--hx-accent);
      box-shadow: 0 0 0 3px rgba(var(--hx-accent-rgb), 0.2);
    }
    #starter-intro-modal .si-section-label {
      text-align: center;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--hx-text-dim);
      margin-bottom: 8px;
    }
    #starter-intro-modal .si-starters-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 12px;
    }
    #starter-intro-modal .si-starter-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 7px;
      padding: 11px 12px 10px;
      border-radius: 14px;
      background: rgba(18, 27, 46, 0.74);
      border: 2px solid rgba(var(--hx-neutral-rgb), 0.22);
      cursor: pointer;
      text-align: left;
      color: var(--hx-text);
      transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
    }
    #starter-intro-modal .si-starter-card:hover {
      transform: translateY(-3px);
      border-color: var(--starter-color, #38bdf8);
      background: rgba(25, 38, 66, 0.88);
    }
    #starter-intro-modal .si-starter-card.selected {
      transform: translateY(-3px);
      border-color: var(--starter-color, #38bdf8);
      background: linear-gradient(165deg, rgba(var(--hx-raised-rgb), 0.94) 0%, rgba(var(--hx-bg-rgb), 0.98) 100%);
      box-shadow:
        0 12px 30px rgba(0, 0, 0, 0.5),
        0 0 24px color-mix(in srgb, var(--starter-color, #38bdf8) 38%, transparent),
        0 0 0 1px color-mix(in srgb, var(--starter-color, #38bdf8) 65%, transparent) inset;
    }
    #starter-intro-modal .si-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    #starter-intro-modal .si-element-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--hx-text);
      background: color-mix(in srgb, var(--starter-color, #38bdf8) 26%, rgba(var(--hx-bg-rgb), 0.9));
      border: 1px solid color-mix(in srgb, var(--starter-color, #38bdf8) 70%, transparent);
    }
    #starter-intro-modal .si-selected-badge {
      font-size: 11px;
      font-weight: 900;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--starter-color, #38bdf8);
      color: #040711;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      opacity: 0;
      transform: scale(0.9);
      transition: opacity 0.15s, transform 0.15s;
    }
    #starter-intro-modal .si-starter-card.selected .si-selected-badge {
      opacity: 1;
      transform: scale(1);
    }
    #starter-intro-modal .si-card-head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 6px;
    }
    #starter-intro-modal .si-card-icon {
      font-size: 22px;
      line-height: 1;
      margin: 0;
      flex-shrink: 0;
      filter: drop-shadow(0 0 10px color-mix(in srgb, var(--starter-color, #38bdf8) 55%, transparent));
    }
    #starter-intro-modal .si-card-name {
      margin: 0;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 15px;
      font-weight: 800;
      line-height: 1.18;
      color: var(--hx-text);
    }
    #starter-intro-modal .si-card-tagline {
      margin: 3px 0 0;
      font-size: 11.5px;
      font-weight: 700;
      line-height: 1.28;
      color: var(--starter-color, #7dd3fc);
    }
    #starter-intro-modal .si-card-desc {
      margin: 5px 0 0;
      font-size: 11.5px;
      line-height: 1.32;
      color: var(--hx-text-soft);
    }
    #starter-intro-modal .si-gt-box {
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(var(--hx-bg-rgb), 0.76);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.2);
      font-size: 11px;
      line-height: 1.28;
      color: var(--hx-text-soft);
    }
    #starter-intro-modal .si-gt-title {
      font-weight: 800;
      color: var(--hx-text);
      margin-bottom: 1px;
    }
    #starter-intro-modal .si-lists {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 11px;
      line-height: 1.28;
    }
    #starter-intro-modal .si-pro {
      color: #6ee7b7;
      display: flex;
      gap: 5px;
      align-items: flex-start;
    }
    #starter-intro-modal .si-con {
      color: #fda4af;
      display: flex;
      gap: 5px;
      align-items: flex-start;
    }
    #starter-intro-modal .si-stats-strip {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
      padding-top: 7px;
      border-top: 1px solid rgba(var(--hx-neutral-rgb), 0.16);
    }
    #starter-intro-modal .si-stat-chip {
      text-align: center;
      padding: 4px 4px;
      border-radius: 7px;
      background: rgba(var(--hx-bg-rgb), 0.72);
      border: 1px solid rgba(var(--hx-neutral-rgb), 0.14);
    }
    #starter-intro-modal .si-stat-label {
      display: block;
      font-size: 11px;
      color: var(--hx-text-dim);
      text-transform: uppercase;
      font-weight: 700;
      line-height: 1.15;
    }
    #starter-intro-modal .si-stat-val {
      display: block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      font-weight: 800;
      color: var(--hx-text);
      margin-top: 1px;
      line-height: 1.2;
    }
    #starter-intro-modal .si-cta-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    #starter-intro-modal .si-cta-btn {
      position: relative;
      padding: 11px 28px;
      border-radius: 12px;
      border: 1px solid rgba(251, 191, 36, 0.6);
      background: linear-gradient(135deg, #f97316 0%, #eab308 50%, #10b981 100%);
      color: #050814;
      font-family: 'Space Grotesk', 'Inter', sans-serif;
      font-size: 14.5px;
      font-weight: 900;
      letter-spacing: 0.02em;
      cursor: pointer;
      box-shadow:
        0 10px 30px rgba(249, 115, 22, 0.38),
        0 0 24px rgba(234, 179, 8, 0.28);
      transition: transform 0.16s ease, filter 0.16s ease, box-shadow 0.16s ease;
    }
    #starter-intro-modal .si-cta-btn:hover {
      transform: translateY(-2px) scale(1.015);
      filter: brightness(1.08);
      box-shadow:
        0 14px 40px rgba(249, 115, 22, 0.52),
        0 0 34px rgba(16, 185, 129, 0.35);
    }
    #starter-intro-modal .si-cta-btn:active {
      transform: translateY(0) scale(0.99);
    }
    #starter-intro-modal .si-footnote {
      font-size: 11px;
      line-height: 1.3;
      color: var(--hx-text-dim);
      text-align: center;
    }
    @media (max-width: 820px) {
      #starter-intro-modal .si-starters-grid {
        grid-template-columns: 1fr;
      }
      #starter-intro-modal .si-identity-row {
        grid-template-columns: 1fr;
      }
      #starter-intro-modal .si-shell {
        padding: 20px 18px;
      }
    }
  `;
  document.head.appendChild(style);
}

export class StarterIntroModal {
  private overlay: HTMLDivElement | null = null;
  private onStartCb: ((founderName: string, startupName: string, starterId: StarterId) => void) | null = null;
  private selectedStarter: StarterId = 'outbound_fire';
  private founderName = 'Founder';
  private startupName = 'NexusAI';

  private readonly stopKeyBubble = (e: KeyboardEvent): void => {
    if (!this.isOpen()) return;
    e.stopPropagation();
    if (e.key === 'Enter' && (e.target instanceof HTMLInputElement)) {
      this.submitStart();
    }
  };

  public open(
    onStart: (founderName: string, startupName: string, starterId: StarterId) => void
  ): void {
    ensureStarterIntroStyles();
    this.teardownDom();

    this.onStartCb = onStart;
    this.selectedStarter = STARTERS[0]?.id ?? 'outbound_fire';
    this.founderName = 'Founder';
    this.startupName = 'NexusAI';

    const overlay = document.createElement('div');
    overlay.id = 'starter-intro-modal';
    overlay.className = 'si-overlay';
    overlay.addEventListener('keydown', this.stopKeyBubble);
    overlay.addEventListener('keyup', this.stopKeyBubble);

    this.overlay = overlay;
    document.body.appendChild(overlay);
    this.render();
  }

  public close(): void {
    this.teardownDom();
    this.onStartCb = null;
  }

  public isOpen(): boolean {
    return this.overlay !== null;
  }

  private teardownDom(): void {
    if (this.overlay) {
      this.overlay.removeEventListener('keydown', this.stopKeyBubble);
      this.overlay.removeEventListener('keyup', this.stopKeyBubble);
      this.overlay.remove();
      this.overlay = null;
    }
  }

  private submitStart(): void {
    if (!this.onStartCb) return;
    const founderInput = this.overlay?.querySelector<HTMLInputElement>('#si-founder-input');
    const startupInput = this.overlay?.querySelector<HTMLInputElement>('#si-startup-input');
    const finalFounder = (founderInput?.value ?? this.founderName).trim() || 'Founder';
    const finalStartup = (startupInput?.value ?? this.startupName).trim() || 'NexusAI';
    const cb = this.onStartCb;
    const chosen = this.selectedStarter;
    this.close();
    cb(finalFounder, finalStartup, chosen);
  }

  private renderStarterCard(starter: StarterDef): string {
    const isSelected = this.selectedStarter === starter.id;
    const gt = GAME_THEORY_STYLES[starter.id];

    const prosHtml = starter.pros
      .map((p) => `<div class="si-pro"><span>${icon('check')}</span><span>${escapeHtml(p)}</span></div>`)
      .join('');
    const consHtml = starter.cons
      .map((c) => `<div class="si-con"><span>${icon('close')}</span><span>${escapeHtml(c)}</span></div>`)
      .join('');

    return `
      <button
        type="button"
        class="si-starter-card${isSelected ? ' selected' : ''}"
        style="--starter-color: ${escapeHtml(starter.badgeColor)}"
        data-starter-id="${escapeHtml(starter.id)}"
        aria-pressed="${isSelected ? 'true' : 'false'}"
      >
        <div>
          <div class="si-card-top">
            <span class="si-element-pill">${icon(starter.icon)} ${escapeHtml(starter.element)}</span>
            <span class="si-selected-badge">Escolhido</span>
          </div>
          <div class="si-card-head">
            <div class="si-card-icon">${icon(starter.icon)}</div>
            <h3 class="si-card-name">${escapeHtml(starter.name)}</h3>
          </div>
          <div class="si-card-tagline">${escapeHtml(starter.tagline)}</div>
          <p class="si-card-desc">${escapeHtml(starter.description)}</p>
        </div>

        <div class="si-gt-box">
          <div class="si-gt-title">${icon('chess')} ${escapeHtml(gt.badge)}</div>
          <div>${escapeHtml(gt.detail)}</div>
        </div>

        <div class="si-lists">
          ${prosHtml}
          ${consHtml}
        </div>

        <div class="si-stats-strip">
          <div class="si-stat-chip">
            <span class="si-stat-label">Caixa</span>
            <span class="si-stat-val">${starter.cashMult.toFixed(2)}x</span>
          </div>
          <div class="si-stat-chip">
            <span class="si-stat-label">Retenção</span>
            <span class="si-stat-val">${starter.retentionMult.toFixed(2)}x</span>
          </div>
          <div class="si-stat-chip">
            <span class="si-stat-label">Compute</span>
            <span class="si-stat-val">${starter.computeMult.toFixed(2)}x</span>
          </div>
        </div>
      </button>
    `;
  }

  private render(): void {
    if (!this.overlay) return;

    const cardsHtml = STARTERS.map((s) => this.renderStarterCard(s)).join('');

    this.overlay.innerHTML = iconizeHtml(`
      <div class="si-shell" role="dialog" aria-modal="true" aria-label="THE FOUNDERS — Escolha sua Startup Inicial">
        <div class="si-header">
          <div class="si-kicker">${icon('energy')} AI STARTUP TYCOON + MMORPG 3D • FOUNDERS CITY</div>
          <h1 class="si-title">THE FOUNDERS — DA KITNET À SINGULARIDADE</h1>
          <div class="si-story-box">
            <strong>$150 na conta</strong>, aluguel da kitnet vencendo, um notebook esquentando e o <strong>Claude Code</strong> aberto.
            Escolha seu arquétipo inicial de Startup de IA (estilo Pokémon) e domine Founders City, os Alpes, o Vale do Silício, Shenzhen e a própria Singularidade!
          </div>
        </div>

        <div class="si-identity-row">
          <div class="si-field">
            <label for="si-founder-input">${icon('user')} Nome do Founder</label>
            <input
              id="si-founder-input"
              class="si-input"
              type="text"
              maxlength="22"
              placeholder="Founder"
              value="${escapeHtml(this.founderName)}"
            />
          </div>
          <div class="si-field">
            <label for="si-startup-input">${icon('rocket')} Nome da Startup de IA</label>
            <input
              id="si-startup-input"
              class="si-input"
              type="text"
              maxlength="24"
              placeholder="NexusAI"
              value="${escapeHtml(this.startupName)}"
            />
          </div>
        </div>

        <div class="si-section-label">Escolha sua Startup Inicial (1 de 3 Arquétipos)</div>
        <div class="si-starters-grid">
          ${cardsHtml}
        </div>

        <div class="si-cta-wrap">
          <button type="button" class="si-cta-btn" data-action="start-journey">
            ${icon('rocket')} COMEÇAR NA KITNET ($150)
          </button>
          <div class="si-footnote">
            Dica: Use <strong>WASD</strong> para andar pela cidade, <strong>[E]</strong> para entrar nos prédios, <strong>[F]</strong> para dirigir seu carro e <strong>[TAB]</strong> para abrir seu Smartphone.
          </div>
        </div>
      </div>
    `);

    const founderInput = this.overlay.querySelector<HTMLInputElement>('#si-founder-input');
    const startupInput = this.overlay.querySelector<HTMLInputElement>('#si-startup-input');

    founderInput?.addEventListener('input', () => {
      this.founderName = founderInput.value;
    });
    startupInput?.addEventListener('input', () => {
      this.startupName = startupInput.value;
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-starter-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.starterId as StarterId | undefined;
        if (!id || id === this.selectedStarter) return;
        this.selectedStarter = id;
        // Update selection classes without losing input focus/state
        this.overlay?.querySelectorAll<HTMLButtonElement>('[data-starter-id]').forEach((card) => {
          const active = card.dataset.starterId === this.selectedStarter;
          card.classList.toggle('selected', active);
          card.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });

    const startBtn = this.overlay.querySelector<HTMLButtonElement>('[data-action="start-journey"]');
    startBtn?.addEventListener('click', () => this.submitStart());
  }
}
