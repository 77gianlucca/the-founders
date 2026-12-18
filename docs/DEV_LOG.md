# THE FOUNDERS — DEV LOG (memória entre execuções)

> Leia isto PRIMEIRO. Continue da "Fila de próximas tarefas". Atualize ao fim de cada ciclo.
> Plano de longo prazo (design fechado, fases 5 a 12, decisões pendentes): `docs/PLANO_MESTRE.md`.
> Validação: `npm run build` (tsc + vite). Nunca `npm run dev` no agente (não termina).
> Lógica de jogo sem navegador: `npx esbuild tools/sim-headless.ts --bundle --platform=node --outfile=/tmp/sim.cjs && node /tmp/sim.cjs`
> (simula jogo novo, ticks, contratações, Dilema do Prisioneiro, save antigo e Prestige).
> Ritmo da partida inteira: `npm run sim:playthrough` (dois perfis de jogador; `PACING='{"xpExp":2.5}'`
> sobrescreve botões de `systems/Pacing.ts`, `SIM_SECONDS` limita a duração, `SIM_QUESTS=1` lista missões).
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
- **Sistemas de jogo** ficam em `src/game/systems/`: `WorldSync` (rede/evento macro, estado de sessão,
  NÃO vai para o save), `Rent` (aluguel + strikes), `TrustLedger` (PD repetido), `Payroll` (burn + funil).
  `state.ts` continua sendo a fachada (tickState/computeEconomy chamam os sistemas).
- **Economia líquida x bruta:** `ComputedEconomy.totalCashPerSec` = bruto (base de MRR/valuation);
  `netCashPerSec` = bruto − `burnPerSec` é o que entra no caixa (tick e HUD).
- **Notificações do jogo:** resultados de `state.ts` trazem `title` em texto puro + `NoticeMeta`
  (`icon` = nome de ícone, `tone`). Nunca emoji em texto novo.
- **Saves:** `loadState` faz `{...base, ...parsed}` + sanitização campo a campo. Campo novo = default em
  `createInitialState` + sanitizar no load (ver `rentStrikes`, `trust`).
- **Geração procedural do mundo:** `src/world/BuildKit.ts` (BoxBatch = caixas mescladas com UV em
  unidades de mundo; `makeInstanced`; `mergePainted` = props multi-cor com cor por vértice; PRNG
  `mulberry32` com seed fixa). `CityDistricts.ts` = cidade (lotes, anel externo, props);
  `HubDressing.ts` = cenário dos hubs internacionais. Regra: nada novo com `new Mesh` por objeto
  repetido — use instância ou BoxBatch.
- **Layout da cidade:** anel interno ±28, anel externo ±48, cinturão de lotes |c| 34–43.6, fileira
  externa |c| 53–63.6, skyline decorativo r 76–96. Reservas: Jato (norte, |x|<~15), Data Center
  (leste, |z|<~14), conectores Sul/Oeste. Distritos: NO Financeiro, NE Neon, SO Residencial, SE Comercial.
- **Hubs:** cenário sempre FORA da área jogável e sem colisores. Chão distante com topo em y=-0.06.
- **Design system v2 (identidade "hacker urbano + IA"):** `src/styles/theme.css` (importado em
  `main.ts` logo após `main.css`). Tokens `--hx-*`: base escura translúcida, 1 acento de info
  (`--hx-accent`/`--hx-accent-rgb`) + alerta magenta-vermelho (`--hx-alert`), `--hx-money` (verde-
  ácido), `--hx-warn`. Fontes: `--hx-font-mono` (JetBrains Mono → SF Mono/Menlo) para dados,
  `--hx-font-title` (Space Grotesk em CAIXA ALTA com tracking) para títulos. Formas: `.hx-panel`
  (chanfro via clip-path + colchetes nos cantos + diagonais), `--hx-chamfer`/`-sm`/`-xs`.
  **Atenção:** `--hx-chamfer*` é resolvido no `:root`; sobrescrever `--hx-cut` num elemento NÃO
  muda o polígono — crie outro token. Animações: `.hx-glitch-in` (220 ms, steps), `.hx-kbd`
  (keycap), scanlines + vinheta em `#game-canvas-container::after`.
- **Eras da interface:** `Hud.update` grava `<html data-era="raw|product|singularity">`
  (`computeEra` em `Hud.ts`): raw = início (verde terminal, scanline/glitch fortes); product =
  1ª rodada VC ou Nv.14+ (ciano limpo); singularity = Singularidade iniciada ou Nv.40+ (violeta,
  borda neural pulsando). Só visual; o celular usa a mesma era no papel de parede.
- **Ícones:** `src/ui/icons.ts` — `icon(name, {label?})` (string SVG), `iconEl()` (DOM), grade
  24×24, traço 1.6, pontas quadradas, `currentColor`, pontos cheios com `class="f"`. ~130 ícones,
  um por conceito (cash, mrr, valuation, clout, guanxi, energy, stress, xp, bodyguard, hatWhite/
  Grey/Black, home, hq, car, club, datacenter, jet, phone, globe, trophy, cyber, agi, singularity…).
  `iconizeHtml(html)` é a **rede de segurança**: troca emoji legado por ícone no texto e remove de
  atributos. Todos os modais passam o HTML final por ela; toasts/etiquetas/flutuantes usam
  `stripEmoji`. `★ ☆ → •` NÃO são emoji (tipografia). Texto novo: use `icon()` direto, sem emoji.
