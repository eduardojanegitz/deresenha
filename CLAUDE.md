# DeResenha: contexto para o Claude

Web app de jogos de festa em pt-BR (repo `eduardojanegitz/deresenha`, deploy na Vercel, banco Neon).
Este arquivo resume o estado do projeto e as regras combinadas com o Eduardo. Leia antes de mexer.

## Como trabalhamos

- Sempre crie um **branch** para cada pedido e faça commits nele. Quando o Eduardo disser
  **"Juntar no master"**: `git checkout master && git merge --ff-only <branch> && git push origin master && git branch -d <branch>`.
- Responda em **português**, com linguagem simples (o Eduardo não é só dev de backend; explique o que muda para a turma).
- Fim de commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Antes de commitar: `npx tsc --noEmit` e `npx vitest run` (hoje: 648 testes passando).
  Para mudanças grandes, também `NEXT_DIST_DIR=.next-check npx next build` (apague `.next-check` depois).
- **Nunca commitar** `.env*` nem a mudança que o servidor de desenvolvimento faz no `tsconfig.json`
  (ele adiciona `.next-claude/types`): rode `git checkout -- tsconfig.json` antes do commit.
- **Segredos:** nunca imprimir senha do admin (fica em `.env.admin-dev.local`), chave VAPID privada,
  `DATABASE_URL` nem token. O `.env.production` (com o banco de produção) existe só no PC do Eduardo.

## Servidor de desenvolvimento e navegador

- O Eduardo roda o dele em `localhost:3000` (`npm run dev`, pasta `.next`). **Não** rode outro `next dev`
  na mesma pasta `.next`: corrompe o dele.
- Para testar, use a configuração **`deresenha-claude`** do `.claude/launch.json` (porta 3005,
  `NEXT_DIST_DIR=.next-claude`) com `preview_start`. Apague `.next-claude` no fim.
- No celular, pelo endereço da rede (http), `crypto.randomUUID` não existe: id de pedido sai de `newId` (`src/rooms/id.ts`).
- Testar sala com vários jogadores: abra abas em origens diferentes para cada uma ter sua credencial:
  `localhost:3005`, `127.0.0.1:3005` e `amigo.localhost:3005`.
- Painel do navegador escondido congela `requestAnimationFrame`: trocas de fase e animações só andam
  quando se tira screenshot. Não é bug do app.
- Inputs controlados pelo React: preencha com o setter nativo
  (`Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),'value').set.call(i, v)` + evento `input`).

- **O `.env` aponta para o mesmo banco do site** (conferido em 24/12/2026): `npm run db:migrate` e as salas de teste mexem na produção.
  Migração nova: testar antes num Postgres descartável (Docker) e só aplicar com o ok do Eduardo.

## Arquitetura (resumo)

