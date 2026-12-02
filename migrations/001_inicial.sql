-- CSNB Associados · esquema inicial (P0: acesso dos associados com código do WorkOS)
-- Nomes seguem a Especificação do backend (seção 3). CPF não é guardado nesta fase:
-- o portal não precisa dele e a coleta mínima (seção 11) manda não trazer.

create extension if not exists pgcrypto;

create table people (
  id           uuid primary key default gen_random_uuid(),
  ext_id       text unique,                -- id do cadastro na Tesouraria
  nome         text not null,
  matricula    integer,
  status       text not null default 'ativo'
               check (status in ('candidato','ativo','em_analise','desligado','vinculo_em_revisao')),
  adesao       text,                       -- AAAA-MM
  criado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table identities (
  id           bigserial primary key,
  person_id    uuid not null references people(id) on delete cascade,
  tipo         text not null check (tipo in ('email','telefone')),
  valor        text not null,              -- normalizado (e-mail em minúsculas)
  verificado_em timestamptz,
  principal    boolean not null default true,
  unique (person_id, tipo, valor)
);
create index identities_busca on identities (tipo, valor);

create table roles (
  codigo text primary key,
  nome   text not null
);
insert into roles (codigo, nome) values
  ('associado','Associado'),('tesouraria','Tesouraria'),('projetos','Projetos'),
  ('comunicacao','Comunicação'),('administracao','Administração');

create table person_roles (
  person_id uuid not null references people(id) on delete cascade,
  papel     text not null references roles(codigo),
  concedido_por text not null,
  concedido_em  timestamptz not null default now(),
  primary key (person_id, papel)
);

create table sessions (
  token_hash   bytea primary key,          -- sha256 do token; o token só existe no cookie
  person_id    uuid references people(id) on delete cascade,
  email        text not null,
  workos_user_id text,
  criado_em    timestamptz not null default now(),
  visto_em     timestamptz not null default now(),
  expira_em    timestamptz not null
);
create index sessions_expira on sessions (expira_em);

create table rate_events (
  chave text not null,                     -- sha256 de e-mail ou IP, nunca o valor
  em    timestamptz not null default now()
);
create index rate_events_busca on rate_events (chave, em);

-- Situação de cada associado calculada pelo mesmo razão da Tesouraria.
-- Ponte até o importador do BB rodar no servidor (seção 5): substituída depois por obligations/allocations.
create table member_snapshots (
  person_id  uuid primary key references people(id) on delete cascade,
  dados      jsonb not null,
  gerado_em  timestamptz not null,
  import_id  bigint not null
);

create table tesouraria_imports (
  id          bigserial primary key,
  sha256      text not null unique,
  backup_em   text,
  enviado_por text not null,
  enviado_em  timestamptz not null default now(),
  resumo      jsonb not null
);

create table settings (
  chave         text primary key,
  valor         jsonb not null,
  atualizado_por text not null,
  atualizado_em timestamptz not null default now()
);

create table audit_log (
  id        bigserial primary key,
  quem      text not null,                 -- id da pessoa ou "administração (bootstrap)"; nunca e-mail ou CPF
  acao      text not null,
  entidade  text,
  entidade_id text,
  resumo    jsonb,
  em        timestamptz not null default now()
);
create index audit_log_em on audit_log (em desc);