- **HUD v2:** `src/ui/Hud.ts` + `src/styles/hud.css` (prefixo `hx-`). Mesma API/contrato da v1
  (DOM montado uma vez, `setText`/`setIcon` só escrevem se mudou). As classes antigas `.gta-*`,
  `.stat-pill` etc. em `main.css` ficaram órfãs (limpeza pendente). Etiquetas 3D (`main.ts#
  formatLabelHTML`) também estão em `hud.css` (`.wl*`): compactas, perfil escaneado do NPC perto.
- **Celular [TAB]:** `src/ui/PhoneShell.ts` (moldura, status, tela inicial, notificação) +
  `src/styles/phone.css`; integrado em `LocationModals` no modo `'phone'` (`phoneApp`,
  `navigatePhone`, `renderPhoneApp`). Apps reaproveitam os renderers dos locais (HQ/Império/Casa/
  Garagem/Club) e os mesmos handlers `data-*`. Atalhos: `data-action="open-travel|open-rank|
  open-cyber"` (`onOpenCyber` é callback opcional). Teclado: listener em **captura** no window —
  Esc volta/fecha, setas navegam, teclas de movimento não chegam ao World3D. Toasts disparados
  de dentro do celular viram notificação no aparelho (`LocationModals.toast`). Classe de animação
  sobrevive ao refresh por 450 ms (`setPhoneAnim`) para o patch não cortá-la.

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
| 2026-12-17 | `fe07dc5` | **ui:** design system v2 (theme.css, eras raw/product/singularity), conjunto de ícones SVG (icons.ts), HUD reescrita sem emoji (hud.css), etiquetas 3D estilo perfil escaneado. |
| 2026-12-17 | `8791d48` | **ui:** celular de verdade no [TAB] (PhoneShell.ts/phone.css): moldura, ilha, hora/sinal/bateria(=energia), widget, 8 apps + dock, Voltar, Esc/setas, sobe/desce, notificações no aparelho. |
| 2026-12-17 | `6c6fef6` | **ui:** zero emoji na tela — toasts com ícone e visual v2; todos os modais via `iconizeHtml`; alerta de invasão/prisão e transição de hub sem emoji. |
| 2026-12-17 | `3c5e43c` | **fix:** ★/☆ excluídas do regex de emoji. |
| 2026-12-17 | `4b2f04c` | **ui:** modais no visual v2 (`src/styles/modals.css`): cartão chanfrado com colchetes, abas/botões/pílulas no acento da era; glitch no overlay. |
| 2026-12-17 | `49b89b9` | **ui:** boot estilo terminal (index.html: log linha a linha, barra segmentada) e cortina de viagem v2. |
| 2026-12-17 | `58b5d24` | **ui:** minimapa chanfrado; paleta da cidade segue a era. |
| 2026-12-17 | `0eeb11e` | **ui:** etiquetas 3D por proximidade (`LabelData.dist`, `LABEL_RANGE` em main.ts) e "mira" (rival no centro → RIVAL ESCANEADO). Títulos de labels sem emoji no World3D. |
| 2026-12-17 | `6e53aae` | **ui:** era Singularidade — toasts "se escrevem" token a token com cursor. |
| 2026-12-17 | `69e1f74` | **fix:** botões de ação da HUD numa linha (rótulos só no tooltip; Celular rotulado em ≥1600px). |
| 2026-12-17 | `7699d54` | **visual:** `src/world/DataGrid.ts` — rede de dados neon (pacotes nas ruas + uplinks) na cidade durante a Singularidade. +1 draw call só quando ativa. |
| 2026-12-17 | `aabc1cc` | **ui:** sparkline do caixa ao vivo (~30 s, 86 amostras) ao lado do MRR/s na HUD. |
| 2026-12-17 | `19a5247` | **ui:** `ToastManager.push(title, msg, { icon, tone })`; `pushToast` de main.ts com ícone/tom explícitos — main.ts sem emojis no código. |
| 2026-12-17 | `7436def` | **ui:** acento azul fixo da v1 (`#38bdf8`/`#7dd3fc`/`rgba(56,189,248)`) nos `<style>` dos modais trocado por `--hx-accent`/`--hx-accent-rgb`. Cores semânticas mantidas (white hat, polícia, dificuldade, ícones do celular). |
| 2026-12-17 | `c2970c4` | **fix:** sparkline com no máximo 1 amostra/300 ms (renderHUD também roda a cada ação). |
| 2026-12-17 | `7b2d3f1` | **visual:** `World3D.setEraAccent` — anel do jogador e marcador de clique na cor da era; braços dos personagens +8 cm. |
| 2026-12-17 | `d69188c` | **ui:** CSS órfão da HUD v1 removido de `main.css` por análise de seletores (224 regras + 10 keyframes; 2970→973 linhas). |
| 2026-12-17 | `b6a6b42` | **ui:** zero emoji no código-fonte. Modais usam `icon()` explícito; `data.ts` guarda nomes de ícone; `state.ts` devolve títulos em texto puro + `NoticeMeta` (`icon`/`tone`); `ToastOpts` passado por LocationModals/Cyber/celular. |
| 2026-12-17 | `f078df2` | **ui:** neutros slate (azulados) da v1 nos modais → tokens v2 (`--hx-text-soft`, `--hx-neutral-rgb`, `--hx-bg-rgb`, `--hx-raised-rgb`, `--hx-hover-rgb`). |
| 2026-12-17 | `9048b6c` | **visual:** `src/world/CharacterRig.ts` — personagens com tronco em V, pélvis, coxa/canela, braço/antebraço, cabeça com queixo, orelhas/nariz/sobrancelhas; partes animadas mescladas com cor por vértice (~23 → ~7 draw calls/personagem). |
| 2026-12-17 | `3a3605c` | **perf:** `BuildKit.mergeStaticByMaterial` — carros (~59 → ~26 draw calls), SUVs e iates mesclados por material, visual idêntico. |
| 2026-12-17 | `7f2a35f` | **fix(ui):** revisão de estabilidade (data-action no patch, blur do celular ao fechar, rAF da negociação, timer do Espaço, foco no banner de invasão). |
| 2026-12-17 | `8c947a5` | **fix:** com modal aberto, WASD/E/F não agem no mundo (`World3D.setInputBlocked`, chamado por main.ts todo frame). |
| 2026-12-17 | `031832c` | **visual:** carroceria/cabine dos carros com arestas chanfradas e tumblehome (`BuildKit.chamferBoxGeometry`, mesmas dimensões externas). |
| 2026-12-17 | `5afd0b0` | **mmo:** `src/game/systems/WorldSync.ts` — evento macro na economia (`mrrMult` no globalMult; `gpuCostMult` nas verticais de compute e no boost), ranking global + Feed da Rede no Rank, chip de rede na HUD, backoff offline. |
| 2026-12-17 | `1410b43` / `ab129ee` | **sistema:** aluguel extraído para `systems/Rent.ts`; atrasos viram strikes (aviso 1/3, despejo no 3º). Save: `rentStrikes`. |
| 2026-12-17 | `bbee7f3` | **sistema:** Singularidade absorve rivais (sem invasões de rivais, Central de Invasões bloqueada, rivais violeta "ABSORVIDA"). |
| 2026-12-17 | `595a070` | **sistema:** `systems/TrustLedger.ts` — Dilema do Prisioneiro repetido com 4 frequentadores (TFT/Grim/Generoso/Oportunista), Trust score, Margem Predatória. Save: `trust`. |
| 2026-12-17 | `01308be` | **sistema:** `systems/Payroll.ts` — burn superlinear do time (líquido no caixa) + funil SDR→Closer no HQ. |
| 2026-12-17 | `f2d1ea7` | **sistema:** `systems/Valuation.ts` — múltiplo com crescimento MoM (EMA, teto 8%/mês → +24%) e Φ_macro [0.7, 1.4]. Save: `growth`. |
| 2026-12-17 | `2af42d8` | **sistema:** `systems/Legacy.ts` — Legacy Points no Prestige + 5 perks permanentes (aba Skills). Ledger e legado sobrevivem ao Prestige. Save: `legacy` (retroativo 500 LP/ciclo). |
| 2026-12-17 | `8837c5c` | **balance:** carência de aluguel < Nv. 3 e despejo na kitnet sem cortar energia (achado da simulação headless `tools/sim-headless.ts`). |
| 2026-12-17 | `e2af0fd` | **sistema:** `systems/Hats.ts` — Hat muda a mesa de negociação (White +6 confiança; Grey +10% recompensa; Black -6 confiança e +25% recompensa). Listado nos cards de doutrina. |
| 2026-12-17 | `760d922` | **micro-loop:** `systems/Flow.ts` — faixas de combo (Aquecendo → Flow 1.5x [5] → Hyperfocus 2x [10] → 10x Engineer 3x [20]), commit crítico 8% (×5 cash, ×2 XP) com pity de 20 cliques. `SoundFX` (existia, nunca era usado) ligado: clique com tom subindo na pentatônica, crítico, subida de faixa, level up, viagem. Tecla [N] liga/desliga (`soundEnabled`). Save: `critPity`. |
| 2026-12-17 | `d2605c6` | **sistema:** `systems/FoundationModel.ts` — Laboratório de Foundation Models no Data Center: 5 gerações (7B → 10T MoE) treinadas com 80% do FLUXO de PF/s (o estoque continua para o boost AGI); cada geração dá MRR ×1.08–1.35 (acumula), valuation e +12% na convergência. UI: grade de racks (acende/pisca ao treinar), escada G1–G5, curva de loss em SVG, ETA. Save: `model`. Pacing (sim): G1 ~42 s, Frontier ~9 min. |
| 2026-12-17 | `49df2e8` | **fix:** toast do 10x Engineer com intervalo mínimo de 60 s. |
| 2026-12-17 | `c20f89f` | **negociação:** `systems/DealClose.ts` — rodada de Fechamento: Proposta segura (0.85x, +3 reputação), Preço de tabela (1.0x, contraproposta 0.92x) e Âncora alta (1.45x, contraproposta 0.8x, -3 reputação na recusa); chance de aceite visível (confiança, paciência, dificuldade). Sair no fechamento assina a segura. Atalhos 1/2/3 e Enter. Último emoji (⏳) trocado por ícone. |
| 2026-12-17 | `5c2e2fa` | **fix:** E/F só em main.ts e sem auto-repeat (antes World3D e main.ts ouviam; segurar F alternava o carro ~5x/s). |
| 2026-12-17 | `520082d` | **build:** `vite.config.ts` com Three.js em chunk próprio (520 kB) + jogo (568 kB); `chunkSizeWarningLimit` 650. Próximo passo se crescer: lazy-load dos modais. |
| 2026-12-17 | `4736f5d` | **conteúdo:** 2º NPC de Florianópolis — Helena Zanatta (Fundo Maré Azul, clima/oceano): MRV auditável, dados da cooperativa com veto e participação, capital por marcos. |
| 2026-12-17 | `580a7c2` | **mmo:** lançamento de Foundation Model publicado no Feed da Rede. |
| 2026-12-17 | `1f0f1ed` | **fix (revisão):** a reputação da âncora só conta no 1º fechamento com cada NPC (repetir deal com "Proposta segura" levava o Trust a 100 e sobrevivia ao Prestige). |

