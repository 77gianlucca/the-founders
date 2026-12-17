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
- **Overlay de dev:** canto inferior esquerdo em `npm run dev` (FPS, draw calls, triângulos, luzes).
  Use-o para registrar antes/depois de mudanças de densidade.
- **Sistemas de jogo** extraídos de `World3D.ts`/`state.ts` vão para `src/game/systems/` (ainda não existe).

---

## Histórico de melhorias

| Data | Commit | Resumo |
| :--- | :--- | :--- |
| 2026-12-17 | `3ce9399` | **visual:** atmosfera por hub (Atmosphere.ts), IBL do céu (PMREM), céu com tone mapping/sRGB, sombras que seguem o jogador (60×60, snap de texel), janelas emissivas automáticas nas fachadas de vidro, overlay de dev com draw calls. |

---

## Problemas conhecidos / riscos

- Visual não verificado em navegador pelo agente (sem screenshots). Valores de luz foram calibrados
  por raciocínio: conferir se algum hub ficou escuro/estourado e ajustar só em `Atmosphere.ts`.
- `windowMats` acumula materiais descartados quando Casa/HQ fazem upgrade sem troca de hub
  (inofensivo, só cresce poucos itens por upgrade; zera na troca de hub).
- Água (`updateAmbientWorldFX`) chama `computeVertexNormals()` todo frame — custo de CPU nos hubs
  litorâneos. Candidato a otimização (shader ou normais aproximadas).
- Teclas E/F são ouvidas em dois lugares (World3D e main.ts); há debounce, mas vale unificar.
- Bundle JS ~930 kB (aviso do Vite). Code-split dos modais seria possível.

---

## Fila de próximas tarefas (ordem de prioridade)

1. **Densidade da Founders City com InstancedMesh** (módulo novo em `src/world/`): prédios genéricos
   instanciados no anel externo, postes/árvores/bancos/hidrantes/carros parados instanciados,
   converter `addStreetLamp`/`addCityTree` para instâncias (economia de draw calls). Ampliar bounds.
2. **Cache de materiais** (`polyMat` com cache por parâmetros) para objetos estáticos — cuidado:
   `clearGroup` descarta materiais; materiais cacheados precisam ser excluídos do dispose.
3. **Identidade visual dos 7 hubs internacionais**: mais props por hub (instanciados), paleta clara.
4. **Mini design system CSS** (tokens já existem em `:root`; consolidar espaçamento/tipografia/
   estados) + **HUD refeito** sem recriar DOM a cada 350 ms (atualizar só textos/larguras).
5. Botões "⚡ Nv.30"/"🌌 AGI" só em `import.meta.env.DEV`.
6. Modais em `src/ui/` no novo design system; responsividade 1366×768.
7. Modelos: carros/personagens com proporções melhores; transições de câmera ao trocar de hub.
8. Fase 2 (ver prompt): MMORPG (`fetchWorldState`, macro eventos), aluguel atrasado, etc.

---

## Checklist de teste manual no navegador

- [ ] Cidade: céu sem "emenda" com a névoa no horizonte; vidro das torres reflete o céu.
- [ ] Sombras nítidas perto do jogador; andar/dirigir não faz a borda da sombra tremer.
- [ ] Rússia/Shenzhen/Ibiza: janelas das torres acesas (emissivas); não ficou escuro demais.
- [ ] Courchevel: neve não estourou para branco puro.
- [ ] Singularidade (botão 🌌 AGI): céu roxo, janelas da cidade acendem, reflexos mudam.
- [ ] `npm run dev`: overlay de FPS/draw calls aparece no canto inferior esquerdo.
