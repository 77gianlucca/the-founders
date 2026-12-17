# THE FOUNDERS — DEV LOG (memória entre execuções)

> Leia isto PRIMEIRO. Continue da "Fila de próximas tarefas". Atualize ao fim de cada ciclo.
> Validação: `npm run build` (tsc + vite). Nunca `npm run dev` no agente (não termina).
> Commits: um por melhoria, mensagem em pt-BR. NÃO commitar `package.json`, `package-lock.json`,
> `prompts/` e `scripts/` — são alterações do usuário (harness do agente).

---

## Estado inicial (diagnóstico de 2026-12-17, commit base `ee3aa4c`)

**Renderer/luz (antes):** ACES + PCFSoft já existiam. Ambient 0.46 + hemi 0.78 (fill alto → visual
achatado), sol fixo com frustum de sombra 108×108 centrado na origem (sombras borradas, ~19 texels/u),
sem environment map (vidros com metalness 0.5–0.7 ficavam escuros), domo do céu sem tone mapping/
conversão sRGB (céu mais escuro que a névoa → emenda no horizonte). Luz de cada hub setada inline
em cada `buildXxx()`.

**Mapa Founders City:** chão 142×142, 2 avenidas em cruz (x=0, z=0) + anel quadrado (±28). 4 quadras
(±14.5, 20×20) com os landmarks Casa(-18,18), HQ(-18,-18), Concessionária(18,18), Balada(18,-18),
Jato (0,-34), Data Center (32,0). 16 postes, 22 árvores, 34 torres de "skyline" decorativo no raio
53–68, 6 carros de tráfego no anel. Faixa entre o anel e o skyline (31–50) praticamente vazia.
`playerBounds` 40. Hubs internacionais: arenas de raio ~17–23.

**Performance (estimativa pelo código, cidade):** ~900–1.200 draw calls. Quase nada é instanciado;
`polyMat()` cria um material novo por chamada (ex.: cada poste = 2 materiais, cada árvore = 4).
`clearGroup()` descarta geometria+material ao trocar de hub (sem vazamento), texturas são cacheadas
globalmente em `ProceduralTextures.ts`.

**UI:** `src/styles/main.css` (2.4k linhas) já tem tokens básicos em `:root` (cores, fontes Inter/
Space Grotesk/JetBrains Mono, raios, sombras). HUD (`main.ts#renderHUD`) é recriado via `innerHTML`
a cada 350 ms → listeners recriados e cliques podem "falhar" se o DOM troca entre mousedown/mouseup.
Botões de teste "⚡ Nv.30" e "🌌 AGI" aparecem em produção.

**Gameplay (para a Fase 2):** `fetchWorldState()` nunca é chamada; resposta de `syncStateToBackend`
descartada; `rentFailed` calculado e ignorado.

---

## Decisões de design e convenções

- **Atmosfera por hub:** `src/world/Atmosphere.ts` (`HUB_ATMOSPHERE`). Toda luz/névoa/exposição/
  "noite"/tamanho de sombra de hub fica lá. `World3D.applyHubAtmosphere(zone)` aplica na troca de hub.
- **Fill de luz = hemisférica + IBL do céu (`ENV_INTENSITY` 0.55) + ambient baixo (~0.2).** Não subir
  o ambient: achata o flat shading.
- **IBL:** PMREM gerado do próprio domo do céu (`refreshEnvironment`), refeito na troca de hub e em
  degraus de 10% da Singularidade (o céu da cidade escurece/roxo).
- **Sombras:** frustum segue o foco (jogador/carro) com snap de texel (`updateSunShadow`).
  `shadowHalf` por hub (cidade 30 → 60×60 u, ~34 texels/u).
- **Janelas emissivas:** `getGlassFacadeTexture()` registra uma máscara emissiva "companheira"
  (`getEmissiveCompanion`). `World3D.texMat()` aplica automaticamente se o chamador NÃO passou
  `emissive`. Brilho = `windowGlowForNight(night)` (0.25 de dia → 1.6 à noite).
