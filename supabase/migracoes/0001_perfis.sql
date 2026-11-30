-- Portal TDL · fase 4 · perfis dos membros
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run.

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  provedor text,                       -- email, google, x ou facebook
  aceite_termos_em timestamptz,        -- LGPD: quando a pessoa aceitou Termos e Política
  criado_em timestamptz not null default now()
);

comment on table public.perfis is 'Um registro por membro do portal, criado automaticamente no cadastro.';

-- Segurança por linha: cada membro só lê e edita o próprio perfil.
alter table public.perfis enable row level security;

-- Permissões explícitas (projetos novos podem não expor tabelas novas sozinhos).
-- Com a segurança por linha, o visitante sem login (anon) não enxerga nenhuma linha;
-- a consulta dele só serve para a tarefa diária que mantém o projeto ativo.
grant select on public.perfis to anon;
grant select, update on public.perfis to authenticated;

drop policy if exists "perfil: ler o próprio" on public.perfis;
create policy "perfil: ler o próprio" on public.perfis
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "perfil: editar o próprio" on public.perfis;
create policy "perfil: editar o próprio" on public.perfis
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Cria o perfil quando alguém se cadastra (e-mail ou Google, X, Facebook).
create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  aceite timestamptz;
begin
  begin
    aceite := (new.raw_user_meta_data ->> 'aceite_termos_em')::timestamptz;
  exception when others then
    aceite := null;
  end;
  insert into public.perfis (id, nome, provedor, aceite_termos_em)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_app_meta_data ->> 'provider', 'email'),
    -- No login social, o aceite é o aviso abaixo dos botões ("Ao continuar, você aceita...").
    coalesce(aceite, now())
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil();
