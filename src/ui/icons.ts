/**
 * CONJUNTO DE ÍCONES DO THE FOUNDERS — SVG inline, desenhado no código (sem assets externos).
 *
 * Convenções (valem para TODO ícone novo):
 * - Grade 24×24, conteúdo dentro de 2..22 (margem de 2 px).
 * - Traço único de 1.6 px (`stroke="currentColor"`), sem preenchimento, exceto pequenos pontos/nós
 *   (`class="f"` → fill currentColor). A cor vem sempre do texto ao redor (`currentColor`).
 * - Pontas quadradas e junções em quina (`square`/`miter`): linguagem "terminal/hacker" mais seca
 *   que os ícones arredondados de app comum. Cantos chanfrados em vez de arredondados quando
 *   houver caixa (mesma linguagem dos painéis chanfrados do HUD).
 * - Um ícone por conceito do jogo. Os nomes são estáveis (são usados em strings HTML).
 *
 * Uso:
 *   icon('cash')                      → <svg …> decorativo (aria-hidden)
 *   icon('cash', { label: 'Caixa' })  → <svg role="img" aria-label="Caixa"> (ícone sozinho)
 *   iconEl('cash')                    → SVGElement pronto para appendChild
 *   iconizeHtml(html)                 → troca emojis remanescentes por ícones (rede de segurança)
 *   stripEmoji(text)                  → remove emojis de texto puro (toasts, textContent)
 */