- **Overlay de dev:** topo central em `npm run dev` (FPS, draw calls, triângulos, luzes).
  Use-o para registrar antes/depois de mudanças de densidade.
- **HUD:** `src/ui/Hud.ts` monta o DOM uma vez. `update()` (a cada 350 ms) e `updateDynamic()`
  (todo frame: velocímetro, botão do carro, prompt) só escrevem quando o valor muda (`setText`).
  Nunca voltar a usar `innerHTML` no HUD. Visibilidade via atributo `hidden` (guardado por
  `.hud-root [hidden] { display:none !important }`).
- **Design system:** tokens em `:root` (bloco "DESIGN SYSTEM v1" no fim de `main.css`):
  `--space-*`, `--text-*` (piso 11px no HUD), cores semânticas, `--ease-*`/`--dur-*`, `--z-*`,
  `--focus-ring`. Componentes novos usam só tokens.
- **Tipografia dos modais:** os modais usam `rem`; a raiz `html` está em **15px** (corpo 13px).
  Não usar `rem` no HUD/main.css. Para mexer no tamanho geral dos modais, mude só a raiz.
- **Modais:** cada um injeta seu `<style>` com prefixo (lm-/cs-/neg-/si-/tr-) após o main.css;
  a camada de harmonização em main.css usa `html body …` para ganhar especificidade.
- **Toasts:** `src/ui/Toasts.ts` (`ToastManager`). Tom inferido do emoji/título (`TONE_RULES`,
  ordem importa); máx. 4; dedupe por título em 2,5 s. Sempre texto puro (textContent).
- **Sistemas de jogo** extraídos de `World3D.ts`/`state.ts` vão para `src/game/systems/` (ainda não existe).
- **Geração procedural do mundo:** `src/world/BuildKit.ts` (BoxBatch = caixas mescladas com UV em
  unidades de mundo; `makeInstanced`; `mergePainted` = props multi-cor com cor por vértice; PRNG
  `mulberry32` com seed fixa). `CityDistricts.ts` = cidade (lotes, anel externo, props);
  `HubDressing.ts` = cenário dos hubs internacionais. Regra: nada novo com `new Mesh` por objeto
  repetido — use instância ou BoxBatch.
- **Layout da cidade:** anel interno ±28, anel externo ±48, cinturão de lotes |c| 34–43.6, fileira
  externa |c| 53–63.6, skyline decorativo r 76–96. Reservas: Jato (norte, |x|<~15), Data Center
  (leste, |z|<~14), conectores Sul/Oeste. Distritos: NO Financeiro, NE Neon, SO Residencial, SE Comercial.
- **Hubs:** cenário sempre FORA da área jogável e sem colisores. Chão distante com topo em y=-0.06.

---

## Histórico de melhorias

