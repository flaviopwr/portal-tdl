-- Portal TDL · perfil (página Configurações) e exclusão de conta
-- Rode uma vez no Supabase: SQL Editor › New query › cole tudo › Run.
-- Pode rodar de novo sem problema.

-- 1. Campos opcionais do perfil (todos podem ficar vazios)
alter table public.perfis
  add column if not exists telefone text,
  add column if not exists ano_nascimento smallint,
  add column if not exists corretora text,
  add column if not exists faixa_investida text,
  add column if not exists estado char(2),
  add column if not exists cidade text,
  add column if not exists foto_removida boolean not null default false,
  add column if not exists atualizado_em timestamptz;

alter table public.perfis drop constraint if exists perfis_nome_tamanho;
alter table public.perfis add constraint perfis_nome_tamanho check (nome is null or char_length(nome) between 1 and 80);
alter table public.perfis drop constraint if exists perfis_telefone_formato;
alter table public.perfis add constraint perfis_telefone_formato check (telefone is null or telefone ~ '^[0-9]{10,11}$');
alter table public.perfis drop constraint if exists perfis_ano_nascimento;
alter table public.perfis add constraint perfis_ano_nascimento check (ano_nascimento is null or ano_nascimento between 1900 and 2100);
alter table public.perfis drop constraint if exists perfis_corretora_tamanho;
alter table public.perfis add constraint perfis_corretora_tamanho check (corretora is null or char_length(corretora) <= 60);
alter table public.perfis drop constraint if exists perfis_faixa_investida;
alter table public.perfis add constraint perfis_faixa_investida check (
  faixa_investida is null or faixa_investida in ('ate-10k', '10k-50k', '50k-200k', '200k-500k', '500k-1m', '1m-5m', 'acima-5m', 'prefiro-nao-dizer')
);
alter table public.perfis drop constraint if exists perfis_estado;
alter table public.perfis add constraint perfis_estado check (estado is null or estado ~ '^[A-Z]{2}$');
alter table public.perfis drop constraint if exists perfis_cidade_tamanho;
alter table public.perfis add constraint perfis_cidade_tamanho check (cidade is null or char_length(cidade) <= 80);

-- 2. O membro só pode mudar os campos do perfil (nunca o provedor, a data do aceite ou o id).
revoke update on public.perfis from authenticated;
grant update (nome, telefone, ano_nascimento, corretora, faixa_investida, estado, cidade, foto_removida, atualizado_em)
  on public.perfis to authenticated;

-- 3. Excluir a própria conta: apaga o usuário do login e, em cascata, o perfil e as sessões.
--    Roda com permissão de administrador (security definer), mas só apaga quem está logado.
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

  delete from public.perfis where id = eu;

  -- Registros de login (IP e navegador) ligados a esta conta, quando o projeto guarda esse histórico.
  begin
    delete from auth.audit_log_entries where payload ->> 'actor_id' = eu::text;
  exception when others then
    null; -- se o projeto não tiver essa tabela ou permissão, segue para apagar a conta
  end;

  -- Apaga a conta: e-mail, nome, foto, identidades (Google etc.), sessões e tokens.
  delete from auth.users where id = eu;
end;
$$;

revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;