- Next.js 15 (App Router) + React 19 + TypeScript estrito + Tailwind v4 + Motion + zod + vitest.
- `src/engine/*`: motores puros `create/reduce/viewFor` de cada jogo (testáveis sem tela).
- Telas dos jogos extras: `ExtraRooms.tsx` (registro `EXTRA_UI` com nome, peça, rodadas, tempo e rótulos),
  `DrawRooms.tsx`, `StopRoom.tsx` (Stop), `MoreRooms.tsx` (Quem disse isso?, Dicionário maluco, Termômetro) e
  `FestaRooms.tsx` (Emoji Charada, Bomba-relógio, Fake ou fato, Concordo ou discordo) e `JogosRooms.tsx`
  (Pensou igual, Palavra proibida, Verdade ou desafio). `defaultThemes` no `ExtraDef` escolhe os temas
  que já vêm marcados (o "Ousado" do Verdade ou desafio começa desligado). O Truco tem tela própria (no computador, a partir de 1024 px, a mesa fica grande à esquerda e placar, mão e botões à direita),
  `TrucoRoom.tsx`, e `EXTRA_UI.options` cria escolhas extras no lobby (Paulista ou Mineiro).
  Duelo de guitarra e Corrida de digitação ficam em `RitmoRooms.tsx` (motores `guitarra.ts` e `digita.ts`,
  conteúdo em `sala-ritmo.ts`): o próprio aparelho julga a jogada e manda o placar parcial a cada segundo;
  o servidor só confere se os números são possíveis. Laços com `setInterval` usam ação e relógio em `ref`
  (`useGame`), porque `room` e `game` mudam a cada desenho da tela e reiniciariam os temporizadores.
  A largura extra no computador fica no mapa `WIDE` do `RoomScreen.tsx`.
  Batalha de DJ (`dj`): motor `src/engine/batalha-dj.ts`, telas em `DjRooms.tsx`. O DJ da vez abre a mesma
  `DjMode` do modo sozinho com a prop `room` (placar da mesa vai para a sala a cada segundo; 🔥/🍅/🙌 da galera
  aparecem na mesa e mexem na pista). Os toques da galera vão juntos num envio só (`cheer` com fire/tomato/drop),
  um por vez: envios ao mesmo tempo dão 409 na sala.
  Jogos de futebol (Bingo da Bola e Grade da Bola): base de clubes e ~720 jogadores em `src/content/futebol.ts`
  (clubes e títulos conferidos com Wikidata e Wikipédia em dez/2026; clube faltando na carreira vira resposta "errada" injusta, então repita depois de cada janela de transferências), motores `bingo.ts` e
  `grade.ts`, telas comuns em `src/games/bola/` (`Play.tsx` serve sala e modo sozinho; `BolaGames.tsx` é o
  modo sozinho; `ui.tsx` tem foto, escudo e busca), sala em `BolaRooms.tsx`. Fotos vêm da Wikipédia na hora
  (cache no aparelho, chave `deresenha:foto:*`); sem foto, aparecem as iniciais.
  Respostas Sem Perguntas (`respostas`): motor `src/engine/respostas.ts` (fases, vez, pausa, prêmios), juiz de palpites
  `src/engine/respostas-match.ts` (sem IA: normaliza, sinônimos, erros de digitação, `CHANGERS` que mudam o sentido,
  detecta quem mandou a resposta), 189 cartas em `src/content/respostas.ts`, tela `RespostasRoom.tsx`, falas em
  `src/games/respostas/lines.ts`. A frase só sai do servidor como tamanhos; texto, pergunta e chutes dos outros só na
  revelação. `EXTRA_UI.presets` cria os atalhos "Jeitos de jogar" no lobby; `maxPlayers` no config limita a sala
  (`roomCap`). Sala tem nome opcional (`rename`) e revanche com a mesma turma (`rematch`).
- Timinho (`timinho`): figurinhas dos amigos viram time de futebol de botão. Nome, poderes e adversários em
  `src/content/timinho.ts`; baralho, campanha e partidas em `src/engine/timinho*.ts` (equilíbrio: `npm run simular-timinho`); visual em
  `src/games/timinho/` (`/timinho` é atalho para o jogo sozinho, com turma inventada: `Mesa.tsx`). **Campanha** (`Campanha.tsx`): montar
  (`Montagem.tsx`) roda no aparelho; os sete jogos são sorteados e simulados no servidor (`/api/timinho/jogar`, só recebe números e poder,
  sem nome nem frase, e não guarda nada). Narração (`timinho-narracao.ts`, frases em `src/content/`) e física das peças (`fisica.ts`,
  `encenar.ts`, `usePartida.ts`) nascem da semente; o desenho anda por `ref`, sem React a cada quadro. Imagem do jornal em `imagem.ts`.
  Na sala, `TiminhoTreino.tsx` abre a campanha com o baralho da turma (lobby e fim da convocação); figurinha apagada some também do time,
  da narração e do jornal, com o mesmo resultado. **Hora da Convocação** (`timinho-convocacao.ts`,
  `TiminhoRoom.tsx`, `TiminhoTv.tsx`): cada um cria a figurinha de outra pessoa em 60 s, a turma dá nota. Quem criou não fica guardado em
  lugar nenhum. O baralho fica em `state.baralho` no lobby e só dentro da partida enquanto ela roda: **nunca** ter duas cópias, porque a
  pessoa retratada pode apagar a figurinha a qualquer hora (ação de sala `baralho`) e o texto precisa sumir de verdade.
  **Mata-mata** (`timinho-copa.ts`, opção "O que jogar" = `copa`): todos montam no aparelho, o servidor refaz as jogadas com a semente de cada um,
  e a chave roda em `CopaRoom.tsx` e `CopaTv.tsx` (peças em `src/games/timinho/Copa.tsx`); time inventado completa a chave.
  **Turma** (`/turma/[id]/timinho`): usa as pessoas e o cookie da Bolsa da Turma e guarda o que é do jogo em `timinho_turmas` (migração `006`).
  Motor `timinho-turma.ts` (Rodada do Dia, ranking do mês, Lanterninha de Ouro), servidor `src/server/timinho.ts`, tela `TiminhoTurma.tsx`.
  O texto da figurinha só existe em `baralho`; a rodada guarda números e ids (`fixar`/`soltar`). Sala ligada (`state.turma`, `TurmaDaSala.tsx`) leva
  uma cópia emprestada: apagar passa por todas as salas antes de sumir da turma. Vista da sala nunca leva o id da conta de ninguém.
