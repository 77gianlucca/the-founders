# THE FOUNDERS — Plano mestre

> Escrito em 2026-12-18. Junta as decisões de design tomadas em conversa e tudo o que falta
> construir. O histórico do que já foi feito continua em `docs/DEV_LOG.md`.
> Marcação: **[FEITO]** já está no jogo · **[DEFINIDO]** desenho fechado, falta construir ·
> **[DECISÃO]** depende de uma escolha do dono do projeto (lista na seção 16).

---

## 1. O jogo em uma frase

**Você é um founder de IA: a empresa cresce sozinha, você decide para onde ela vai e sai à rua
para conquistar o que ela não gera sozinha. Ao longo de semanas, atravessa as eras da IA até a
Singularidade.**

Seis pilares. Qualquer mecânica nova precisa respeitar todos:

1. **Idle de verdade.** A empresa rende com o jogo aberto ou fechado. Ficar fora nunca é punido.
2. **A rua faz a diferença.** O mundo 3D é onde estão os saltos: missões, encontros e perigos.
3. **Decisão sem resposta certa.** Toda escolha tem custo e nenhuma estratégia vence sempre.
4. **Jornada longa com novidade constante.** Sempre existe algo novo a menos de 20 min de jogo.
5. **Justo.** Dinheiro real só compra aparência. Quem paga e quem não paga, jogando igual,
   terminam iguais.
6. **Toda regra roda sem tela.** A regra mora no motor (`src/game/`), o 3D só mostra. Assim tudo
   pode ser simulado, por regras ou por jogadores de IA.

---

## 2. Onde estamos

| Área | Situação |
| :--- | :--- |
| Economia passiva (equipe, produtos, verticais, VC, aluguel) | [FEITO] |
| Negociações com 14 NPCs, Club Zero, Hats, cyber, prisão | [FEITO] |
| Missões em 4 atos, tutorial, conquistas, cosméticos, dilemas, Nêmesis, desafios | [FEITO] (Fase 3) |
| Exit, Convergência AGI e 4 eras; Singularidade em ~33–40 h ativas | [FEITO] (Fase 4, etapa 1) |
| Ganho com o jogo fechado | Falta. A aba em segundo plano praticamente para o jogo |
| Verbo ativo além do Espaço | Falta. O Espaço é um clicker sem decisão |
| Função do mundo 3D | Falta. Hoje é cenário e atalho para menus |
| Ataque hacker | Não combina com idle: alerta de 18 s pune quem está ausente |
| Missões depois do primeiro Exit | Falta. As 23 missões e o Nêmesis recomeçam do zero a cada Exit |
| Conteúdo para semanas | Falta. 5 verticais, 6 produtos, 8 lugares, 14 negociações |
| Online | Protótipo local: servidor de 167 linhas, arquivo JSON, sem contas, confia no cliente |
| Música | Falta. Só existem efeitos sonoros |
| Marcas reais nos nomes (carros, ferramentas) | Risco para vender. Ver seção 13 |

---

## 3. Os ciclos de jogo

Cada ciclo tem um tempo, uma ação e uma recompensa. O plano inteiro serve para fechar esta tabela.

| Ciclo | Duração | O que o jogador faz | O que ganha |
| :--- | :--- | :--- | :--- |
| Momento | 30 s a 3 min | Uma missão de rua, uma escolha, uma compra | Carga, caixa, XP |
| Saída | 10 a 20 min | Pega missões no mural, roda a cidade, volta e entrega | Salas, contratos, talentos |
| Sessão | 10 a 40 min | Uma ou duas saídas, gestão pelo celular, estaciona na base | Nível, desbloqueio |
| Rodada (uma startup) | 1 a 3 h de jogo | Da kitnet ao Exit | Legacy Points, Convergência |
| Era | 1 a 2 semanas | Vários Exits | Verticais, destinos, cidade nova |
| Carreira | 6 a 8 semanas | Quatro eras até a Singularidade | Final, títulos, Nova Linha do Tempo |
| Temporada | cerca de 2 meses | Ligas, pactos, desafios | Cosméticos, posição |

---

## 4. Mecânicas

### 4.1 Ganho offline e relatório de retorno [DEFINIDO]