const P: Record<string, string> = {
  // ---------- Economia / métricas ----------
  cash: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
  mrr: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  valuation: '<path d="M4 20h16"/><path d="M6 20v-6h3v6M10.5 20V9h3v11M15 20V4h3v16"/>',
  clout: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  guanxi:
    '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M11 6.8L6 16.2M13 6.8l5 9.4M7 18h10"/>',
  energy: '<path d="M13 2L5 13.5h6L10 22l8-11.5h-6z"/>',
  stress: '<path d="M2 12h4l2-5 3 10 3-12 2.5 9 1.5-2H22"/>',
  xp: '<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M8.5 13l3.5-3.5 3.5 3.5"/>',
  level: '<path d="M6 15l6-6 6 6"/><path d="M6 20l6-6 6 6"/><path d="M6 10l6-6 6 6"/>',
  equity: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  mmr: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/><path d="M19 9l2-2"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="2.5"/><path d="M3 7v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7"/><path d="M9 16.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4c0-1.4-2.7-2.5-6-2.5"/>',
  bank: '<path d="M3 9l9-5 9 5z"/><path d="M5 9v9M9.7 9v9M14.3 9v9M19 9v9M3 21h18"/>',
  briefcase: '<path d="M3 7h18v13H3z"/><path d="M8 7V4h8v3M3 12.5h18"/>',
  handshake:
    '<path d="M2 11l4-4 4 2 2-1 3 0 7 4"/><path d="M22 12l-4 4-3-1-2 2-2-1-2 1-3-3-4-3"/><path d="M10 9l-3 3 1.5 1.5L12 11"/>',
  // ---------- Vitais / personagem ----------
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  team: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 5.2a3.4 3.4 0 0 1 0 6.3M18 14.4c2.1.8 3.5 2.8 3.5 5.6"/>',
  bodyguard:
    '<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M8 10.5h8"/><path d="M9 10.5v1.2a1.5 1.5 0 0 0 3 0M12 11.7a1.5 1.5 0 0 0 3 0v-1.2"/>',
  brain:
    '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h1V4z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-1V4z"/>',
  bed: '<path d="M2 18V6M2 14h20v4M22 14v-3a3 3 0 0 0-3-3h-8v6"/><circle cx="6.5" cy="10.5" r="1.8"/>',
  fire: '<path d="M12 22c4 0 7-2.8 7-6.8 0-3.4-2.2-5.6-4-7.7-.6 2-1.6 3-3 3.5.4-3.3-.8-6.4-3.5-9-.3 4.2-4.5 7-4.5 12.2C4 19.2 8 22 12 22z"/>',
  // ---------- Hats / alinhamento / cyber ----------
  hat: '<path d="M2 17c3 1.5 17 1.5 20 0"/><path d="M5 16.5L7 8c.4-1.5 2.2-2 3.4-1.2L12 8l1.6-1.2c1.2-.8 3-.3 3.4 1.2l2 8.5"/><path d="M6 13.2c3.6.9 8.4.9 12 0"/>',
  hatWhite: '<path d="M2 17c3 1.5 17 1.5 20 0"/><path d="M5 16.5L7 8c.4-1.5 2.2-2 3.4-1.2L12 8l1.6-1.2c1.2-.8 3-.3 3.4 1.2l2 8.5"/><path d="M12 3v1.5M8.5 4l.8 1.2M15.5 4l-.8 1.2"/>',
  hatGrey:
    '<path d="M2 17c3 1.5 17 1.5 20 0"/><path d="M5 16.5L7 8c.4-1.5 2.2-2 3.4-1.2L12 8l1.6-1.2c1.2-.8 3-.3 3.4 1.2l2 8.5"/><path d="M6.6 11h10.8M6 13.5h12"/>',
  hatBlack:
    '<path d="M2 17c3 1.5 17 1.5 20 0"/><path class="f" d="M5 16.5L7 8c.4-1.5 2.2-2 3.4-1.2L12 8l1.6-1.2c1.2-.8 3-.3 3.4 1.2l2 8.5c-4 1-10 1-14 0z"/>',
  shield: '<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  cyber: '<path d="M3 4h18v16H3z"/><path d="M6.5 9l3 3-3 3M11.5 15H17"/>',
  terminal: '<path d="M3 4h18v16H3z"/><path d="M3 8h18"/><path d="M6.5 11.5l2.5 2-2.5 2M11 15.5h5"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16"/>',
  skull:
    '<path d="M12 2.5c-4.7 0-8 3.2-8 7.6 0 2.6 1.2 4.4 3 5.4V19h10v-3.5c1.8-1 3-2.8 3-5.4 0-4.4-3.3-7.6-8-7.6z"/><circle class="f" cx="9" cy="11" r="1.6"/><circle class="f" cx="15" cy="11" r="1.6"/><path d="M10 19v2.5M14 19v2.5"/>',
  siren: '<path d="M6 18v-6a6 6 0 0 1 12 0v6"/><path d="M4 18h16v3H4zM12 2v2.5M4.2 5.2l1.8 1.8M19.8 5.2L18 7"/><path d="M12 11v4"/>',
  police: '<path d="M12 2.5l7.5 2.7V11c0 4.9-3.2 8.6-7.5 10.5C7.7 19.6 4.5 15.9 4.5 11V5.2z"/><path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z"/>',
  jail: '<path d="M4 3h16v18H4z"/><path d="M8 3v18M12 3v18M16 3v18"/>',
  lock: '<path d="M5 10h14v11H5z"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/>',
  unlock: '<path d="M5 10h14v11H5z"/><path d="M8 10V7a4 4 0 0 1 7.7-1.5"/><path d="M12 14v3"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M17 6l3 3M14.5 8.5l2 2"/>',
  scale: '<path d="M12 3v18M7 21h10M4 7h16"/><path d="M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  mask: '<path d="M3 6c3-1 6-1 9 1 3-2 6-2 9-1v5c0 5-4 8-9 9-5-1-9-4-9-9z"/><path d="M7 11c.8-.8 2.2-.8 3 0M14 11c.8-.8 2.2-.8 3 0"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="f" cx="12" cy="12" r="1.5"/>',
  swords: '<path d="M3 3l10 10M3 3v4M3 3h4M21 3L11 13M21 3v4M21 3h-4"/><path d="M6 15l3 3M18 15l-3 3M5 21l3-3M19 21l-3-3"/>',
  dagger: '<path d="M14 4l6-2-2 6-9 9-4-4z"/><path d="M5 13l6 6M3 21l3.5-3.5"/>',
  dove: '<path d="M2 13c4 0 7-2 9-6 1 5 5 7 11 7-2 4-6 6-11 6-4 0-7-2-9-7z"/><path d="M11 7c0-2 1-4 3-4"/>',
  phishing: '<path d="M14 3v9a5 5 0 1 1-10 0"/><path d="M4 12l2.5-2.5"/><path d="M14 3h6"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  scan: '<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><path d="M7 12h10"/>',
  // ---------- Locais / mundo ----------
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  hq: '<path d="M4 21V3h11v18M15 9h5v12"/><path d="M7.5 7h4M7.5 11h4M7.5 15h4M2 21h20"/>',
  office: '<path d="M3 21V8l6-3v16M9 21V3l12 4v14M2 21h20"/><path d="M12 9h1.5M16.5 10h1.5M12 13h1.5M16.5 14h1.5M12 17h1.5M16.5 18h1.5"/>',
  city: '<path d="M2 21h20"/><path d="M4 21V11h5v10M9 21V5h6v16M15 21v-8h5v8"/><path d="M11.5 8.5h1M11.5 12h1M11.5 15.5h1"/>',
  car: '<path d="M3 16v-4l2.5-5h13L21 12v4z"/><path d="M3 12h18"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/><path d="M3 16h2M9 16h6M19 16h2"/>',
  club: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  glass: '<path d="M6 3h12l-1.2 6A4.9 4.9 0 0 1 12 13a4.9 4.9 0 0 1-4.8-4L6 3z"/><path d="M12 13v8M8 21h8"/>',
  datacenter: '<path d="M4 3h16v5H4zM4 9.5h16v5H4zM4 16h16v5H4z"/><path class="f" d="M6.5 5h2v1.2h-2zM6.5 11.5h2v1.2h-2zM6.5 18h2v1.2h-2z"/><path d="M12 5.5h5M12 12h5M12 18.5h5"/>',
  gpu: '<path d="M5 5h14v14H5z"/><path d="M9 9h6v6H9z"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  jet: '<path d="M21.5 3.5L14 8 5 6 3.5 7.5l6.5 4-3.5 3.8-3-.4-1.5 1.5 3.5 2 2 3.5 1.5-1.5-.4-3 3.8-3.5 4 6.5 1.5-1.5-2-9 4.5-7.5z"/>',
  yacht: '<path d="M2 17h20l-3 4H5z"/><path d="M5 17l2-5h10l3 5"/><path d="M12 12V3l5 6h-5"/>',
  mountain: '<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7.4 10.8L9 12l1.5-1.6"/>',
  palm: '<path d="M12 22c0-6 1-10 0-13"/><path d="M12 9C10 5 6 4 3 6c3 0 6 1 9 3zM12 9c2-4 6-5 9-3-3 0-6 1-9 3zM12 9c-3-1-6 1-7 4 2-2 5-3 7-4zM12 9c3-1 6 1 7 4-2-2-5-3-7-4z"/><path d="M6 22h12"/>',
  pin: '<path d="M12 22s7-6.6 7-12.5A7 7 0 0 0 5 9.5C5 15.4 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.5 4 5.6 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.6-4-9s1.4-6.5 4-9z"/>',
  map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  flag: '<path d="M5 22V3"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  // ---------- Dispositivos / sistema ----------
  phone: '<path d="M7 2h10v20H7z"/><path d="M10.5 4.5h3"/><path d="M11 19h2"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21h4"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0"/><circle class="f" cx="12" cy="19" r="1.2"/>',
  signal: '<path class="f" d="M3 17h3v4H3zM8.5 13h3v8h-3zM14 9h3v12h-3zM19.5 5h2v16h-2z"/>',
  battery: '<path d="M2 7h17v10H2z"/><path d="M21.5 10v4"/><path class="f" d="M4 9h11v6H4z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  hourglass: '<path d="M6 2h12M6 22h12"/><path d="M7 2c0 5 10 5 10 10S7 17 7 22M17 2c0 5-10 5-10 10s10 5 10 10"/>',
  calendar: '<path d="M3 5h18v16H3z"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L21 15"/><path d="M21 20v-5h-5"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.7"/><path d="M4 3.5v5.2h5.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle class="f" cx="12" cy="7.5" r="1.2"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><circle class="f" cx="12" cy="18" r="1.1"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  back: '<path d="M15 4l-8 8 8 8"/>',
  chevronRight: '<path d="M9 4l8 8-8 8"/>',
  arrowRight: '<path d="M3 12h17M14 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 21V4M6 10l6-6 6 6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  bolt: '<path d="M13 2L5 13.5h6L10 22l8-11.5h-6z"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0z"/><path d="M7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4"/><path d="M12 14v4M8 21h8M9.5 18h5v3"/>',
  medal: '<path d="M7 2l3 7M17 2l-3 7"/><circle cx="12" cy="15" r="6"/><path d="M12 12.5v5"/>',
  crown: '<path d="M3 18L2 7l5.5 4L12 4l4.5 7L22 7l-1 11z"/><path d="M3 21h18"/>',
  rocket: '<path d="M12 2c3.5 2.5 5 6.5 5 11l-2.5 3h-5L7 13c0-4.5 1.5-8.5 5-11z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M7 13l-3 3 1 4 4.5-4M17 13l3 3-1 4-4.5-4"/>',
  doc: '<path d="M5 2h10l4 4v16H5z"/><path d="M15 2v4h4"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/>',
  contract: '<path d="M5 2h10l4 4v16H5z"/><path d="M15 2v4h4"/><path d="M8 17c1.5-2 2.5-2 3 0s1.5 2 3-1"/><path d="M8.5 10h7"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>',
  idea: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2V16h5v-.1c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  dice: '<path d="M4 4h16v16H4z"/><circle class="f" cx="8.5" cy="8.5" r="1.3"/><circle class="f" cx="15.5" cy="15.5" r="1.3"/><circle class="f" cx="12" cy="12" r="1.3"/>',
  chess: '<path d="M8 21h8M7 18h10l-1.5-6h-7z"/><path d="M9 12c-1-2 0-4 1.5-5L9 4h6l-1.5 3c1.5 1 2.5 3 1.5 5"/>',
  mic: '<path d="M9 3h6v10H9z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
  headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M3 15h4v6H3zM17 15h4v6h-4z"/>',
  coffee: '<path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h2a2.5 2.5 0 0 1 0 5h-2.3M8 2v3M12 3v3"/>',
  dumbbell: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
  quest: '<path d="M5 3h11l3 3v15H5z"/><path d="M9 9l1.5 1.5L14 7M9 15h6"/>',
  bottle: '<path d="M10 2h4v4l2 3v13H8V9l2-3z"/><path d="M8 13h8"/>',
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 11h4v4h12v-4h4v7H2zM5 18v2M19 18v2"/>',
  castle: '<path d="M3 21V9h3V6h3v3h6V6h3v3h3v12z"/><path d="M10 21v-5h4v5M3 6V3M21 6V3"/>',
  tower: '<path d="M7 21V5l5-3 5 3v16"/><path d="M4 21h16M10 8h4M10 12h4M10 16h4"/>',
  card: '<path d="M2 5h20v14H2z"/><path d="M2 10h20M6 15h4"/>',
  plug: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v5"/>',
  dna: '<path d="M7 2c0 6 10 6 10 10s-10 4-10 10M17 2c0 6-10 6-10 10s10 4 10 10"/><path d="M8.5 6h7M8.5 18h7"/>',
  drop: '<path d="M12 2.5S5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.5-7-12.5z"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  flower: '<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C10 6 10.5 3 12 3s2 3 0 6.5zM14.5 12c3.5-2 6.5-1.5 6.5 0s-3 2-6.5 0zM12 14.5c2 3.5 1.5 6.5 0 6.5s-2-3 0-6.5zM9.5 12C6 14 3 13.5 3 12s3-2 6.5 0z"/>',
  leaf: '<path d="M4 20c0-9 6-15 16-16-1 10-7 16-16 16z"/><path d="M4 20L14 10"/>',
  sunset: '<path d="M2 18h20M5 21h14"/><path d="M6 18a6 6 0 0 1 12 0"/><path d="M12 3v5M9.5 5.5L12 8l2.5-2.5M3.5 11.5l1.8 1M20.5 11.5l-1.8 1"/>',
  helicopter: '<path d="M2 4h20M12 4v4"/><path d="M5 12a5 4 0 0 1 5-4h4a5 4 0 0 1 0 8h-4a5 4 0 0 1-5-4z"/><path d="M19 12h3l1-2M8 16l-1 3h10l-1-3"/>',
  ai: '<circle cx="12" cy="12" r="3"/><circle cx="4" cy="5" r="1.6"/><circle cx="20" cy="5" r="1.6"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="19" r="1.6"/><path d="M5.3 6.1l4.4 3.9M18.7 6.1l-4.4 3.9M5.3 17.9l4.4-3.9M18.7 17.9l-4.4-3.9"/>',
  robot: '<path d="M5 8h14v11H5z"/><path d="M12 8V4M10 3h4"/><circle class="f" cx="9" cy="13" r="1.4"/><circle class="f" cx="15" cy="13" r="1.4"/><path d="M9.5 16.5h5M2 12v3M22 12v3"/>',
  agi: '<circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
  singularity: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2a10 10 0 0 1 10 10M22 12a10 10 0 0 1-10 10M12 22A10 10 0 0 1 2 12M2 12A10 10 0 0 1 12 2" stroke-dasharray="3 2.4"/>',
  explosion: '<path d="M12 2l2 6 5-3-2 5.5 5 1.5-5 2 3 5-5.5-2L12 22l-1.5-5L5 19l2-5-5-2 5-1.5L5 5l5 3z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  chain: '<path d="M10 14a4 4 0 0 0 5.7 0l3.5-3.5a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3.5 3.5a4 4 0 0 0 5.7 5.7l1-1"/>',
  party: '<path d="M3 21l5-14 9 9z"/><path d="M14 3c0 2-1 3-3 3M21 10c-2 0-3 1-3 3M17 4l.5 1.5M20 7l-1.5.5"/>',
  money: '<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  moneyOut: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.6"/><path d="M17 21l3-3-3-3M20 18h-6" />',
  speed: '<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="M12 14l4.5-5"/><circle class="f" cx="12" cy="14" r="1.5"/>',
  cart: '<path d="M2 3h3l2.5 12h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
  wave: '<path d="M2 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  upgrade: '<path d="M12 21V8M6 14l6-6 6 6"/><path d="M4 3h16"/>',
  grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
};

