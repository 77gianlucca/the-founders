import { DealNPCDef } from './types';

export const DEAL_NPCS: DealNPCDef[] = [
  // ===================== TRANCOSO, BAHIA (LV 14+) =====================
  {
    id: 'trancoso_roberto',
    zone: 'trancoso',
    name: 'Roberto Monteiro',
    title: 'Magnata Agro-Tech & Private Equity • Quadrado',
    company: 'Monteiro Agro Capital',
    difficulty: 2,
    position: [-7, -5],
    coatColor: 0xf5f5f4,
    accentColor: 0xf97316,
    greeting:
      'Sente aqui na sombra da igreja do Quadrado. Em São Paulo todo mundo fala bonito em slide, mas aqui eu só fecho com quem entende margem real.',
    rewardCash: 34_000,
    rewardXp: 620,
    rewardDist: 0.24,
    rewardMrrMult: 0.12,
    contractName: 'Fundo Agro-Tech do Quadrado (+12% MRR)',
    rounds: [
      {
        npcLine:
          'Meu grupo controla 420 mil hectares e 3 tradings. Por que eu colocaria sua IA para operar no meu negócio em vez de um ERP tradicional?',
        clue: 'Dica: Bilionários do agro valorizam retorno por hectare, previsibilidade e zero blá-blá-blá.',
        options: [
          {
            text: 'Nossos agentes cruzam clima, frete e contratos em tempo real para proteger 4,8% de margem líquida por safra — ROI pago no primeiro trimestre.',
            tactic: 'Margem Real & ROI',
            trustDelta: 38,
            patienceDelta: 0,
            feedback:
              'Roberto sorri sob o chapéu Panamá: "Finalmente um garoto de IA que fala a língua do lucro líquido!"',
            isBest: true,
          },
          {
            text: 'Porque IA é o futuro da web3 e todo mundo na Faria Lima tá usando!',
            tactic: 'Buzzword Vazia',
            trustDelta: -10,
            patienceDelta: -35,
            feedback:
              '"Aqui na Bahia a gente foge da Faria Lima justamente para não ouvir essa conversa fiada."',
          },
          {
            text: 'Nosso software tem um dashboard moderno e bonito para o seu time olhar.',
            tactic: 'Estética Sem Caixa',
            trustDelta: 12,
            patienceDelta: -15,
            feedback:
              '"Tela bonita não enche navio de grãos. Me mostra onde entra dinheiro."',
          },
        ],
      },
      {
        npcLine:
          'Gostei do discurso. Mas meu conselho é cético com startup jovem. Como você estrutura a entrada nas minhas fazendas sem eu assumir o risco sozinho?',
        clue: 'Dica (Teoria dos Jogos): Alinhe incentivos com "skin in the game" — piloto medido + bônus de performance.',
        options: [
          {
            text: 'Fechamos um piloto pago enxuto em 12 fazendas por 60 dias com taxa de sucesso atrelada à economia comprovada de frete e insumos.',
            tactic: 'Skin in the Game',
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Roberto bate no ombro: "Quem divide o risco merece dividir o bolo. Assim que se negocia!"',
            isBest: true,
          },
          {
            text: 'Vocês pagam $500 mil adiantado sem garantia e a gente vê no que dá.',
            tactic: 'Risco Assimétrico',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Não fiquei bilionário assinando cheque em branco na praia."',
          },
          {
            text: 'Posso fazer tudo de graça por 2 anos só para ter o logo de vocês.',
            tactic: 'Desvalorização',
            trustDelta: 5,
            patienceDelta: -25,
            feedback:
              '"O que custa zero ninguém respeita dentro das minhas empresas."',
          },
        ],
      },
      {
        npcLine:
          'Negócio encaminhado. Além do nosso cheque de Private Equity, o que você quer da minha mesa aqui em Trancoso?',
        clue: 'Dica: Peça distribuição nas cooperativas e tradings parceiras dele.',
        options: [
          {
            text: 'Quero que você nos apresente aos 9 presidentes de cooperativas do seu círculo para escalarmos o padrão do setor no Brasil inteiro.',
            tactic: 'Distribuição no Círculo',
            statCheck: { stat: 'pitch', min: 2 },
            trustDelta: 40,
            patienceDelta: 0,
            feedback:
              'Roberto levanta a água de coco: "Cabeça de dono! Segunda-feira abro todas as portas. Deal fechado!"',
            isBest: true,
          },
          {
            text: 'Só transfere o Pix hoje que eu sumo e resolvo no código.',
            tactic: 'Visão Curta',
            trustDelta: 8,
            patienceDelta: -20,
            feedback:
              '"Você tá deixando na mesa o ativo mais caro que eu tenho: minha agenda."',
          },
          {
            text: 'Quero usar seu jatinho todo fim de semana de graça.',
            tactic: 'Deslumbramento',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Primeiro construa um império, depois pense em jato. Conversa encerrada."',
          },
        ],
      },
    ],
  },
  {
    id: 'trancoso_isabela',
    zone: 'trancoso',
    name: 'Isabela Costa',
    title: 'Herdeira & Fundadora de Retail Tech • Beach Club',
    company: 'Costa Omnichannel Group',
    difficulty: 2,
    position: [8, -6],
    coatColor: 0x0ea5e9,
    accentColor: 0xfb923c,
    greeting:
      'Bem-vindo ao beach club! Minha família opera 650 lojas de varejo premium. Adoro founders rápidos, desde que entendam de experiência de marca.',
    rewardCash: 44_000,
    rewardXp: 760,
    rewardDist: 0.28,
    rewardMrrMult: 0.14,
    contractName: 'Rede Omnichannel Retail BR (+14% MRR)',
    rounds: [
      {
        npcLine:
          'Nossas clientes VIP odeiam robôs engessados no WhatsApp. Como sua IA consegue aumentar conversão sem destruir o posicionamento da nossa marca?',
        clue: 'Dica: Personalização consultiva, memória de estilo e passagem suave para vendedora humana.',
        options: [
          {
            text: 'Nossa IA atua como concierge treinada no histórico de compras de cada cliente e aciona a vendedora da loja no momento exato do fechamento.',
            tactic: 'Concierge Híbrido',
            trustDelta: 40,
            patienceDelta: 0,
            feedback:
              'Isabela sorri empolgada: "Perfeito! Tecnologia invisível que eleva a vendedora em vez de parecer telemarketing."',
            isBest: true,
          },
          {
            text: 'A gente dispara 100 mil mensagens de promoção por hora até alguém comprar!',
            tactic: 'Spam Agressivo',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Isso queimaria 30 anos de marca em uma única tarde."',
          },
          {
            text: 'A cliente clica em 12 menus numéricos até achar o tamanho da peça.',
            tactic: 'UX Robótica',
            trustDelta: 0,
            patienceDelta: -30,
            feedback:
              '"Menu de banco no varejo de luxo? Jamais."',
          },
        ],
      },
      {
        npcLine:
          'Se eu colocar sua plataforma nas 650 lojas, quero exclusividade total no varejo brasileiro para minhas concorrentes não terem acesso. Aceita?',
        clue: 'Dica (Teoria dos Jogos): Troque exclusividade por prazo curto + compromisso mínimo de faturamento.',
        options: [
          {
            text: 'Topamos exclusividade de 6 meses no segmento de luxo condicionada ao rollout mínimo de 200 lojas em 90 dias.',
            tactic: 'Exclusividade por Meta',
            statCheck: { stat: 'negociacao', min: 2 },
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              '"Justo, inteligente e profissional. Você sabe proteger sua startup sem travar o negócio!"',
            isBest: true,
          },
          {
            text: 'Claro, exclusividade vitalícia de graça, não vendo pra mais ninguém!',
            tactic: 'Armadilha de Equity',
            trustDelta: -5,
            patienceDelta: -30,
            feedback:
              '"Se você entrega o futuro da empresa tão fácil, como vai aguentar os tubarões lá fora?"',
          },
          {
            text: 'De jeito nenhum, vou vender para seu maior rival amanhã de manhã.',
            tactic: 'Ameaça Hostil',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              'Isabela coloca os óculos escuros: "Então boa sorte com eles."',
          },
        ],
      },
      {
        npcLine:
          'Último ponto antes do sunset: meu grupo de amigas fundadoras e herdeiras investe junto em startups promissoras. Como você fecha o sindicato hoje?',
        clue: 'Dica: Crie pertencimento, upside claro e tração mensurável no varejo.',
        options: [
          {
            text: 'Reservamos uma fatia estratégica para o seu sindicato com acesso aos dados de conversão em tempo real e expansão conjunta para a América Latina.',
            tactic: 'Sindicato Estratégico',
            trustDelta: 40,
            patienceDelta: 0,
            feedback:
              'Isabela brinda com champanhe rosé: "Amei! Vou mandar no grupo agora mesmo. Contrato fechado!"',
            isBest: true,
          },
          {
            text: 'Só preciso que vocês postem um story marcando minha startup.',
            tactic: 'Pensamento Pequeno',
            trustDelta: 5,
            patienceDelta: -25,
            feedback:
              '"A gente movimenta centenas de milhões, não somos permuta de post."',
          },
          {
            text: 'Se não assinarem em 5 minutos eu dobro o preço!',
            tactic: 'Pressão Artificial',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Pressão barata não funciona aqui em Trancoso."',
          },
        ],
      },
    ],
  },

  // ===================== FLORIANÓPOLIS • JURERÊ (LV 20+) =====================
  {
    id: 'florianopolis_thiago',
    zone: 'florianopolis',
    name: 'Thiago Bittencourt',
    title: 'Super-Anjo do Sul & Dono de Superiate • Jurerê',
    company: 'Bittencourt Tech Syndicate',
    difficulty: 3,
    position: [-8, -5],
    coatColor: 0x0284c7,
    accentColor: 0x22d3ee,
    greeting:
      'Sobe no deck do superiate! Depois que vendi meu SaaS por R$ 800 milhões, passei a investir daqui de Jurerê. Só quero ver execução real, sem palco.',
    rewardCash: 72_000,
    rewardXp: 1120,
    rewardDist: 0.34,
    rewardMrrMult: 0.17,
    contractName: 'Sindicato Tech & Superiates de Jurerê (+17% MRR)',
    rounds: [
      {
        npcLine:
          'Todo verão aparece founder de Instagram aqui em Jurerê com carro alugado e churn de 18% ao mês. O que seus números provam de verdade?',
        clue: 'Dica: Mostre obsessão por unit economics, retenção líquida e eficiência de máquina de vendas.',
        options: [
          {
            text: 'Nosso churn mensal é abaixo de 2%, payback de aquisição em 3 meses e cada engenheiro com IA gera 4x mais MRR que a média do mercado.',
            tactic: 'Métricas de Elite',
            trustDelta: 40,
            patienceDelta: 0,
            feedback:
              'Thiago larga o espresso e sorri: "Aí sim! Founder que domina unit economics merece lugar neste deck."',
            isBest: true,
          },
          {
            text: 'Nosso reels bateu 1 milhão de views e temos 200 mil seguidores!',
            tactic: 'Métrica de Vaidade',
            trustDelta: -12,
            patienceDelta: -40,
            feedback:
              '"Like não paga servidor de GPU. Quero ver retenção e margem."',
          },
          {
            text: 'Ainda não medimos churn direito, mas o faturamento bruto tá subindo.',
            tactic: 'Cegueira Financeira',
            trustDelta: 8,
            patienceDelta: -20,
            feedback:
              '"Crescer com balde furado quebra empresa antes da Series A."',
          },
        ],
      },
      {
        npcLine:
          'Eu conecto 45 CEOs de SaaS de Florianópolis e São Paulo num grupo fechado. Por que eles deveriam plugar sua IA na base de clientes deles?',
        clue: 'Dica (Distribuição): Ofereça revenue share limpo + integração rápida que aumenta o ticket médio dos parceiros.',
        options: [
          {
            text: 'Oferecemos integração white-label em 48h com revenue share de 20% recorrente — cada parceiro aumenta o ticket médio sem desenvolver IA do zero.',
            tactic: 'Aliança de Distribuição',
            statCheck: { stat: 'distribuicao', min: 3 },
            trustDelta: 44,
            patienceDelta: 0,
            feedback:
              'Thiago abre o WhatsApp no celular: "Ganho imediato para os 45 CEOs. Isso vai viralizar na ilha!"',
            isBest: true,
          },
          {
            text: 'Porque eles têm obrigação de ajudar startups novas de graça.',
            tactic: 'Sem Incentivo',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"No mercado de software ninguém abre base de cliente sem ganhar junto."',
          },
          {
            text: 'Podemos mandar um PDF institucional de 60 páginas para eles lerem.',
            tactic: 'Fricção Alta',
            trustDelta: 6,
            patienceDelta: -25,
            feedback:
              '"Nenhum CEO lê PDF de 60 páginas olhando pro mar de Jurerê."',
          },
        ],
      },
      {
        npcLine:
          'Fecho o cheque-ponte com meu sindicato hoje, mas quero cláusula de pro-rata e veto em decisões de produto. Como você responde?',
        clue: 'Dica (Teoria dos Jogos): Aceite pro-rata justo para alinhar upside, mas defenda autonomia de produto do founder.',
        options: [
          {
            text: 'Pro-rata na próxima rodada está garantido — quero você lucrando junto na Series A. Já decisão de produto fica 100% com o time fundador para mantermos velocidade.',
            tactic: 'Limites Claros & Pro-Rata',
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Thiago estende a mão rindo: "Teste passado! Jamais invisto em founder que entrega controle de produto. Deal fechado em Jurerê!"',
            isBest: true,
          },
          {
            text: 'Pode mandar no produto, contratar meu time e decidir tudo por mim!',
            tactic: 'Submissão Total',
            trustDelta: -10,
            patienceDelta: -35,
            feedback:
              '"Eu quero ser anjo, não babá da sua empresa."',
          },
          {
            text: 'Não dou pro-rata nem informação financeira, só manda o dinheiro.',
            tactic: 'Opacidade Hostil',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Sem transparência e alinhamento não existe cheque meu."',
          },
        ],
      },
    ],
  },

  {
    id: 'florianopolis_helena',
    zone: 'florianopolis',
    name: 'Helena Zanatta',
    title: 'Gestora do Fundo Maré Azul • Ilha do Silício',
    company: 'Maré Azul Climate Ventures',
    difficulty: 3,
    position: [8, -6],
    coatColor: 0x0f766e,
    accentColor: 0x5eead4,
    greeting:
      'Senta aqui no trapiche. Floripa virou polo de tecnologia porque a gente aprendeu a crescer sem destruir a ilha. Meu fundo só investe em IA que prova impacto com dado, não com post.',
    rewardCash: 64_000,
    rewardXp: 1040,
    rewardDist: 0.3,
    rewardMrrMult: 0.15,
    contractName: 'Fundo Maré Azul de Clima & Oceano (+15% MRR)',
    rounds: [
      {
        npcLine:
          'Recebo três decks por semana dizendo que a IA "salva o planeta". Como eu sei que o seu impacto não é greenwashing com gráfico bonito?',
        clue: 'Dica: Fundos de impacto exigem MRV — medição, relato e verificação por terceiros, com a mesma régua do financeiro.',
        options: [
          {
            text: 'Cada tonelada evitada entra num relatório trimestral auditado por terceiro, com a mesma régua de MRV que usamos para receita. Se o número não fecha, o bônus da equipe não sai.',
            tactic: 'Impacto Auditável',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Helena anota no caderno molhado de maresia: "MRV amarrado a bônus. Isso eu consigo levar ao comitê."',
            isBest: true,
          },
          {
            text: 'Nosso logo é verde e a gente planta uma árvore a cada assinatura.',
            tactic: 'Marketing Verde',
            trustDelta: -12,
            patienceDelta: -35,
            feedback: '"Árvore por assinatura é o greenwashing mais antigo do livro. Próximo."',
          },
          {
            text: 'A IA otimiza tudo, então naturalmente o impacto deve ser positivo.',
            tactic: 'Fé no Algoritmo',
            trustDelta: 8,
            patienceDelta: -18,
            feedback: '"Deve ser? Meu LP não aceita \'deve ser\'. Quero ver medido."',
          },
        ],
      },
      {
        npcLine:
          'O piloto seria com a cooperativa de pescadores da Barra da Lagoa. Eles têm medo de entregar dados de pesca e perder o ponto para barco grande. Como você resolve isso?',
        clue: 'Dica (Teoria dos Jogos): Quem gera o dado precisa ganhar com ele. Propriedade + participação tornam a cooperação estável.',
        options: [
          {
            text: 'Os dados ficam com a cooperativa, sob LGPD e contrato de licença revogável. Eles recebem participação na receita de cada previsão vendida e veto sobre quem compra.',
            tactic: 'Dado é do Pescador',
            trustDelta: 38,
            patienceDelta: 0,
            feedback: 'Helena sorri pela primeira vez: "Com veto e participação, o Seu Nilo assina. Ninguém tinha oferecido isso."',
            isBest: true,
            statCheck: { stat: 'negociacao', min: 3 },
          },
          {
            text: 'A gente coleta tudo de graça e depois vê como compensar.',
            tactic: 'Extração',
            trustDelta: -15,
            patienceDelta: -40,
            feedback: '"Isso é exatamente o que os barcos grandes fazem. Você acabou de perder a cooperativa."',
          },
          {
            text: 'Os dados ficam anonimizados no nosso servidor, eles podem confiar.',
            tactic: 'Confia em Mim',
            trustDelta: 10,
            patienceDelta: -15,
            feedback: '"Anonimizado no SEU servidor. Para eles, a diferença é toda."',
          },
        ],
      },
      {
        npcLine:
          'Última coisa. Meu cheque é de impacto, não de crescimento a qualquer custo. Como estruturamos o dinheiro sem te empurrar para queimar caixa?',
        clue: 'Dica: Capital misto (blended finance) com parcelas por marco alinha impacto e crescimento sem pressão artificial.',
        options: [
          {
            text: 'Parcelas liberadas por marco: piloto validado, 3 cooperativas ativas e o relatório de MRV entregue. Sem marco, sem parcela, e o fundo mantém assento de observador.',
            tactic: 'Capital por Marcos',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: '"Marcos claros, observador no conselho e nada de burn para inflar métrica. Temos acordo, founder."',
            isBest: true,
          },
          {
            text: 'Quero o cheque inteiro adiantado e exclusividade da região por 10 anos.',
            tactic: 'Exclusividade Abusiva',
            trustDelta: -14,
            patienceDelta: -38,
            feedback: '"Dez anos de exclusividade numa ilha inteira? Isso não é parceria, é capitania hereditária."',
          },
          {
            text: 'Pode mandar como achar melhor, a gente se adapta.',
            tactic: 'Passividade',
            trustDelta: 12,
            patienceDelta: -12,
            feedback: '"Founder que não estrutura o próprio round não estrutura a própria empresa."',
          },
        ],
      },
    ],
  },

  // ===================== IBIZA & MAIORCA (LV 26+) =====================
  {
    id: 'ibiza_mateo',
    zone: 'ibiza',
    name: 'Mateo Soler',
    title: 'Baleia Cripto/AI & Syndicate Europeu • Ibiza',
    company: 'Soler Sovereign DAO & AI',
    difficulty: 3,
    position: [-8, -6],
    coatColor: 0x581c87,
    accentColor: 0xec4899,
    greeting:
      'Bem-vindo a bordo em Ibiza. Entre um set de música eletrônica e outro, alocamos dezenas de milhões em IA e liquidez global. Mostre sua tese.',
    rewardCash: 135_000,
    rewardXp: 1850,
    rewardDist: 0.46,
    rewardMrrMult: 0.22,
    contractName: 'Syndicate Cripto-AI do Mediterrâneo (+22% MRR)',
    rounds: [
      {
        npcLine:
          'Agentes de IA vão transacionar trilhões entre si em 5 anos. Sua arquitetura já nasceu preparada para escala global sem fronteiras ou ainda é software local?',
        clue: 'Dica: Mostre interoperabilidade global, liquidação automatizada e execução verificável.',
        options: [
          {
            text: 'Nossos agentes operam multi-moeda com trilha criptográfica auditável e roteamento distribuído — prontos para contratos autônomos em qualquer jurisdição.',
            tactic: 'Arquitetura Sem Fronteiras',
            trustDelta: 40,
            patienceDelta: 0,
            feedback:
              'Mateo ergue a taça ao som do pôr do sol: "Visão soberana! Você enxerga onde o capital global está indo."',
            isBest: true,
          },
          {
            text: 'A gente só emite boleto manual em uma cidade por enquanto.',
            tactic: 'Escala Limitada',
            trustDelta: -10,
            patienceDelta: -35,
            feedback:
              '"Pequeno demais para o nosso syndicate do Mediterrâneo."',
          },
          {
            text: 'Não entendo nada de liquidação, só quero surfar o hype de IA.',
            tactic: 'Amadorismo',
            trustDelta: -18,
            patienceDelta: -42,
            feedback:
              '"Surfistas de hype quebram na primeira virada de ciclo."',
          },
        ],
      },
      {
        npcLine:
          'Meu grupo quer lançar um token especulativo da sua startup na semana que vem para multiplicar rápido e sair no topo. Topa o esquema?',
        clue: 'Dica (Teoria dos Jogos): Rejeite pump-and-dump — proponha alinhamento de longo prazo (vesting + receita real em dólar).',
        options: [
          {
            text: 'Pump-and-dump destrói o ativo em 30 dias. Proponho vesting de 24 meses ancorado em receita real em dólar e créditos de compute — ganho 10x maior e sustentável.',
            tactic: 'Incentivo de Longo Prazo',
            statCheck: { stat: 'negociacao', min: 3 },
            trustDelta: 44,
            patienceDelta: 0,
            feedback:
              'Mateo ri alto: "Estava testando sua espinha dorsal! Os verdadeiros bilionários aqui constroem monopólios, não golpes de uma semana."',
            isBest: true,
          },
          {
            text: 'Bora! Vamos inflar o preço hoje e vender tudo amanhã de manhã!',
            tactic: 'Ganância Curto-Prazo',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Se você aceita destruir seus clientes por trocado, vai tentar me enganar também."',
          },
          {
            text: 'Tenho medo de mercados internacionais, melhor não fazer nada.',
            tactic: 'Paralisia',
            trustDelta: 0,
            patienceDelta: -30,
            feedback:
              '"Quem tem medo de jogar grande não sobrevive em Ibiza."',
          },
        ],
      },
      {
        npcLine:
          'Última jogada antes da festa no iate: nosso pool tem acesso a clusters de GPU subutilizados na Europa. Como você integra isso ao nosso acordo?',
        clue: 'Dica: Combine capital + acesso prioritário a compute com custo reduzido.',
        options: [
          {
            text: 'Convertemos parte do aporte em crédito de compute com 35% de desconto sobre tabela — vocês ganham upside no equity e nós explodimos nossa margem bruta.',
            tactic: 'Capital + Compute',
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Mateo aperta sua mão com firmeza: "Jogada de mestre! Bem-vindo ao syndicate de Ibiza!"',
            isBest: true,
          },
          {
            text: 'Não quero compute, só quero patrocínio de camarote na ilha.',
            tactic: 'Foco Errado',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Camarote se compra depois do IPO. Reunião encerrada."',
          },
          {
            text: 'Deixa o compute parado mesmo, a gente paga nuvem cara.',
            tactic: 'Ineficiência',
            trustDelta: 8,
            patienceDelta: -20,
            feedback:
              '"Desperdiçar vantagem de custo não combina com founders de elite."',
          },
        ],
      },
    ],
  },
  {
    id: 'ibiza_freya',
    zone: 'ibiza',
    name: 'Freya Lindqvist',
    title: 'Magnata de Mídia & Fundos Nórdicos • Maiorca',
    company: 'Nordic Crown Media & Ventures',
    difficulty: 4,
    position: [8, -5],
    coatColor: 0x1e293b,
    accentColor: 0xf472b6,
    greeting:
      'Na minha vila em Maiorca avaliamos o que realmente importa: governança, alcance europeu e poder de distribuição. Convence-me.',
    rewardCash: 185_000,
    rewardXp: 2400,
    rewardDist: 0.62,
    rewardMrrMult: 0.26,
    contractName: 'Aliança Mídia & Fundos Nórdicos (+26% MRR)',
    rounds: [
      {
        npcLine:
          'Nossos fundos soberanos nórdicos e 60 veículos de mídia exigem soberania total de dados. Como você garante que segredos editoriais e financeiros não vazem?',
        clue: 'Dica: Demonstre arquitetura Zero-Trust, enclaves isolados e auditoria em tempo real.',
        options: [
          {
            text: 'Rodamos inferência em enclaves isolados por cliente com criptografia ponta a ponta, logs auditáveis e política zero-training sobre dados privados.',
            tactic: 'Soberania & Zero-Trust',
            statCheck: { stat: 'tech', min: 4 },
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Freya assente com elegância: "Padrão de Estocolmo e Zurique. Agora você tem minha atenção total."',
            isBest: true,
          },
          {
            text: 'A gente joga tudo numa API pública e torce pra ninguém vazar.',
            tactic: 'Negligência',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Em 10 minutos nossos advogados vetariam sua empresa para sempre."',
          },
          {
            text: 'Prometo na palavra que nossos devs não vão olhar o banco de dados.',
            tactic: 'Segurança Amadora',
            trustDelta: -5,
            patienceDelta: -30,
            feedback:
              '"Governança europeia exige prova criptográfica, não promessa."',
          },
        ],
      },
      {
        npcLine:
          'Minha rede de mídia alcança 90 milhões de executivos europeus por mês. Se eu abrir esse canhão de distribuição para sua startup, qual é o modelo justo?',
        clue: 'Dica: Proponha media-for-upside / distribuição embutida baseada em receita gerada em vez de pagar mídia fixa cara.',
        options: [
          {
            text: 'Estruturamos um acordo de distribuição por performance + co-branding editorial: vocês lucram sobre cada conta enterprise convertida na Europa.',
            tactic: 'Distribuição por Performance',
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Freya sorri: "Transformar audiência em receita recorrente de software. Excelente alinhamento."',
            isBest: true,
          },
          {
            text: 'Vocês divulgam nossa marca de graça porque somos legais.',
            tactic: 'Ingenuo',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Nosso inventário editorial vale bilhões. Ninguém entra de favor."',
          },
          {
            text: 'Posso comprar dois banners pequenos mês que vem.',
            tactic: 'Subutilização',
            trustDelta: 5,
            patienceDelta: -25,
            feedback:
              '"Pequeno demais para justificar uma reunião em Maiorca."',
          },
        ],
      },
      {
        npcLine:
          'Fechamento: os fundos nórdicos querem prioridade de entrada na sua próxima rodada e expansão conjunta para Londres e Zurique. Sua palavra final?',
        clue: 'Dica: Vincule direitos preferenciais a metas concretas de abertura de contas enterprise.',
        options: [
          {
            text: 'Concedemos direito preferencial de co-liderança atrelado à abertura de 15 contas âncora em Londres, Estocolmo e Zurique no primeiro semestre.',
            tactic: 'Aliança com Gatilho Real',
            trustDelta: 42,
            patienceDelta: 0,
            feedback:
              'Freya fecha o caderno de couro: "Precisão impecável. Bem-vindo ao eixo nórdico-europeu!"',
            isBest: true,
          },
          {
            text: 'Entrego 40% da empresa hoje sem nenhuma meta de entrega.',
            tactic: 'Diluição Destrutiva',
            trustDelta: -10,
            patienceDelta: -35,
            feedback:
              '"Founder que se dilui sem critério perde o comando antes de virar unicórnio."',
          },
          {
            text: 'Não quero investidor europeu me cobrando governança.',
            tactic: 'Rejeição',
            trustDelta: -25,
            patienceDelta: -45,
            feedback:
              '"Então nossos caminhos terminam neste terraço."',
          },
        ],
      },
    ],
  },

  // ===================== COURCHEVEL (LV 30+) =====================
  {
    id: 'courchevel_henri',
    zone: 'courchevel',
    name: 'Henri Laurent',
    title: 'Managing Partner • Alpine Family Office',
    company: 'Laurent Patrimoine',
    difficulty: 2,
    position: [-8, -6],
    coatColor: 0x1e3a8a,
    accentColor: 0xfbbf24,
    greeting: 'Bienvenue à Courchevel. Aqui nas montanhas fechamos negócios com quem tem visão de longo prazo, não com vendedores desesperados.',
    rewardCash: 95_000,
    rewardXp: 1400,
    rewardDist: 0.35,
    rewardMrrMult: 0.18,
    contractName: 'Aliança Family Office Europeu (+18% MRR)',
    rounds: [
      {
        npcLine: 'Todo mês dezenas de founders de IA vêm me pedir cheque. Por que sua startup não vai virar apenas mais um wrapper descartável ano que vem?',
        clue: 'Dica: Ele valoriza defensabilidade (moat) e clientes corporativos reais, não hype.',
        options: [
          {
            text: 'Nossos modelos rodam dentro do workflow crítico de clientes B2B com alto custo de troca e 96% de retenção.',
            tactic: 'Moat & Retenção',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Henri assente lentamente: "Excelente. Retenção corporativa é o que separa empresas reais de brinquedos."',
            isBest: true,
          },
          {
            text: 'Porque estamos usando os prompts mais modernos do mercado e crescendo no TikTok!',
            tactic: 'Hype Social',
            trustDelta: -5,
            patienceDelta: -35,
            feedback: 'Henri franze a testa: "Modinhas evaporam antes da próxima temporada de neve."',
          },
          {
            text: 'Nosso time de SDRs fecha vendas rápido, então o dinheiro entra todo dia.',
            tactic: 'Foco em Vendas',
            trustDelta: 15,
            patienceDelta: -10,
            feedback: '"Tração comercial ajuda, mas ainda quero ver barreira de entrada."',
          },
        ],
      },
      {
        npcLine: 'Interessante. Nossas empresas investidas na França e Suíça sofrem com processos lentos. Como você entraria nesse mercado conservador?',
        clue: 'Dica: Europeus em Courchevel valorizam exclusividade, compliance e pilotos VIP.',
        options: [
          {
            text: 'Propomos um piloto fechado para 3 empresas do seu portfólio com SLA dedicado e conformidade total de dados.',
            tactic: 'Exclusividade VIP',
            trustDelta: 45,
            patienceDelta: 0,
            feedback: 'Henri sorri e ergue a taça: "Exatamente a postura que eu esperava. Vamos estruturar o piloto!"',
            isBest: true,
          },
          {
            text: 'Damos 50% de desconto se vocês assinarem hoje mesmo antes do almoço.',
            tactic: 'Desconto Agressivo',
            trustDelta: -10,
            patienceDelta: -40,
            feedback: '"Aqui em Courchevel, desconto agressivo cheira a desespero."',
          },
          {
            text: 'Podemos mandar nosso link de self-service e o time de vocês testa quando quiser.',
            tactic: 'Self-Service',
            trustDelta: 10,
            patienceDelta: -15,
            feedback: '"Um pouco frio demais para nossos conselhos europeus, mas compreendo."',
          },
        ],
      },
      {
        npcLine: 'Última questão antes de assinar: qual contrapartida você pede além do capital?',
        clue: 'Dica: Peça distribuição e portas abertas — mostra maturidade de Founder.',
        options: [
          {
            text: 'Acesso direto aos CEOs das suas 12 empresas industriais para escalarmos nossa distribuição na Europa.',
            tactic: 'Smart Money & Distribuição',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Henri aperta sua mão com firmeza: "Você pensa grande. Deal fechado!"',
            isBest: true,
          },
          {
            text: 'Só o dinheiro mesmo, eu resolvo o resto sozinho no código.',
            tactic: 'Lobo Solitário',
            trustDelta: 10,
            patienceDelta: -15,
            feedback: '"Subestimar nossa rede é um erro, mas ainda gosto do seu produto."',
          },
          {
            text: 'Quero que você dobre o valuation agora ou eu vou para outro chalé.',
            tactic: 'Ultimato',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: 'Henri fecha a pasta: "Ameaças não funcionam nos Alpes."',
          },
        ],
      },
    ],
  },
  {
    id: 'courchevel_celine',
    zone: 'courchevel',
    name: 'Céline Moreau',
    title: 'Bilhonária • Luxury Retail & AI Syndicate',
    company: 'Maison Moreau (VIP Inverno)',
    difficulty: 3,
    winterOnly: true,
    position: [10, -8],
    coatColor: 0x7c2d12,
    accentColor: 0xfde047,
    greeting: 'Apenas na temporada de Inverno eu abro meu chalé para novos Founders. Mostre que você pertence a esta mesa.',
    rewardCash: 240_000,
    rewardXp: 2800,
    rewardDist: 0.65,
    rewardMrrMult: 0.28,
    contractName: 'Sindicato VIP de Courchevel (+28% MRR)',
    rounds: [
      {
        npcLine: 'O mercado de luxo exige perfeição invisível. Se sua IA cometer um erro grosseiro com um cliente nosso, perdemos décadas de marca.',
        clue: 'Dica: Combine precisão técnica (guardrails) com controle humano no luxo.',
        options: [
          {
            text: 'Implementamos guardrails determinísticos e revisão assistida para contas VIP — zero alucinação em ponto de contato crítico.',
            tactic: 'Arquitetura Segura',
            statCheck: { stat: 'tech', min: 3 },
            trustDelta: 42,
            patienceDelta: 0,
            feedback: 'Céline brilha os olhos: "Finalmente alguém que entende que confiança é o verdadeiro luxo."',
            isBest: true,
          },
          {
            text: 'IA às vezes erra mesmo, faz parte da inovação rápida.',
            tactic: 'Move Fast',
            trustDelta: -15,
            patienceDelta: -45,
            feedback: '"Inaceitável em Paris ou Genebra."',
          },
          {
            text: 'Nossos vendedores prometem que a IA nunca falha.',
            tactic: 'Promessa Vazia',
            trustDelta: 0,
            patienceDelta: -30,
            feedback: '"Promessas sem engenharia por trás não me convencem."',
          },
        ],
      },
      {
        npcLine: 'Meu sindicato reúne 14 bilionários esta semana em Courchevel. Como você estrutura a exclusividade para nos convencer a entrar juntos?',
        clue: 'Dica: Crie escassez elegante e alinhamento de upside.',
        options: [
          {
            text: 'Oferecemos uma janela de 6 meses de acesso prioritário no setor de luxo + participação no crescimento global.',
            tactic: 'Alinhamento Estratégico',
            trustDelta: 45,
            patienceDelta: 0,
            feedback: '"Elegante e inteligente. Você sabe falar a língua do capital paciente."',
            isBest: true,
          },
          {
            text: 'Vendo a empresa inteira pra vocês hoje se pagarem à vista.',
            tactic: 'Exit Prematuro',
            trustDelta: -10,
            patienceDelta: -35,
            feedback: '"Eu invisto em fundadores com fome de construir impérios, não de sair cedo."',
          },
          {
            text: 'Cada um paga uma assinatura mensal básica e depois a gente vê.',
            tactic: 'Ticket Baixo',
            trustDelta: 12,
            patienceDelta: -15,
            feedback: '"Pequeno demais para a escala do nosso sindicato."',
          },
        ],
      },
      {
        npcLine: 'Se fecharmos agora, qual é o seu próximo passo estratégico fora da Europa?',
        clue: 'Dica: Mostre ambição global conectando EUA e Ásia.',
        options: [
          {
            text: 'Usar a tração europeia como alavanca para escalar distribuição no Vale do Silício e otimizar custos de infra na China.',
            tactic: 'Visão Global',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Céline assina o memorando: "Brilhante. Bem-vindo ao círculo interno de Courchevel!"',
            isBest: true,
          },
          {
            text: 'Ficar confortável aqui na neve aproveitando os lucros.',
            tactic: 'Zona de Conforto',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: '"Conforto mata startups antes da Series B."',
          },
          {
            text: 'Contratar mais 50 pessoas aleatórias semana que vem.',
            tactic: 'Inchaço',
            trustDelta: 5,
            patienceDelta: -25,
            feedback: '"Headcount sem eficiência queima caixa rápido."',
          },
        ],
      },
    ],
  },

  // ===================== SILICON VALLEY (LV 35+) =====================
  {
    id: 'sv_marcus',
    zone: 'silicon_valley',
    name: 'Marcus Vance',
    title: 'General Partner • Sand Hill Road',
    company: 'Apex Horizon VC',
    difficulty: 3,
    position: [-9, -5],
    coatColor: 0x0f172a,
    accentColor: 0x38bdf8,
    greeting: 'Você tem 3 minutos antes da minha próxima call com a OpenAI. Me convença que sua startup pode bater $100M ARR.',
    rewardCash: 320_000,
    rewardXp: 3600,
    rewardDist: 0.75,
    rewardMrrMult: 0.32,
    contractName: 'Term Sheet Series A — Sand Hill (+32% MRR)',
    rounds: [
      {
        npcLine: 'Qual é o seu "unfair advantage" quando uma Big Tech lançar uma feature parecida com a sua na próxima terça-feira?',
        clue: 'Dica: VCs do Vale amam data flywheel proprietário e distribuição embutida.',
        options: [
          {
            text: 'Nosso flywheel de dados proprietários de vendas melhora o modelo a cada call fechada — Big Techs genéricas não têm esse contexto.',
            tactic: 'Data Flywheel',
            trustDelta: 42,
            patienceDelta: 0,
            feedback: 'Marcus inclina-se na cadeira: "Agora estamos falando a língua de Sand Hill Road."',
            isBest: true,
          },
          {
            text: 'A gente reza pra eles não copiarem e baixa o preço.',
            tactic: 'Guerra de Preço',
            trustDelta: -15,
            patienceDelta: -45,
            feedback: '"Competir por preço contra trilhões de dólares é suicídio."',
          },
          {
            text: 'Nossa interface tem botões mais bonitos.',
            tactic: 'Estética Rasa',
            trustDelta: 5,
            patienceDelta: -25,
            feedback: '"UI é copiável em uma sprint. Preciso de moat estrutural."',
          },
        ],
      },
      {
        npcLine: 'Seus números de aquisição precisam provar eficiência. Como está seu payback de CAC e expansão de receita?',
        clue: 'Dica: Fale de automação de SDRs com IA mantendo payback curto e NRR > 125%.',
        options: [
          {
            text: 'Nossos agentes SDR reduzem CAC em 60%, payback em 3 meses e expansão de assentos puxa NRR acima de 130%.',
            tactic: 'Unit Economics Elite',
            statCheck: { stat: 'pitch', min: 4 },
            trustDelta: 45,
            patienceDelta: 0,
            feedback: 'Marcus anota no iPad: "Métricas de top 1% da nossa carteira. Continue."',
            isBest: true,
          },
          {
            text: 'Não olhamos CAC ainda, o importante é queimar dinheiro pra crescer.',
            tactic: 'Burn Descontrolado',
            trustDelta: -10,
            patienceDelta: -40,
            feedback: '"2021 acabou, amigo. Eficiência de capital é lei agora."',
          },
          {
            text: 'Crescemos só no boca a boca orgânico, bem devagar.',
            tactic: 'Crescimento Lento',
            trustDelta: 10,
            patienceDelta: -20,
            feedback: '"Bom para lifestyle business, lento demais para venture scale."',
          },
        ],
      },
      {
        npcLine: 'Fechado. Mas eu quero 25% da empresa por um valuation conservador. O que você me diz?',
        clue: 'Dica: Negocie com firmeza e leverage sem ser arrogante — proponha milestones.',
        options: [
          {
            text: 'Adoraria você no board, mas com nossa tração internacional o teto é 15% — podemos atrelar um bônus de alocação na Series B.',
            tactic: 'Âncora Firme + Upside',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Marcus ri: "Gostei da firmeza. 16% e eu lidero a rodada agora. Deal!"',
            isBest: true,
          },
          {
            text: 'Aceito qualquer coisa, pode levar 35% se quiser!',
            tactic: 'Submissão',
            trustDelta: -5,
            patienceDelta: -30,
            feedback: '"Se você não defende seu próprio equity, não vai defender a empresa."',
          },
          {
            text: 'Você não sabe nada de IA, vou levantar no Twitter.',
            tactic: 'Arrogância',
            trustDelta: -25,
            patienceDelta: -50,
            feedback: '"Boa sorte lá fora. Reunião encerrada."',
          },
        ],
      },
    ],
  },
  {
    id: 'sv_elena',
    zone: 'silicon_valley',
    name: 'Elena Park',
    title: 'VP of AI Partnerships • Cloud Giant',
    company: 'HyperScale Cloud',
    difficulty: 4,
    position: [9, -6],
    coatColor: 0x0f766e,
    accentColor: 0x2dd4bf,
    greeting: 'Nosso marketplace distribui software para 400 mil empresas americanas. Só colocamos parceiros prontos para escala brutal.',
    rewardCash: 450_000,
    rewardXp: 4800,
    rewardDist: 1.1,
    rewardMrrMult: 0.38,
    contractName: 'Distribuição Marketplace EUA (+38% MRR)',
    rounds: [
      {
        npcLine: 'Se ativarmos co-selling com nossos 2.000 executivos de conta nos EUA, sua infra aguenta 50x de tráfego amanhã?',
        clue: 'Dica: Mostre arquitetura multi-região e fallback de modelos.',
        options: [
          {
            text: 'Roteamento multi-modelo com auto-scaling e fallback automático — latência abaixo de 300ms mesmo em pico 50x.',
            tactic: 'Resiliência Cloud',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Elena aprova: "Engenharia sólida. Nosso time de soluções vai adorar."',
            isBest: true,
          },
          {
            text: 'Roda num servidor só mas a gente reinicia se cair.',
            tactic: 'Improviso',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: '"Enterprise nos EUA cancela contrato no primeiro downtime."',
          },
          {
            text: 'A gente contrata mais devs depois que vender.',
            tactic: 'Reativo',
            trustDelta: 5,
            patienceDelta: -25,
            feedback: '"Arriscado demais para nossa reputação."',
          },
        ],
      },
      {
        npcLine: 'Nossos vendedores só promovem parceiros que ajudam eles a bater a cota de consumo de nuvem. Como você alinha o incentivo?',
        clue: 'Dica: Mostre que cada cliente seu puxa alto consumo de computação na nuvem dela.',
        options: [
          {
            text: 'Cada agente nosso consome inferência contínua na HyperScale e conta 100% para a cota do seu time comercial.',
            tactic: 'Incentivo Alinhado',
            trustDelta: 45,
            patienceDelta: 0,
            feedback: '"Brilhante! Assim nossos 2.000 reps vão brigar para vender o seu produto."',
            isBest: true,
          },
          {
            text: 'Vocês divulgam de graça porque nosso produto é legal.',
            tactic: 'Ingênuo',
            trustDelta: -10,
            patienceDelta: -40,
            feedback: '"No Vale do Silício ninguém move um dedo sem alinhamento de incentivos."',
          },
          {
            text: 'Pagamos um café para cada vendedor que indicar.',
            tactic: 'Incentivo Fraco',
            trustDelta: 5,
            patienceDelta: -25,
            feedback: '"Nossos executivos fecham milhões, precisa ser estrutural."',
          },
        ],
      },
      {
        npcLine: 'Perfeito. Queremos exclusividade na América do Norte por 2 anos. Topa?',
        clue: 'Dica: Nunca entregue exclusividade sem garantia mínima de receita.',
        options: [
          {
            text: 'Fechamos exclusividade de 12 meses condicionada a um compromisso mínimo de $5M em pipeline gerado por vocês.',
            tactic: 'Exclusividade Condicionada',
            trustDelta: 42,
            patienceDelta: 0,
            feedback: 'Elena sorri: "Negociador de alto nível. Contrato de distribuição assinado!"',
            isBest: true,
          },
          {
            text: 'Fechado, 5 anos de exclusividade sem compromisso nenhum!',
            tactic: 'Ceder Demais',
            trustDelta: -10,
            patienceDelta: -30,
            feedback: '"Fácil demais... me faz duvidar da sua maturidade comercial."',
          },
          {
            text: 'Jamais! Não confio em Big Tech.',
            tactic: 'Confronto',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: '"Então não faz sentido estarmos nesta sala."',
          },
        ],
      },
    ],
  },

  // ===================== RÚSSIA / MOSCOU (LV 38+ — EXTREMO!) =====================
  {
    id: 'russia_viktor',
    zone: 'russia',
    name: 'Viktor Orlov',
    title: 'Oligarca de Energia Nuclear & Mega Compute • Moscou',
    company: 'Volga Atom & SuperCompute',
    difficulty: 5,
    position: [-8, -6],
    coatColor: 0x450a0a,
    accentColor: 0xdc2626,
    greeting:
      'Bem-vindo a Moscou. No Ocidente eles brigam por slides; aqui controlamos usinas nucleares e rios gelados para resfriar superclusters. Você aguenta o peso desta mesa?',
    rewardCash: 780_000,
    rewardXp: 7200,
    rewardDist: 1.45,
    rewardMrrMult: 0.48,
    contractName: 'Aliança Nuclear & Mega Compute Moscou (+48% MRR)',
    rounds: [
      {
        npcLine:
          'Todos acham que o gargalo da AGI é algoritmo. Mentira: o gargalo é MegaWatt contínuo e refrigeração ártica. Quanto custa treinar seu modelo hoje?',
        clue: 'Dica: Mostre domínio absoluto de custo por MegaWatt-hora, utilização de GPU e eficiência energética.',
        options: [
          {
            text: 'Reduzimos o custo por token em 58% com quantização proprietária — plugados na sua energia nuclear base-load, nosso cluster vira o mais barato do planeta.',
            tactic: 'Domínio de Energia & Compute',
            trustDelta: 34,
            patienceDelta: 0,
            feedback:
              'Viktor acena com respeito raro: "Você não fala como um garoto de aplicativo. Fala como um industrial de compute."',
            isBest: true,
          },
          {
            text: 'A gente paga conta de nuvem no cartão de crédito mesmo, sem olhar energia.',
            tactic: 'Ingenuo em Infra',
            trustDelta: -18,
            patienceDelta: -40,
            feedback:
              '"Quem depende de aluguel caro morre antes de treinar um Foundation Model."',
          },
          {
            text: 'Energia não importa, basta escrever prompts melhores!',
            tactic: 'Visão Rasa',
            trustDelta: -25,
            patienceDelta: -45,
            feedback:
              'Viktor ri friamente: "A física não negocia com slogans."',
          },
        ],
      },
      {
        npcLine:
          'Tenho três consórcios querendo comprar meus 50 MegaWatts dedicados pelo dobro do seu orçamento. Por que eu não deveria fechar com eles hoje?',
        clue: 'Dica (Teoria dos Jogos — Blefe de Oligarca): Não entre em pânico nem implore — ofereça demanda garantida 24/7 (take-or-pay) que maximiza o retorno da usina.',
        options: [
          {
            text: 'Consórcios especulativos cancelam carga quando o ciclo vira. Nós garantimos contrato take-or-pay de 36 meses com 98% de ocupação contínua e pré-compra escalonada.',
            tactic: 'Contra-Blefe Take-or-Pay',
            statCheck: { stat: 'negociacao', min: 5 },
            trustDelta: 36,
            patienceDelta: 0,
            feedback:
              'Viktor observa você por cinco segundos e sorri: "Nervos de aço. Energia nuclear precisa de carga constante — você leu meu jogo."',
            isBest: true,
          },
          {
            text: 'Por favor, eu pago o triplo! Não fecha com eles!',
            tactic: 'Caiu no Blefe',
            trustDelta: -15,
            patienceDelta: -38,
            feedback:
              '"Fraqueza nesta sala custa caro. Você acaba de perder todo o seu poder de barganha."',
          },
          {
            text: 'Então fecha com eles, eu não preciso de energia barata.',
            tactic: 'Saída Impulsiva',
            trustDelta: -22,
            patienceDelta: -45,
            feedback:
              '"Arrogância sem alternativa não constrói Data Centers."',
          },
        ],
      },
      {
        npcLine:
          'Seus clientes globais vão exigir redundância e zero interrupção geopolítica. Como sua engenharia opera clusters aqui sem travar sua operação mundial?',
        clue: 'Dica: Separe treinamento pesado (pesos criptografados offline) da inferência distribuída global.',
        options: [
          {
            text: 'Usamos os clusters de alta energia para pré-treinamento assíncrono em contêineres criptografados, sincronizando apenas os pesos finais para inferência multi-região.',
            tactic: 'Arquitetura Desacoplada',
            trustDelta: 34,
            patienceDelta: 0,
            feedback:
              '"Engenharia pragmática e à prova de choque. Meus engenheiros chefes vão aprovar na hora."',
            isBest: true,
          },
          {
            text: 'Deixamos o banco de dados inteiro exposto sem redundância nenhuma.',
            tactic: 'Ponto Único de Falha',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Imprudência de iniciante. Um único incidente afundaria nós dois."',
          },
          {
            text: 'Escondemos tudo e rezamos para nenhum cliente descobrir.',
            tactic: 'Improviso Perigoso',
            trustDelta: -12,
            patienceDelta: -38,
            feedback:
              '"O segredo sem arquitetura sempre vaza no pior momento."',
          },
        ],
      },
      {
        npcLine:
          'Último brinde na neve de Moscou: selamos 50MW agora com opção de 200MW para sua corrida da Singularidade. Qual sua cláusula final?',
        clue: 'Dica: Trave o preço da energia por 5 anos com opção de expansão e bônus de eficiência compartilhada.',
        options: [
          {
            text: 'Travamos tarifa fixa de energia por 5 anos com gatilho de expansão para 200MW e compartilhamos 15% dos ganhos de eficiência térmica que nossa IA otimizar na sua usina.',
            tactic: 'Pacto Industrial Win-Win',
            trustDelta: 38,
            patienceDelta: 0,
            feedback:
              'Viktor levanta o copo de cristal: "Na zdorovie! Você garantiu o combustível nuclear da sua Singularidade. Acordo fechado!"',
            isBest: true,
          },
          {
            text: 'Quero que você me dê a usina inteira de graça.',
            tactic: 'Delírio',
            trustDelta: -25,
            patienceDelta: -48,
            feedback:
              '"A porta fica logo ali no corredor gelado."',
          },
          {
            text: 'Vou consultar meu estagiário e te respondo ano que vem.',
            tactic: 'Lentidão Fatal',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Em Moscou, quem hesita perde a janela de oportunidade."',
          },
        ],
      },
    ],
  },
  {
    id: 'russia_anya',
    zone: 'russia',
    name: 'Anya Volkov',
    title: 'Arquiteta Cyber-AI & Segurança Ofensiva • Moscou',
    company: 'Volkov Zero-Day Collective',
    difficulty: 5,
    position: [8, -6],
    coatColor: 0x18181b,
    accentColor: 0xef4444,
    greeting:
      'Antes de você sentar, meus agentes já mapearam três brechas na sua infra. Relaxe — se eu quisesse destruir sua startup, já teria feito. Quero saber se você merece nossa aliança.',
    rewardCash: 840_000,
    rewardXp: 7800,
    rewardDist: 1.55,
    rewardMrrMult: 0.52,
    contractName: 'Protocolo Cyber-AI & Zero-Trust Moscou (+52% MRR)',
    rounds: [
      {
        npcLine:
          'Qualquer founder acima de $10M vira alvo de sindicatos Black Hat e espionagem industrial. Como você reage ao descobrir que fui eu quem penetrou seu perímetro de teste?',
        clue: 'Dica: Demonstre sangue-frio técnico, gratidão estratégica pelo bug report e arquitetura Zero-Trust real.',
        options: [
          {
            text: 'Impressionante — paguei caro por consultorias que não acharam isso. Isolamos os nós em hardware enclave e quero seu coletivo no nosso red-team contínuo.',
            tactic: 'Sangue-Frio & Bug Bounty',
            statCheck: { stat: 'tech', min: 5 },
            trustDelta: 36,
            patienceDelta: 0,
            feedback:
              'Anya dá um sorriso afiado: "Ego controlado e leitura técnica impecável. Poucos founders sobrevivem a essa primeira pergunta."',
            isBest: true,
          },
          {
            text: 'Mentira! Meu código feito de madrugada é 100% invencível!',
            tactic: 'Negação Arrogante',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              'Anya gira o laptop mostrando seu painel interno: "Arrogância é a vulnerabilidade mais fácil de explorar."',
          },
          {
            text: 'Socorro! Vou desligar todos os servidores e fechar a empresa!',
            tactic: 'Pânico',
            trustDelta: -15,
            patienceDelta: -40,
            feedback:
              '"Pânico não protege bilhões. Preciso de um parceiro frio."',
          },
        ],
      },
      {
        npcLine:
          'No submundo da IA existe uma lei simples de Teoria dos Jogos: por que sindicatos rivais desistem de atacar certos impérios enquanto destroem outros?',
        clue: 'Dica (Dissuasão): O segredo é tornar o custo do ataque maior que o prêmio — defesa em camadas + contra-inteligência.',
        options: [
          {
            text: 'Dissuasão assimétrica: combinamos blindagem Zero-Trust, rastreamento forense automatizado e resposta rápida para que atacar nossa infra custe mais caro do que qualquer lucro possível.',
            tactic: 'Dissuasão Assimétrica',
            trustDelta: 34,
            patienceDelta: 0,
            feedback:
              '"Exato. Quem entende equilíbrio de dissuasão controla tanto a defesa quanto o respeito na zona cinzenta."',
            isBest: true,
          },
          {
            text: 'Basta esconder o site da empresa e torcer para ninguém achar.',
            tactic: 'Segurança por Obscuridade',
            trustDelta: -15,
            patienceDelta: -38,
            feedback:
              '"Obscuridade dura 12 minutos contra um crawler neural moderno."',
          },
          {
            text: 'A gente paga todo resgate que pedirem na hora, sem resistir.',
            tactic: 'Alvo Fácil',
            trustDelta: -22,
            patienceDelta: -45,
            feedback:
              '"Pagar extorsão coloca um letreiro neon na sua testa chamando mais dez ataques."',
          },
        ],
      },
      {
        npcLine:
          'Seja honesto: entre White Hat purista, zona cinzenta Grey Hat e guerra Black Hat, qual papel você quer que nossa inteligência ofensiva cumpra na sua startup?',
        clue: 'Dica: Proponha arquitetura dual-use — inteligência ofensiva que blinda seus clientes enterprise e te dá vantagem tática sobre rivais sem queimar sua licença global.',
        options: [
          {
            text: 'Arquitetura dual-use: seus agentes testam nossas defesas 24/7, vendem blindagem premium para bancos enterprise e neutralizam sabotagem rival com precisão cirúrgica.',
            tactic: 'Alavancagem Dual-Use',
            trustDelta: 36,
            patienceDelta: 0,
            feedback:
              'Anya fecha o terminal satisfeita: "Sofisticado, lucrativo e defensável em qualquer jurisdição — inclusive se você jogar pesado no Grey ou Black Hat."',
            isBest: true,
          },
          {
            text: 'Quero atacar bancos centrais aleatoriamente hoje à noite sem plano!',
            tactic: 'Suicídio Regulatório',
            trustDelta: -20,
            patienceDelta: -45,
            feedback:
              '"Isso não é estratégia, é pedir para passar 30 anos em prisão federal."',
          },
          {
            text: 'Não quero nenhuma tecnologia ofensiva nem red-team, só antivírus grátis.',
            tactic: 'Subestimação',
            trustDelta: -10,
            patienceDelta: -35,
            feedback:
              '"Então você entrou na sala errada em Moscou."',
          },
        ],
      },
      {
        npcLine:
          'Último protocolo: se assinarmos hoje, integramos nossa IA de cibersegurança ao seu núcleo e elevamos seu nível técnico permanentemente. Como fechamos os royalties?',
        clue: 'Dica: Alinhe royalties por vulnerabilidade neutralizada e receita do módulo enterprise de segurança.',
        options: [
          {
            text: 'Vocês recebem 18% de royalty sobre nossa linha enterprise de Cyber-AI + bônus por zero-day crítico bloqueado, mantendo a propriedade do núcleo conosco.',
            tactic: 'Royalty de Elite',
            trustDelta: 38,
            patienceDelta: 0,
            feedback:
              'Anya entrega um token criptográfico metálico: "Protocolo Volkov ativado. Sua defesa e sua alavancagem técnica acabam de subir de patamar!"',
            isBest: true,
          },
          {
            text: 'Fica com 0% e trabalha de graça pela exposição.',
            tactic: 'Ofensa',
            trustDelta: -25,
            patienceDelta: -48,
            feedback:
              '"Ninguém insulta o coletivo Volkov duas vezes."',
          },
          {
            text: 'Entrega o controle root da minha empresa toda pra você.',
            tactic: 'Perda de Soberania',
            trustDelta: -12,
            patienceDelta: -35,
            feedback:
              '"Regra número um de cyber-segurança: nunca entregue a chave root de fora."',
          },
        ],
      },
    ],
  },

  // ===================== CHINA / SHENZHEN (LV 40+ — EXTREMO!) =====================
  {
    id: 'china_wei',
    zone: 'china',
    name: 'Sr. Wei Chen (陈伟)',
    title: 'Chairman • Shenzhen AI Hardware & GPU Consortium',
    company: 'DragonSilicon Manufacturing',
    difficulty: 5,
    position: [-8, -6],
    coatColor: 0x7f1d1d,
    accentColor: 0xfacc15,
    greeting: 'Você veio de longe para Shenzhen. Aqui não negociamos no grito — negociamos respeito, volume e longo prazo. Sente-se para o chá.',
    rewardCash: 950_000,
    rewardXp: 8500,
    rewardDist: 1.8,
    rewardMrrMult: 0.55,
    contractName: 'Consórcio GPU & Distribuição Ásia (+55% MRR)',
    rounds: [
      {
        npcLine: 'Antes de falarmos de servidores de IA e preço unitário, por que devemos priorizar sua startup estrangeira frente a gigantes locais?',
        clue: 'Dica (Guanxi): Demonstre respeito, parceria de mão dupla e porta de entrada no Ocidente.',
        options: [
          {
            text: 'Honramos a excelência de engenharia de Shenzhen. Trazemos distribuição consolidada na Europa e EUA para crescermos juntos por 10 anos.',
            tactic: 'Guanxi & Visão 10 Anos',
            trustDelta: 32,
            patienceDelta: 0,
            feedback: 'Sr. Wei serve o chá pessoalmente: "Palavras sábias. Parceria verdadeira atravessa décadas."',
            isBest: true,
          },
          {
            text: 'Porque eu tenho dinheiro agora e quero o preço mais barato logo.',
            tactic: 'Pressa Ocidental',
            trustDelta: -15,
            patienceDelta: -38,
            feedback: 'O silêncio congela a sala. "Dinheiro apressado compra problemas, não prioridade."',
          },
          {
            text: 'Porque o produto de vocês é barato e preciso cortar custo.',
            tactic: 'Quebra de Face',
            trustDelta: -25,
            patienceDelta: -45,
            feedback: 'Sr. Wei fecha o leque: "Confundir escala industrial com falta de qualidade é uma ofensa."',
          },
        ],
      },
      {
        npcLine: 'Nosso preço de tabela para o cluster de inferência é $180 mil por lote, com MOQ de 20 lotes. Os outros founders reclamam do volume.',
        clue: 'Dica (Negociação Chinesa): Não ataque o preço de cara — negocie estrutura de volume escalonado.',
        options: [
          {
            text: 'Respeito a estrutura de fábrica. Se começarmos com 5 lotes piloto e gatilho contratual para 30 lotes em 9 meses, conseguimos ajustar o custo unitário em 28%?',
            tactic: 'Volume Escalonado',
            statCheck: { stat: 'negociacao', min: 5 },
            trustDelta: 34,
            patienceDelta: 0,
            feedback: 'Sr. Wei troca um olhar respeitoso com seu diretor: "Você entende como uma linha de produção respira."',
            isBest: true,
          },
          {
            text: 'Tá maluco! Pago metade disso ou vou na fábrica da esquina.',
            tactic: 'Agressão Direta',
            trustDelta: -20,
            patienceDelta: -40,
            feedback: '"Fazer um anfitrião perder a face encerra qualquer conversa em Shenzhen."',
          },
          {
            text: 'Tudo bem, pago $180 mil sem negociar nada.',
            tactic: 'Sem Barganha',
            trustDelta: 5,
            patienceDelta: -25,
            feedback: 'Sr. Wei sorri de canto: "Quem não negocia na China deixa dinheiro na mesa e perde respeito."',
          },
        ],
      },
      {
        npcLine: 'Um ponto delicado: nossa equipe detectou que sua cláusula de propriedade intelectual é muito rígida. Como garantimos confiança mútua?',
        clue: 'Dica: Proteja seu core (pesos do modelo) enquanto compartilha otimizações de hardware.',
        options: [
          {
            text: 'Nosso software core fica protegido sob criptografia em enclave, mas co-desenvolvemos os drivers de inferência juntos e dividimos o ganho de eficiência.',
            tactic: 'Win-Win Técnico',
            trustDelta: 34,
            patienceDelta: 0,
            feedback: '"Equilíbrio perfeito: protege seu núcleo e fortalece nossa engenharia."',
            isBest: true,
          },
          {
            text: 'Entregamos todo o código-fonte aberto pra vocês sem contrato.',
            tactic: 'Exposição Total',
            trustDelta: -10,
            patienceDelta: -35,
            feedback: '"Generosidade sem fronteira não gera respeito nos negócios."',
          },
          {
            text: 'Não confio em ninguém aqui, vou mandar advogados fiscalizarem tudo.',
            tactic: 'Desconfiança Hostil',
            trustDelta: -25,
            patienceDelta: -45,
            feedback: '"Sem confiança mútua, nenhum contrato de mil páginas sobrevive."',
          },
        ],
      },
      {
        npcLine: 'Último teste: fecharemos o acordo no jantar de hoje se você selar a distribuição asiática conosco. Qual sua contraproposta final?',
        clue: 'Dica: Feche com compromisso mútuo, exclusividade regional com metas e respeito.',
        options: [
          {
            text: 'Vocês lideram nossa distribuição enterprise na Grande China com meta trimestral compartilhada e margem protegida. Um brinde à parceria de 10 anos!',
            tactic: 'Fechamento Mestre',
            trustDelta: 38,
            patienceDelta: 0,
            feedback: 'Sr. Wei levanta a taça de Baijiu: "Ganbei! Você é um verdadeiro Founder global. Acordo selado!"',
            isBest: true,
          },
          {
            text: 'Vou pensar por 3 meses e depois mando um e-mail.',
            tactic: 'Indecisão',
            trustDelta: -15,
            patienceDelta: -40,
            feedback: '"Em Shenzhen, a velocidade decide quem lidera a década."',
          },
          {
            text: 'Quero mais 40% de desconto em cima do que já combinamos.',
            tactic: 'Ganância Final',
            trustDelta: -25,
            patienceDelta: -45,
            feedback: '"Quebrar o equilíbrio no último segundo destrói o guanxi."',
          },
        ],
      },
    ],
  },
  {
    id: 'china_mei',
    zone: 'china',
    name: 'Mei Lin (林梅)',
    title: 'CEO • Asia-Pacific AI Commerce Network',
    company: 'Shenzhen Nexus',
    difficulty: 5,
    position: [9, -5],
    coatColor: 0x312e81,
    accentColor: 0xf43f5e,
    greeting: 'Minha rede movimenta 80 milhões de lojistas na Ásia. Aqui cada milissegundo e cada centavo de margem importam.',
    rewardCash: 1_250_000,
    rewardXp: 11000,
    rewardDist: 2.2,
    rewardMrrMult: 0.65,
    contractName: 'Mega Distribuição Ásia-Pacífico (+65% MRR)',
    rounds: [
      {
        npcLine: 'Nossos vendedores operam lives de comércio 24h por dia. Sua IA consegue vender com a intensidade do mercado chinês?',
        clue: 'Dica: Foque em velocidade extrema, multilinguismo e conversão em tempo real.',
        options: [
          {
            text: 'Nosso Voice AI responde 10 mil perguntas simultâneas em mandarim e inglês com fechamento instantâneo integrado ao checkout.',
            tactic: 'Escala Brutal',
            trustDelta: 35,
            patienceDelta: 0,
            feedback: 'Mei Lin sorri: "Isso sim tem velocidade de Shenzhen!"',
            isBest: true,
          },
          {
            text: 'Nosso foco é mandar e-mail bonito uma vez por semana.',
            tactic: 'Lento Demais',
            trustDelta: -15,
            patienceDelta: -40,
            feedback: '"Aqui na Ásia, uma semana é uma eternidade."',
          },
          {
            text: 'Ainda não temos suporte para alto volume, mas vamos aprender.',
            tactic: 'Despreparo',
            trustDelta: -10,
            patienceDelta: -35,
            feedback: '"Não testamos protótipos com 80 milhões de usuários."',
          },
        ],
      },
      {
        npcLine: 'Na negociação de revenue share, queremos ficar com 60% da receita gerada na nossa plataforma. Sua resposta?',
        clue: 'Dica: Reenquadre o split usando volume escalonado (tiers) para proteger sua margem.',
        options: [
          {
            text: 'Proponho 70/30 a nosso favor nos primeiros $10M, evoluindo para 55/45 conforme vocês escalam acima de $50M — todos ganham com volume.',
            tactic: 'Split Escalonado',
            trustDelta: 38,
            patienceDelta: 0,
            feedback: 'Mei Lin bate na mesa animada: "Estrutura limpa e ambiciosa! Assim eu gosto."',
            isBest: true,
          },
          {
            text: 'Impossível, quero 95% ou nada.',
            tactic: 'Rigidez Extrema',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: '"Sem dividir o bolo, você fica com 100% de zero na Ásia."',
          },
          {
            text: 'Pode ficar com 80% então, só me deixa entrar.',
            tactic: 'Margem Destruída',
            trustDelta: -10,
            patienceDelta: -35,
            feedback: '"Um parceiro sem margem quebra no meio da operação."',
          },
        ],
      },
      {
        npcLine: 'Você já passou no teste de margem e escala. Último ponto: consegue entregar a integração customizada em 14 dias?',
        clue: 'Dica: Use o poder de execução rápida do seu time + Claude Code com escopo bem definido.',
        options: [
          {
            text: 'Sim: nosso squad de Engenheiros AI com Claude Code entrega o core da integração em 10 dias e 4 dias de stress-test conjunto.',
            tactic: 'Execução Relâmpago',
            trustDelta: 40,
            patienceDelta: 0,
            feedback: 'Mei Lin estende a mão: "Velocidade chinesa com tecnologia de ponta. Contrato fechado!"',
            isBest: true,
          },
          {
            text: 'Precisamos de 6 meses de reuniões de alinhamento primeiro.',
            tactic: 'Burocracia',
            trustDelta: -20,
            patienceDelta: -45,
            feedback: '"Em 6 meses o mercado já mudou três vezes."',
          },
          {
            text: 'Prometo em 24 horas sem testar nada!',
            tactic: 'Imprudência',
            trustDelta: -10,
            patienceDelta: -30,
            feedback: '"Velocidade sem teste derruba o checkout no horário de pico."',
          },
        ],
      },
    ],
  },
];