- Com o jogo fechado, ou com a aba em segundo plano, a empresa rende pelo relógio real.
- Começa em **60% da receita por até 8 h**. A sala "Operações 24h" leva a 100% e a 24 h.
- Treinos de modelo, operações e equipe de campo também andam offline.
- Ao voltar, um **relatório**: quanto entrou, o que terminou, ataques e resultado, o que o
  Nêmesis fez.
- **Bônus de retorno:** depois de 4 h fora, as 3 primeiras missões rendem em dobro. Voltar é
  premiado; ficar fora não tira nada.
- Limite conhecido: enquanto o save for local, mudar o relógio do computador engana o cálculo.
  O teto de horas limita o estrago; a correção definitiva vem com o servidor (Fase 10).

### 4.2 Base: medidor de supervisão [DEFINIDO]

- Um medidor de 0 a 100%. **Enche em 15 min** com você na base e **esvazia em 10 min** fora.
- A receita ganha até **+100%** conforme o medidor.
- Sair para uma missão rápida custa pouco; passar a tarde na rua custa o bônus inteiro.
- Na base você também: escolhe missões no mural, entrega carga, constrói salas, gerencia.

### 4.3 Rua: missões, carga e entrega [DEFINIDO]

- **Mural** na base: 3 vagas de missão (até 6 com a Sala de guerra). Renova a cada ~10 min.
- **Missão** = ir ao ponto + uma interação de 10 a 40 s. A interação é uma **escolha de
  abordagem** com as chances à vista (reaproveita o sistema de negociação em uma rodada só),
  não um teste de reflexo.
- **Cinco tipos de carga**, cada um com destino na base:

| Carga | De onde vem | Vira na base |
| :--- | :--- | :--- |
| Contratos | Clientes em cafés e escritórios | MRR permanente, Sala de vendas |
| Talentos | Profissionais na rua, universidades | Funcionários especiais, chefes |
| Hardware | Porto, galpões | Computação, Sala de servidores |
| Dados | Terminais perto de rivais | Treino de modelos, Laboratório |
| Capital | Investidores na balada e nos destinos | Desconto em salas, rodadas melhores |

- **Raridade:** comum 68%, rara 24%, épica 7%, lendária 1%. Garantia de uma épica a cada 12
  missões sem épica, para a sorte nunca sumir.
- **Mochila:** a pé cabem 2 cargas; cada carro aumenta (o melhor leva 7). Carro passa a valer
  por velocidade **e** por capacidade.
- **Risco:** a carga só vale quando entregue. Com calor do governo alto, uma viatura que te pega
  toma 1 carga. A pergunta "volto agora ou pego mais uma?" é a tensão central da rua.
- **Energia:** cerca de 10 por missão. A base recupera.
- **No motor:** a missão é tempo de deslocamento (distância ÷ velocidade do carro) + resultado
  da abordagem. O 3D só apresenta.

### 4.4 Salas da base [DEFINIDO]

Construídas com **carga + caixa**, cinco níveis cada, visíveis no prédio 3D.

| Sala | Carga | Efeito |
| :--- | :--- | :--- |
| Vendas | Contratos | Mais missões de cliente; receita de vendas |
| Servidores | Hardware | Medidor de supervisão rende mais |
| Laboratório | Dados | Libera e acelera treino de modelos |
| Sala de guerra | Dados + Capital | Mais vagas no mural e na equipe de campo |
| Cofre | Capital | Protege mais caixa de ataques |
| Operações 24h | Talentos | Ganho offline maior e por mais horas |
| Estúdio | Contratos + Talentos | Clout; campanhas mais fortes |

As salas são da startup e recomeçam no Exit. Um perk de carreira dá salas nível 1 de largada.

### 4.5 Equipe de campo e chefes [DEFINIDO]

- **Equipe de campo:** manda um funcionário fazer uma missão. Leva de 5 a 20 min reais, anda
  offline, rende ~60% do que você renderia e pode falhar. Missões perigosas só você faz.
- **Chefes** automatizam o que era manual. Cada um exige um **talento raro trazido da rua**:

| Chefe | Passa a fazer sozinho |
| :--- | :--- |
| Head de Vendas | Fecha as missões pequenas de cliente |
| CTO | Resolve incidentes leves de servidor |
| CFO | Reinveste o caixa parado |
| Head de Segurança | Troca a postura de defesa conforme os ataques recebidos |
| Chefe de Gabinete | Responde dilemas menores no seu estilo |

### 4.6 O Espaço [DECISÃO D1]

Recomendação: **o Espaço é o começo da história, não o jogo inteiro.**

