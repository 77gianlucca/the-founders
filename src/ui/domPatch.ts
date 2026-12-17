/**
 * Patch de DOM "no lugar" para modais que re-renderizam via template string.
 *
 * Problema: LocationModals/CyberSecurityModal fazem `overlay.innerHTML = ...` a cada 350 ms
 * (refresh do caixa). Isso recria todos os botões: cliques entre mousedown/mouseup se perdem,
 * o :hover "pisca", animações do card reiniciam e transições de barras nunca rodam.
 *
 * Solução: gerar o mesmo HTML, mas, se a ESTRUTURA for idêntica à atual, só atualizar textos e
 * atributos nos nós existentes (listeners e estado de hover/foco ficam intactos). Se a estrutura
 * mudou (troca de aba, item novo na lista), o chamador faz o render completo de sempre.
 *
 * "Estrutura idêntica" = mesmos tipos de nó, mesmas tags, mesma quantidade de filhos e o mesmo
 * CONJUNTO de nomes de atributos `data-*` em cada elemento. Esta última regra garante que todo
 * listener ligado por seletor (`[data-car-id]`, `[data-action]`…) continua num elemento do mesmo
 * tipo; os handlers leem `dataset` no momento do clique, então valores novos são respeitados.
 */

function dataAttrNames(el: Element): string {
  let names = '';
  for (const attr of Array.from(el.attributes)) {
    if (!attr.name.startsWith('data-')) continue;
    // `data-action` é ligado por VALOR (`[data-action="rest-home"]`), não lido do dataset no
    // clique: se o valor mudar, o nó antigo manteria o handler errado — tratar como estrutura.
    names += attr.name === 'data-action' ? `${attr.name}=${attr.value}|` : `${attr.name}|`;
  }
  return names;
}

function sameShape(a: Node, b: Node): boolean {
  const ac = a.childNodes;
  const bc = b.childNodes;
  if (ac.length !== bc.length) return false;
  for (let i = 0; i < ac.length; i++) {
    const x = ac[i];
    const y = bc[i];
    if (x.nodeType !== y.nodeType) return false;
    if (x.nodeType === Node.ELEMENT_NODE) {
      const xe = x as Element;
      const ye = y as Element;
      if (xe.tagName !== ye.tagName) return false;
      if (dataAttrNames(xe) !== dataAttrNames(ye)) return false;
      if (!sameShape(xe, ye)) return false;
    }
  }
  return true;
}

function patchAttributes(target: Element, source: Element): void {
  // Remove atributos que sumiram (ex.: `disabled` quando o jogador passa a ter caixa).
  for (const attr of Array.from(target.attributes)) {
    if (!source.hasAttribute(attr.name)) target.removeAttribute(attr.name);
  }
  for (const attr of Array.from(source.attributes)) {
    if (target.getAttribute(attr.name) !== attr.value) target.setAttribute(attr.name, attr.value);
  }
  // `disabled` também é propriedade; manter atributo e propriedade em sincronia.
  // (tagName em vez de instanceof: o conteúdo de <template> vive num documento inerte.)
  if (target instanceof HTMLButtonElement && source.tagName === 'BUTTON') {
    const shouldDisable = source.hasAttribute('disabled');
    if (target.disabled !== shouldDisable) target.disabled = shouldDisable;
  }
}

function patchChildren(target: Node, source: Node): void {
  const tc = target.childNodes;
  const sc = source.childNodes;
  for (let i = 0; i < tc.length; i++) {
    const t = tc[i];
    const s = sc[i];
    if (t.nodeType === Node.ELEMENT_NODE) {
      // Campos de texto: não sobrescrever o que o jogador está digitando.
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) continue;
      patchAttributes(t as Element, s as Element);
      patchChildren(t, s);
    } else if (t.nodeType === Node.TEXT_NODE || t.nodeType === Node.COMMENT_NODE) {
      if (t.nodeValue !== s.nodeValue) t.nodeValue = s.nodeValue;
    }
  }
}

/**
 * Tenta atualizar os filhos de `container` para corresponder a `html` sem recriar nós.
 * Retorna `false` (sem tocar no DOM) se a estrutura for diferente — o chamador deve então
 * fazer o render completo (`innerHTML` + bind de eventos).
 */
export function patchInPlace(container: Element, html: string): boolean {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const next = tpl.content;
  if (!sameShape(container, next)) return false;
  patchChildren(container, next);
  return true;
}