> **Fim da sessão "mundo/jogo" (2026-12-17):** a outra sessão encerrou; a divisão de território
> deixou de valer. Próximas execuções podem mexer em qualquer arquivo seguindo as regras do prompt.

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

## Fase 3 — Gamificação, ritmo e retenção (2026-12-17)

Commits: `fb9ca31` ritmo · `9439672` missões · `7a51989` onboarding · `828f9d4` conquistas ·
`564f54c` dilemas + Nêmesis · `4181dbd` desafios · `351a004` performance.

**Ritmo medido por simulação** (`tools/sim-playthrough.ts`, seed fixa):

| Marco | Ativo (4 toques/s) | Casual (1,5 toques/s) |
| :--- | ---: | ---: |
| Nível 10 | 4m06s | 12m31s |
| Rodada Seed | 4m28s | — |
| Nível 20 | 24m | — |
| Singularidade | 1h36m | 2h32m |
| Burnout / descanso forçado em casa | 0 / 0 | 0 / 0 |
| Tempo passeando para aliviar estresse | 33% | — |
| Dilemas / ataques do Nêmesis | 18 / 4 | 29 / 0 |

Antes do ajuste a Singularidade saía em 1m30s. Os botões ficam todos em `systems/Pacing.ts`
(XP por nível `100·n^2.6`, XP de compra ×0,15, renda passiva ×0,15, ARR→valuation ×0,05,
custo extra +0,2 por unidade).