export type IconName = keyof typeof P;

export interface IconOpts {
  /** Rótulo acessível. Use quando o ícone aparece SOZINHO (sem texto ao lado). */
  label?: string;
  /** Classe extra (ex.: 'ic-lg'). */
  cls?: string;
  /** Tamanho em px (padrão 1em, herda o tamanho da fonte). */
  size?: number;
}

function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Devolve o SVG do ícone como string HTML. Nome desconhecido → ícone 'sparkle' (nunca quebra). */
export function icon(name: IconName | string, opts: IconOpts = {}): string {
  const body = P[name] ?? P.sparkle;
  const size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
  const a11y = opts.label
    ? ` role="img" aria-label="${escAttr(opts.label)}"><title>${escAttr(opts.label)}</title`
    : ' aria-hidden="true" focusable="false"';
  return `<svg class="ic ic-${name}${opts.cls ? ' ' + opts.cls : ''}" viewBox="0 0 24 24"${size}${a11y}>${body}</svg>`;
}

/** Versão DOM (para código que monta elementos com createElement). */
export function iconEl(name: IconName | string, opts: IconOpts = {}): SVGSVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = icon(name, opts);
  return tpl.content.firstElementChild as SVGSVGElement;
}

export function hasIcon(name: string): boolean {
  return name in P;
}

