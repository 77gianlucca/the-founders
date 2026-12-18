/**
 * App "Carreira" do celular: era atual, barra de Convergência AGI, eras e o que cada uma libera,
 * prévia do Exit (Legacy Points e Convergência) e o botão de Exit em duas etapas.
 * Botões: data-action="career-exit" (arma) e "career-exit-confirm" (executa), "open-rank" (perks).
 */
import type { GameState } from '../game/types';
import { formatMoney } from '../game/state';
import { VERTICALS, ZONES } from '../game/data';
import {
  ERAS,
  EXIT_MIN_LEVEL,
  canExit,
  careerMult,
  convergenceForExit,
  currentEra,
  eraIndex,
  nextEra,
} from '../game/systems/Convergence';
import { legacyPointsForExit } from '../game/systems/Legacy';
import { SCENARIOS, currentScenario } from '../game/systems/Scenario';
import { icon } from './icons';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const vName = (id: string) => VERTICALS.find((v) => v.id === id)?.name ?? id;
const zName = (id: string) => ZONES.find((z) => z.id === id)?.name ?? id;

export function renderCareerApp(state: GameState, armed: boolean): string {
  const c = state.convergence;
  const era = currentEra(state);
  const next = nextEra(state);
  const idx = eraIndex(state);
  const pct = next ? Math.min(100, Math.round(((c.points - era.minPoints) / (next.minPoints - era.minPoints)) * 100)) : 100;
  const chk = canExit(state);
  const lp = legacyPointsForExit(state);
  const conv = convergenceForExit(state);
  const nextMult = (1 + 0.1 * (c.exits + 1)) / (1 + 0.1 * c.exits);

  const eras = ERAS.map((e) => {
    const state_ = e.index < idx ? 'done' : e.index === idx ? 'now' : 'lock';
    const unlocks = [...e.verticals.map(vName), ...e.zones.filter((z) => z !== 'city').map(zName)];
    return `
      <li class="qa-row qa-${state_ === 'now' ? 'now' : state_ === 'done' ? 'done' : 'lock'}">
        <span class="qa-mark">${icon(state_ === 'done' ? 'check' : state_ === 'now' ? 'agi' : 'lock')}</span>
        <div class="qa-body">
          <div class="qa-title">${esc(e.name)} <span class="qa-prog">${e.minPoints.toLocaleString('pt-BR')}</span></div>
          <div class="qa-desc">${esc(e.tagline)}</div>
          ${unlocks.length ? `<div class="qa-reward">Libera: ${esc(unlocks.join(', '))}</div>` : ''}
        </div>
      </li>`;
  }).join('');

  const exitBtn = !chk.ok
    ? `<button type="button" class="ib-choice" disabled><span class="ib-choice-label">${icon('lock')} Exit indisponível</span><span class="ib-choice-fx">${esc(chk.reason ?? '')}</span></button>`
    : armed
      ? `<button type="button" class="ib-choice ca-danger" data-action="career-exit-confirm"><span class="ib-choice-label">${icon('alert')} Confirmar Exit</span><span class="ib-choice-fx">A startup atual recomeça do zero. Isso não pode ser desfeito.</span></button>`
      : `<button type="button" class="ib-choice" data-action="career-exit"><span class="ib-choice-label">${icon('rocket')} Fazer Exit da ${esc(state.startupName)}</span><span class="ib-choice-fx">Vender ou abrir capital agora</span></button>`;

  const choices = state.scenario?.choices ?? [];
  const sc = currentScenario(state);
  const scenarioCard = choices.length
    ? `
      <div class="ib-card ib-pending">
        <div class="ib-from">${icon('chart')} Escolha o cenário de mercado desta startup</div>
        <div class="ib-choices">
          ${choices
            .map((id) => SCENARIOS.find((x) => x.id === id))
            .filter((x): x is NonNullable<typeof x> => !!x)
            .map((x) => `<button type="button" class="ib-choice" data-scenario="${x.id}"><span class="ib-choice-label">${esc(x.name)}</span><span class="ib-choice-fx">${esc(x.desc)}</span></button>`)
            .join('')}
        </div>
        <div class="ib-hint">Cenário mais difícil paga mais Convergência no próximo Exit. Sem escolher, o mercado fica neutro.</div>
      </div>`
    : sc
      ? `<div class="ib-card"><div class="ib-row"><span class="ib-from">${icon('chart')} Cenário: ${esc(sc.name)}</span></div><div class="ib-hint">${esc(sc.desc)}</div></div>`
      : '';

  return `
    <div class="ib">
      ${scenarioCard}
      <div class="ib-card ib-pending">
        <div class="ib-row"><span class="ib-from">${icon('agi')} ${esc(era.name)}</span><span class="ib-mood ib-mood-cool">Exits: ${c.exits}</span></div>
        <div class="ib-sub">${esc(era.tagline)}</div>
        <div class="ib-race">
          <div><span>Convergência AGI</span><b>${c.points.toLocaleString('pt-BR')}</b></div>
          <div><span>${next ? `Próxima: ${esc(next.name)}` : 'Era final'}</span><b>${next ? next.minPoints.toLocaleString('pt-BR') : '—'}</b></div>
        </div>
        <div class="qa-track"><div class="qa-fill" style="width:${pct}%"></div></div>
        <div class="ib-hint">A Convergência nunca zera. Bônus de carreira atual: ×${careerMult(state).toFixed(2)} em receita e valuation.</div>
      </div>

      <div class="ib-card">
        <div class="ib-from">${icon('rocket')} Exit da startup</div>
        <div class="ib-race">
          <div><span>Legacy Points</span><b class="win">+${lp.toLocaleString('pt-BR')}</b></div>
          <div><span>Convergência</span><b class="win">+${conv.toLocaleString('pt-BR')}</b></div>
        </div>
        <div class="ib-hint">Valuation atual ${esc(formatMoney(state.valuation))}. Quanto mais a startup valer, mais o Exit rende. Próximo bônus por Exit: ×${nextMult.toFixed(2)}. O Exit libera no nível ${EXIT_MIN_LEVEL}.</div>
        ${exitBtn}
        <button type="button" class="ib-choice" data-action="open-rank"><span class="ib-choice-label">${icon('crown')} Perks permanentes</span><span class="ib-choice-fx">${state.legacy.points.toLocaleString('pt-BR')} Legacy Points disponíveis</span></button>
      </div>

      <section class="qa-act"><h4>Eras da IA</h4><ul>${eras}</ul></section>
    </div>`;
}