**Sistemas novos** (`src/game/systems/`):
- `Pacing.ts`: curva de XP, sprint (energia 1,2 / estresse 0,25 por toque) e alívio de estresse
  (parado em pé 0,9/s, passeando ou dirigindo 1,6/s, mais com casa melhor).
- `Recovery.ts`: café, energético e academia na tela da Casa; preço em segundos de receita.
- `Quests.ts` + `ui/QuestsApp.ts`: 23 missões principais em 4 atos + epílogo, secundárias (NPC e
  economia). Objetivo sempre visível na HUD (painel OBJETIVO, que abre o celular).
- `Onboarding.ts`: coach dos primeiros minutos (andar → codar → celular → objetivo) e HUD
  progressiva (rank no nv. 3, cyber no 6, mapa e métricas extras no 10; veteranos veem tudo).
- `Achievements.ts` + `ui/FeatsApp.ts`: 25 conquistas, títulos (chip na HUD) e cosméticos
  (6 pinturas de carro, 4 temas de celular). Sobrevivem ao Prestige.
- `Dilemmas.ts` + `ui/InboxApp.ts`: app Mensagens. 13 dilemas com duas escolhas e custo real
  (caixa, MRR permanente, clout, calor do governo, confiança, rivalidade). Um por vez, a cada
  4–6 min a partir do nv. 5; o próximo só chega depois de responder.
- `Nemesis.ts`: rival fixo por save (escolhido pelo nome da startup no nv. 3). Valuation corre junto
  com o seu; ultrapassar dá clout e irrita (histerese de 8%). Rivalidade sobe com traições no Club
  Zero, com ultrapassagens e com dilemas; tem piso que sobe com o nível (até 50). Acima de 60 ataca
  (invasão com o nome dele) a cada 8–12 min; provoca no feed a cada 5–8 min.
- `Challenges.ts`: 3 desafios diários + 2 semanais, sorteados pela data e pela startup. Sem streak:
  ficar dias fora não tira nada; o progresso é medido desde o início do período.