/**
 * Emoji (legado) → ícone. Usado pela rede de segurança `iconizeHtml` para que nenhum emoji
 * vindo de dados/strings antigas chegue à tela. Novos textos devem usar `icon()` direto.
 */
export const EMOJI_ICON: Record<string, IconName> = {
  '💵': 'cash', '💰': 'coins', '💸': 'moneyOut', '💳': 'card', '🏦': 'bank', '📈': 'mrr', '📊': 'chart',
  '🏛': 'valuation', '⚡': 'energy', '🧠': 'brain', '🥵': 'fire', '🔥': 'fire', '✨': 'sparkle', '⭐': 'star',
  '🕶': 'bodyguard', '🛡': 'shield', '🔐': 'lock', '🔒': 'lock', '🔓': 'unlock', '🔑': 'key', '⚖': 'scale',
  '💀': 'skull', '🚨': 'siren', '🚔': 'police', '🚁': 'helicopter', '💥': 'explosion', '⛓': 'chain',
  '🚫': 'ban', '❌': 'close', '✕': 'close', '✅': 'check', '✓': 'check', '⚠': 'alert', '⏳': 'hourglass',
  '⏱': 'clock', '🕊': 'dove', '🎣': 'phishing', '🎭': 'mask', '🎯': 'target', '⚔': 'swords', '🗡': 'dagger',
  '🎲': 'dice', '♟': 'chess', '💻': 'terminal', '🖥': 'datacenter', '🔌': 'plug', '🧬': 'dna', '💧': 'drop',
  '🌌': 'singularity', '🏠': 'home', '🏚': 'home', '🛋': 'sofa', '🏙': 'city', '🌆': 'tower', '🏰': 'castle',
  '🏢': 'hq', '🚗': 'car', '🏎': 'car', '🚘': 'car', '🪩': 'club', '🎧': 'headphones', '🥂': 'glass',
  '🍸': 'glass', '🍾': 'bottle', '✈': 'jet', '🛥': 'yacht', '📱': 'phone', '📞': 'phone', '🤝': 'handshake',
  '🤖': 'robot', '💼': 'briefcase', '🌍': 'globe', '🗺': 'map', '🧭': 'compass', '📍': 'pin', '🎙': 'mic',
  '🎤': 'mic', '🚀': 'rocket', '👑': 'crown', '🏆': 'trophy', '🥇': 'medal', '🥈': 'medal', '🥉': 'medal',
  '🎉': 'party', '🛌': 'bed', '💡': 'idea', '📜': 'contract', '✍': 'pen', '👥': 'team', '👤': 'user',
  '📅': 'calendar', '❄': 'snow', '☀': 'sun', '🌸': 'flower', '🍂': 'leaf', '🌴': 'palm', '🌅': 'sunset',
  '🔄': 'refresh', '↺': 'reset', '⬆': 'arrowUp',
};

