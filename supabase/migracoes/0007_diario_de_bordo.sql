-- Portal TDL · Diário de bordo (receitas e despesas do membro)
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run. Pode rodar de novo sem problema.
-- Precisa do 0005 já rodado (usa a chave do servidor e as funções internas do schema "privado").
--
-- Mesma proteção da carteira do Portfolio:
-- 1. Os lançamentos não levam nome, e-mail nem o id da conta. Ficam ligados a um código anônimo ("dono"),
--    calculado no servidor do portal com a chave CARTEIRA_PSEUDONIMO, que NÃO fica no banco.
--    O código do Diário é diferente do código da carteira, então nem dá para juntar os dois.
-- 2. Ninguém acessa a tabela direto pela API: só pelas funções abaixo, que exigem a chave do servidor (FOTOS_CHAVE).
-- 3. Sem data de criação nem horário na tabela, para não dar pistas de quem é quem.

create table if not exists public.diario_lancamentos (
  id uuid primary key default gen_random_uuid(),
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),
  tipo text not null check (tipo in ('receita', 'despesa')),
  categoria text not null check (categoria ~ '^[a-z_]{2,30}$'),
  forma text not null check (forma in ('dinheiro', 'banco')),
  data date not null check (data >= date '2000-01-01'),
  valor numeric(14, 2) not null check (valor > 0 and valor <= 1000000000)
);
create index if not exists diario_lancamentos_dono_idx on public.diario_lancamentos (dono, data);

alter table public.diario_lancamentos enable row level security;
revoke all on public.diario_lancamentos from anon, authenticated;

-- Funções chamadas pelo servidor do portal (role anon + chave do servidor)
create or replace function public.diario_ler(p_chave text, p_dono text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'tipo', tipo, 'categoria', categoria, 'forma', forma, 'data', data, 'valor', valor) order by data, id)
    from public.diario_lancamentos where dono = p_dono), '[]'::jsonb);
end;
$$;

create or replace function public.diario_incluir(
  p_chave text, p_dono text, p_tipo text, p_categoria text, p_forma text, p_data date, p_valor numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  novo uuid;
begin
  perform privado.checar_chave(p_chave);
  if p_data > privado.hoje() then
    raise exception 'A data não pode ser no futuro.';
  end if;
  if (select count(*) from public.diario_lancamentos where dono = p_dono) >= 20000 then
    raise exception 'Limite de 20.000 lançamentos no Diário de bordo.';
  end if;
  insert into public.diario_lancamentos (dono, tipo, categoria, forma, data, valor)
  values (p_dono, p_tipo, p_categoria, p_forma, p_data, round(p_valor, 2))
  returning id into novo;
  return novo;
end;
$$;

-- Edita categoria, forma, data e valor. O tipo (receita ou despesa) nunca muda.
create or replace function public.diario_editar(
  p_chave text, p_dono text, p_id uuid, p_tipo text, p_categoria text, p_forma text, p_data date, p_valor numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  if p_data > privado.hoje() then
    raise exception 'A data não pode ser no futuro.';
  end if;
  update public.diario_lancamentos
     set categoria = p_categoria, forma = p_forma, data = p_data, valor = round(p_valor, 2)
   where id = p_id and dono = p_dono and tipo = p_tipo;
  return found;
end;
$$;

create or replace function public.diario_apagar(p_chave text, p_dono text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.diario_lancamentos where id = p_id and dono = p_dono;
end;
$$;

-- Excluir a conta apaga o Diário inteiro (chamada pelo portal com o código anônimo do Diário).
create or replace function public.diario_apagar_tudo(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.diario_lancamentos where dono = p_dono;
end;
$$;

-- Permissões: só o servidor chama (role anon + chave do servidor)
revoke all on function public.diario_ler(text, text) from public, authenticated;
revoke all on function public.diario_incluir(text, text, text, text, text, date, numeric) from public, authenticated;
revoke all on function public.diario_editar(text, text, uuid, text, text, text, date, numeric) from public, authenticated;
revoke all on function public.diario_apagar(text, text, uuid) from public, authenticated;
revoke all on function public.diario_apagar_tudo(text, text) from public, authenticated;
grant execute on function public.diario_ler(text, text) to anon;
grant execute on function public.diario_incluir(text, text, text, text, text, date, numeric) to anon;
grant execute on function public.diario_editar(text, text, uuid, text, text, text, date, numeric) to anon;
grant execute on function public.diario_apagar(text, text, uuid) to anon;
grant execute on function public.diario_apagar_tudo(text, text) to anon;

select 'SQL 0007 aplicado: Diário de bordo' as resultado;