- `World3D.adaptQuality`: abaixo de 40 FPS reduz a resolução interna e refaz as sombras a cada 2
  frames; sobe de volta acima de 57 FPS. Em dev, `window.__world` permite medir a cena.

**Convenções desta fase:**
- Campo novo no save: default em `createInitialState`, sanitizar em `loadState`, preservar em
  `startGameWithStarter`/`triggerPrestigeCycle` se for progresso de conta (feats, challenges).
- Recompensas e custos de dinheiro em **segundos de receita bruta** (`incomeSeconds`), para pesar
  igual no começo e no fim do jogo.
- Eventos periódicos (dilemas, Nêmesis, desafios, missões) rodam em `main.processQuests()` a cada
  0,35 s e anunciam por toast; a simulação chama as mesmas funções.

---

## Fase 4 — Carreira longa: Exit e eras da IA (2026-12-18)

Meta de design: Singularidade em ~6–8 semanas de jogo regular, não em 2 h.
- `systems/Convergence.ts`: o Prestige virou **Exit** (celular → Carreira, a partir do nível 20,
  confirmação em dois cliques). Cada Exit dá Legacy Points e **Convergência AGI**, que nunca zera.
- 4 eras (SaaS 0 · IA Generativa 250 · Compute 1.100 · AGI 9.000 pontos). Cada era libera
  verticais e destinos; o Projeto Singularidade só existe na Era AGI.
- Multiplicador de carreira: +10% por Exit e ×1,5 por era (antes ×2 por ciclo, explodia).
- Saves antigos: a era mínima sai do que a startup já possui (nada fica trancado).
- Ritmo (`SIM_CAREER=1 npm run sim:playthrough`, só tempo ativo, sem ganho offline ainda):
  ativo Singularidade em ~32 h (IA Gen 6 h, Compute 16 h, AGI 32 h); casual ~40 h.
  Pacing: `xpExp` 2,85, `costGrowthBonus` 0,4, `passiveCashMult` 0,12.
- Próximo: ganho offline + bônus de supervisão na base; depois mural/missões de rua com carga.
  Ambos mudam a economia, então a calibragem da carreira deve ser refeita junto.

---

## Fase 5 — Loop Base e Rua (2026-12-18)

Commit `2d066c3`. Sistema em `src/game/systems/Street.ts` (sem tela), app `src/ui/StreetApp.ts`.

- **Ganho offline:** `applyOffline` credita o tempo desde `street.lastSeen` (60% da receita líquida
  sem supervisão, até 8 h; sala Operações 24h leva a 92% e 24 h). Roda no carregamento e quando a
  aba volta a ficar visível (`visibilitychange`). Relatório em aviso de 14 s, 2,6 s após carregar.
  Depois de 4 h fora: as 3 próximas entregas pagam em dobro.
- **Supervisão:** enche em 15 min na base (HQ ou casa, raio 9), esvazia em 10 min fora. Receita
  +50% cheio; Sala de Servidores +10 pontos por nível.
- **Mural:** 3 missões em `STREET_SPOTS` (12 pontos sobre as ruas), renova a cada 10 min. Abre no
  nível 2. Chegar a 4 unidades do ponto abre a Rua no celular com 3 abordagens (segura 92%, ousada
  60% com +1 raridade, Hat: Black hackeia com +8 de calor, White gasta mais energia, Grey paga 50% a
  mais). 8 de energia por tentativa.
- **Carga:** raridade 68/24/7/1 com garantia de épica a cada 12. Mochila 2 a pé, 3 a 7 com carro.
  Entrega automática na base: dinheiro (segundos de receita × raridade), XP e estoque para salas.
- **Salas:** Vendas (+10% receita/nível), Servidores, Laboratório (+12% XP/nível), Operações 24h.
  Custo do nível n: 2n da carga certa + caixa. Recomeçam no Exit.
- **Dev:** `?slot=nome` na URL usa um save separado (só em desenvolvimento).
- **Simulação:** perfil ativo sai para a rua depois de 4 min na base; casual fica na base.
  `SIM_STREET=0|1` força. Resultado (3 h, ativo): com rua +58% de valuation, 18% do tempo na rua,
  15 salas. Carreira: Singularidade em ~29h50 (ativo) e ~38h45 (casual). A simulação ainda não
  modela sessões com tempo offline; recalibrar a carreira quando modelar (Fase 5.7).
- **Falta na Fase 5:** Espaço vira Campanha depois do 1º escritório; equipe de campo e chefes;
  tutorial do novo loop; recalibração. Visual 3D dos pontos e salas: ver `docs/CODEX_3D.md`.

## Fases 6–7 — Campanha, segurança por preparação e cenários (2026-12-18)

- **Campanha de lançamento [G]** (`systems/Street.ts`): substitui o "spam de Espaço" como pico
  ativo. +50% de receita por 30 s, recarga de 4 min, abre com o 1º escritório. Botão no dock.
