-- Portal TDL · Wealth (patrimônio do membro: bens, dívidas e fechamentos)
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run. Pode rodar de novo sem problema.
-- Precisa do 0005 já rodado (usa a chave do servidor e as funções internas do schema "privado").
--
-- Mesma proteção da carteira e do Diário de bordo:
-- 1. Nada leva nome, e-mail nem o id da conta: só um código anônimo ("dono"), calculado no servidor do portal
--    com uma chave que NÃO fica no banco. O código da Wealth é diferente do da carteira e do Diário.
-- 2. Ninguém acessa as tabelas pela API: só pelas funções abaixo, que exigem a chave do servidor (FOTOS_CHAVE).
-- 3. Sem data de criação nem horário.

create table if not exists public.wealth_itens (
  id uuid primary key default gen_random_uuid(),
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and length(dados::text) <= 4000)
);
create index if not exists wealth_itens_dono_idx on public.wealth_itens (dono);

create table if not exists public.wealth_fechamentos (
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),
  mes text not null check (mes ~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$'),
  manual boolean not null default false,
  totais jsonb not null check (jsonb_typeof(totais) = 'object' and length(totais::text) <= 1000),
  primary key (dono, mes)
);

alter table public.wealth_itens enable row level security;
alter table public.wealth_fechamentos enable row level security;
revoke all on public.wealth_itens, public.wealth_fechamentos from anon, authenticated;

create or replace function public.wealth_ler(p_chave text, p_dono text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  return jsonb_build_object(
    'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dados', dados)) from public.wealth_itens where dono = p_dono), '[]'::jsonb),
    'fechamentos', coalesce((select jsonb_agg(jsonb_build_object('mes', mes, 'manual', manual, 'totais', totais) order by mes) from public.wealth_fechamentos where dono = p_dono), '[]'::jsonb));
end;
$$;

-- Sem p_id, inclui; com p_id, altera (só se for do mesmo dono). Nulo: o item não existe mais.
create or replace function public.wealth_salvar(p_chave text, p_dono text, p_id uuid, p_dados jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r uuid;
begin
  perform privado.checar_chave(p_chave);
  if p_id is not null then
    update public.wealth_itens set dados = p_dados where id = p_id and dono = p_dono returning id into r;
    return r;
  end if;
  if (select count(*) from public.wealth_itens where dono = p_dono) >= 300 then
    raise exception 'Limite de 300 itens na Wealth.';
  end if;
  insert into public.wealth_itens (dono, dados) values (p_dono, p_dados) returning id into r;
  return r;
end;
$$;

create or replace function public.wealth_apagar(p_chave text, p_dono text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.wealth_itens where id = p_id and dono = p_dono;
end;
$$;

-- Fechamento do mês. O automático nunca troca um mês informado à mão.
create or replace function public.wealth_fechar(p_chave text, p_dono text, p_mes text, p_manual boolean, p_totais jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  if p_mes > to_char(privado.hoje(), 'YYYY-MM') then
    raise exception 'O mês não pode ser no futuro.';
  end if;
  insert into public.wealth_fechamentos as f (dono, mes, manual, totais) values (p_dono, p_mes, p_manual, p_totais)
  on conflict (dono, mes) do update set manual = excluded.manual, totais = excluded.totais
  where excluded.manual or not f.manual;
end;
$$;

-- Apaga os fechamentos de um ano.
create or replace function public.wealth_apagar_ano(p_chave text, p_dono text, p_ano int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.wealth_fechamentos where dono = p_dono and left(mes, 4) = p_ano::text;
end;
$$;

-- Excluir a conta apaga tudo.
create or replace function public.wealth_apagar_tudo(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.wealth_itens where dono = p_dono;
  delete from public.wealth_fechamentos where dono = p_dono;
end;
$$;

revoke all on function public.wealth_ler(text, text) from public, authenticated;
revoke all on function public.wealth_salvar(text, text, uuid, jsonb) from public, authenticated;
revoke all on function public.wealth_apagar(text, text, uuid) from public, authenticated;
revoke all on function public.wealth_fechar(text, text, text, boolean, jsonb) from public, authenticated;
revoke all on function public.wealth_apagar_ano(text, text, int) from public, authenticated;
revoke all on function public.wealth_apagar_tudo(text, text) from public, authenticated;
grant execute on function public.wealth_ler(text, text) to anon;
grant execute on function public.wealth_salvar(text, text, uuid, jsonb) to anon;
grant execute on function public.wealth_apagar(text, text, uuid) to anon;
grant execute on function public.wealth_fechar(text, text, text, boolean, jsonb) to anon;
grant execute on function public.wealth_apagar_ano(text, text, int) to anon;
grant execute on function public.wealth_apagar_tudo(text, text) to anon;

select 'SQL 0008 aplicado: Wealth' as resultado;
