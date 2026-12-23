-- Uso do site e erros. Só contagens por dia: nada de apelido, código de sala, IP ou
-- identificador de aparelho.
create table if not exists usage_daily (
  day     date not null,
  event   text not null,
  detail  text not null default '',
  n       integer not null default 0,
  primary key (day, event, detail)
);

-- Um erro por linha (o mesmo erro soma em n). O texto chega sem códigos de sala nem endereços.
create table if not exists error_reports (
  id           text primary key,
  side         text not null check (side in ('aparelho', 'servidor')),
  message      text not null,
  place        text not null,
  stack        text not null default '',
  device       text not null default '',
  version      text not null default '',
  n            integer not null default 1,
  first_at     timestamptz not null default now(),
  last_at      timestamptz not null default now(),
  resolved_at  timestamptz,
  notified_at  timestamptz
);
create index if not exists error_reports_last_idx on error_reports (last_at desc);

-- Aparelhos do painel que pediram aviso de erro novo.
create table if not exists admin_push_subscriptions (
  endpoint    text primary key,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