- `src/rooms/room.ts`: o Modo Sala (estado da sala, quem comanda, presença, fim de partida,
  placar da noite, prenda, reações, enfeites, pacotes da turma).
  `src/rooms/extra.ts`: **registro de jogos extras** só de sala. Para criar um jogo de sala novo,
  basta um motor em `src/engine`, uma entrada em `EXTRA` e uma tela em `src/app/sala/[code]/ExtraRooms.tsx`
  (ou `DrawRooms.tsx`), mais a entrada em `src/games/registry.ts` e o `GameId` em `src/content/types.ts`.
- Conferência das revelações (`src/engine/conferencia.ts`, ligada por `withCheck` no `extra.ts`): em Complete a frase, Quem disse isso?, Dicionário
  maluco e Pensou igual, a revelação tem aplauso (não vale ponto; vira "Mais aplaudidas" no fim), "Pode passar" de cada um, tempo conforme a
  quantidade de respostas e "Segura aí", que para o relógio para alguém contar a história. O motor do jogo não sabe de nada: serve a qualquer jogo
  extra com fase `reveal` e ação `next`. Ações `check-*` levam a rodada, para toque atrasado não valer na seguinte. Telas em `Conferencia.tsx`;
  no telão, `clapsOf` e `checkClock` (`TvMore.tsx`). O Stop tem a dele, no próprio motor.
- Modo TV (`/tv` pede o código, `/tv/CODIGO` é o telão): só leitura e sem credencial, por `/api/rooms/[code]/tv` →
  `viewRoomForTv` (`room.ts`). A TV não é jogador e **só recebe a partida dos 21 jogos em `TV_GAMES`**, porque a visão de
  "alguém de fora" pode entregar segredos nos outros (Infiltrado, Quem Sou Eu?, Palavra proibida, Truco…); neles aparece
  "este jogo acontece nos celulares" e o pódio no fim. O prazo da Bomba-relógio nunca vai para a TV. Jogo novo na TV:
  conferir a view, pôr em `TV_GAMES`, tela em `src/app/tv/[code]/TvMore.tsx` (o `STAGES` cobra) e um caso no teste de
  segredos (`tv.test.ts`). Medidas em `em` (a letra base segue a tela); `FitScreen` diminui a letra até tudo caber.
  Virada do ano em `src/rooms/virada.ts` (relógio do aparelho); ensaiar com `/tv/CODIGO?virada=70`.
- Entrada no meio da partida: `joinRoom` aceita a qualquer hora. Quem não faz parte da partida (`isWatching`) é plateia até a próxima: reage, ganha missão e
  conta na Bolsa, mas não joga, não trava rodada, não entra no placar nem na prenda. `viewRoom` manda a essa pessoa só o que o telão recebe (`TV_GAMES`; nos
  outros, `match` nulo) e `watch` com os pontos no fim. Tela `Plateia.tsx`: reaproveita `TV_STAGE`, e as classes `tv-*` + `[data-plateia]` no `globals.css`
  arrumam para o celular; tela nova do telão com colunas lado a lado precisa de `tv-cols` ou `tv-row`. O comando passa primeiro para quem está jogando.
  Tela que escolhe "o primeiro com sinal" para agir deve ignorar `watching`. Testes em `plateia.test.ts`.
- Missões secretas (`state.missions`): jogo por baixo dos outros, vale a noite toda. Motor `src/engine/missoes.ts`,
  72 missões em `src/content/missoes.ts`, telas em `Missions.tsx` (cartão do lobby, botão fixo, folha e aviso) e
  `MissionTv.tsx` (plantão no telão). Cumprir +3 (a maioria anula em até 3 min), descobrir +2, acusar errado −1.
  As 4 opções da acusação só saem do servidor depois de "Quero acusar". Encerrar revela tudo e dá medalhas da noite.