- **Ato I (primeiros minutos):** você está sozinho na kitnet e coda no Espaço, como hoje. É o
  retorno imediato que os primeiros 10 segundos precisam.
- **Primeira contratação de Dev:** o código passa a sair sozinho. O clique perde importância por
  desenho: você deixou de codar e passou a liderar.
- **Primeiro escritório:** o Espaço vira a **Campanha de lançamento**: +50% de receita por 30 s,
  recarga de 4 min. O valor está em escolher a hora (junto com um evento de hype, por exemplo).

### 4.7 Segurança e ataques [DECISÃO D6]

- **Resolução automática:** poder do atacante contra a sua segurança. O resultado vai para o
  relatório. Ninguém perde por não estar na frente da tela.
- **Postura de defesa** contra **vetor de ataque**, em pedra-papel-tesoura:

| Ataque ↓ / Defesa → | Firewall | Honeypot | Auditoria |
| :--- | :--- | :--- | :--- |
| DDoS | Bloqueado | Passa | Parcial |
| Phishing | Passa | Parcial | Bloqueado |
| Infiltrado | Parcial | Bloqueado | Passa |

- **Cofre:** só o caixa parado acima do limite do cofre pode ser roubado, com teto de 10% por
  ataque. O que foi investido nunca se perde.
- **Contra-hack opcional:** se você estiver jogando quando o ataque chega, pode tentar um
  minigame curto. Ganhar dá bônus; ignorar vale o resultado automático.
- **Atacar é operação:** escolhe alvo, vetor e hackers; leva de minutos a horas; resolve sozinha.
  Ir até perto do prédio do rival dá bônus de chance.
- **Proteções:** escudo de 4 h depois de ser atacado, sem ataques a quem está em era anterior,
  vingança com bônus.

### 4.8 Eventos de hype e perigos na rua [DEFINIDO]

- **Hype:** a cada 10 a 15 min, uma janela de 2 a 3 min muda a cidade (dia de lançamento, crise
  de GPU, operação policial, festa num destino). Usa o evento global que o servidor já manda.
- **Viaturas:** com calor do governo acima de 50, patrulham. Fugir de carro evita a perda.
- **Nêmesis em pessoa:** aparece na cidade, disputa missões e pode ser encarado ou evitado.

### 4.9 Cenário de mercado por rodada [DEFINIDO]

No começo de cada startup, o jogador **escolhe 1 entre 3 cenários sorteados**. Cada um muda a
estratégia e paga mais Convergência quanto mais difícil for.

| Cenário | Efeito |
| :--- | :--- |
| Boom de IA | Receita maior, talentos mais caros |
| Crise de crédito | Rodadas de VC piores, caixa vale mais |
| Regulação pesada | Calor do governo sobe em dobro; White Hat ganha bônus |
| Guerra de GPUs | Hardware raro, computação vale muito |
| Inverno de IA | Tudo rende 20% menos; Convergência +30% |
| Bolha | Valuation em dobro, com risco de estouro no meio da rodada |

---

## 5. Teoria dos jogos

### 5.1 Regra geral

Para cada decisão: **nenhuma opção domina**, **mais risco paga mais na média com mais
variação**, e **estilos diferentes chegam ao fim em tempos parecidos**. Perdas só atingem o que
ainda não foi garantido (carga na mochila, caixa exposto). O que foi construído nunca some.

### 5.2 Decisão por decisão

| Decisão | Risco de desequilíbrio | Regra |
| :--- | :--- | :--- |
| Base ou rua | Um dos dois sempre melhor | Para o ativo, a rua rende 1,3 a 1,5× ficar na base. Equipe de campo rende 60% |
| Voltar ou pegar mais uma missão | Sempre encher a mochila | O risco de perda cresce com o calor e com a carga carregada |
| Quando fazer o Exit | Sair no nível 20 em série, ou nunca sair | Abaixo de $10M não rende Convergência; a era trava o crescimento. Ótimo entre 1 e 3 h |
| White, Grey ou Black Hat | Black Hat rende mais sem custo real | Mesmo valor esperado (±10%), variação diferente |
| Postura de defesa | Uma postura sempre melhor | Tabela circular; espionagem revela só a última postura do alvo |
| Dilemas | Ganho permanente vence dinheiro imediato | Cada opção vale o mesmo medida em 1 h de rodada |
| Cenário de mercado | Um cenário sempre escolhido | Cenário mais difícil paga mais Convergência |
| Nêmesis | Guerra sem saída | Trégua sempre disponível; rivalidade esfria sozinha |