// Faixas de emoji/pictogramas + seletores de variação, ZWJ e bandeiras (regional indicators).
// Deliberadamente NÃO inclui ★ ☆ → (tipografia usada como texto: estrelas de procurado, setas).
const EMOJI_RE =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2})|(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{2607}-\u{26FF}\u{2700}-\u{27BF}\u{2B06}\u{2B50}\u{23F0}-\u{23FF}\u{231A}\u{231B}\u{21BA}](?:\u{FE0F}|\u{200D}[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}])*)/gu;
/** Cópia sem a flag `g` para `.test()` (regex global guarda lastIndex entre chamadas). */
const EMOJI_TEST = new RegExp(EMOJI_RE.source, 'u');
const VS_RE = /[\u{FE0F}\u{200D}]/gu;

function baseOf(emoji: string): string {
  return emoji.replace(VS_RE, '');
}

/** Ícone legado → nome. Útil para mapear `icon: '🏠'` vindo de data.ts. */
export function iconForEmoji(emoji: string | undefined, fallback: IconName = 'sparkle'): IconName {
  if (!emoji) return fallback;
  const m = emoji.match(EMOJI_RE);
  if (!m) return fallback;
  return EMOJI_ICON[baseOf(m[0])] ?? fallback;
}

/** Remove emojis de texto puro e normaliza espaços sobrando. */
export function stripEmoji(text: string): string {
  return text
    .replace(EMOJI_RE, '')
    .replace(/[\u{2713}\u{2715}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s+|\s+$/g, '');
}

/** Primeiro emoji do texto → ícone (para toasts que ainda chegam com emoji no título). */
export function leadingIcon(text: string): IconName | null {
  const m = text.match(EMOJI_RE);
  if (!m) return null;
  return EMOJI_ICON[baseOf(m[0])] ?? null;
}

/**
 * Rede de segurança: troca cada emoji de uma string HTML pelo ícone SVG equivalente
 * (ou remove, se não houver mapeamento). Só deve ser aplicada a HTML gerado pelo próprio jogo.
 * Também troca ✓/✕ soltos por ícones.
 */
export function iconizeHtml(html: string): string {
  // Só troca por SVG no TEXTO entre tags; dentro de tags (atributos title/aria-label) apenas remove,
  // senão um <svg> dentro de um atributo quebraria o HTML.
  return html.replace(/(<[^>]*>)|([^<]+)/g, (_m, tag: string | undefined, text: string | undefined) => {
    if (tag) return EMOJI_TEST.test(tag) ? tag.replace(EMOJI_RE, '') : tag;
    return (text ?? '')
      .replace(EMOJI_RE, (m) => {
        const name = EMOJI_ICON[baseOf(m)];
        return name ? icon(name) : '';
      })
      .replace(/[\u{2713}\u{2715}]/gu, (m) => icon(m === '\u{2713}' ? 'check' : 'close'));
  });
}
