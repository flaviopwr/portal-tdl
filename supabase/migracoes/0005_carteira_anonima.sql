-- Portal TDL · Carteira anônima e operações com data
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run. Pode rodar de novo sem problema.
--
-- O que muda:
-- 1. A carteira deixa de ficar ligada ao id do usuário. Cada membro vira um código anônimo ("dono"),
--    calculado no servidor do portal com uma chave que NÃO fica no banco (CARTEIRA_PSEUDONIMO, na Vercel).
--    Quem tem acesso ao banco vê as carteiras, mas não consegue saber de quem são.
-- 2. O banco guarda as operações (compra e venda, com data, preço e taxas); a posição é calculada a partir delas.
-- 3. As tabelas só são acessadas pelas funções abaixo, que exigem a chave do servidor (a mesma FOTOS_CHAVE).
-- 4. Os dados atuais (tabelas posicoes, patrimonio_diario e movimentos, se existirem) são migrados pelo próprio portal,
--    na primeira visita depois da publicação, e as tabelas antigas são apagadas.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table if not exists privado.config (nome text primary key, valor text not null);
insert into privado.config (nome, valor)
  values ('chave_fotos', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (nome) do nothing;

-- Tabelas (sem data de criação nem horário, para não dar pistas de quem é quem)
create table if not exists public.carteira_operacoes (
  id uuid primary key default gen_random_uuid(),
  dono text not null check (dono ~ '^[0-9a-f]{64}$'),
  classe text not null check (classe in ('acoes', 'cripto', 'tesouro', 'etfs')),
  ativo text not null check (char_length(ativo) between 1 and 80),
  tipo text not null check (tipo in ('compra', 'venda')),
  data date not null check (data >= date '1990-01-01'),
  quantidade numeric(24, 8) not null check (quantidade > 0 and quantidade <= 1000000000000),
  preco numeric(24, 8) not null check (preco > 0 and preco <= 1000000000000),
  taxas numeric(20, 2) not null default 0 check (taxas >= 0 and taxas <= 1000000000000),
  preco_usd numeric(24, 8) check (preco_usd is null or preco_usd > 0),
  dolar numeric(12, 6) check (dolar is null or dolar > 0)
);
create index if not exists carteira_operacoes_dono_idx on public.carteira_operacoes (dono, classe, ativo, data);

create table if not exists public.carteira_posicoes (
  dono text not null,
  classe text not null,
  ativo text not null,
  quantidade numeric(24, 8) not null,
  preco_medio numeric(24, 8) not null,
  primary key (dono, classe, ativo)
);

create table if not exists public.carteira_fotos (
  dono text not null,
  data date not null,
  acoes_investido numeric(20, 2) not null default 0,
  acoes_saldo numeric(20, 2) not null default 0,
  cripto_investido numeric(20, 2) not null default 0,
  cripto_saldo numeric(20, 2) not null default 0,
  tesouro_investido numeric(20, 2) not null default 0,
  tesouro_saldo numeric(20, 2) not null default 0,
  etfs_investido numeric(20, 2) not null default 0,
  etfs_saldo numeric(20, 2) not null default 0,
  primary key (dono, data)
);

-- Aportes (+) e retiradas (−) por dia e classe, para a rentabilidade do Dashboard descontar dinheiro novo
create table if not exists public.carteira_fluxos (
  dono text not null,
  data date not null,
  classe text not null,
  valor numeric(20, 2) not null default 0,
  primary key (dono, data, classe)
);

-- Ninguém acessa as tabelas direto pela API: só pelas funções com a chave do servidor.
alter table public.carteira_operacoes enable row level security;
alter table public.carteira_posicoes enable row level security;
alter table public.carteira_fotos enable row level security;
alter table public.carteira_fluxos enable row level security;
revoke all on public.carteira_operacoes, public.carteira_posicoes, public.carteira_fotos, public.carteira_fluxos from anon, authenticated;

-- Funções internas
create or replace function privado.checar_chave(p_chave text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_chave is null or p_chave is distinct from (select valor from privado.config where nome = 'chave_fotos') then
    raise exception 'chave inválida';
  end if;
end;
$$;

create or replace function privado.hoje()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

create or replace function privado.somar_fluxo(p_dono text, p_classe text, p_valor numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_valor is null or abs(p_valor) < 0.005 then
    return;
  end if;
  insert into public.carteira_fluxos as f (dono, data, classe, valor)
  values (p_dono, privado.hoje(), p_classe, round(p_valor, 2))
  on conflict (dono, data, classe) do update set valor = f.valor + excluded.valor;
end;
$$;

-- Fluxo de uma operação para a rentabilidade:
-- operação de hoje entra pelo valor da nota (com taxas); operação de data passada entra pelo preço de mercado de agora,
-- porque o portal só acompanha a carteira a partir de quando ela foi cadastrada.
create or replace function privado.fluxo_operacao(p_tipo text, p_data date, p_quantidade numeric, p_preco numeric, p_taxas numeric, p_preco_mercado numeric)
returns numeric language sql stable set search_path = '' as $$
  select case
    when p_data >= privado.hoje() or p_preco_mercado is null or p_preco_mercado <= 0 then
      case p_tipo when 'compra' then p_quantidade * p_preco + p_taxas else -(p_quantidade * p_preco - p_taxas) end
    else
      case p_tipo when 'compra' then p_quantidade * p_preco_mercado else -(p_quantidade * p_preco_mercado) end
  end;
$$;

-- Preço médio brasileiro: compras somam custo (com taxas); vendas baixam a quantidade sem mudar o preço médio.
create or replace function privado.recalcular_posicao(p_dono text, p_classe text, p_ativo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q numeric := 0;
  custo numeric := 0;
  pm numeric;
  op record;
begin
  for op in
    select tipo, quantidade, preco, taxas from public.carteira_operacoes
    where dono = p_dono and classe = p_classe and ativo = p_ativo
    order by data, case tipo when 'compra' then 0 else 1 end, id
  loop
    if op.tipo = 'compra' then
      custo := custo + op.quantidade * op.preco + op.taxas;
      q := q + op.quantidade;
    else
      if op.quantidade > q + 0.00000001 then
        raise exception 'Venda maior que a quantidade em carteira de %.', p_ativo;
      end if;
      pm := case when q > 0 then custo / q else 0 end;
      q := q - op.quantidade;
      custo := pm * q;
    end if;
  end loop;

  if q <= 0.00000001 then
    delete from public.carteira_posicoes where dono = p_dono and classe = p_classe and ativo = p_ativo;
  else
    insert into public.carteira_posicoes (dono, classe, ativo, quantidade, preco_medio)
    values (p_dono, p_classe, p_ativo, q, custo / q)
    on conflict (dono, classe, ativo) do update set quantidade = excluded.quantidade, preco_medio = excluded.preco_medio;
  end if;
end;
$$;

-- Funções chamadas pelo servidor do portal (role anon + chave do servidor)
create or replace function public.carteira_ler(p_chave text, p_dono text, p_desde date)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  return jsonb_build_object(
    'operacoes', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'classe', classe, 'ativo', ativo, 'tipo', tipo, 'data', data,
        'quantidade', quantidade, 'preco', preco, 'taxas', taxas, 'preco_usd', preco_usd, 'dolar', dolar) order by data, id)
      from public.carteira_operacoes where dono = p_dono), '[]'::jsonb),
    'fotos', coalesce((
      select jsonb_agg(to_jsonb(f) - 'dono' order by f.data)
      from public.carteira_fotos f where f.dono = p_dono and f.data >= p_desde), '[]'::jsonb),
    'fluxos', coalesce((
      select jsonb_agg(jsonb_build_object('data', data, 'classe', classe, 'valor', valor) order by data)
      from public.carteira_fluxos where dono = p_dono and data >= p_desde), '[]'::jsonb)
  );