### 5.3 Entre jogadores [DECISÕES D2 a D5]

- **Assíncrono.** Você interage com o progresso salvo dos outros, não em tempo real.
- **Pactos (a Mesa Secreta entre jogadores).** Todo dia você é pareado com 3 jogadores da sua
  liga. Cada um escolhe cooperar ou trair **em segredo**; o resultado sai no fechamento do dia.
  O histórico de cada um é público.
  - Ganhos em segundos de receita: os dois cooperam 120 cada; trair quem coopera 200 e o traído
    0; os dois traem 20 cada. Trair é tentador, mas cooperar sempre rende mais no longo prazo.
  - Ninguém perde nada: o pior caso é deixar de ganhar.
  - **Horizonte sem fim à vista:** se todos sabem qual é a última rodada, todos traem nela. Por
    isso a reputação atravessa Exits e temporadas, e a temporada termina num dia sorteado
    dentro de uma janela.
- **Ataques entre jogadores com soma positiva.** O alvo perde no máximo 10% do caixa exposto; o
  atacante ganha isso mais um bônus pago pelo jogo. Dói pouco para quem sofre e vale para quem
  ataca.
- **Contra conluio:** o mesmo alvo só pode ser atacado uma vez por dia, com retorno decrescente
  contra alvos repetidos; não existe transferência direta entre jogadores.
- **Ligas de 30 jogadores** por era, com pontuação pelo **progresso da semana** (não pelo total),
  para o veterano não esmagar o novato. Promoção semanal; rebaixamento só na virada da
  temporada. Vagas vazias são ocupadas por rivais controlados pelo jogo.
- **Recuperação:** quem está abaixo da mediana da liga ganha um bônus leve de progresso.

### 5.4 Hipóteses que a simulação precisa confirmar

| # | Hipótese | Passa se |
| :--- | :--- | :--- |
| H1 | Nenhum Hat domina | Diferença menor que 15% no tempo até a Singularidade |
| H2 | O Exit tem ponto ótimo | Legacy Points por hora têm pico entre 1 e 3 h de rodada |
| H3 | Base e rua equilibradas | Ativo passa de 40 a 70% do tempo na rua; casual progride a 70% ou mais do ativo |
| H4 | Cooperação se sustenta | Maioria coopera nos pactos; traidores não lideram a liga com frequência |
| H5 | Nenhum dilema é óbvio | Nenhuma opção passa de 80% das escolhas |
| H6 | Sem massacre de novatos | Ninguém perde mais de 25% do progresso da semana para ataques |
| H7 | O novato entende | O perfil "perdido" termina o Ato I sem travar |
| H8 | Nada fica sem uso | Cada sistema é usado por pelo menos metade dos jogadores |
| H9 | Sem tédio | Nunca mais de 20 min de jogo ativo sem novidade |
| H10 | Nenhuma postura domina | Nenhuma passa de 50% de uso no longo prazo |
| H11 | Mochila tem tensão | Jogadores voltam com a mochila em tamanhos variados, não sempre cheia |
| H12 | Cenários variam | Nenhum cenário passa de 40% das escolhas |

---

## 6. Recompensa (a parte da "dopamina")

### 6.1 Uma recompensa em cada escala de tempo

| A cada | Recompensa |
| :--- | :--- |
| Segundos | Números subindo, som e partículas em toda ação |
| 1 a 3 min | Missão concluída, carga com raridade |
| 5 a 10 min | Entrega da carga, upgrade ou sala nova |
| 20 a 40 min | Nível, desbloqueio, um chefe contratado |
| 1 a 3 h | Exit |
| 1 a 2 semanas | Era nova: a cidade muda |

### 6.2 Os quatro tipos de recompensa

- **Certa:** níveis, missões, salas. Dá sensação de progresso.
- **Variável:** raridade da carga, eventos raros, resultado de abordagem. Dá surpresa. Sempre com
  garantia mínima.
- **Antecipada:** contagens visíveis (treino, operação, equipe de campo). Dá motivo para voltar.
- **Coleção:** álbum de talentos lendários, contratos, finais e conquistas.

### 6.3 Cerimônias

