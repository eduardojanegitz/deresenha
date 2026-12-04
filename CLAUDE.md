# DeResenha: contexto para o Claude

Web app de jogos de festa em pt-BR (repo `eduardojanegitz/deresenha`, deploy na Vercel, banco Neon).
Este arquivo resume o estado do projeto e as regras combinadas com o Eduardo. Leia antes de mexer.

## Como trabalhamos

- Sempre crie um **branch** para cada pedido e faça commits nele. Quando o Eduardo disser
  **"Juntar no master"**: `git checkout master && git merge --ff-only <branch> && git push origin master && git branch -d <branch>`.
- Responda em **português**, com linguagem simples (o Eduardo não é só dev de backend; explique o que muda para a turma).
- Fim de commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Antes de commitar: `npx tsc --noEmit` e `npx vitest run` (hoje: 115 testes passando).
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
- Testar sala com vários jogadores: abra abas em origens diferentes para cada uma ter sua credencial:
  `localhost:3005`, `127.0.0.1:3005` e `amigo.localhost:3005`.
- Painel do navegador escondido congela `requestAnimationFrame`: trocas de fase e animações só andam
  quando se tira screenshot. Não é bug do app.
- Inputs controlados pelo React: preencha com o setter nativo
  (`Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),'value').set.call(i, v)` + evento `input`).

## Arquitetura (resumo)

- Next.js 15 (App Router) + React 19 + TypeScript estrito + Tailwind v4 + Motion + zod + vitest.
- `src/engine/*`: motores puros `create/reduce/viewFor` de cada jogo (testáveis sem tela).
- `src/rooms/room.ts`: o Modo Sala (estado da sala, quem comanda, presença, fim de partida,
  placar da noite, prenda, reações, enfeites, pacotes da turma).
  `src/rooms/extra.ts`: **registro de jogos extras** só de sala. Para criar um jogo de sala novo,
  basta um motor em `src/engine`, uma entrada em `EXTRA` e uma tela em `src/app/sala/[code]/ExtraRooms.tsx`
  (ou `DrawRooms.tsx`), mais a entrada em `src/games/registry.ts` e o `GameId` em `src/content/types.ts`.
- `src/server/*`: API das salas (`/api/rooms/...`), conteúdo do banco com reserva embutida,
  push (web-push), limite de requisições (por pessoa quando há credencial).
- Conteúdo embutido: `src/content/library.ts` (+ arquivos `limite*.ts`, `quiz*.ts`, `infiltrado.ts`,
  `mentira.ts`, `sala.ts`, `sexo.ts`). Jogos com painel admin vão para o banco com `npm run db:seed`;
  os jogos só de sala (Quem é mais provável?, Eu Nunca, Complete a frase, Desenha Aí, É sexo ou não é?)
  usam só o conteúdo embutido.
- Peças (bonecos): `src/brand/Piece.tsx` (6 peças: bolota, tijolo, pino, meialua, capsula, estrela;
  enfeites: óculos, chapéu, laço, bigode; coroa automática para quem lidera o placar da noite).
- Cores e tons: `src/app/globals.css` (`@theme` com tokens `--color-*`; `:root` define `--bg`, `--fg`,
  `--card`, `--line`; `[data-tone="noite"]` é o tom escuro usado em revelações via `useTone`).

## Jogos prontos (15)

Celular único e/ou sala: Jogo da Nota, Mímica, Infiltrado (3 modos + chute final), Ranking às Cegas,
Quem Sou Eu? (também online, com personagens escritos pela turma), Você Prefere?, Quiz Relâmpago (só sala,
671 perguntas), Jogo do Limite (460 perguntas, não repete entre partidas), Mentira Sincera.
Só sala: Quem é mais provável?, Eu Nunca, Complete a frase, Desenha Aí (desenho ao vivo),
Telefone sem fio desenhado, É sexo ou não é?.

## Pendências

- Branch **`apelido-bigode`** (apelido de até 24 letras + bigode) pronto e testado, **ainda não juntado no master**.
- Produção: o Eduardo ainda precisa rodar, com o banco de produção,
  `node --env-file=.env.production scripts/migrate.mjs` e `node --env-file=.env.production scripts/seed-content.ts`
  (perguntas novas do Quiz, Limite e pares do Infiltrado), e cadastrar na Vercel as chaves VAPID
  (`npm run push:keys`) para o aviso push.
- Não abertos no navegador (só testados): telas de Eu Nunca, Complete a frase e Telefone sem fio desenhado.

## Próximo pedido: tema natalino (com espaço para outros temas)

O Eduardo quer o site com cara de Natal agora e poder trocar por outros temas no futuro
(ex.: Carnaval, Festa Junina, Halloween). Plano combinado:

1. **Sistema de temas sazonais** em um lugar só, por exemplo `src/brand/seasons.ts`: cada tema tem
   `id`, nome, período em que liga sozinho (datas), sobreposição de cores (variáveis CSS),
   enfeite das peças (ex.: gorro de Papai Noel) e decoração (ex.: neve caindo, pisca-pisca no topo).
2. **Aplicação**: um atributo `data-season="natal"` no `<html>` (definido no `layout.tsx`, pela data,
   com opção de forçar), e regras `[data-season="natal"] { ... }` no `globals.css` sobrescrevendo tokens.
   Sem mexer nas telas dos jogos.
3. **Natal**: paleta com vermelho e verde de Natal, neve leve (respeitando `prefers-reduced-motion`),
   gorro de Papai Noel como enfeite automático/opcional das peças, textos de boas-vindas natalinos
   na página inicial, e talvez temas de conteúdo natalinos (ex.: itens de "É sexo ou não é?" e Mímica de Natal).
4. **Futuro**: para um tema novo, só adicionar uma entrada em `seasons.ts` e o bloco de CSS correspondente.
   Opcional: chave no painel admin ou variável de ambiente para forçar um tema.
