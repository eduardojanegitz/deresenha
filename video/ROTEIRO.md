# DeResenha: vídeo de lançamento

1920×1080 · 16:9 · 60 fps · 94 s (5640 quadros) · pt-BR · MP4 (H.264 + AAC)

## Ideia central

**"Aceita o desafio?"** O vídeo abre no meio de uma rodada de Truco, com o grito que todo
mundo conhece, e pergunta ao espectador se ele aceita. Quem aceita entra no DeResenha. A partir
daí, os bonecos do app (as 6 peças) são o elenco: eles vivem o tédio de uma noite sem jogo,
descobrem o app, jogam, montam a sala e, no fim, um deles paga prenda.

Nada de gravação de tela: tudo é redesenhado em vetor com as mesmas cores, fontes, peças,
botões e cartas do app, e animado quadro a quadro.

## Direção de arte

- **Paleta:** a do `globals.css`. Fundo giz `#f1f4ef` nas cenas claras, verde-noite `#0b3b2e`
  nas revelações (o mesmo "tom noite" do app), feltro `#0f6b52` como cor de marca. Acentos: gema,
  chiclete, céu, lilás, menta e laranja, sempre com a "espessura" escura embaixo (sombra sólida
  de 5 a 12 px, como os botões-peça do app). Sem degradês genéricos, sem brilho neon, sem
  partículas aleatórias.
- **Tipografia:** M PLUS Rounded 1c (900/800) para títulos e palavras gritadas; Onest para textos
  de apoio. Letreiro "DeResenha" desenhado com os mesmos contornos do app (Titan One em
  caminhos, `wordmark-glyphs.json`), com o D amarelo de olhos.
- **Elenco:** Bolota (anfitriã), Tijolo (juiz), Pino (desconfiado), Meia-Lua (dramática),
  Cápsula (animada), Estrela (exibida). Mesmos desenhos e humores do `Piece.tsx`
  (neutral, happy, wow, sus, sad, sleep). Gorro, plumas, chapéu de palha, chapéu de bruxa e óculos escuros na cena dos diferenciais.
- **Movimento:** molas (spring) para tudo que entra, "squash and stretch" nos pulos (igual ao
  `hop` do app), cortes sempre na batida (120 BPM = 30 quadros por tempo), câmera com zoom e
  perspectiva 3D nas cartas e na mesa. Transições: varridas com formas das peças, zoom para
  dentro do celular, quadro congelado.
- **Humor:** o do app: peças com personalidade, frases curtas, prenda de verdade sorteada do
  conteúdo do jogo.

## Som

- **Trilha original** sintetizada por código (`scripts/music.mjs`), 120 BPM, com seções que
  seguem as cenas (pancadas na abertura, silêncio com grilo no problema, groove na demonstração,
  rufar e melodrama na prenda). Nada de música de terceiros.
- **Efeitos** também sintetizados: carimbo, pop, varrida (whoosh), toque, tique-taque, grilo,
  rufar de tambor, "plim".
- **Narração em pt-BR** com voz neural (Microsoft Edge TTS, voz `pt-BR-AntonioNeural`) gerada por
  `scripts/voz.py`. A trilha abaixa sozinha enquanto a narração fala.

## Roteiro e storyboard

