# THE FOUNDERS — Trabalho visual e 3D (para o Codex)

> Escrito em 2026-12-18. Lista o trabalho visual do `docs/PLANO_MESTRE.md`, quem cuida de cada
> pasta e os dados que o motor do jogo já entrega para o 3D desenhar.

## 1. Divisão de arquivos (para não haver conflito)

| Quem | Pastas e arquivos |
| :--- | :--- |
| **Codex (3D)** | `src/world/**`, modelos, texturas e outros arquivos novos em `public/` |
| **Claude (regras e interface)** | `src/game/**`, `src/ui/**`, `src/main.ts`, `src/styles/**`, `tools/**`, `docs/**` |

Regras:
- O 3D **lê** o estado do jogo (`GameState`) e nunca muda regra. Se precisar de um dado novo do
  motor, pedir: ele entra em `src/game/` e o 3D só consome.
- Se o 3D precisar de uma mudança em `src/main.ts` (por exemplo, chamar um método novo do
  `World3D`), deixar a função pública pronta no `World3D` e anotar no fim deste arquivo.
- Trabalhar num branch próprio (sugestão: `codex/3d`). A junção com o `main` é feita depois,
  com o build e as simulações passando.
- Validação: `npx tsc --noEmit -p .` e `npm run build`. Meta de performance: 60 FPS num notebook
  comum e no máximo 250 chamadas de desenho na Founders City (hoje ~300 a 430).
- Para testar sem mexer no save principal: `http://localhost:5173/?slot=teste` (save separado,
  só em desenvolvimento).

## 2. O que já existe no motor e precisa de visual (Fase 5, pronta)

### 2.1 Pontos de missão de rua
`src/game/systems/Street.ts` → `STREET_SPOTS` (12 pontos, coordenadas do mundo, sobre as ruas):

| id | Nome | Distrito | x | z |
| :--- | :--- | :--- | ---: | ---: |
| cafe_centro | Café do Centro | Centro | 0 | 8 |
| coworking | Coworking da Avenida | Bairro Tech | 9 | 0 |
| universidade | Universidade Federal | Universidade | -28 | 6 |
| porto | Galpão do Porto | Porto | 28 | 22 |
| galpoes | Galpões de Importação | Porto | 22 | 28 |
| financeiro | Torre do Banco | Centro Financeiro | 10 | -28 |
| balada | Fila da Balada | Zona da Balada | 28 | -9 |
| periferia | Lan House da Periferia | Periferia | -38.9 | -4 |
| torre_rival | Torre do Rival | Bairro Tech | 38.9 | -20 |
| feira | Feira de Startups | Centro | 0 | 38.9 |
| hub_dados | Hub de Fibra Óptica | Data Center | 38.9 | 12 |
| mercado | Mercado de Eletrônicos | Centro | -9 | 0 |

Pedidos:
- Um **objeto ou fachada** que identifique cada ponto (café, universidade, galpão, banco...).
- Um **marcador 3D** (feixe de luz ou losango) só na missão ativa:
  `activeMission(state)` → `spotById(m.spotId)`. A cor vem da raridade:
  `RARITY_INFO[m.rarity].color`.
- O jogador "chega" a 4 unidades do ponto (`SPOT_RADIUS`). O marcador deve ser visível de longe.

### 2.2 Base e salas
- A base é a HQ (`hq`, x -18, z -18) ou a casa (`home`, x -18, z 18), num raio de 9 (`BASE_RADIUS`).
  Um anel ou piso iluminado mostrando a área da base ajuda o jogador a entender onde o medidor enche.
- Salas da base: `state.street.rooms` = `{ sales, servers, lab, ops }`, nível 0 a 5 cada.
  Pedido: cada sala construída aparece no prédio da HQ (andar iluminado, antena, rack de
  servidores visível, letreiro), crescendo com o nível.
- Supervisão: `state.street.supervision` (0 a 1). Opcional: luzes da HQ mais fortes quanto mais cheio.

### 2.3 Mochila e carro
- `state.street.backpack.length` itens; o carro carrega mais. Opcional: caixas no porta-malas.

## 3. Trabalho visual das próximas fases

### Fase 6 — Decisão e risco
- **Viaturas** patrulhando a cidade quando `state.govHeat > 50`. O motor vai expor a posição de
  perseguição; o visual (carro de polícia, sirene) é do 3D.
- **Nêmesis em pessoa** andando na cidade e disputando missões: um personagem com visual próprio
  (`nemesisRival(state)` em `src/game/systems/Nemesis.ts` traz nome e startup).

### Fase 8 — Mundo e conteúdo (a maior parte do 3D)
1. **Performance:** juntar objetos repetidos (`InstancedMesh`, geometrias mescladas). Meta acima.
2. **Distritos com identidade:** Centro financeiro, Porto, Bairro Tech, Zona da Balada, Periferia
   da kitnet, Universidade. Os pontos da seção 2.1 ficam dentro deles.
3. **Personagens com função:** clientes, talentos, investidores (perto dos pontos), viaturas,
   o Nêmesis.
4. **Base visível:** kitnet, escritório e sede mostrando as salas e a equipe trabalhando.
5. **GPS:** rota desenhada no chão até a missão ativa (o minimapa já marca o ponto).
6. **Visual por era** (troca de luz e objetos, não cidade nova). A era atual vem de
   `currentEra(state).id` em `src/game/systems/Convergence.ts`:

| Era (`id`) | Visual |
| :--- | :--- |
| `saas` | A cidade atual |
| `genai` | Telões, neon, anúncios de IA |
| `compute` | Data centers, torres de resfriamento, caminhões de hardware |
| `agi` | Drones, luz roxa, céu da Singularidade se aproximando |

7. **Destinos com papel:** Trancoso, Florianópolis, Ibiza, Courchevel, Vale do Silício, Rússia e
   China ganham pontos de missão próprios (o motor vai expor `STREET_SPOTS` por destino).
8. **Cerimônias:** Exit (sino de abertura de capital), era nova (transição da cidade),
   Singularidade (final por Hat: aberto, corporativo ou fora de controle).
9. **Destino novo por temporada** (Dubai, Tóquio...), mais adiante.

### Fase 11 — Antes de vender
- **Marcas reais:** os carros se chamam "Uno Mille", "Civic Si", "Porsche 911" e estão modelados
  para parecer os reais. Os nomes serão trocados por inventados (em `src/game/data.ts`); os
  modelos 3D também não devem copiar o desenho de carros reais.

## 4. Anotações de integração

(O Codex anota aqui o que precisar do motor ou do `main.ts`.)