Os grandes momentos precisam parecer grandes:
- **Entrega de carga:** contagem animada item a item.
- **Exit:** sino de abertura de capital, manchete de jornal com o nome da startup, contagem de
  Legacy Points e de Convergência.
- **Era nova:** transição da cidade para o visual novo.
- **Singularidade:** o final escolhido (seção 11).

### 6.4 Sempre um objetivo à vista

O painel OBJETIVO já existe. Faltam: a "próxima compra que cabe no caixa" em destaque, barras
de "quase lá" e, ao sair, uma **tela de saída** que diz o que estará pronto na volta.

### 6.5 Limites

Nada de: sequência diária que se perde, contagem regressiva de oferta, espera vendida, caixa
aleatória paga, notificação que culpa. A tela de saída avisa quando é uma boa hora de parar.

---

## 7. Constância (fazer o jogador voltar)

### 7.1 O que tem que acontecer e quando

| Momento | O que acontece |
| :--- | :--- |
| 10 s | Primeiro commit no Espaço, número sobe |
| 1 min | Primeira compra |
| 3 min | Primeira contratação: o código sai sozinho; o jogo manda você para a rua |
| 5 min | Primeira missão de rua e primeira carga entregue |
| 10 min | Primeira sala; nível 10 |
| 30 min | Escritório, Campanha, o Nêmesis aparece, primeiro dilema |
| Ao sair | Um tempo longo em andamento (equipe de campo ou treino) |
| Dia 1 | Relatório de retorno, bônus de retorno, desafios do dia |
| Dias 2 e 3 | Primeiro Exit |
| Dia 7 | Era IA Generativa, primeira promoção de liga |
| Dia 30 | Era Compute ou AGI |
| Dias 45 a 60 | Singularidade e Nova Linha do Tempo |

### 7.2 Motivos para voltar que não punem

Ganho offline acumulado, bônus de retorno, tempos longos terminando, desafios diários e
semanais (já existem, sem sequência), liga da semana, pactos do dia, capítulo novo do Nêmesis.
Notificação do navegador só se o jogador ativar, e só para "terminou".

### 7.3 Medir

Metas iniciais de retorno: 40% no dia seguinte, 20% no dia 7, 8% no dia 30. Registrar, sem
dados pessoais: passos do tutorial, tempo até o primeiro Exit, duração de sessão, onde as
pessoas param de jogar.

---

## 8. Missões

Hoje as 23 missões principais e o Nêmesis recomeçam a cada Exit. Passam a existir quatro
trilhas, em abas no app Missões:

| Trilha | Recomeça no Exit? | Conteúdo |
| :--- | :--- | :--- |
| **Carreira** | Não | Cerca de 40 missões pelas 4 eras: primeiro Exit, cada era, cada geração de modelo, finais |
| **Rodada** | Sim | Na 1ª startup, as 23 atuais adaptadas ao novo loop. Depois, 6 a 8 objetivos do cenário escolhido |
| **Rua** | Renova sempre | Montadas por combinação: tipo × local × personagem × risco × raridade |
| **Desafios** | Diário e semanal | Os atuais, trocando "commits" por entregas, missões e pactos |

História:
- **Nêmesis de carreira:** atravessa os Exits, com um capítulo por era (ele te nota, te copia,
  te ataca, propõe fusão ou guerra final).
- **Cadeias dos 14 NPCs:** cada negociação vira o começo de uma cadeia de 3 passos no destino.
- **Final:** seção 11.

---

## 9. Mapas

### 9.1 Founders City viva

- **Performance primeiro:** juntar em lote os objetos repetidos. Meta: até 250 chamadas de
  desenho (hoje ~430) e 60 quadros por segundo num notebook comum.
- **25 a 30 pontos de missão** espalhados por distritos com identidade: centro financeiro, porto,
  bairro de tecnologia, zona da balada, periferia da kitnet.
- **Personagens com função:** clientes, talentos, investidores, viaturas, o Nêmesis.
- **Base visível:** kitnet, escritório e sede mostram as salas e a equipe trabalhando.
- **GPS:** rota no minimapa até a missão marcada.

### 9.2 A cidade muda a cada era

| Era | Visual |
| :--- | :--- |
| SaaS | A cidade atual |
| IA Generativa | Telões, neon, anúncios de IA |
| Compute | Data centers, torres de resfriamento, caminhões de hardware |
| AGI | Drones, luz roxa, o céu da Singularidade se aproximando |

