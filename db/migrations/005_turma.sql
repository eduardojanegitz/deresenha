-- Bolsa da Turma: a Bolsa da Resenha entre os encontros. O estado (pessoas, apostas, extrato e
-- galeria) mora em turmas.state, como nas salas, e nunca vai inteiro para o aparelho.
-- Dados pessoais: só apelido e peça. Cookie, link pessoal e código ficam guardados como hash.

create table if not exists turmas (
  id          uuid primary key default gen_random_uuid(),
  invite      text not null unique,
  version     integer not null default 0,
  state       jsonb not null,
  -- Quando algo muda sozinho (prazo, mesada, fim do mês). Até lá, abrir a turma não grava nada.
  due_at      timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists turmas_updated_idx on turmas (updated_at);

-- Uma conta em uma turma. O link pessoal é a chave para voltar a ela.
create table if not exists turma_pessoas (
  id           uuid primary key,
  turma_id     uuid not null references turmas (id) on delete cascade,
  link_hash    text unique,
  created_at   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  -- Dia (de Brasília) do último aviso: no máximo um por dia.
  notified_on  date
);
create index if not exists turma_pessoas_turma_idx on turma_pessoas (turma_id);

-- Um aparelho (cookie) pode ter conta em várias turmas, e uma conta pode estar em vários aparelhos.
create table if not exists turma_aparelhos (
  token_hash  text not null,
  pessoa_id   uuid not null references turma_pessoas (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (token_hash, pessoa_id)
);
create index if not exists turma_aparelhos_pessoa_idx on turma_aparelhos (pessoa_id);

-- Código curto para entrar em outro aparelho: vale uma vez, por 10 minutos.
create table if not exists turma_codigos (
  code_hash   text not null,
  pessoa_id   uuid not null references turma_pessoas (id) on delete cascade,
  expires_at  timestamptz not null,
  primary key (code_hash, pessoa_id)
);

-- Ações já aplicadas: o mesmo envio repetido nunca aposta duas vezes.
create table if not exists turma_acoes (
  turma_id          uuid not null references turmas (id) on delete cascade,
  client_action_id  text not null,
  created_at        timestamptz not null default now(),
  primary key (turma_id, client_action_id)
);
create index if not exists turma_acoes_created_idx on turma_acoes (created_at);

-- Aparelhos que pediram o aviso diário.
create table if not exists turma_avisos (
  pessoa_id   uuid not null references turma_pessoas (id) on delete cascade,
  endpoint    text not null,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now(),
  primary key (pessoa_id, endpoint)
);
