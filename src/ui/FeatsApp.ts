/**
 * App "Conquistas" do celular: progresso, título em uso e cosméticos (pintura do carro e tema do
 * celular). Os botões usam data-feat-title / data-feat-cosmetic (handlers em LocationModals).
 */
import type { GameState } from '../game/types';
import { ACHIEVEMENTS, COSMETICS, unlockedCosmetics } from '../game/systems/Achievements';
import { icon } from './icons';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

export function renderFeatsApp(state: GameState): string {
  const f = state.feats;
  const got = new Set(f?.unlocked ?? []);
  const titles = ACHIEVEMENTS.filter((a) => a.title && got.has(a.id));
  const cos = unlockedCosmetics(state);

  const titleBtns = titles.length
    ? [
        `<button type="button" class="fa-chip${!f?.title ? ' on' : ''}" data-feat-title="">Sem título</button>`,
        ...titles.map(
          (a) => `<button type="button" class="fa-chip${f?.title === a.id ? ' on' : ''}" data-feat-title="${a.id}">${esc(a.title as string)}</button>`
        ),
      ].join('')
    : `<span class="fa-empty">Conquistas marcadas com ${icon('medal')} liberam títulos.</span>`;

  const cosBtns = (kind: 'paint' | 'phone') => {
    const mine = cos.filter((c) => c.kind === kind);
    const locked = COSMETICS.filter((c) => c.kind === kind).length - mine.length;
    const equipped = kind === 'paint' ? f?.paint : f?.phone;
    const btns = mine
      .map((c) => {
        const on = equipped === c.id;
        const sw = kind === 'paint' ? `<span class="fa-swatch" style="background:${c.value}"></span>` : `<span class="fa-swatch fa-theme-${c.value}"></span>`;
        return `<button type="button" class="fa-chip${on ? ' on' : ''}" data-feat-cosmetic="${c.id}" data-on="${on ? '0' : '1'}">${sw}${esc(c.name)}</button>`;
      })
      .join('');
    return `${btns}${locked > 0 ? `<span class="fa-empty">${icon('lock')} ${locked} bloqueado${locked > 1 ? 's' : ''}</span>` : ''}`;
  };

  const list = ACHIEVEMENTS.map((a) => {
    const ok = got.has(a.id);
    const hidden = a.secret && !ok;
    const perks = [a.title ? `${icon('medal')} ${esc(a.title)}` : '', a.cosmetic ? `${icon('sparkle')} ${esc(COSMETICS.find((c) => c.id === a.cosmetic)?.name ?? '')}` : '']
      .filter(Boolean)
      .join(' ');
    return `
      <li class="fa-row${ok ? ' ok' : ''}">
        <span class="fa-ic">${icon(ok ? a.icon : hidden ? 'lock' : a.icon)}</span>
        <div class="fa-body">
          <div class="fa-name">${hidden ? 'Conquista secreta' : esc(a.name)}</div>
          <div class="fa-desc">${hidden ? 'Depende do seu estilo de jogo.' : esc(a.desc)}</div>
          ${perks && !hidden ? `<div class="fa-perks">${perks}</div>` : ''}
        </div>
        ${ok ? `<span class="fa-check">${icon('check')}</span>` : ''}
      </li>`;
  }).join('');

  return `
    <div class="fa">
      <div class="qa-summary"><span>${icon('trophy')} Conquistas</span><strong>${got.size}/${ACHIEVEMENTS.length}</strong></div>
      <div class="qa-track qa-track-big"><div class="qa-fill" style="width:${Math.round((got.size / ACHIEVEMENTS.length) * 100)}%"></div></div>
      <section class="fa-sec"><h4>Título</h4><div class="fa-chips">${titleBtns}</div></section>
      <section class="fa-sec"><h4>Pintura do carro</h4><div class="fa-chips">${cosBtns('paint')}</div></section>
      <section class="fa-sec"><h4>Tema do celular</h4><div class="fa-chips">${cosBtns('phone')}</div></section>
      <section class="fa-sec"><h4>Todas</h4><ul class="fa-list">${list}</ul></section>
    </div>`;
}
