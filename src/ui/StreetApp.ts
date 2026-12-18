/**
 * App "Rua" do celular (systems/Street.ts): supervisão da base, missão ativa com as abordagens,
 * mural, mochila, estoque entregue e salas da base.
 * Botões: data-street-accept, data-street-cancel, data-street-approach, data-street-room.
 */
import type { GameState } from '../game/types';
import { formatMoney } from '../game/state';
import {
  CARGO_INFO,
  MAX_ROOM_LEVEL,
  RARITY_INFO,
  ROOMS,
  STREET_UNLOCK_LEVEL,
  activeMission,
  approachOptions,
  backpackCapacity,
  fieldDuration,
  fieldSlots,
  FIELD_MIN_STAFF,
  roomCost,
  spotById,
  streetUnlocked,
  supervisionMaxFor,
} from '../game/systems/Street';
import { networkFieldSuccess } from '../game/systems/Network';
import type { CargoKind } from '../game/systems/Street';
import { icon, type IconName } from './icons';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const ico = (name: string) => icon(name as IconName);

function fmtTime(sec: number): string {
  const m = Math.max(0, Math.ceil(sec / 60));
  return m <= 1 ? 'menos de 1 min' : `${m} min`;
}

function cargoChip(kind: CargoKind, rarity: keyof typeof RARITY_INFO): string {
  const c = CARGO_INFO[kind];
  const r = RARITY_INFO[rarity];
  return `<span class="st-chip" style="--c:${r.color}">${ico(c.icon)} ${esc(c.label)} <b>${esc(r.label)}</b></span>`;
}

