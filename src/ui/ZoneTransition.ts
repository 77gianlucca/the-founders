/**
 * Transição de viagem entre hubs.
 *
 * A montagem de um hub (`World3D.syncZone`) é síncrona e trava o frame por alguns ms. Antes, a
 * tela congelava e "cortava" seco para o destino. Agora:
 *   1. cortina escurece (FADE_IN_MS) mostrando o nome do destino;
 *   2. com a cortina opaca, `swap()` troca o hub (o travamento fica escondido);
 *   3. espera 2 frames (o novo hub já renderizou) + HOLD_MS para leitura do nome;
 *   4. cortina some (FADE_OUT_MS) enquanto a câmera faz o glide de chegada (World3D).
 */

import { iconEl, stripEmoji } from './icons';

const FADE_IN_MS = 320;
const HOLD_MS = 380;
const FADE_OUT_MS = 520;

let active = false;

export function isZoneTransitionActive(): boolean {
  return active;
}

export function playZoneTransition(title: string, subtitle: string, swap: () => void): void {
  if (active) return;
  active = true;

  const el = document.createElement('div');
  el.className = 'zone-transition';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'assertive');

  const kicker = document.createElement('div');
  kicker.className = 'zt-kicker';
  kicker.append(iconEl('jet'), document.createTextNode(' Chegando em'));
  const name = document.createElement('div');
  name.className = 'zt-title';
  name.textContent = stripEmoji(title);
  const sub = document.createElement('div');
  sub.className = 'zt-sub';
  sub.textContent = stripEmoji(subtitle);
  el.append(kicker, name, sub);
  document.body.appendChild(el);

  // Força o estilo inicial (opacity 0) antes de adicionar a classe que anima.
  void el.offsetWidth;
  el.classList.add('in');

  window.setTimeout(() => {
    try {
      swap();
    } catch (err) {
      // Nunca deixar a cortina presa na tela se a montagem do hub falhar.
      console.error('[ZoneTransition] falha ao trocar de hub', err);
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        window.setTimeout(() => {
          el.classList.remove('in');
          el.classList.add('out');
          window.setTimeout(() => {
            el.remove();
            active = false;
          }, FADE_OUT_MS);
        }, HOLD_MS);
      })
    );
  }, FADE_IN_MS);
}
