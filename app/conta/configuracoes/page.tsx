import type { Metadata } from "next";
import { Configuracoes, type DadosIniciais } from "@/components/Configuracoes";
import { Bloqueio } from "@/components/Sessao";
import { fotoDoProvedor, nomeCompleto } from "@/lib/auth-util";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Configurações", robots: { index: false } };
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

const VAZIO = { telefone: null, ano_nascimento: null, corretora: null, faixa_investida: null, estado: null, cidade: null, foto_removida: false };

function Cabeca() {
  return (
    <section className="page-head"><div className="wrap">
      <div className="eyebrow">Conta</div>
      <h1 className="display">Configurações</h1>
      <p>Seus dados de perfil. Só o nome é obrigatório; o resto é opcional e você pode apagar quando quiser.</p>
    </div></section>
  );
}

export default async function Pagina() {
  let dados: DadosIniciais | null = null;
  let semBanco = false;

  if (!authConfigurada) {
    // Login simulado (sem Supabase): o formulário funciona, mas não grava nada.
    dados = { modo: "simulado", id: "", email: "membro@exemplo.com", fotoGoogle: null, perfil: { nome: "Membro do grupo", ...VAZIO } };
  } else {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    const c = data?.claims as { sub?: string; email?: string; user_metadata?: Record<string, unknown> } | undefined;
    if (c?.sub) {
      const { data: p, error } = await supabase
        .from("perfis")
        .select("nome, telefone, ano_nascimento, corretora, faixa_investida, estado, cidade, foto_removida")
        .eq("id", c.sub)
        .maybeSingle();
      if (error) semBanco = true;
      dados = {
        modo: "real",
        id: c.sub,
        email: c.email ?? null,
        fotoGoogle: fotoDoProvedor(c.user_metadata),
        perfil: { ...VAZIO, ...(p ?? {}), nome: p?.nome || nomeCompleto(c.user_metadata, c.email) },
      };
    }
  }

  return (
    <>
      <Cabeca />
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">
        {!dados && <Bloqueio />}
        {dados && semBanco && (
          <p className="err" role="alert" style={{ marginBottom: 20 }}>
            As configurações ainda não estão disponíveis. (Administrador: rode o SQL <code>supabase/migracoes/0002_perfil_configuracoes.sql</code> no Supabase.)
          </p>
        )}
        {dados && !semBanco && <Configuracoes dados={dados} />}
      </div></section>
    </>
  );
}