- **Equipe de campo**: com 3+ pessoas no time, uma missão do mural pode ir sem o jogador.
  Leva 5 min + 8 s por unidade de distância da HQ, 75% de chance, rende 60%; anda com o jogo
  fechado e entra no relatório de retorno. Vagas: 1, +1 com Ops nv.3, +1 com Vendas nv.3.
- **Segurança por preparação** (`systems/Security.ts`): ataque rival sem resposta se resolve
  sozinho. Vetor (DDoS, phishing, infiltrado) contra postura (firewall, honeypot, auditoria),
  mais a mitigação dos itens. Cofre = 5 min de receita bruta, nunca roubado; perda máxima de 10%
  do caixa exposto. Multas da PF também respeitam o cofre. Responder ao alerta continua valendo.
- **Cenário de mercado** (`systems/Scenario.ts`): depois de cada Exit, 3 cenários sorteados para
  escolher no app Carreira (Boom, Crise de crédito, Regulação, Guerra de GPUs, Inverno, Bolha).
  Mudam receita e custos de time/produto; os difíceis pagam mais Convergência.
- **HUD**: layout de celular (≤640 px) sem sobreposições; barra de atalhos numa linha em
  1366×768; Carreira na primeira linha do celular.

## Problemas conhecidos / riscos

- Visual não verificado em navegador pelo agente (sem screenshots). Valores de luz foram calibrados
  por raciocínio: conferir se algum hub ficou escuro/estourado e ajustar só em `Atmosphere.ts`.
- Prédios procedurais da cidade são caixas alinhadas aos eixos; colisores são AABB (ok para jogo).
- Props do HubDressing podem se sobrepor entre si em alguns pontos (pinheiro dentro de chalé
  distante etc.) — puramente cosmético, longe do jogador.
- Courchevel/Moscou/Shenzhen: névoa reduzida para mostrar o fundo; conferir se o clima ficou bom.
- Draw calls da cidade ainda ~430–480 (168 objetos projetam sombra). A qualidade adaptativa
  compensa em máquina fraca; o próximo ganho real é instanciar props repetidos dos distritos.
- Dilemas e Nêmesis não têm teste em navegador de ponta a ponta para o ataque (só simulação).
- Teclas E/F são ouvidas em dois lugares (World3D e main.ts); há debounce, mas vale unificar.
- Bundle JS ~930 kB (aviso do Vite). Code-split dos modais seria possível.

---

## Fila de próximas tarefas (ordem de prioridade)

> **Fase 3 concluída (2026-12-17).** Fase 2 concluída (2026-12-17). Itens abaixo são melhorias seguintes, não pendências do plano.
> Fase 1 concluída. Fase 2 (feitos: MMO/WorldSync, aluguel, Singularidade absorve
> rivais, Trust Ledger/Tit-for-Tat, burn + funil SDR/Closer).

1. ~~Valuation~~ e ~~Legacy Points~~ (feitos).
3. ~~Hats na negociação~~ e ~~micro-loop~~ (feitos).
5. ~~Data Center / Foundation Model~~, ~~fechamento por âncora~~, ~~E/F~~, ~~chunk do three~~ (feitos).
6. Ideias seguintes: mais NPCs/rodadas por hub (variedade); lazy-load dos modais; depreciação de GPU;
   eventos de lançamento de modelo no feed da rede (`postDealToFeed`).

## Checklist de teste manual no navegador

### Fase 3 (gamificação)
- [ ] Jogo novo: coach mostra andar → codar → celular → objetivo; "pular" some com ele.
- [ ] Painel OBJETIVO no canto superior esquerdo; clicar abre Missões; ao completar, toast + recompensa.
- [ ] Rank/cyber/mapa aparecem só ao desbloquear, com pulso e toast "Desbloqueado".
- [ ] Casa: botões de café/energético/academia recuperam energia e estresse.
- [ ] Missões: desafios de hoje e da semana com barra de progresso; selo do ícone conta os pendentes.
- [ ] Mensagens (nv. 5+): dilema chega com toast; cada botão mostra o efeito; escolher mostra o
      resultado e entra no histórico.
- [ ] Cartão do Nêmesis: valuation dos dois, humor e barra de rivalidade.
- [ ] Conquistas: equipar título muda o chip da HUD; pintura troca a cor do carro; tema muda o celular.
- [ ] Janela com ~460 px de altura e 1366×768: celular inteiro na tela, com rolagem interna.

### Fase 2 (sistemas)
- [ ] Data Center (Nv. 36+, com "Criar IA do Zero"): seção "Laboratório de Foundation Models" com racks
      acesos, escada G1–G5 e botão "Treinar <Startup>-1 · 7B". Ao treinar: racks piscam, curva de loss
      desenha, ETA conta; ao terminar, toast "Modelo treinado" + som + texto grande na tela.
- [ ] Negociação: após a última rodada com confiança ≥ 65 → "Ir para o Fechamento" → 3 âncoras com % de
      aceite; teclas 1/2/3 escolhem opções e Enter avança. Esc no fechamento assina a proposta segura.