É troca de luz e de objetos, não cidade nova: barato de fazer e forte de ver.

### 9.3 Cada destino com um papel

| Destino | Era | Papel | Carga abundante |
| :--- | :--- | :--- | :--- |
| Trancoso | SaaS | Investidores tradicionais | Capital |
| Florianópolis | SaaS | Talentos | Talentos |
| Ibiza | IA Generativa | Fama e contatos | Contratos |
| Courchevel | IA Generativa | Investidores de elite | Capital raro |
| Vale do Silício | Compute | Modelos e computação | Dados |
| Rússia | Compute | Hackers, operações | Dados raros |
| China (Shenzhen) | AGI | Hardware | Hardware raro |

Cada destino ganha mural próprio, 2 a 3 missões exclusivas e a cadeia do seu NPC.

### 9.4 Mapas novos

Um destino novo por temporada (Dubai, Tóquio e outros), gratuito para todos.

---

## 10. Escala

### 10.1 Conteúdo que se multiplica

Poucas peças escritas à mão que se combinam: 6 cenários × 4 eras × missões de rua por
combinação × temporadas. Regra: nenhuma fase depende de escrever centenas de itens um a um.

### 10.2 Números

- Cada era multiplica o valuation por cerca de mil; a notação abreviada já cobre.
- A simulação de carreira (`SIM_CAREER=1 npm run sim:playthrough`) roda a cada mudança de
  economia. Alvo: Singularidade em 6 a 8 semanas de jogo regular.

### 10.3 Técnica

| Item | Hoje | Plano |
| :--- | :--- | :--- |
| Save | Local, sem versão | Campo de versão e migrações; depois, save na nuvem por conta |
| Servidor | Arquivo JSON, só nesta máquina | Serviço hospedado com banco de dados |
| Contas | Não há | Login simples (link por e-mail ou conta Google) |
| Confiança | O cliente manda o estado inteiro | O servidor roda o mesmo motor e recusa progresso impossível para o tempo decorrido |
| Tarefas diárias | Não há | Fechamento do dia: pactos, operações, ligas |
| Poucos jogadores | Ranking vazio | Ligas completadas por rivais do jogo; o jogo parece vivo com 10 ou com 10 mil |
| Testes | Duas simulações manuais | Simulações e build rodando sozinhos a cada mudança |
| Tamanho | ~930 kB num arquivo | Carregar modais e destinos sob demanda |
| Idioma | Português fixo no código | Textos separados; inglês depois |
| Código | `state.ts`, `LocationModals.ts` e `World3D.ts` gigantes | Dividir conforme cada área for mexida |

### 10.4 Celular de verdade [DECISÃO D8]

Idle vive no celular. Recomendação: **no celular real, o jogo é o celular do jogo** em tela
cheia: gestão, mural, equipe de campo, relatório, pactos. A rua 3D fica para computador e
tablet. Depende de contas e save na nuvem.

---

## 11. Fim de jogo

### 11.1 Era AGI: o Projeto Singularidade em 4 etapas

1. **Rede global:** um data center em cada destino, liberado por missões locais.
2. **Modelo G5** treinado.
3. **Pesquisa de alinhamento:** uma série de dilemas que definem que IA você está criando.
4. **Decisão final.**

### 11.2 Três finais [DECISÃO D10]

| Caminho | Final | Recompensa |
| :--- | :--- | :--- |
| White Hat | IA aberta e alinhada | Título e visual próprios |
| Grey Hat | Monopólio corporativo | Título e visual próprios |
| Black Hat | IA fora de controle | Título e visual próprios |

Ver os três finais é objetivo de coleção.

### 11.3 Depois da Singularidade

- **Nova Linha do Tempo:** a carreira recomeça mais difícil, com um bônus permanente. Guarda
  cosméticos, conquistas, reputação e álbum. Meta: a segunda carreira leva ~60% do tempo.
- **Cenário-desafio da semana:** todos jogam a mesma rodada (mesmo sorteio); ranking por
  valuation em 2 h. Competição justa e barata de manter.
- **Ligas e temporadas** continuam para sempre.
- **Alianças** (aceleradoras) com metas em grupo: mais adiante.

---

## 12. Monetização [DECISÃO D7]

Regra única: **dinheiro real nunca compra progresso.**