| Data | Commit | Resumo |
| :--- | :--- | :--- |
| 2026-12-17 | `3ce9399` | **visual:** atmosfera por hub (Atmosphere.ts), IBL do céu (PMREM), céu com tone mapping/sRGB, sombras que seguem o jogador (60×60, snap de texel), janelas emissivas automáticas nas fachadas de vidro, overlay de dev com draw calls. |
| 2026-12-17 | `7a9c38b` | **mapa:** Founders City expandida (CityDistricts.ts): ~68 prédios em 4 distritos, anel externo ±48 + conectores Sul/Oeste, ~40 carros parados, árvores/postes/bancos/hidrantes/lixeiras/neon/toldos; postes, árvores, faixas e skyline do centro convertidos para instância/mescla. Bounds 40→56. |
| 2026-12-17 | `0fa571f` | **ui:** botões "⚡ Nv.30"/"🌌 AGI" e banner de demo só em `import.meta.env.DEV`. |
| 2026-12-17 | `8ebaac2` | **mapa:** HubDressing.ts — chão contínuo até o horizonte + identidade visual dos 7 hubs internacionais (fora da área jogável). BuildKit.ts com helpers compartilhados. |
| 2026-12-17 | `920763c` | **estabilidade:** `safeMerge` (merge de geometria nunca retorna null) e limpeza de `windowMats` descartados. |
| 2026-12-17 | `f1605b9` | **ui:** HUD sem recriação de DOM (Hud.ts), tokens do design system, piso de 11px, dígitos tabulares, media queries 1366×768, atalhos com keycap nos botões. |
| 2026-12-17 | `0d9da4e` | **ui:** modais legíveis (raiz 15px; antes 0.8rem = 10.4px), piso 11px em px fixos, botão fechar 36px, foco visível, cards 100dvh em telas baixas, `role=dialog`. |
| 2026-12-17 | `4f8eb18` | **ui:** ToastManager — tom por cor, limite de 4, agrupamento ×N, clique fecha, hover pausa, barra de tempo, aria-live. |
| 2026-12-17 | `6968686` | **ui:** loader inline no index.html (some no 1º frame; mostra erro se a inicialização falhar), pulso do caixa em ganhos/gastos discretos, tooltips das métricas. |
| 2026-12-17 | `6a09781` | **ui:** `domPatch.patchInPlace` — refresh de 350 ms dos modais Local/Cyber atualiza no lugar (sem engolir cliques nem reiniciar animações). |
| 2026-12-17 | `8ffaf81` | **mundo:** transição de viagem (cortina com nome do destino) + glide de câmera de chegada (`ARRIVAL_*` em World3D). |
| 2026-12-17 | `990fab1` | **mundo:** 24 pedestres ambientes (Pedestrians.ts) nas calçadas centrais — 5 InstancedMesh, passada animada, desviam de jogador/carro. Draw calls cidade: +5 (+3 sombra). |
| 2026-12-17 | `8270303` | **perf:** água com normais analíticas (fim do `computeVertexNormals()` por frame). |

> **Notas da sessão mundo/jogo (2026-12-17):**
> - Fila: itens 3 (pedestres) e 6 (água) concluídos. Item 4 (cache de `polyMat`) **despriorizado**:
>   133 chamadas e vários materiais são mutados em runtime (letreiro do HQ, LEDs do servidor,
>   lanternas, dançarinos da Club) — compartilhar por parâmetros faria animações "vazarem" entre
>   objetos; não reduz draw calls. Só vale com auditoria visual.
> - Pedestres: rotas em `cityPedestrianPaths()`; para mais densidade, criar rotas novas longe de
>   colisores (não aumentar o desvio lateral: postes em |c| = 5.2).
> - Checklist extra: pedestres andam sem atravessar postes/árvores; param e dão meia-volta ao
>   encostar no jogador/carro; viagem mostra cortina com o nome do destino e câmera desliza na chegada.
> - Próximo (mundo/jogo): melhorar proporções dos carros/personagens; depois, com o visual
>   validado no navegador, Fase 2 começando por `src/game/systems/` (extração sem mudar comportamento).

> **Divisão de trabalho (2 sessões no mesmo repo, desde 2026-12-17):** sessão "mundo/jogo" = `src/world/*`, `src/game/*`; sessão "Identidade visual e HUD" = `src/ui/*`, `src/styles/main.css`, HUD/celular em `main.ts`. Avisar antes de tocar no território da outra; no DEV_LOG só acrescentar linhas.

### Contagem de draw calls (estimativa pelo código; confirmar no overlay de dev)

| Cena | Antes | Depois | Observação |
| :--- | ---: | ---: | :--- |
| Founders City | ~900–1.200 | ~750–1.000 | Removidos ~345 (faixas ~96, postes 64, árvores 88, skyline ~97); adicionados ~42 (68 prédios, ~300 props) + 4 carros de tráfego (~35 cada). |
| Hubs internacionais | ~300–500 | +10–20 | Cenário inteiro do hub é mesclado/instanciado. |
| Sombra | — | — | Frustum menor (60×60) ⇒ menos objetos no shadow pass perto do jogador. |

---

## Problemas conhecidos / riscos

- Visual não verificado em navegador pelo agente (sem screenshots). Valores de luz foram calibrados
  por raciocínio: conferir se algum hub ficou escuro/estourado e ajustar só em `Atmosphere.ts`.
