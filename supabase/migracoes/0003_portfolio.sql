-- Portal TDL · Portfolio (carteira de cada membro)
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run.
-- Pode rodar de novo sem problema.

create table if not exists public.posicoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classe text not null check (classe in ('acoes', 'cripto', 'tesouro', 'etfs')),
  ativo text not null check (char_length(ativo) between 1 and 80),
  quantidade numeric(24, 8) not null check (quantidade > 0 and quantidade <= 1000000000000),
  preco_medio numeric(24, 8) not null check (preco_medio > 0 and preco_medio <= 1000000000000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (usuario_id, classe, ativo)
);

create index if not exists posicoes_usuario_idx on public.posicoes (usuario_id);

-- Segurança por linha: cada membro só vê e mexe na própria carteira.
alter table public.posicoes enable row level security;

drop policy if exists "posicoes: dono lê" on public.posicoes;
create policy "posicoes: dono lê" on public.posicoes
  for select to authenticated using ((select auth.uid()) = usuario_id);

drop policy if exists "posicoes: dono inclui" on public.posicoes;
create policy "posicoes: dono inclui" on public.posicoes
  for insert to authenticated with check ((select auth.uid()) = usuario_id);

drop policy if exists "posicoes: dono altera" on public.posicoes;
create policy "posicoes: dono altera" on public.posicoes
  for update to authenticated using ((select auth.uid()) = usuario_id) with check ((select auth.uid()) = usuario_id);

drop policy if exists "posicoes: dono apaga" on public.posicoes;
create policy "posicoes: dono apaga" on public.posicoes
  for delete to authenticated using ((select auth.uid()) = usuario_id);

revoke all on public.posicoes from anon;
grant select, insert, delete on public.posicoes to authenticated;
grant update (quantidade, preco_medio, atualizado_em) on public.posicoes to authenticated;

-- Limite de 300 ativos por membro (evita abuso do banco gratuito).
create or replace function public.posicoes_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.posicoes where usuario_id = new.usuario_id) >= 300 then
    raise exception 'Limite de 300 ativos na carteira.';
  end if;
  return new;
end;
$$;

drop trigger if exists posicoes_limite on public.posicoes;
create trigger posicoes_limite before insert on public.posicoes
  for each row execute function public.posicoes_limite();

-- Excluir conta: agora apaga também a carteira (a exclusão do usuário já apagaria em cascata;
-- aqui fica explícito).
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
