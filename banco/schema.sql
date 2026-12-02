-- Banco do site de horas da Chef Lenita (Supabase / Postgres).
-- Rodar uma vez no SQL Editor do Supabase.

create extension if not exists pgcrypto;

-- Quem pode usar o site (só André e Lenita). Preencha em dados-iniciais.sql.
create table if not exists membros (email text primary key);
alter table membros enable row level security; -- sem políticas: ninguém lê pela API

create or replace function eh_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists lancamentos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  entrada time not null,
  intervalo_inicio time,
  intervalo_fim time,
  saida time,
  local text not null default 'principal' check (local in ('principal', 'outro')),
  obs text,
  criado_por text default (auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists lancamentos_data on lancamentos (data);

create table if not exists despesas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  tipo text not null default 'deslocamento' check (tipo in ('deslocamento', 'insumos')),
  descricao text,
  valor numeric(10, 2) not null check (valor >= 0),
  criado_por text default (auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists fechamentos (
  id uuid primary key default gen_random_uuid(),
  referencia text not null unique,          -- 'AAAA-MM'
  inicio date not null,
  fim date not null,
  status text not null default 'fechado' check (status in ('fechado', 'nota_emitida', 'enviado', 'pago')),
  minutos integer,
  valor_nota numeric(10, 2),
  nfse_numero text,
  pago_em date,
  dados jsonb not null,                     -- cálculo congelado no fechamento
  criado_por text default (auth.jwt() ->> 'email'),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists configuracao (
  id integer primary key default 1 check (id = 1),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- Segurança: só membros logados leem e gravam.
do $$
declare t text;
begin
  foreach t in array array['lancamentos', 'despesas', 'fechamentos', 'configuracao'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists membros_tudo on %I', t);
    execute format('create policy membros_tudo on %I for all to authenticated using (eh_membro()) with check (eh_membro())', t);
  end loop;
end $$;

-- Permissões da API para usuários logados (projetos novos não dão isso por padrão).
grant usage on schema public to authenticated;
grant select, insert, update, delete on lancamentos, despesas, fechamentos, configuracao to authenticated;
grant execute on function eh_membro() to authenticated;

-- Trava no banco: não deixa alterar horas de um período já fechado.
create or replace function bloqueia_periodo_fechado() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from fechamentos f where coalesce(new.data, old.data) between f.inicio and f.fim)
     or (tg_op = 'UPDATE' and exists (select 1 from fechamentos f where old.data between f.inicio and f.fim)) then
    raise exception 'Período fechado: reabra o período para alterar estas horas.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trava_lancamentos on lancamentos;
create trigger trava_lancamentos before insert or update or delete on lancamentos
  for each row execute function bloqueia_periodo_fechado();

-- Localização (GPS) de cada registro: { entrada: {lat, lng, precisao, endereco, distancia_m, em}, saida: {...}, ... }
alter table lancamentos add column if not exists localizacoes jsonb not null default '{}'::jsonb;