- Bolsa da Resenha (`state.bolsa`): apostas de mentira (resenhas) sobre a turma, por baixo dos outros jogos; não está na lista de jogos.
  Conta em `src/engine/bolsa-preco.ts` (inteiros, sempre arredonda contra o jogador), regras em `src/engine/bolsa.ts` (saldo = soma do
  extrato; fala de **contas**, e a sala liga participante a conta em `seats`), modelos e manchetes em `src/content/bolsa.ts`.
  Peças em `src/games/bolsa/` (`Gangorra`, `Moedas`, `Resolucao`, medidas em `em`: servem celular e TV); no celular `Bolsa.tsx`
  (cartão do lobby, pregão, criar) e `BolsaExtras.tsx` (Vale-Resenha, fechar, pódio); no telão `BolsaTv.tsx`.
  "Quem ganha a próxima?": um palpite por pessoa com o mesmo `auto` (grupo). Abre no lobby e no automático (`nextGame`/`hasScore` no
  `room.ts`), tranca quando a partida começa (`rolando`), o placar resolve e abandono devolve (`withNextBets`). Só uma gangorra cai por
  grupo (`featured`). Jogo novo sem placar: um caso em `hasScore`. O pregão mora na sala (`BolsaHost`), aberto por `useBolsaDoor`; durante
  os jogos, só o botão na barra do topo (`BolsaNoJogo.tsx`, vaga `#bolsa-topo` no `TopBar`), que nunca cobre o jogo nem abre sozinho.
  Segredos: ninguém sabe quem apostou até o resultado (peças disfarçadas, saldo dos outros parado), o alvo não vê a cotação no celular,
  e nada pode contar o resultado antes da gangorra cair (saldo novo, letreiro no meio de um jogo). O telão só abre a gangorra no lobby e
  nos jogos que ficam nos celulares; nos outros, só o letreiro, em linha própria no pé. Nunca escrever R$, "cota" ou "liquidez" na tela.
- Bolsa da Turma: a mesma Bolsa entre os encontros, sem sala. Motor `src/engine/turma.ts` por cima do `bolsa.ts`
  (`BolsaRules`: `NOITE` e `TURMA`): temporada = mês de Brasília, último dia só confirma, mesada de 200 toda segunda, galeria. Não há
  relógio: `syncTurma` acerta o que venceu quando alguém abre (`due_at` diz se precisa). Servidor em `src/server/turmas.ts`, rotas em
  `src/app/api/turmas` sempre por `turmaRoute` (cookie `dr_turma` HttpOnly, confere a origem). Uma conta por turma; cookie, link pessoal e
  código só como hash. Sair apaga tudo (`removeConta` + `drop`): campo novo que guarde nome ou conta precisa entrar ali (o teste cobra).
  Telas: as do pregão servem à sala e à turma e moram em `src/games/bolsa/` (`Pregao`, `Trade`, `Create`, `Vale`); elas só conhecem a `BolsaMesa`
  (`mesa.ts`), que `mesaDaSala` (`Bolsa.tsx`) e `mesaDaTurma` (`src/turma/mesa.ts`) preenchem. Páginas em `src/app/turma`: `/turma`, `/turma/[id]`,
  `/turma/[id]/conta` (Ajustes), `/turma/entrar` (código ou link pessoal, com o segredo depois do `#`) e `/turma/convite/[codigo]`. Prazos em
  `src/turma/prazos.ts`. A `Sheet` usa `data-tone="claro"`: fica clara mesmo aberta por cima de tela escura.
  Um momento grande por visita, nesta ordem: pódio do mês, resultados (`mostMoved` escolhe a única gangorra que cai; o resto vira lista) e mesada.
  O que a pessoa já viu fica no aparelho (`src/turma/visita.ts`), e enquanto falta ver, nada na tela pode contar (saldo, placar, coroa, galeria).
  `Temporada.tsx` tem mesada, pódio e galeria; `Podio.tsx` serve à sala e à turma.
  Aviso diário: `vercel.json` chama `/api/cron/diario` às 22h UTC (19h daqui, com o `CRON_SECRET`) → `src/server/turmaAvisos.ts`, que grava o dia
  (`notified_on`) antes de mandar e apaga códigos vencidos e turmas paradas há 12 meses. O texto (`src/turma/aviso.ts`) aparece na tela bloqueada:
  só números, nunca nome, cotação nem palpite sobre a própria pessoa. Um aparelho recebe um aviso por dia, mesmo em várias turmas. Na tela, `Aviso.tsx`
  (`usePushAt` em `src/rooms/alerts.ts`, o mesmo da sala). Resumo do WhatsApp em `src/turma/resumo.ts` e `Resumo.tsx`, sem cotação porque o alvo lê.
  Entradas: `TurmaBand` e `BackToTurma` na página inicial (última turma do aparelho em `deresenha:turma`) e o cartão do fim da Bolsa da Noite.
  Uso: evento `bolsa-turma`.
