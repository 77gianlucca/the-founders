/**
 * App "Mensagens" do celular: dilema pendente (com as duas escolhas e o custo de cada uma),
 * cartão do Nêmesis e histórico das decisões. Botões: data-dilemma-choice="0|1".
 */
import type { GameState } from '../game/types';
import { formatMoney } from '../game/state';
import { describeEffect, dilemmaById, pendingDilemma } from '../game/systems/Dilemmas';
import { nemesisRival } from '../game/systems/Nemesis';
import { icon } from './icons';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function nemesisCard(state: GameState): string {
  const r = nemesisRival(state);
  const n = state.nemesis;
  if (!r || !n) {
    return `<div class="ib-card ib-muted">${icon('swords')} Nenhum rival te notou ainda. Continue crescendo.</div>`;
  }
  const mood = n.hostility >= 85 ? 'Em guerra' : n.hostility >= 60 ? 'Hostil' : n.hostility >= 30 ? 'Competitivo' : 'Indiferente';
  const ahead = state.valuation >= n.valuation;
  return `
    <div class="ib-card ib-nemesis">
      <div class="ib-row"><span class="ib-from">${icon('swords')} Nêmesis · ${esc(r.handle)}</span><span class="ib-mood ib-mood-${n.hostility >= 60 ? 'hot' : 'cool'}">${mood}</span></div>
      <div class="ib-sub">${esc(r.startup)}</div>
      <div class="ib-race">
        <div><span>Você</span><b class="${ahead ? 'win' : ''}">${esc(formatMoney(state.valuation))}</b></div>
        <div><span>${esc(r.handle)}</span><b class="${ahead ? '' : 'win'}">${esc(formatMoney(n.valuation))}</b></div>
      </div>
      <div class="qa-track"><div class="qa-fill ib-host" style="width:${Math.round(n.hostility)}%"></div></div>
      <div class="ib-hint">Rivalidade ${Math.round(n.hostility)}/100. Traições no Club Zero e ultrapassagens esquentam; acima de 60 ele ataca.</div>
    </div>`;
}

export function renderInboxApp(state: GameState, gross: number): string {
  const d = pendingDilemma(state);
  const pending = d
    ? `
      <div class="ib-card ib-pending">
        <div class="ib-from">${icon(d.icon)} ${esc(d.from)}</div>
        <p class="ib-text">${esc(d.text)}</p>
        <div class="ib-choices">
          ${d.options
            .map(
              (o, i) => `
            <button type="button" class="ib-choice" data-dilemma-choice="${i}">
              <span class="ib-choice-label">${esc(o.label)}</span>
              <span class="ib-choice-fx">${esc(describeEffect(o.effect, gross, formatMoney))}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>`
    : `<div class="ib-card ib-muted">${icon('check')} Caixa de entrada limpa. Novas mensagens chegam de tempos em tempos.</div>`;

  const hist = (state.dilemmas?.history ?? [])
    .slice(-6)
    .reverse()
    .map((h) => {
      const def = dilemmaById(h.id);
      if (!def) return '';
      const opt = def.options[h.choice];
      return `<li><b>${esc(def.from)}</b>: ${esc(opt.label)}. <span>${esc(opt.outcome)}</span></li>`;
    })
    .join('');

  return `
    <div class="ib">
      ${pending}
      ${nemesisCard(state)}
      ${hist ? `<section class="fa-sec"><h4>Decisões recentes</h4><ul class="ib-hist">${hist}</ul></section>` : ''}
    </div>`;
}
