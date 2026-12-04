-- Portal TDL · Dashboard do Portfolio: evolução patrimonial e drawdown
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run.
-- No fim, o resultado mostra a CHAVE_FOTOS: copie e cadastre na Vercel como FOTOS_CHAVE.
-- Pode rodar de novo sem problema (a chave não muda).

-- 1. Foto diária da carteira de cada membro: [investido, saldo] por classe.
create table if not exists public.patrimonio_diario (
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data date not null,
  acoes_investido numeric(20, 2) not null default 0,
  acoes_saldo numeric(20, 2) not null default 0,
  cripto_investido numeric(20, 2) not null default 0,
  cripto_saldo numeric(20, 2) not null default 0,
  tesouro_investido numeric(20, 2) not null default 0,
  tesouro_saldo numeric(20, 2) not null default 0,
  etfs_investido numeric(20, 2) not null default 0,
  etfs_saldo numeric(20, 2) not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (usuario_id, data)
);

alter table public.patrimonio_diario enable row level security;
drop policy if exists "patrimonio: dono lê" on public.patrimonio_diario;
create policy "patrimonio: dono lê" on public.patrimonio_diario
  for select to authenticated using ((select auth.uid()) = usuario_id);
drop policy if exists "patrimonio: dono grava" on public.patrimonio_diario;
create policy "patrimonio: dono grava" on public.patrimonio_diario
  for insert to authenticated with check ((select auth.uid()) = usuario_id);
drop policy if exists "patrimonio: dono atualiza" on public.patrimonio_diario;
create policy "patrimonio: dono atualiza" on public.patrimonio_diario
  for update to authenticated using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);
revoke all on public.patrimonio_diario from anon;
grant select, insert, update on public.patrimonio_diario to authenticated;

-- 2. Aportes e retiradas (a preço de mercado), para a rentabilidade e o drawdown não contarem dinheiro novo como ganho.
create table if not exists public.movimentos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  classe text not null check (classe in ('acoes', 'cripto', 'tesouro', 'etfs')),
  valor numeric(20, 2) not null check (abs(valor) <= 1000000000000),
  criado_em timestamptz not null default now()
);
create index if not exists movimentos_usuario_idx on public.movimentos (usuario_id, data);

alter table public.movimentos enable row level security;
drop policy if exists "movimentos: dono lê" on public.movimentos;
create policy "movimentos: dono lê" on public.movimentos
  for select to authenticated using ((select auth.uid()) = usuario_id);
drop policy if exists "movimentos: dono grava" on public.movimentos;
create policy "movimentos: dono grava" on public.movimentos
  for insert to authenticated with check ((select auth.uid()) = usuario_id);
revoke all on public.movimentos from anon;
grant select, insert on public.movimentos to authenticated;

-- 3. Chave da tarefa diária: fica num esquema que a API não expõe.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table if not exists privado.config (nome text primary key, valor text not null);
insert into privado.config (nome, valor)
  values ('chave_fotos', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (nome) do nothing;

-- 4. Tarefa diária (chamada pela Vercel às 19h): grava a foto de todos os membros com os preços do dia.
--    Só aceita a chave certa e só grava fotos; não devolve dados de ninguém.
create or replace function public.gravar_fotos_patrimonio(p_chave text, p_data date, p_precos jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_chave is null or p_chave is distinct from (select valor from privado.config where nome = 'chave_fotos') then
    raise exception 'chave inválida';
  end if;

  insert into public.patrimonio_diario as d (
    usuario_id, data,
    acoes_investido, acoes_saldo, cripto_investido, cripto_saldo,
    tesouro_investido, tesouro_saldo, etfs_investido, etfs_saldo, atualizado_em
  )
  select
    p.usuario_id, p_data,
    sum(case when p.classe = 'acoes' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'acoes' then p.quantidade * coalesce((p_precos -> 'b3' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'cripto' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'cripto' then p.quantidade * coalesce((p_precos -> 'cripto' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'tesouro' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'tesouro' then p.quantidade * coalesce((p_precos -> 'tesouro' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'etfs' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'etfs' then p.quantidade * coalesce((p_precos -> 'b3' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    now()
  from public.posicoes p
  group by p.usuario_id
  on conflict (usuario_id, data) do update set
    acoes_investido = excluded.acoes_investido, acoes_saldo = excluded.acoes_saldo,
    cripto_investido = excluded.cripto_investido, cripto_saldo = excluded.cripto_saldo,
    tesouro_investido = excluded.tesouro_investido, tesouro_saldo = excluded.tesouro_saldo,
    etfs_investido = excluded.etfs_investido, etfs_saldo = excluded.etfs_saldo,
    atualizado_em = excluded.atualizado_em;

  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.gravar_fotos_patrimonio(text, date, jsonb) from public, authenticated;
grant execute on function public.gravar_fotos_patrimonio(text, date, jsonb) to anon;

-- 5. Excluir conta: apaga também o histórico.
create or replace function public.excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then
    raise exception 'Faça login para excluir a conta.';
  end if;

  delete from public.movimentos where usuario_id = eu;
  delete from public.patrimonio_diario where usuario_id = eu;
  delete from public.posicoes where usuario_id = eu;
  delete from public.perfis where id = eu;

  begin
    delete from auth.audit_log_entries where payload ->> 'actor_id' = eu::text;
  exception when others then
    null;
  end;

  delete from auth.users where id = eu;
end;
$$;

revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- 6. Mostra a chave para cadastrar na Vercel (FOTOS_CHAVE).
select valor as "CHAVE_FOTOS (copie para a Vercel como FOTOS_CHAVE)" from privado.config where nome = 'chave_fotos';