| Produto | Preço sugerido | Conteúdo |
| :--- | :--- | :--- |
| Pacote apoiador | R$ 25, uma vez | Conjunto exclusivo, selo, espaços de save, modo foto, logo própria |
| Cosméticos avulsos | R$ 5 a 12 | Pinturas, roupas, temas de celular e de HUD, robô companheiro, molduras, danças |
| Passe da temporada | R$ 15 a 20 | 30 níveis de cosméticos pelos desafios. **Nunca expira** |

- **Fora da loja para sempre:** caixa, XP, energia, tempo de espera, proteção, carga, vagas de
  missão, caixas aleatórias, ofertas com relógio.
- **Sem anúncios** que dão progresso e **sem expansões pagas** que dividam os jogadores: mapas
  novos são gratuitos.
- Recompensas de conquista nunca vão para a loja.
- **Ordem:** apoiador no lançamento online, loja em seguida, passe na primeira temporada.
- **Antes de vender qualquer coisa:** contas, validação no servidor, troca das marcas reais,
  termos de uso e política de privacidade, conta de pagamento (criada pelo dono do projeto).

---

## 13. O resto

- **Marcas reais [DECISÃO D9]:** o jogo usa nomes como "Porsche 911 Carrera", "Civic Si",
  "Uno Mille" e "Claude Code". Para um jogo vendido, isso é risco de marca registrada.
  Recomendação: trocar por nomes inventados antes da Fase 11 e confirmar com um advogado.
- **Tutorial novo:** refeito para o funil da seção 7.1.
- **Celular do jogo:** são 13 apps. Agrupar em Empresa, Rua, Carreira e Social.
- **Música:** trilha e ambiente por era. Hoje só há efeitos.
- **Acessibilidade:** troca de teclas, modo para daltonismo, menos movimento (já existe em parte).
- **Voz do jogador:** botão de sugestão dentro do jogo e uma comunidade (Discord ou similar).
- **Página do jogo:** uma apresentação simples com vídeo antes de abrir para o público.

---

## 14. Validação em três níveis

1. **Simulação por regras** (já existe, roda em menos de 1 s): mede tempos e ritmo a cada
   mudança. Ganha perfis de rua, de base e misto, e um para cada Hat.
2. **Jogadores de IA:** 6 a 10 modelos jogando no motor sem tela, cada um com uma personalidade
   (agressivo, ético, otimizador, casual, novato perdido, traidor, colecionador). Decidem a cada
   ~2 min de jogo. Entregam números, um diário de decisões e um relatório.
   Custo estimado por carreira completa: cerca de US$ 0,45 por jogador no Haiku e US$ 9 no
   Sonnet. Mistura sugerida: 6 no Haiku, 2 no Sonnet.
   - **Rodada A**, depois da Fase 6: jogo solo, hipóteses H1 a H3, H5, H7 a H12.
   - **Rodada B**, depois da Fase 10: todos no mesmo mundo, H4 e H6.
3. **Pessoas de verdade:** 5 a 10 conhecidos depois da Fase 7, com as medições da seção 7.3.

---

## 15. Roteiro por fases

Cada item vira um commit com build, simulação e teste no navegador, como na Fase 3.

### Fase 4 — Carreira longa
- [FEITO] Exit, Convergência AGI, 4 eras, app Carreira.

### Fase 5 — O loop Base e Rua (o coração)
1. Ganho offline, relatório de retorno, tempos pelo relógio real.
2. Medidor de supervisão na base.
3. Mural, missões de rua (cliente, talento, hardware), carga, mochila e entrega.
4. Salas da base: Vendas, Servidores e Cofre, com visual no prédio.
5. O Espaço como começo do Ato I e depois Campanha.
6. Equipe de campo e os dois primeiros chefes.
7. Recalibrar a simulação e o tutorial mínimo do novo loop.

**Pronta quando:** primeira missão de rua antes de 5 min; H3 e H9 passam na simulação por regras.

### Fase 6 — Decisão e risco
1. Segurança nova: postura, cofre, resolução automática, contra-hack opcional, operações.
2. Viaturas, Nêmesis disputando missões, risco na mochila.
3. Cenário de mercado por rodada.
4. Revisão dos 13 dilemas e da paridade entre os Hats.
5. Nêmesis de carreira, com capítulos por era.

**Pronta quando:** H1, H2, H5, H10, H11 e H12 passam na simulação por regras.

### Fase 9A — Jogadores de IA, rodada A
Construir a ferramenta e rodar o jogo solo. Corrigir o que as hipóteses e os diários mostrarem.