- Filme da noite (`src/film/*`): vídeo vertical 720×1280 de cerca de 30 s, gravado no próprio aparelho (canvas +
  `MediaRecorder`, MP4 quando dá; a gravação leva a duração do vídeo). `moments.ts` guarda em `state.moments` poucos
  momentos por tipo, só depois de revelados (desenho, telefone, frase mais votada, mais votos, missões e `answer`, a resposta de sucesso do Stop, do Dicionário maluco, do Quem disse isso? e do Pensou igual); eles **não**
  vão em `viewRoom`, só por `/api/rooms/[code]/film`. Jogo novo com boa cena: um caso em `momentsBetween`, a duração em
  `script.ts` e o desenho em `draw.ts`; sem isso entra a frase do `highlight`. `music.ts` gera a trilha (original, sem
  direitos). Tela `Filme.tsx`, aberta pelo botão no placar da noite do lobby. O primeiro quadro é a capa do vídeo.
- Noite no automático (`state.auto`): quem comanda escolhe clima e duração, confere a sequência e a sala emenda os jogos
  até a grande final (medalhas em dobro). Planejamento puro em `src/rooms/auto.ts` (`AUTO_CATALOG`: climas, mínimo de
  pessoas, rodadas e minutos de cada jogo; `refit` corta, troca ou acrescenta jogos conforme o relógio e a turma); fases
  `review → intro → play → result → … → over` em `applyAuto`/`nextStep` (`room.ts`). Quem avisa que o prazo passou são os
  celulares (`tick`), o servidor confere. O que estava escolhido no lobby volta no fim (`before`). Telas em
  `Automatico.tsx` e `AutoTv.tsx`. Dentro de cada jogo, quem comanda continua passando as rodadas (menos nos que têm conferência, que seguem sozinhos). Jogo novo que qualquer
  turma entende em 20 s: uma linha no `AUTO_CATALOG`; tema picante novo: `NOT_FAMILY`.
- Lobby da sala (`Lobby.tsx`): mesa de feltro (código, QR, turma com medalhas, convidar), jogo escolhido (`GameCard`),
  extras em linhas (`Row`/`SwitchRow`; explicação longa vai numa `Sheet`) e **um** botão principal preso embaixo
  (`sticky-cta`; `--dock` no `RoomScreen.tsx` sobe reações e missão). No computador são duas colunas. Lista de jogos em
  `GamePicker.tsx` (busca, assuntos, sortear); jogo novo de sala precisa de assunto em `src/games/categories.ts`.
  Ajustes de cada jogo em `GameSettings.tsx`; nomes, código e folha de sair em `roomParts.tsx`.
- Página inicial (`src/app/page.tsx`): criar sala, jogar num celular só e a mesa com o código (`CodeEntry.tsx`, também em
  `/sala`; aceita o link colado), vitrine (`SHOWCASE`), o que a sala faz (`NIGHT`) e atalhos. `BackToRoom.tsx` oferece a
  volta para a última sala do aparelho (`deresenha:ultima-sala`). O total de jogos sai do registro, não do texto.
- Página Jogos (`src/app/jogos`): busca, sortear, quantas pessoas, um celular só e assunto. Filtros puros em `filters.ts`
  (ficam no endereço: `?gente=3&num=celular&assunto=bola`); jogo que não existe no Modo Sala precisa de assunto em
  `ONLY_SHARED`. Cartão `Tile` no `Library.tsx`, usado também em "Se gostar deste, tente". Na página do jogo,
  "Criar sala" leva a `/sala?jogo=<id>#criar` e a sala nasce com ele escolhido. Um teste confere `available` do registro.
- Prévia do link (WhatsApp): `src/brand/previa.tsx` desenha a imagem do site, da sala (só o código, sem consultar a sala) e de
  cada jogo, usadas pelos `opengraph-image.tsx`. Fontes em `src/brand/fontes`. Página que definir `openGraph` próprio perde a
  imagem herdada: só faça isso com um `opengraph-image.tsx` na mesma pasta. Jogo novo já sai com imagem.
