import type { Metadata } from "next";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { Diario, DiarioEntrar } from "@/components/Diario";
import { donoDiarioDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import type { Lancamento } from "@/lib/diario";
import { limparOrcamento, type Orcamento } from "@/lib/orcamento";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Diário financeiro",
  description: "Diário financeiro do Tio da Lancha: suas receitas e despesas num lugar só, mês a mês e dia a dia.",
  robots: { index: false, follow: true },
};
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

const PRIVACIDADE = "Segurança é a nossa preocupação: ninguém mais vê os seus lançamentos no portal, e eles ficam guardados com criptografia e sem o seu nome ou e-mail.";

const Frase = () => <p className="aba-frase">Anote o que entra e o que sai e veja para onde o dinheiro está indo.</p>;

export default async function Pagina() {
  let lancamentos: Lancamento[] | null = null;
  let orcamento: Orcamento | null = null; // nulo no modo real: falta o SQL 0009
  let falta: string[] = [];

  if (authConfigurada) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (typeof id !== "string" || !id) {
      // Sem login: aviso com o botão Entrar; depois de entrar, a pessoa volta para esta página.
      return (
        <>
          <Frase />
          <DiarioEntrar />
        </>
      );
    }
    falta = faltaConfigurar();
    if (!falta.length) {
      const dono = donoDiarioDe(id);
      const [{ data: lido, erro }, orc] = await Promise.all([rpc<Record<string, unknown>[]>("diario_ler", { p_dono: dono }), rpc("diario_orcamento_ler", { p_dono: dono })]);
      if (orc.erro) console.error(`[diario] ler orçamento: ${orc.erro}`);
      else orcamento = limparOrcamento(orc.data);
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
      <Frase />
      {/* Balão de privacidade: volta a cada entrada na página (só na área de quem está logado) */}
      <AvisoPrivacidade texto={PRIVACIDADE} />
      {falta.length ? (
        <p className="err" role="alert">
          O Diário financeiro ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0007_diario_de_bordo.sql</code> no Supabase
          {falta.some((f) => f === "FOTOS_CHAVE" || f === "CARTEIRA_PSEUDONIMO") ? <> e confira na Vercel as variáveis {falta.filter((f) => f === "FOTOS_CHAVE" || f === "CARTEIRA_PSEUDONIMO").join(" e ")}</> : null}.)
        </p>
      ) : (
        <Diario modo={authConfigurada ? "real" : "simulado"} inicial={lancamentos} orcamentoInicial={orcamento} />
      )}
    </>
  );
}