- Prédios procedurais da cidade são caixas alinhadas aos eixos; colisores são AABB (ok para jogo).
- Props do HubDressing podem se sobrepor entre si em alguns pontos (pinheiro dentro de chalé
  distante etc.) — puramente cosmético, longe do jogador.
- Courchevel/Moscou/Shenzhen: névoa reduzida para mostrar o fundo; conferir se o clima ficou bom.
- Água (`updateAmbientWorldFX`) chama `computeVertexNormals()` todo frame — custo de CPU nos hubs
  litorâneos. Candidato a otimização (shader ou normais aproximadas).
- Teclas E/F são ouvidas em dois lugares (World3D e main.ts); há debounce, mas vale unificar.
- Bundle JS ~930 kB (aviso do Vite). Code-split dos modais seria possível.

---

## Fila de próximas tarefas (ordem de prioridade)

1. **Feedback de ganho no HUD:** "pulse" no caixa quando sobe/desce, tooltip nas métricas
   (MRR, Valuation, Clout, Guanxi), tela de carregamento enquanto o mundo 3D monta.
2. Modais: refatorar o CSS injetado para usar tokens (hoje só a estrutura comum foi harmonizada);
   `LocationModals.refresh` recria o corpo a cada 350 ms (mesmo problema que o HUD tinha).
3. **Pedestres ambientes** na cidade (NPCs andando nas calçadas; rigs simples com materiais compartilhados).
4. **Cache de materiais** (`polyMat` com cache por parâmetros) para os landmarks — cuidado:
   `clearGroup` descarta materiais; materiais cacheados precisam ser excluídos do dispose.
5. Modelos: carros/personagens com proporções melhores; transições de câmera ao trocar de hub
   (fade/zoom de chegada).
6. Água: trocar `computeVertexNormals()` por frame por shader ou normais analíticas.
7. Fase 2 (ver prompt): MMORPG (`fetchWorldState`, macro eventos), aluguel atrasado, etc.

---

## Checklist de teste manual no navegador

- [ ] Cidade: céu sem "emenda" com a névoa no horizonte; vidro das torres reflete o céu.
- [ ] Sombras nítidas perto do jogador; andar/dirigir não faz a borda da sombra tremer.
- [ ] Rússia/Shenzhen/Ibiza: janelas das torres acesas (emissivas); não ficou escuro demais.
- [ ] Courchevel: neve não estourou para branco puro.
- [ ] Singularidade (botão 🌌 AGI): céu roxo, janelas da cidade acendem, reflexos mudam.
- [ ] `npm run dev`: overlay de FPS/draw calls aparece no topo central.
- [ ] HUD: passar o mouse nos botões não "pisca"; clicar rápido em Celular/Mapa/Rank sempre abre.
- [ ] HUD: barras de XP/energia/estresse deslizam suavemente; números do caixa não "tremem".
- [ ] Prompt "[E] Entrar em …" aparece/some ao se aproximar dos landmarks; clicável.
- [ ] Em 1366×768: HUD não se sobrepõe; minimapa menor; modais cabem na altura com rolagem.
- [ ] Modais: textos legíveis (nada < 11px); Tab mostra anel de foco; Esc/clique fora fecha.
- [ ] Toasts: cores por tipo (verde sucesso, âmbar alerta, vermelho erro); spam de ESPAÇO com
      burnout agrupa em "×N"; nunca mais de 4 na tela; clique fecha.
- [ ] Cidade: andar/dirigir até o anel externo (±48) pelos conectores Sul (x=0) e Oeste (z=0);
      prédios dos 4 distritos têm colisão; carros parados bloqueiam; janelas não esticam.
- [ ] Minimapa mostra o anel externo e o cinturão de distritos.
- [ ] Build de produção (`npm run build && npm run preview`): botões Nv.30/AGI NÃO aparecem.
- [ ] Cada hub internacional: girar a câmera 360° — não deve haver "borda do mundo"/vazio.
- [ ] Courchevel: Alpes no horizonte; teleférico com pilones apoiados no chão.