- Uso e erros (`/admin/uso`): só totais por dia em `usage_daily` e erros agrupados em `error_reports`, sem dado pessoal. Regras puras em
  `src/usage/` (`events.ts` o que conta, `errors.ts` o que ignora e apaga do texto, `report.ts` as contas); no servidor, `src/server/usage.ts`
  e `errors.ts`; no aparelho, `Watcher.tsx` e `client.ts`. Sem as tabelas, o site segue normal e o painel avisa. Nunca mandar apelido, código
  de sala ou texto digitado. `src/app/error.tsx` é a tela "Deu ruim aqui". Em `src/instrumentation.ts` o import fica dentro do `if` do nodejs.
- Texto escrito pela turma pode ser comprido: em cartão de destaque use `FitText` (`src/ui/FitText.tsx`), que acha a maior
  letra que cabe sem cortar (usado no Quem Sou Eu?). Não use `truncate` em palavra que a turma precisa ler.
- Página Sala (`SalaHome.tsx`) e entrada pelo código (`JoinForm` no `RoomScreen.tsx`) usam o mesmo `PlayerCard.tsx`
  (peça, apelido e enfeite). A última escolha fica no aparelho (`src/rooms/profile.ts`, `deresenha:eu`).
- Gasto do banco (o plano grátis do Neon tem limite mensal de tráfego e de tempo ligado; estourou em 29/12/2026 e derrubou as salas): a biblioteca fica no cache de dados
  do Next (`content.ts`, 15 min + 5 min por instância; o painel renova na hora, o `db:seed` leva até 20 min); o estado da sala só vem do banco quando a versão
  mudou para aquela instância (`roomCache.ts`: todo `update rooms` precisa somar 1 em `version`); os celulares perguntam no ritmo de `src/rooms/poll.ts` e param em sala
  esquecida. Limite estourado vira o código `paused` (`http.ts`) e um aviso próprio na tela. Consulta repetida nova: pense em quantos KB vezes quantos celulares.
- `src/server/*`: API das salas (`/api/rooms/...`), conteúdo do banco com reserva embutida,
  push (web-push), limite de requisições (por pessoa quando há credencial).
- Conteúdo embutido: `src/content/library.ts` (+ arquivos `limite*.ts`, `quiz*.ts`, `infiltrado.ts`,
  `mentira.ts`, `sala.ts`, `sala-mais.ts`, `sala-festa.ts`, `sala-jogos.ts`, `sexo.ts`). Jogos com painel admin vão para o banco com `npm run db:seed`;
  os jogos só de sala (Quem é mais provável?, Eu Nunca, Complete a frase, Desenha Aí, É sexo ou não é?,
  Stop, Quem disse isso?, Dicionário maluco, Termômetro, Emoji Charada, Bomba-relógio, Fake ou fato,
  Concordo ou discordo, Pensou igual, Palavra proibida, Verdade ou desafio, Duelo de guitarra, Batalha de DJ, Corrida de digitação)
  usam só o conteúdo embutido.
- Temas de historinha (`src/content/sala-historias.ts`): Reality, Tribunal, Fim do mundo, Grupo do zap, Novela e Bola de cristal,
  os mesmos em Quem é mais provável?, Eu Nunca, Complete a frase, Concordo ou discordo e Quem disse isso?. Todos servem para
  família. Tema novo: entrada em `HISTORIA_THEMES` e frases nas cinco listas (o teste cobra).
- Lista de nomes na tela ou em frase: `joinNames` (`src/engine/core.ts`), que escreve "Ana, Duda e Gui". As telas de jogo ficam em `PhaseStage`; nos temas com cordão no topo, a classe `phase-stage` desce o conteúdo.
- Peças (bonecos): `src/brand/Piece.tsx` (6 peças: bolota, tijolo, pino, meialua, capsula, estrela;
  enfeites: óculos, chapéu, laço, bigode; coroa automática para quem lidera o placar da noite).
- Cores e tons: `src/app/globals.css` (`@theme` com tokens `--color-*`; `:root` define `--bg`, `--fg`,
  `--card`, `--line`; `[data-tone="noite"]` é o tom escuro usado em revelações via `useTone`).

## Jogos prontos (34)

