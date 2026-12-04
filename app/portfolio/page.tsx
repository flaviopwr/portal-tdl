import type { Metadata } from "next";
import { Portfolio, PortfolioEntrar, type Precos } from "@/components/Portfolio";
import { obterAtivosB3, obterCatalogoTesouro, obterCriptos } from "@/lib/dados";
import type { Classe, Posicao } from "@/lib/portfolio";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Portfolio", robots: { index: false } };
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

function Cabeca() {
  return (
    <section className="page-head"><div className="wrap">
      <div className="eyebrow">Área do membro</div>
      <h1 className="display">Portfolio</h1>
      <p>Sua carteira em um lugar só: ações, cripto, Tesouro Direto e ETFs, com o valor atualizado pelas cotações do dia. Só você vê os seus dados.</p>
    </div></section>
  );
}

async function precosAtuais(): Promise<Precos> {
  const [b3, cripto, tesouro] = await Promise.all([obterAtivosB3(), obterCriptos(), obterCatalogoTesouro()]);
  return {
    b3: b3.ativos.map((a) => [a.ticker, a.nome, a.preco, a.subTipo === "etf" ? 1 : 0]),
    b3Em: b3.atualizadoEm,
    cripto: Object.fromEntries(cripto.precos),
    criptoEm: cripto.atualizadoEm,
    tesouro: tesouro.titulos.map((t) => [t.id, t.nome, t.pu]),
    tesouroData: tesouro.dataBase,
  };
}

export default async function Pagina() {
  let posicoes: Posicao[] | null = null;
  let semBanco = false;

  if (authConfigurada) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) {
      // Sem login: abre o login aqui mesmo; depois de entrar, a pessoa volta para /portfolio.
      return (
        <>
          <Cabeca />
          <section className="band" style={{ paddingTop: 24 }}><div className="wrap"><PortfolioEntrar /></div></section>
        </>
      );
    }
    const { data: linhas, error } = await supabase
      .from("posicoes")
      .select("id, classe, ativo, quantidade, preco_medio")
      .order("criado_em", { ascending: true });
    if (error) semBanco = true;
    else
      posicoes = (linhas ?? []).map((l) => ({
        id: String(l.id),
        classe: l.classe as Classe,
        ativo: String(l.ativo),
        quantidade: Number(l.quantidade),
        preco_medio: Number(l.preco_medio),
      }));
  }

  return (
    <>
      <Cabeca />
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">
        {semBanco ? (
          <p className="err" role="alert">
            O Portfolio ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0003_portfolio.sql</code> no Supabase.)
          </p>
        ) : (
          <Portfolio modo={authConfigurada ? "real" : "simulado"} inicial={posicoes} precos={await precosAtuais()} />
        )}
      </div></section>
    </>
  );
}
