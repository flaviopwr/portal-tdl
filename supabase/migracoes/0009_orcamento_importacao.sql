-- Portal TDL · Diário financeiro: orçamento por categoria e importação de despesas por arquivo
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run. Pode rodar de novo sem problema.
-- Precisa do 0007 já rodado. Não altera nem apaga nenhum lançamento.
--
-- Mesma proteção do Diário: código anônimo próprio, sem nome, e-mail ou id; ninguém acessa a tabela direto,
-- só pelas funções abaixo, que exigem a chave do servidor (FOTOS_CHAVE).

-- Um registro por categoria: o valor mensal vale para todos os meses, até ser trocado
create table if not exists public.diario_orcamento (
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),
  categoria text not null check (categoria ~ '^[a-z_]{2,30}$'),
  valor numeric(14, 2) not null check (valor > 0 and valor <= 1000000000),
  primary key (dono, categoria)
);
alter table public.diario_orcamento enable row level security;
revoke all on public.diario_orcamento from anon, authenticated;

create or replace function public.diario_orcamento_ler(p_chave text, p_dono text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  return coalesce((select jsonb_object_agg(categoria, valor) from public.diario_orcamento where dono = p_dono), '{}'::jsonb);
end;
$$;

-- Troca o orçamento inteiro de uma vez ({"moradia": 2150, ...}). Categoria fora da lista enviada sai do orçamento.
create or replace function public.diario_orcamento_salvar(p_chave text, p_dono text, p_itens jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  if jsonb_typeof(p_itens) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_itens)) > 40 then
    raise exception 'Orçamento inválido.';
  end if;
  delete from public.diario_orcamento where dono = p_dono;
  insert into public.diario_orcamento (dono, categoria, valor)
  select p_dono, e.key, round((e.value #>> '{}')::numeric, 2) from jsonb_each(p_itens) e;
end;
$$;

-- Importa as despesas de um arquivo: entram todas ou nenhuma.
create or replace function public.diario_importar(p_chave text, p_dono text, p_itens jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform privado.checar_chave(p_chave);
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 2000 then
    raise exception 'Lista de despesas inválida.';
  end if;
  if (select count(*) from public.diario_lancamentos where dono = p_dono) + jsonb_array_length(p_itens) > 20000 then
    raise exception 'Limite de 20.000 lançamentos no Diário financeiro.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_itens) e where (e ->> 'data')::date > privado.hoje()) then
    raise exception 'A data não pode ser no futuro.';
  end if;
  insert into public.diario_lancamentos (dono, tipo, categoria, forma, data, valor)
  select p_dono, 'despesa', e ->> 'categoria', e ->> 'forma', (e ->> 'data')::date, round((e ->> 'valor')::numeric, 2)
  from jsonb_array_elements(p_itens) e;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Excluir a conta passa a apagar também o orçamento
create or replace function public.diario_apagar_tudo(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.diario_lancamentos where dono = p_dono;
  delete from public.diario_orcamento where dono = p_dono;
end;
$$;

revoke all on function public.diario_orcamento_ler(text, text) from public, authenticated;
revoke all on function public.diario_orcamento_salvar(text, text, jsonb) from public, authenticated;
revoke all on function public.diario_importar(text, text, jsonb) from public, authenticated;
revoke all on function public.diario_apagar_tudo(text, text) from public, authenticated;
grant execute on function public.diario_orcamento_ler(text, text) to anon;
grant execute on function public.diario_orcamento_salvar(text, text, jsonb) to anon;
grant execute on function public.diario_importar(text, text, jsonb) to anon;
grant execute on function public.diario_apagar_tudo(text, text) to anon;

select 'SQL 0009 aplicado: Orçamento e importação de despesas' as resultado;