Celular único e/ou sala: Jogo da Nota, Mímica, Infiltrado (3 modos + chute final), Ranking às Cegas,
Quem Sou Eu? (também online, com personagens escritos pela turma), Você Prefere?, Quiz Relâmpago (só sala,
671 perguntas), Jogo do Limite (460 perguntas, não repete entre partidas), Mentira Sincera, Bingo da Bola, Grade da Bola e Duelo de guitarra (estes três também sozinho).
Só sala: Respostas Sem Perguntas (frase tarjada; revelar palavras e adivinhar a PERGUNTA; menos palavras = mais pontos; modos Clássico, Caos e Relâmpago), Quem é mais provável?, Eu Nunca, Complete a frase, Desenha Aí (desenho ao vivo),
Telefone sem fio desenhado, É sexo ou não é?, Stop (Adedonha: sorteio da letra, STOP só com tudo preenchido na letra certa e 3 s de tolerância, conferência de uma categoria por
vez com "Não vale" pela maioria e "Conferi" de cada um, placar entre letras; categorias sorteadas (4 de sempre + 2 engraçadas), listas prontas (`STOP_PACKS`), escolhidas ou inventadas, em `config.fields` separadas por `|`;
cada um dobra uma categoria por partida, em segredo até ela ser conferida; aplauso não vale ponto e escolhe as "Melhores respostas" do fim; quem comanda pode trocar a letra),
Quem disse isso?, Dicionário maluco (80 palavras raras reais), Termômetro (nota de 0 a 10 da pessoa da vez),
Emoji Charada (aceita errinho de digitação), Bomba-relógio (explode numa hora secreta de 20 a 45 s; o prazo
não toca tique-taque), Fake ou fato (o tema é só o assunto, para não entregar a resposta), Concordo ou discordo
(só o total de quem concorda aparece, nunca quem votou o quê), Pensou igual (pontua quem escreve igual à
turma), Palavra proibida (Tabu: só quem descreve vê a carta, toca no nome de quem acertou),
Verdade ou desafio (turma vota se valeu; cartas Leve, Todo mundo junto, Hora do teatro e Ousado), Truco (Paulista com vira ou Mineiro;
1x1, 2x2 ou 3x3 e quem sobra vira plateia; TRUCO/SEIS/NOVE/DOZE na tela de todos, sinal secreto pro
parceiro, falas para provocar, mão de onze, mão de ferro, carta coberta, mão seguinte começa sozinha;
os jogadores ficam em `players` e a plateia em `audience`, para a prenda não cair em quem só assistiu),
Duelo de guitarra (também sozinho, em `src/games/guitarra/GuitarraGame.tsx`, com recorde por música; a pista é comum à sala em `Track.tsx`; notas caindo em 4 trilhas, teclas D F J K no computador; notas longas para segurar (`len`), scratch (`scratch`: arrastar na pista ou Espaço) e modo DROP (energia cheia, Enter: tudo em dobro por 8 s, grave reforçado); Mesa de DJ no modo sozinho (`DjMode.tsx` + motor `dj.ts`: dois discos A e B com crossfader, SYNC, entrada na batida, EQ de 3 faixas com corte, volume, velocidade, 4 marcações por disco, ondas na tela, "Passar para o outro como DJ" (mixagem automática de 4 compassos trocando os graves, tecla M; "Passar rápido" em 1 compasso, tecla B; "Corte seco" na hora, tecla vírgula, deixando o disco de antes tocando mudo), disco com scratch de verdade, pad de filtro/eco, loops na batida e loops fixos, freio, spinback, build-up com DROP, efeitos ligáveis (estádio/reverb, avião/flanger, rádio velho, picotar/gate, sem voz/karaokê), 8 sons de baile, duas batidas prontas geradas na hora (`renderDemo` em pedaços: compassos que já passaram são desligados, senão fica lento), galera de bonecos, pista esquenta com batidas juntas e esfria com músicas atravessadas, gravação do set, bateria com 8 pads na batida e "Gravar batida" (loop de 1 compasso), falas prontas (voz do aparelho) e 2 gritos gravados no microfone, tom −/+ sem mudar a velocidade, modo telão em tela cheia e vídeo do set em 1280×720); desafio do dia (mesma música para todo mundo no dia, sequência de dias guardada no aparelho); duo no mesmo aparelho (A S D F + Z/X e J K L Ç + M/vírgula); X1 "quem ganha fica" com
plateia mandando 🔥 e 🍅, ou todo mundo junto; repertório: riffs gerados na hora por semente, "Clássicos no rock"
(10 melodias de domínio público em `src/content/guitarra-classicos.ts`, cada compasso conferido por teste) ou
"Sua música": quem comanda escolhe arquivos de áudio do aparelho, `src/games/guitarra/analyze.ts` cria as notas (segue as batidas uma a uma, mais notas no refrão, trilha seguindo a melodia)
ali mesmo e só as notas vão para a sala; o som toca só nesse aparelho, com ajuste de atraso da caixa; a pista segue o relógio do próprio áudio (`songPosition` em `host.ts`); sozinho, errar abafa a música e o fim de cada música sugere acertar o tempo pela média dos toques),
Batalha de DJ (cada um vira DJ por 60/90/120 s na Mesa de DJ do próprio aparelho, a galera manda 🔥, 🍅,
"SOLTA O DROP!" e pedidos de música que o DJ aceita ou recusa, nota secreta de 1 a 5 estrelas; modo festa com
um DJ só, sem tempo),
Corrida de digitação (mesma frase para todos, bonecos na pista, acento/maiúscula/pontuação não contam,
20 s depois do primeiro chegar, colar é barrado pelo tempo mínimo por letra).

