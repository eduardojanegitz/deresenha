-- Timinho na turma permanente: baralho, Rodada do Dia e ranking do mês (src/engine/timinho-turma.ts).
-- Separado de turmas.state para os dois jogos não brigarem pela mesma linha. Apagou a turma, vai junto.
create table if not exists timinho_turmas (
  turma_id    uuid primary key references turmas (id) on delete cascade,
  version     integer not null default 0,
  state       jsonb not null,
  updated_at  timestamptz not null default now()
);