end;
$$;

create or replace function public.carteira_incluir_operacao(
  p_chave text, p_dono text, p_classe text, p_ativo text, p_tipo text, p_data date,
  p_quantidade numeric, p_preco numeric, p_taxas numeric, p_preco_usd numeric, p_dolar numeric, p_preco_mercado numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  novo uuid;
begin
  perform privado.checar_chave(p_chave);
  if p_data > privado.hoje() then
    raise exception 'A data não pode ser no futuro.';
  end if;
  if (select count(*) from public.carteira_operacoes where dono = p_dono) >= 5000 then
    raise exception 'Limite de 5.000 operações na carteira.';
  end if;
  if p_tipo = 'compra'
     and not exists (select 1 from public.carteira_posicoes where dono = p_dono and classe = p_classe and ativo = p_ativo)
     and (select count(*) from public.carteira_posicoes where dono = p_dono) >= 300 then
    raise exception 'Limite de 300 ativos na carteira.';
  end if;
  insert into public.carteira_operacoes (dono, classe, ativo, tipo, data, quantidade, preco, taxas, preco_usd, dolar)
  values (p_dono, p_classe, p_ativo, p_tipo, p_data, p_quantidade, p_preco, coalesce(p_taxas, 0), p_preco_usd, p_dolar)
  returning id into novo;
  perform privado.recalcular_posicao(p_dono, p_classe, p_ativo);
  perform privado.somar_fluxo(p_dono, p_classe,
    privado.fluxo_operacao(p_tipo, p_data, p_quantidade, p_preco, coalesce(p_taxas, 0), p_preco_mercado));
  return novo;
end;
$$;

create or replace function public.carteira_apagar_operacao(p_chave text, p_dono text, p_id uuid, p_preco_mercado numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  op public.carteira_operacoes;
begin
  perform privado.checar_chave(p_chave);
  delete from public.carteira_operacoes where id = p_id and dono = p_dono returning * into op;
  if op.id is not null then
    perform privado.recalcular_posicao(p_dono, op.classe, op.ativo);
    perform privado.somar_fluxo(p_dono, op.classe,
      -privado.fluxo_operacao(op.tipo, op.data, op.quantidade, op.preco, op.taxas, p_preco_mercado));
  end if;
end;
$$;

create or replace function public.carteira_apagar_ativo(p_chave text, p_dono text, p_classe text, p_ativo text, p_preco_mercado numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  pos public.carteira_posicoes;
begin
  perform privado.checar_chave(p_chave);
  select * into pos from public.carteira_posicoes where dono = p_dono and classe = p_classe and ativo = p_ativo;
  delete from public.carteira_operacoes where dono = p_dono and classe = p_classe and ativo = p_ativo;
  delete from public.carteira_posicoes where dono = p_dono and classe = p_classe and ativo = p_ativo;
  if pos.dono is not null then
    perform privado.somar_fluxo(p_dono, p_classe,
      -(pos.quantidade * coalesce(nullif(p_preco_mercado, 0), pos.preco_medio)));
  end if;
end;
$$;

create or replace function public.carteira_gravar_foto(p_chave text, p_dono text, p_foto jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  insert into public.carteira_fotos as f (dono, data, acoes_investido, acoes_saldo, cripto_investido, cripto_saldo,
    tesouro_investido, tesouro_saldo, etfs_investido, etfs_saldo)
  values (p_dono, (p_foto ->> 'data')::date,
    coalesce((p_foto ->> 'acoes_investido')::numeric, 0), coalesce((p_foto ->> 'acoes_saldo')::numeric, 0),
    coalesce((p_foto ->> 'cripto_investido')::numeric, 0), coalesce((p_foto ->> 'cripto_saldo')::numeric, 0),
    coalesce((p_foto ->> 'tesouro_investido')::numeric, 0), coalesce((p_foto ->> 'tesouro_saldo')::numeric, 0),
    coalesce((p_foto ->> 'etfs_investido')::numeric, 0), coalesce((p_foto ->> 'etfs_saldo')::numeric, 0))
  on conflict (dono, data) do update set
    acoes_investido = excluded.acoes_investido, acoes_saldo = excluded.acoes_saldo,
    cripto_investido = excluded.cripto_investido, cripto_saldo = excluded.cripto_saldo,
    tesouro_investido = excluded.tesouro_investido, tesouro_saldo = excluded.tesouro_saldo,
    etfs_investido = excluded.etfs_investido, etfs_saldo = excluded.etfs_saldo;
end;
$$;

create or replace function public.carteira_apagar_tudo(p_chave text, p_dono text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.checar_chave(p_chave);
  delete from public.carteira_operacoes where dono = p_dono;
  delete from public.carteira_posicoes where dono = p_dono;
  delete from public.carteira_fotos where dono = p_dono;
  delete from public.carteira_fluxos where dono = p_dono;
end;
$$;

-- Tarefa diária das 19h: foto de todas as carteiras com os preços do dia
create or replace function public.gravar_fotos_patrimonio(p_chave text, p_data date, p_precos jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  perform privado.checar_chave(p_chave);
  insert into public.carteira_fotos as d (dono, data, acoes_investido, acoes_saldo, cripto_investido, cripto_saldo,
    tesouro_investido, tesouro_saldo, etfs_investido, etfs_saldo)
  select
    p.dono, p_data,
    sum(case when p.classe = 'acoes' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'acoes' then p.quantidade * coalesce((p_precos -> 'b3' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'cripto' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'cripto' then p.quantidade * coalesce((p_precos -> 'cripto' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'tesouro' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'tesouro' then p.quantidade * coalesce((p_precos -> 'tesouro' ->> p.ativo)::numeric, p.preco_medio) else 0 end),
    sum(case when p.classe = 'etfs' then p.quantidade * p.preco_medio else 0 end),
    sum(case when p.classe = 'etfs' then p.quantidade * coalesce((p_precos -> 'b3' ->> p.ativo)::numeric, p.preco_medio) else 0 end)
  from public.carteira_posicoes p
  group by p.dono
  on conflict (dono, data) do update set
    acoes_investido = excluded.acoes_investido, acoes_saldo = excluded.acoes_saldo,
    cripto_investido = excluded.cripto_investido, cripto_saldo = excluded.cripto_saldo,
    tesouro_investido = excluded.tesouro_investido, tesouro_saldo = excluded.tesouro_saldo,
    etfs_investido = excluded.etfs_investido, etfs_saldo = excluded.etfs_saldo;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Migração única dos dados atuais (chamada pelo portal com a chave do código anônimo, que não fica gravada).
-- Converte cada posição em uma compra na data em que foi cadastrada, copia o histórico e apaga as tabelas antigas.
create or replace function public.carteira_migrar(p_chave text, p_chave_pseudonimo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ops integer := 0;
  fotos integer := 0;
  r record;
begin
  perform privado.checar_chave(p_chave);
  if p_chave_pseudonimo is null or length(p_chave_pseudonimo) < 32 then
    raise exception 'chave do código anônimo inválida';
  end if;
  -- Uma migração por vez (duas visitas ao mesmo tempo não duplicam nada)
  perform pg_advisory_xact_lock(hashtext('carteira_migrar'));
  if to_regclass('public.posicoes') is null then
    return jsonb_build_object('migrado', false, 'motivo', 'nada a migrar');
  end if;

  insert into public.carteira_operacoes (dono, classe, ativo, tipo, data, quantidade, preco, taxas)
  select encode(extensions.hmac(p.usuario_id::text, p_chave_pseudonimo, 'sha256'), 'hex'),
         p.classe, p.ativo, 'compra', (p.criado_em at time zone 'America/Sao_Paulo')::date, p.quantidade, p.preco_medio, 0
  from public.posicoes p;
  get diagnostics ops = row_count;

  for r in select distinct dono, classe, ativo from public.carteira_operacoes loop
    perform privado.recalcular_posicao(r.dono, r.classe, r.ativo);
  end loop;

  if to_regclass('public.patrimonio_diario') is not null then
    execute $q$
      insert into public.carteira_fotos (dono, data, acoes_investido, acoes_saldo, cripto_investido, cripto_saldo,
        tesouro_investido, tesouro_saldo, etfs_investido, etfs_saldo)
      select encode(extensions.hmac(d.usuario_id::text, $1, 'sha256'), 'hex'), d.data,
        d.acoes_investido, d.acoes_saldo, d.cripto_investido, d.cripto_saldo,
        d.tesouro_investido, d.tesouro_saldo, d.etfs_investido, d.etfs_saldo
      from public.patrimonio_diario d
      on conflict (dono, data) do nothing
    $q$ using p_chave_pseudonimo;
    get diagnostics fotos = row_count;
  end if;

  if to_regclass('public.movimentos') is not null then
    execute $q$
      insert into public.carteira_fluxos (dono, data, classe, valor)
      select encode(extensions.hmac(m.usuario_id::text, $1, 'sha256'), 'hex'), m.data, m.classe, sum(m.valor)
      from public.movimentos m
      group by 1, 2, 3
      on conflict (dono, data, classe) do nothing
    $q$ using p_chave_pseudonimo;
  end if;

  drop table if exists public.movimentos;
  drop table if exists public.patrimonio_diario;
  drop table if exists public.posicoes;
  drop function if exists public.posicoes_limite();

  return jsonb_build_object('migrado', true, 'operacoes', ops, 'fotos', fotos);
end;
$$;

-- Excluir conta: a carteira é apagada antes pelo portal (pelo código anônimo); aqui sai o resto.
create or replace function public.excluir_minha_conta()
returns void language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then
    raise exception 'Faça login para excluir a conta.';
  end if;
  delete from public.perfis where id = eu;
  begin
    delete from auth.audit_log_entries where payload ->> 'actor_id' = eu::text;
  exception when others then
    null;
  end;
  delete from auth.users where id = eu;
end;
$$;

-- Permissões: as funções da carteira só são chamadas pelo servidor (role anon + chave do servidor)
revoke all on function privado.checar_chave(text) from public, anon, authenticated;
revoke all on function privado.recalcular_posicao(text, text, text) from public, anon, authenticated;
revoke all on function privado.somar_fluxo(text, text, numeric) from public, anon, authenticated;
revoke all on function privado.fluxo_operacao(text, date, numeric, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function privado.hoje() from public, anon, authenticated;
revoke all on function public.carteira_ler(text, text, date) from public, authenticated;
revoke all on function public.carteira_incluir_operacao(text, text, text, text, text, date, numeric, numeric, numeric, numeric, numeric, numeric) from public, authenticated;
revoke all on function public.carteira_apagar_operacao(text, text, uuid, numeric) from public, authenticated;
revoke all on function public.carteira_apagar_ativo(text, text, text, text, numeric) from public, authenticated;
revoke all on function public.carteira_gravar_foto(text, text, jsonb) from public, authenticated;
revoke all on function public.carteira_apagar_tudo(text, text) from public, authenticated;
revoke all on function public.carteira_migrar(text, text) from public, authenticated;
revoke all on function public.gravar_fotos_patrimonio(text, date, jsonb) from public, authenticated;
grant execute on function public.carteira_ler(text, text, date) to anon;
grant execute on function public.carteira_incluir_operacao(text, text, text, text, text, date, numeric, numeric, numeric, numeric, numeric, numeric) to anon;
grant execute on function public.carteira_apagar_operacao(text, text, uuid, numeric) to anon;
grant execute on function public.carteira_apagar_ativo(text, text, text, text, numeric) to anon;
grant execute on function public.carteira_gravar_foto(text, text, jsonb) to anon;
grant execute on function public.carteira_apagar_tudo(text, text) to anon;
grant execute on function public.carteira_migrar(text, text) to anon;
grant execute on function public.gravar_fotos_patrimonio(text, date, jsonb) to anon;
revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- Mostra a chave do servidor (se você ainda não cadastrou FOTOS_CHAVE na Vercel, cadastre esta).
select valor as "FOTOS_CHAVE (chave do servidor; cadastre na Vercel se ainda não fez)" from privado.config where nome = 'chave_fotos';
