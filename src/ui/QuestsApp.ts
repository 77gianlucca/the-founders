/**
 * App "Missões" do celular: linha principal por ato (feitas, atual, próximas) e secundárias ativas.
 * Só HTML (a moldura e a navegação ficam no PhoneShell/LocationModals).
 */
import type { GameState } from '../game/types';
import { formatMoney } from '../game/state';
import { ACTS, MAIN_QUESTS, activeSide, describeReward, type QuestDef } from '../game/systems/Quests';
import { icon } from './icons';
import { viewChallenges, type ChallengeView } from '../game/systems/Challenges';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function row(q: QuestDef, state: GameState, status: 'done' | 'now' | 'next', gross: number): string {
  const p = q.progress(state);
  const pct = status === 'done' ? 100 : p.target > 0 ? Math.round((p.cur / p.target) * 100) : 0;
  const mark = status === 'done' ? icon('check') : status === 'now' ? icon(q.icon) : icon('lock');
  const showHint = status === 'now';
  return `
    <li class="qa-row qa-${status}">
      <span class="qa-mark">${mark}</span>
      <div class="qa-body">
        <div class="qa-title">${esc(q.title)}${status === 'now' && p.target > 1 ? ` <span class="qa-prog">${p.cur}/${p.target}</span>` : ''}</div>
        ${showHint ? `<div class="qa-hint">${esc(q.hint)}</div>` : ''}
        ${status !== 'done' ? `<div class="qa-reward">${esc(describeReward(q.reward, gross, formatMoney))}</div>` : ''}
        ${status === 'now' ? `<div class="qa-track"><div class="qa-fill" style="width:${pct}%"></div></div>` : ''}
      </div>
    </li>`;
}

export function renderQuestsApp(state: GameState, gross: number): string {
  const cur = state.quests?.main ?? 0;
  const total = MAIN_QUESTS.length;
  const side = activeSide(state);
  const sideHtml = side.length
    ? side.map((q) => row(q, state, 'now', gross)).join('')
    : `<li class="qa-empty">Nenhuma secundária agora. Suba de nível e abra novos hubs.</li>`;

  const acts = ACTS.map((act) => {
    const items = MAIN_QUESTS.map((q, i) => ({ q, i })).filter((x) => x.q.act === act);
    if (!items.length) return '';
    const first = items[0].i;
    // Atos futuros aparecem fechados para não virar uma lista enorme.
    if (first > cur + 1 && cur < total) {
      return `<section class="qa-act qa-locked"><h4>${icon('lock')} ${esc(act)}</h4></section>`;
    }
    const rows = items
      .map(({ q, i }) => row(q, state, i < cur ? 'done' : i === cur ? 'now' : 'next', gross))
      .join('');
    const doneCount = items.filter((x) => x.i < cur).length;
    return `<section class="qa-act"><h4>${esc(act)} <span>${doneCount}/${items.length}</span></h4><ul>${rows}</ul></section>`;
  }).join('');

  return `
    <div class="qa">
      <div class="qa-summary">
        <span>${icon('quest')} Linha principal</span>
        <strong>${Math.min(cur, total)}/${total}</strong>
      </div>
      <div class="qa-track qa-track-big"><div class="qa-fill" style="width:${Math.round((Math.min(cur, total) / total) * 100)}%"></div></div>
      ${challengesHtml(state, gross)}
      <section class="qa-act qa-side"><h4>Secundárias</h4><ul>${sideHtml}</ul></section>
      ${acts}
    </div>`;
}

function fmtN(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  return String(Math.round(n));
}

function chRow(v: ChallengeView, gross: number): string {
  const pct = v.target > 0 ? Math.round((v.cur / v.target) * 100) : 0;
  return `
    <li class="qa-row ${v.done ? 'qa-done' : 'qa-now'}">
      <span class="qa-mark">${icon(v.done ? 'check' : v.def.icon)}</span>
      <div class="qa-body">
        <div class="qa-title">${esc(v.def.title)} <span class="qa-prog">${fmtN(v.cur)}/${fmtN(v.target)}</span></div>
        ${v.done ? '' : `<div class="qa-reward">${esc(describeReward(v.def.reward, gross, formatMoney))}</div>`}
        ${v.done ? '' : `<div class="qa-track"><div class="qa-fill" style="width:${pct}%"></div></div>`}
      </div>
    </li>`;
}

function challengesHtml(state: GameState, gross: number): string {
  const { daily, weekly } = viewChallenges(state);
  if (!daily.length && !weekly.length) return '';
  return `
    <section class="qa-act"><h4>Desafios de hoje <span>${daily.filter((d) => d.done).length}/${daily.length}</span></h4><ul>${daily.map((d) => chRow(d, gross)).join('')}</ul></section>
    <section class="qa-act"><h4>Desafios da semana <span>${weekly.filter((d) => d.done).length}/${weekly.length}</span></h4><ul>${weekly.map((d) => chRow(d, gross)).join('')}</ul></section>
    <div class="qa-note">Sem sequência obrigatória: perder um dia não tira nada. Os desafios trocam à meia-noite e na segunda-feira.</div>`;
}