## Pendências

- Produção: o Eduardo ainda precisa rodar, com o banco de produção,
  `node --env-file=.env.production scripts/migrate.mjs` e `node --env-file=.env.production scripts/seed-content.ts`
  (perguntas novas do Quiz, Limite e pares do Infiltrado), e cadastrar na Vercel as chaves VAPID
  (`npm run push:keys`) para o aviso push.
- Aviso diário da turma: além das chaves VAPID, cadastrar na Vercel um `CRON_SECRET` (texto aleatório comprido). Sem ele, a tarefa responde 401 e nada é enviado nem apagado.
- O mesmo `migrate.mjs` cria as tabelas de uso e erros (`004_uso.sql`); as chaves VAPID também valem para o aviso de erro novo no painel.

## Temas do site inteiro (visual)

- Tudo num lugar só: `src/brand/seasons.ts` (lista `SEASONS`). Cada tema tem período em que liga
  sozinho (sem período, só quando alguém escolhe), cores (variáveis CSS), `themeColor`, enfeite automático das peças
  (`hat`, ex.: gorro), coisas caindo ou subindo (`fall`), luzinhas (`lights`) ou bandeirinhas (`flags`) no topo e frase de boas-vindas (`greeting`).
- Um script inline no `layout.tsx` põe `data-season` no `<html>` antes da página aparecer, pelo relógio
  de quem abre. O CSS de cada tema é gerado por `seasonCss()`; neve e luzinhas ficam em
  `src/brand/SeasonDecor.tsx` + estilos `.season-*` no `globals.css`.
- Elementos só do tema usam `data-season-only="<id>"` (embrulhos sem classe de display); o que o tema
  substitui usa `data-season-default="greeting" | "hat"`.
- Prontos: na data, Natal, Carnaval (fevereiro), Festa Junina (junho) e Halloween (20 a 31/out); por escolha, `neon`, `praia`,
  `jogo` (Dia de jogo) e `espaco`. Seletor `SeasonPicker.tsx` na página inicial (`/#visual`) e no lobby ("Visual do site"); vale só
  no aparelho e troca na hora (`seasonChoice.ts`). Não confundir com os temas de perguntas.
- Forçar: `?tema=natal` (fica guardado no aparelho), `?tema=nenhum` desliga, `?tema=auto` volta à data;
  ou `NEXT_PUBLIC_SEASON` na Vercel para todo mundo.
- Natal: 1/dez a 6/jan, botões vermelhos, tom escuro verde-pinheiro, neve, pisca-pisca, gorro.
  Conteúdo: tema "Natal e Ano Novo" (`natal`) em Quem é mais provável?, Eu Nunca, Complete a frase e
  Desenha Aí, e `sx-natal` no É sexo ou não é?.
- Tema novo: nova entrada em `SEASONS` com as 12 cores que os outros trocam (um teste confere o contraste); enfeite novo é um
  caso em `Hat` no `Piece.tsx` e em `SeasonHat`/`HAT_NAME`; coisa nova caindo, em `SHAPES` no `SeasonDecor.tsx` e no `globals.css`.
