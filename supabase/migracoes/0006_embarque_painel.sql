-- Portal TDL · Embarque no perfil, último acesso à carteira e painel do capitão
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run.
-- Pode rodar de novo sem problema. Precisa do 0005 já rodado.

-- 1. Embarque: três respostas opcionais no perfil (consentimento; a pessoa muda ou apaga em Configurações).
alter table public.perfis
  add column if not exists embarque_objetivo text,
  add column if not exists embarque_horizonte text,
  add column if not exists embarque_experiencia text,
  add column if not exists embarque_em timestamptz;   -- quando a janela do Embarque foi respondida ou dispensada

alter table public.perfis drop constraint if exists perfis_embarque_objetivo;
alter table public.perfis add constraint perfis_embarque_objetivo check (
  embarque_objetivo is null or embarque_objetivo in ('orcamento', 'comecar', 'carteira', 'aposentadoria')
);
alter table public.perfis drop constraint if exists perfis_embarque_horizonte;
alter table public.perfis add constraint perfis_embarque_horizonte check (
  embarque_horizonte is null or embarque_horizonte in ('curto', 'medio', 'longo')
);
alter table public.perfis drop constraint if exists perfis_embarque_experiencia;
alter table public.perfis add constraint perfis_embarque_experiencia check (
  embarque_experiencia is null or embarque_experiencia in ('iniciante', 'intermediario', 'avancado')
);

grant update (embarque_objetivo, embarque_horizonte, embarque_experiencia, embarque_em) on public.perfis to authenticated;

-- 2. Último acesso à carteira: só a data, ligada ao código anônimo (nunca ao nome ou ao e-mail).
--    Serve só para contar quantas carteiras foram abertas nos últimos 30 dias.
create table if not exists public.carteira_acessos (
  dono text primary key,
  ultimo date not null
);
alter table public.carteira_acessos enable row level security;
revoke all on public.carteira_acessos from anon, authenticated;

create or replace function public.carteira_registrar_acesso(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  insert into public.carteira_acessos (dono, ultimo) values (p_dono, privado.hoje())
  on conflict (dono) do update set ultimo = excluded.ultimo;
end;
$$;

-- Excluir a conta apaga também a data do último acesso.
create or replace function public.carteira_apagar_tudo(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.carteira_operacoes where dono = p_dono;
  delete from public.carteira_posicoes where dono = p_dono;
  delete from public.carteira_fotos where dono = p_dono;
  delete from public.carteira_fluxos where dono = p_dono;
  delete from public.carteira_acessos where dono = p_dono;
end;
$$;

-- 3. Painel do capitão: só contagens agregadas (nenhum nome, e-mail, valor ou ativo de ninguém).
create or replace function public.painel_contagens(p_chave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  hoje date := privado.hoje();
begin
  perform privado.checar_chave(p_chave);
  return jsonb_build_object(
    'cadastros', (select count(*) from public.perfis),
    'cadastros_7d', (select count(*) from public.perfis where criado_em >= now() - interval '7 days'),
    'cadastros_30d', (select count(*) from public.perfis where criado_em >= now() - interval '30 days'),
    'por_provedor', coalesce((select jsonb_object_agg(p, n) from (select coalesce(provedor, 'outro') p, count(*) n from public.perfis group by 1) x), '{}'::jsonb),
    'carteiras', (select count(distinct dono) from public.carteira_operacoes),
    'carteiras_ativas_30d', (select count(*) from public.carteira_acessos where ultimo >= hoje - 30),
    'embarque', (select count(*) from public.perfis where embarque_em is not null),
    'embarque_respondido', (select count(*) from public.perfis where coalesce(embarque_objetivo, embarque_horizonte, embarque_experiencia) is not null),
    'objetivo', coalesce((select jsonb_object_agg(embarque_objetivo, n) from (select embarque_objetivo, count(*) n from public.perfis where embarque_objetivo is not null group by 1) x), '{}'::jsonb),
    'horizonte', coalesce((select jsonb_object_agg(embarque_horizonte, n) from (select embarque_horizonte, count(*) n from public.perfis where embarque_horizonte is not null group by 1) x), '{}'::jsonb),
    'experiencia', coalesce((select jsonb_object_agg(embarque_experiencia, n) from (select embarque_experiencia, count(*) n from public.perfis where embarque_experiencia is not null group by 1) x), '{}'::jsonb)
  );
end;
$$;

-- Permissões: como as funções da carteira, só o servidor chama (role anon + chave do servidor).
revoke all on function public.carteira_registrar_acesso(text, text) from public, authenticated;
revoke all on function public.carteira_apagar_tudo(text, text) from public, authenticated;
revoke all on function public.painel_contagens(text) from public, authenticated;
grant execute on function public.carteira_registrar_acesso(text, text) to anon;
grant execute on function public.carteira_apagar_tudo(text, text) to anon;
grant execute on function public.painel_contagens(text) to anon;

select 'SQL 0006 aplicado: Embarque, último acesso à carteira e painel do capitão' as resultado;