- [ ] Segurar F perto do carro: entra/sai uma vez só.
- [ ] Micro-loop: segurar o ritmo no [ESPAÇO] → botão Claude Code mostra "Flow · 1.5x" (verde),
      "Hyperfocus · 2.0x" (âmbar), "10x Engineer · 3.0x" (rosa pulsando) e toast "Modo 10x Engineer!".
      De vez em quando aparece "COMMIT CRÍTICO ×5" dourado com som de moeda (nunca mais de 20 cliques sem).
      O clique soa mais agudo conforme o combo sobe; [N] alterna "Som ligado/desligado" (dica "N som/mudo").
- [ ] Hats: White Hat começa a negociação com +6 de confiança; Black Hat com -6, mas o deal rende +25%.
- [ ] HQ › VC: pílula "Crescimento x%/mês (+y% no múltiplo)" sobe quando o MRR cresce mês a mês;
      com servidor em "Sand Hill Road Frenzy", pílula "Mercado +20%" e valuation maior.
- [ ] Singularidade: card "Legacy Points no Exit +N LP". Após o Prestige, aba Skills mostra
      "Legado do Serial Founder" com 5 perks; comprar debita LP, toast "Legado: …"; Capital Anjo dá
      +$5K na hora; Rotina de Founder aumenta a energia máxima; Warm Intros aparece como
      "Reputação +N" na negociação. Trust Ledger continua após o Prestige.
- [ ] Começo de jogo: deixar o aluguel atrasar antes do Nv. 3 → toast "Aluguel atrasado" (carência),
      sem contador na HUD.
- [ ] Sem servidor: chip "OFFLINE" na HUD (cinza); Rank mostra aviso "Rede offline"; nada quebra;
      console não fica cuspindo erro a cada 4 s (backoff de 30 s).
- [ ] Com `npm run server`: chip "REDE · MRR +25%" (ou GPU +30%) com tooltip do evento; toast
      "Evento global: …" ao conectar/mudar; Rank lista founders da rede (pílula REDE) e o Feed.
      Em "Escassez de GPUs", verticais Chips/Data Center/Foundation/Singularidade ficam 30% mais caras.
- [ ] Aluguel: deixar o caixa < aluguel por 1 mês → toast "Aluguel atrasado (1/3)", HUD "ALUGUEL 1/3";
      2º mês → "Aviso de despejo (2/3)" (-5 Clout); 3º → "DESPEJADO!" e volta uma residência
      (na kitnet: só estresse e -10 Clout; abaixo do Nv. 3 há carência, sem strike). Pagar um mês zera o contador.
- [ ] Singularidade (botão AGI em dev): rivais no mundo ficam violeta, etiqueta "AGI" e
      "… • ABSORVIDA", falas novas; botão de invasão vira "Rivais absorvidos pela sua AGI".
- [ ] Club › Mesa Secreta: mostra "Na mesa" (@handle), perfil, memória, Trust x/100 e histórico CD/DC;
      trair alguém que cooperou → "Margem Predatória" e Term Sheets no HQ com "+2 reputação".
      Voltar ao mesmo rival (a cada 4 rodadas): Tit-for-Tat (@thiago.uno) devolve a sua jogada.
- [ ] Negociação: com Trust alto aparece "Reputação +N" ao lado de Confiança e a barra começa maior.
- [ ] HQ › Time: barra do funil; com muitos SDRs e poucos Closers aparece o aviso de gargalo; pílula
      "Burn do time" vermelha. HUD mostra líquido/s (tooltip com bruto e burn).

### Revisão de estabilidade / Fase 1 final (execução 2026-12-17, parte 2)
- [ ] Modais: textos secundários em cinza-esverdeado (não mais azulado); hierarquia de títulos/
      corpo/legenda legível; nada "sumiu" (contraste).
- [ ] Ícones nos modais: botões "Requer Nível", "Lançar Vertical", "Expandir", abas do HQ, pílulas
      de dificuldade/estrelas; NENHUM texto de marcação SVG aparecendo cru (`<svg ...`) em botões.
- [ ] Toasts: ícone certo e cor certa — prisão (sirene/vermelho), multa (balança/âmbar), invasão
      bem-sucedida (caveira/verde), Club (bola/neutro), Dilema do Prisioneiro (aperto de mão/
      adaga/escudo/fogo). Falha em "Leilão VC" e "Segurança" agora âmbar.
- [ ] Celular: comprar algo dentro de um app → notificação do aparelho com o ícone do evento
      (não mais um sino genérico).
- [ ] Personagens: silhueta em V, joelho/cotovelo aparentes, cabeça menor com orelhas/nariz;
      pés no chão (sem afundar/flutuar); animação de andar sem atravessar o corpo; guarda-costas
      maiores com óculos e ponto vermelho na orelha; relógio do jogador brilha no pulso esquerdo.
- [ ] Overlay de dev: draw calls da cidade caíram bem (personagens ~-16 cada, carros ~-33 cada).
- [ ] Carros/SUVs/iates idênticos ao antes (nada faltando: escada do Uno, aerofólios, lanternas
      acendem ao frear, fachos de farol).