| # | Cena | Tempo | Quadros | Imagem | Narração / som |
|---|------|-------|---------|--------|----------------|
| 1 | **Abertura** (`Abertura.tsx`) | 0:00–0:04 | 0–240 | Fundo muda de cor a cada batida e carimbos gigantes: **TRUCO! SEIS! NOVE! DOZE!**, com as peças pulando. A câmera recua: era a tela de um celular. Aparecem os botões **Correr** e **Aceitar**. Um dedo toca em Aceitar. | 4 pancadas na batida, subida, "toque". |
| 2 | **Proposta** (`Proposta.tsx`) | 0:04–0:12 | 240–720 | Fundo verde-noite. O monograma DR aparece com mola, o R se desencaixa, "esenha" sai de trás (a mesma abertura do site). As 6 peças entram por baixo e pulam em onda. Frase: "Jogos para a turma reunida". | "Isso é o DeResenha. Jogos de festa pra turma reunida, direto no celular." |
| 3 | **Problema** (`Problema.tsx`) | 0:12–0:20 | 720–1200 | Sala de estar no tom giz. As peças num sofá, com sono. Balões: "joga o quê?", "cadê o baralho?", "alguém lembra a regra?". Relógio de parede correndo. Tipografia: "Juntou a turma… e ninguém sabe o que jogar." | Música some. Grilo e tique-taque. "Sabe quando junta todo mundo e ninguém sabe o que jogar? Um procura o baralho, outro esqueceu a regra… e a noite vai embora." |
| 4 | **Demonstração** (`Demonstracao.tsx`) | 0:20–0:44 | 1200–2640 | 8 cartões de jogo, 2 s cada, em cortes na batida, cada um com o componente do app animado: Jogo da Nota (carta "7"), Infiltrado (cartas virando, uma diferente), Quiz Relâmpago (4 respostas coloridas e barra de tempo), Desenha Aí (desenho torto se fazendo), Truco (cartas na mesa e balão TRUCO!), Duelo de guitarra (notas caindo nas trilhas D F J K), Bingo da Bola (cartela 4×4 fechando linha), Corrida de digitação (bonecos na pista). Depois a câmera se afasta e mostra a grade com os **33 jogos**. | O narrador anuncia cada jogo como locutor. "São trinta e três jogos. Pra qualquer turma." |
| 5 | **Jornada** (`Jornada.tsx`) | 0:44–0:56 | 2640–3360 | Celular grande: "Criar sala" → código **R7KM**. Três celulares entram com o código, cada um escolhe a peça. Lobby com a turma. Partida. Placar da noite com coroa para quem lidera. | "É simples: uma pessoa cria a sala, a turma entra pelo código, cada um escolhe sua peça… e valendo!" |
| 6 | **Diferenciais** (`Diferenciais.tsx`) | 0:56–1:08 | 3360–4080 | Tipografia cinética em blocos: **Sem cadastro.** **Direto no navegador.** **Num celular só ou cada um no seu.** Reações ao vivo voando (😂 🔥 😱 👏 💀). "A cara da festa": o visual do site inteiro muda cinco vezes (Natal, Carnaval, Festa Junina, Halloween, Praia), com fundo, enfeite das peças e o que cai na tela. | "Sem cadastro, direto no navegador. Num celular só, passando de mão em mão, ou cada um no seu. Reações ao vivo, placar da noite… e o site inteiro entra no clima da festa." |
| 7 | **Novidades** (`Novidades.tsx`) | 1:08–1:20 | 4080–4800 | Quatro blocos de 3 s: a TV vira telão (código e pódio), missões secretas (a carta vira e leva "Cumprida! +3"), a noite anda sozinha (os jogos passam até a grande final) e o filme da noite (três cenas num celular em pé). | "A TV vira telão. Missões secretas, no meio dos outros jogos. A noite anda sozinha: a sala escolhe os jogos. E no fim… tudo vira o filme da noite." |
| 8 | **Humor: a prenda** (`Prenda.tsx`) | 1:20–1:28 | 4800–5280 | Placar final: Tijolo em último, triste. Rufar. Meia-Lua espia. A carta vira: **"Faça uma declaração de amor dramática para um objeto da sala."** (prenda real do app). Tijolo se ajoelha para um abajur, corações, violino exagerado. A turma manda 😂💀🤡. | "E quem perde… paga prenda." Rufar, "plim", melodrama. |
| 9 | **Encerramento** (`Encerramento.tsx`) | 1:28–1:34 | 5280–5640 | Letreiro DeResenha grande, peças em volta, botão do app "Escolher um jogo" e a chamada: **Chama a turma.** Endereço do site: deresenha.app (propriedade `url` no Studio). | "DeResenha. Chama a turma." Acorde final. |

## Divisão do tempo

Tudo em `src/tempo.ts`: cada cena é um `<Sequence>` com início e duração em quadros, sempre
em múltiplos de um compasso (120 quadros = 2 s a 120 BPM). Mudar a duração de uma cena ali
ajusta o vídeo inteiro; a trilha lê o mesmo arquivo (`src/tempo.json`).

| Cena | Início | Duração |
|------|--------|---------|
| Abertura | 0 | 240 |
| Proposta | 240 | 480 |
| Problema | 720 | 480 |
| Demonstração | 1200 | 1440 |
| Jornada | 2640 | 720 |
| Diferenciais | 3360 | 720 |
| Novidades | 4080 | 720 |
| Prenda | 4800 | 480 |
| Encerramento | 5280 | 360 |

## Fidelidade

- Só funcionalidades que existem: 33 jogos, Modo Sala com código de 4 caracteres, peças e
  enfeites, reações (😂 🔥 😱 👏 💀 😍 🤡 🎉), placar da noite com coroa, prenda sorteada, visuais do
  site, telão na TV, missões secretas, noite no automático, filme da noite, "sem cadastro", jogos num celular só ou cada um no seu.
- Dados fictícios: nomes (Bia, Duda, Léo, Nina, Caio, Rafa), código R7KM, placares e respostas.
- Nenhuma credencial, endereço de banco ou chave aparece.