### Fase 7 — Recompensa e constância
1. Raridade da carga, álbum e garantias.
2. Cerimônias: entrega, nível, Exit, era nova.
3. Missões em quatro trilhas; desafios adaptados.
4. Tutorial novo.
5. Tela de saída, bônus de retorno, notificações opcionais.
6. Música e ambiente por era.
7. Eventos de hype.

**Pronta quando:** o funil da seção 7.1 acontece nos tempos previstos com um jogador novo.
**Marco:** teste fechado com conhecidos.

### Fase 8 — Mundo e conteúdo
1. Performance: objetos em lote.
2. Cidade viva: pontos de missão, distritos, personagens com função, base visível, GPS.
3. Visual por era.
4. Destinos com papel, mural e cadeias de NPC.
5. Projeto Singularidade em 4 etapas e os finais.
6. Nova Linha do Tempo.

**Marco:** versão solo completa, aberta ao público.

### Fase 10 — Online assíncrono
1. Versão de save e migrações; contas; save na nuvem.
2. Servidor hospedado com banco de dados e validação pelo motor.
3. Ligas semanais com rivais do jogo completando as vagas.
4. Pactos diários entre jogadores.
5. Operações entre jogadores com as proteções.
6. Temporadas.
7. Medições de retorno.
8. Celular de verdade como modo companheiro.

**Depois:** Fase 9B, jogadores de IA no mesmo mundo.

### Fase 11 — Monetização
1. Troca das marcas reais.
2. Termos, privacidade e pagamento.
3. Pacote apoiador.
4. Loja de cosméticos.
5. Passe da primeira temporada.

### Fase 12 — Operação contínua
Cenário-desafio semanal, destino novo por temporada, alianças, inglês.

### Tamanho de cada fase (estimativa grosseira)

Em sessões de trabalho como a que fez a Fase 3 inteira:

| Fase | Sessões | Observação |
| :--- | ---: | :--- |
| 5 | 2 a 3 | A mais importante |
| 6 | 1 a 2 | |
| 9A | 1 | Mais o custo de API |
| 7 | 2 | |
| 8 | 3 a 4 | O 3D é o mais trabalhoso |
| 10 | 3 a 4 | Exige decisões de hospedagem e contas do dono do projeto |
| 11 | 2 | Exige conta de pagamento e textos legais do dono do projeto |

---

## 16. Decisões pendentes

| # | Decisão | Recomendação |
| :--- | :--- | :--- |
| D1 | O Espaço | Fica como começo do Ato I e vira Campanha depois do primeiro escritório |
| D2 | Multiplayer | Assíncrono |
| D3 | Mesa Secreta entre jogadores | Sim, como pactos diários em segredo |
| D4 | Ataques entre jogadores | Sim, com soma positiva e proteções |
| D5 | Temporadas e ligas | Sim, cerca de 2 meses, ligas de 30 por era |
| D6 | Segurança | Preparação, postura, cofre e operações com tempo |
| D7 | Monetização | Só aparência: apoiador, loja e passe que não expira. Sem anúncios e sem expansões pagas |
| D8 | Celular de verdade | Modo companheiro (o celular do jogo), depois das contas |
| D9 | Marcas reais | Trocar por nomes inventados antes de vender |
| D10 | Finais | Três, um por Hat |

Já decidido: mundo 3D central, idle com base e rua, Singularidade em 6 a 8 semanas, três
camadas (startup, carreira, eras).

---

## 17. Riscos e o que cortar primeiro

| Risco | Como lidar |
| :--- | :--- |
| Escopo grande demais | A Fase 5 sozinha já muda o jogo. Cada fase termina jogável |
| Rua 3D custa caro de fazer | Regra no motor primeiro, visual simples, enfeite depois |
| Economia desanda com tantas mudanças | Simulação a cada commit; hipóteses com critério |
| Servidor e custo mensal | Só na Fase 10; antes disso o jogo é completo sozinho |
| Trapaça no save local | Aceitável no jogo solo; ligas só com validação no servidor |
| Questões legais (marcas, pagamentos, dados) | Resolver antes da Fase 11, com apoio profissional |

**Ordem de corte, se faltar fôlego:** alianças, destinos novos, modo companheiro no celular,
ataques entre jogadores (ficam só contra rivais do jogo), dois dos três finais, salas extras.