- [ ] Com Cyber/Mapa/Negociação/Casa abertos, WASD/E/F não fazem nada no mundo; ao fechar,
      anda normalmente (sem ficar "andando sozinho").
- [ ] Segurar Espaço: botão do Claude Code fica afundado sem piscar.
- [ ] Celular: fechar com Tab e apertar Enter logo depois não abre app.

### UI v2 (sessão Identidade visual)
- [ ] HUD: painéis chanfrados com colchetes nos cantos; caixa verde-ácido grande à direita;
      MRR/s embaixo; 4 métricas com ícone (VAL/CLOUT/GUANXI/ESCOLTA); energia/estresse finos.
- [ ] Nenhum emoji em lugar nenhum: HUD, celular, modais (Casa, HQ, Garagem, Club, Data Center,
      Cyber, Negociação, Mapa/Rank, Starter), toasts, alerta de invasão, prisão, etiquetas 3D.
- [ ] Eras: começo verde terminal; após 1ª rodada VC/Nv.14 vira ciano; com Singularidade (botão
      AGI em dev) vira violeta e as bordas da tela "respiram".
- [ ] 1366×768: botões de ação só com ícone + tecla (rótulo no tooltip); nada se sobrepõe; o
      prompt central não encosta no dock nem no minimapa; dicas somem abaixo de 720px de altura.
- [ ] Etiquetas 3D: compactas de longe; perto de NPC de negócio aparece o "PERFIL" com empresa,
      dificuldade (★) e [E] NEGOCIAR; estrelas aparecem (não somem).
- [ ] Celular [TAB]: sobe com leve rotação; hora real, sinal, Wi-Fi, bateria = energia (vermelha
      < 25%). Widget com caixa/MRR/valuation. 8 apps + dock (Time, Mapa, Rank, Cyber).
- [ ] Celular: abrir cada app, comprar algo (contratar, carro, casa) — a notificação cai do topo
      da tela do aparelho (não no topo da página); "Início"/Esc volta; Esc na tela inicial fecha;
      TAB fecha; clique fora fecha; desce com animação.
- [ ] Celular: setas movem o foco pelos apps; Enter abre; WASD NÃO move o personagem com o
      celular aberto; ao fechar, andar funciona de imediato.
- [ ] Celular: Mapa/Rank/Cyber no dock abrem os painéis certos; badge vermelho no Rank com pontos.
- [ ] Abrir/fechar o celular 10× seguidas: sem notificação "presa", sem fantasma do aparelho.
- [ ] Toasts: ícone à esquerda colorido pelo tom; entram com glitch curto; saem com fade.
- [ ] Modais (Casa, HQ, Garagem, Club, Data Center, Cyber, Negociação, Mapa/Rank, Starter):
      cartão chanfrado com colchetes no acento da era; abas ativas preenchidas; botões legíveis;
      comprar algo NÃO faz o cartão "piscar"/glitchar de novo (só o overlay anima ao abrir).
- [ ] Boot: log de 4 linhas aparece em sequência, barra segmentada corre, some no 1º frame.
- [ ] Viagem: cortina escura com scanlines, nome do destino em caixa alta com separação RGB.
- [ ] Minimapa: cantos chanfrados + colchetes; cor da cidade muda com a era.
- [ ] Etiquetas: rivais somem além de ~22 m (esmaecendo); NPCs além de ~26 m; mirar um rival
      perto (centro da tela) mostra "RIVAL ESCANEADO"; balão de chat só de perto.
- [ ] Singularidade (botão AGI em dev): linhas neon com pacotes correndo pelos anéis/avenidas e
      colunas de dados subindo; somem ao viajar para outro hub e ao fazer Prestige.
- [ ] Singularidade: toasts se escrevem palavra a palavra com cursor.
- [ ] Sparkline do caixa ao lado do MRR/s: sobe suave com renda passiva; spam de Espaço não
      "comprime" o gráfico; aluguel/compra aparecem como degraus.
- [ ] Toasts com ícone certo: deal (aperto de mão), destino bloqueado (cadeado), viagem (avião),
      inverno (floco)/verão (sol), polícia (sirene)/black hat (caveira), fiança, prestige (coroa).
- [ ] Modais nas 3 eras: aba ativa, cartão equipado/atual, pílulas "cyan" e foco do input do
      Starter seguem a cor da era (verde → ciano → violeta); White Hat continua azul.
- [ ] Anel no chão do jogador e marcador hexagonal de clique na cor da era.
- [ ] Personagens: braços mais longos (mão abaixo do cinto) — conferir que a animação de andar
      não atravessa as pernas e que o relógio do jogador fica no pulso.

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
- [ ] [G] lança a campanha (botão "No ar · 30 s", receita sobe ~50%); depois "Recarga".
- [ ] Rua → "Equipe · N min" manda a equipe; volta com toast (ou no relatório de retorno).
- [ ] Cyber [C] → Segurança: trocar postura; ataque ignorado mostra "bloqueado/parcial/passou".
- [ ] Depois de um Exit: Carreira com "!" e 3 cenários; escolher muda receita.
- [ ] Celular 375×812: painéis do topo e minimapa/dock não se cruzam.