export function renderStreetApp(state: GameState, gross: number, atBase: boolean): string {
  if (!streetUnlocked(state)) {
    return `<div class="ib-card ib-muted">${icon('lock')} A rua abre no nível ${STREET_UNLOCK_LEVEL}. Contrate seu primeiro time e volte aqui.</div>`;
  }
  const s = state.street;
  const supPct = Math.round(s.supervision * 100);
  const supMax = Math.round(supervisionMaxFor(s.rooms.servers) * 100);
  const supBonus = Math.round(supervisionMaxFor(s.rooms.servers) * s.supervision * 100);

  const supervision = `
    <div class="ib-card st-sup">
      <div class="ib-row"><span class="ib-from">${icon('hq')} Supervisão da base</span><b class="st-big">+${supBonus}%</b></div>
      <div class="qa-track"><div class="qa-fill" style="width:${supPct}%"></div></div>
      <div class="ib-hint">${atBase ? 'Você está na base: o medidor enche em 15 min.' : 'Fora da base: o medidor esvazia em 10 min.'} Cheio, a receita rende +${supMax}%.</div>
    </div>`;

  const m = activeMission(state);
  let active = '';
  if (m) {
    const spot = spotById(m.spotId);
    const arrived = s.arrivedId === m.id;
    const full = s.backpack.length >= backpackCapacity(state);
    active = arrived
      ? `
      <div class="ib-card ib-pending">
        <div class="ib-from">${icon('target')} ${esc(spot?.label ?? '')} · ${esc(m.title)}</div>
        <div>${cargoChip(m.kind, m.rarity)}</div>
        ${full ? `<div class="ib-hint st-warn">Mochila cheia. Entregue a carga na base antes.</div>` : ''}
        <div class="ib-choices">
          ${approachOptions(state)
            .map(
              (o) => `
            <button type="button" class="ib-choice" data-street-approach="${o.id}" ${full ? 'disabled' : ''}>
              <span class="ib-choice-label">${esc(o.label)} · ${Math.round(o.chance * 100)}%</span>
              <span class="ib-choice-fx">${esc(o.detail)}</span>
            </button>`
            )
            .join('')}
        </div>
      </div>`
      : `
      <div class="ib-card ib-pending">
        <div class="ib-row"><span class="ib-from">${icon('pin')} Missão ativa</span><button type="button" class="st-link" data-street-cancel>Desistir</button></div>
        <div class="ib-text">${esc(m.title)}</div>
        <div>${cargoChip(m.kind, m.rarity)}</div>
        <div class="ib-hint">Vá até <b>${esc(spot?.label ?? '')}</b> (${esc(spot?.district ?? '')}). O ponto pisca no minimapa.</div>
      </div>`;
  }

  const slots = fieldSlots(state);
  const freeField = slots - s.field.length;
  const board = s.board
    .filter((x) => x.id !== s.activeId)
    .map((x) => {
      const spot = spotById(x.spotId);
      return `
        <div class="st-mission-row">
          <button type="button" class="ib-choice st-mission" data-street-accept="${x.id}">
            <span class="ib-choice-label">${esc(x.title)}</span>
            <span class="ib-choice-fx">${esc(spot?.label ?? '')} · ${esc(spot?.district ?? '')} · ir pessoalmente</span>
            ${cargoChip(x.kind, x.rarity)}
          </button>
          ${slots > 0 ? `<button type="button" class="st-field-btn" data-street-field="${x.id}" ${freeField > 0 ? '' : 'disabled'} title="A equipe vai sozinha: leva ${Math.round(fieldDuration(x.spotId) / 60)} min, ${Math.round(networkFieldSuccess(state) * 100)}% de chance (Network), rende 60%">${icon('team')}<span>Equipe · ${Math.round(fieldDuration(x.spotId) / 60)} min</span></button>` : ''}
        </div>`;
    })
    .join('');

  const now = Date.now();
  const field =
    slots === 0
      ? `<div class="ib-card ib-muted">${icon('team')} Equipe de campo abre com ${FIELD_MIN_STAFF} pessoas no time.</div>`
      : `<div class="ib-card">
          <div class="ib-row"><span class="ib-from">${icon('team')} Equipe de campo ${s.field.length}/${slots}</span></div>
          ${
            s.field.length
              ? s.field.map((f) => `<div class="ib-row"><span class="ib-choice-fx">${esc(f.title)}</span><b class="st-lvl">${Math.max(0, Math.ceil((f.endsAt - now) / 60000))} min</b></div>`).join('')
              : '<span class="ib-hint">Livre. Mande a equipe numa missão do mural: ela continua com o jogo fechado.</span>'
          }
        </div>`;

  const cap = backpackCapacity(state);
  const backpack = `
    <div class="ib-card">
      <div class="ib-row"><span class="ib-from">${icon('briefcase')} Mochila ${s.backpack.length}/${cap}</span>${s.returnBonus > 0 ? `<span class="ib-mood ib-mood-hot">Bônus ×2 · ${s.returnBonus}</span>` : ''}</div>
      <div class="st-chips">${s.backpack.length ? s.backpack.map((c) => cargoChip(c.kind, c.rarity)).join('') : '<span class="ib-hint">Vazia.</span>'}</div>
      <div class="ib-hint">A carga só vale quando entregue na HQ ou em casa. ${state.equippedCar ? 'O carro aumenta a mochila.' : 'Um carro aumenta a mochila.'}</div>
    </div>`;

  const stock = (Object.keys(CARGO_INFO) as CargoKind[])
    .map((k) => `<span class="st-stock" style="--c:${CARGO_INFO[k].color}">${ico(CARGO_INFO[k].icon)} ${s.stock[k]}</span>`)
    .join('');

  const rooms = ROOMS.map((r) => {
    const lvl = s.rooms[r.id];
    const cost = roomCost(state, r.id, gross);
    const cargo = CARGO_INFO[r.cargo];
    const can = !!cost && s.stock[r.cargo] >= cost.cargo && state.cash >= cost.cash;
    return `
      <div class="st-room">
        <div class="ib-row"><span class="ib-choice-label">${ico(r.icon)} ${esc(r.name)}</span><span class="st-lvl">${lvl}/${MAX_ROOM_LEVEL}</span></div>
        <div class="ib-choice-fx">${lvl > 0 ? esc(r.desc(lvl)) : 'Não construída'}${cost ? ` → ${esc(r.desc(lvl + 1))}` : ''}</div>
        ${
          cost
            ? `<button type="button" class="st-build" data-street-room="${r.id}" ${can ? '' : 'disabled'}>
                Construir · ${cost.cargo} ${esc(cargo.plural.toLowerCase())} + ${esc(formatMoney(cost.cash))}
              </button>`
            : '<span class="ib-hint">Nível máximo.</span>'
        }
      </div>`;
  }).join('');

  return `
    <div class="st-app">
      ${supervision}
      ${active}
      <div class="qa-h">Mural · renova em ${fmtTime(s.boardIn)}</div>
      ${board || '<div class="ib-card ib-muted">Sem missões livres agora.</div>'}
      ${field}
      ${backpack}
      <div class="qa-h">Salas da base</div>
      <div class="st-stocks">${stock}</div>
      ${rooms}
    </div>`;
}
