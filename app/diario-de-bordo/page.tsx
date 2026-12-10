import type { Metadata } from "next";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { Diario, DiarioEntrar } from "@/components/Diario";
import { donoDiarioDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import type { Lancamento } from "@/lib/diario";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Diário de bordo",
  description: "Diário de bordo do Tio da Lancha: suas receitas e despesas num lugar só, mês a mês e dia a dia.",
  robots: { index: false, follow: true },
};
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

const PRIVACIDADE = "Segurança é a nossa preocupação: ninguém mais vê os seus lançamentos no portal, e eles ficam guardados com criptografia e sem o seu nome ou e-mail.";

function Cabeca() {
  return (
    <section className="page-head"><div className="wrap">
      <div className="eyebrow">Área do membro</div>
      <h1 className="display">Diário de bordo</h1>
      <p>Anote o que entra e o que sai e veja para onde o dinheiro está indo, mês a mês e dia a dia.</p>
    </div></section>
  );
}

export default async function Pagina() {
  let lancamentos: Lancamento[] | null = null;
  let falta: string[] = [];

  if (authConfigurada) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (typeof id !== "string" || !id) {
      // Sem login: abre o login aqui mesmo; depois de entrar, a pessoa volta para esta página.
      return (
        <>
          <Cabeca />
          <section className="band" style={{ paddingTop: 8 }}><div className="wrap"><DiarioEntrar /></div></section>
        </>
      );
    }
    falta = faltaConfigurar();
    if (!falta.length) {
      const { data: lido, erro } = await rpc<Record<string, unknown>[]>("diario_ler", { p_dono: donoDiarioDe(id) });
      if (erro || !Array.isArray(lido)) {
        console.error(`[diario] ler: ${erro}`);
        falta = ["SQL 0007"];
      } else {
        lancamentos = lido.map((l) => ({
          id: String(l.id),
          tipo: l.tipo === "receita" ? "receita" : "despesa",
          categoria: String(l.categoria),
          forma: l.forma === "dinheiro" ? "dinheiro" : "banco",
          data: String(l.data),
          valor: Number(l.valor) || 0,
        }));
      }
    }
  }

  return (
    <>
      <Cabeca />
      <section className="band" style={{ paddingTop: 8 }}><div className="wrap">
        {/* Balão de privacidade: volta a cada entrada na página (só na área de quem está logado) */}
        <AvisoPrivacidade texto={PRIVACIDADE} />
        {falta.length ? (
          <p className="err" role="alert">
            O Diário de bordo ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0007_diario_de_bordo.sql</code> no Supabase
            {falta.some((f) => f === "FOTOS_CHAVE" || f === "CARTEIRA_PSEUDONIMO") ? <> e confira na Vercel as variáveis {falta.filter((f) => f === "FOTOS_CHAVE" || f === "CARTEIRA_PSEUDONIMO").join(" e ")}</> : null}.)
          </p>
        ) : (
          <Diario modo={authConfigurada ? "real" : "simulado"} inicial={lancamentos} />
        )}
      </div></section>
    </>
  );
}
