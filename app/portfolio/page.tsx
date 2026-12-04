import type { Metadata } from "next";
import { Portfolio, PortfolioEntrar, type Precos } from "@/components/Portfolio";
import { obterAtivosB3, obterCatalogoTesouro, obterCriptos } from "@/lib/dados";
import type { Foto, Movimento } from "@/lib/patrimonio";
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
  let historico: { fotos: Foto[]; movimentos: Movimento[] } | null = null;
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

    // Histórico (Dashboard): fotos diárias dos últimos 10 anos e os aportes/retiradas
    const desde = `${Number(new Date().getFullYear()) - 10}-01-01`;
    const [fotosR, movsR] = await Promise.all([
      supabase
        .from("patrimonio_diario")
        .select("data, acoes_investido, acoes_saldo, cripto_investido, cripto_saldo, tesouro_investido, tesouro_saldo, etfs_investido, etfs_saldo")
        .gte("data", desde)
        .order("data", { ascending: true })
        .limit(4000),
      supabase.from("movimentos").select("data, classe, valor").gte("data", desde).order("data", { ascending: true }).limit(20000),
    ]);
    if (!fotosR.error && !movsR.error) {
      const n = (v: unknown) => Number(v) || 0;
      historico = {
        fotos: (fotosR.data ?? []).map((f) => ({
          data: String(f.data),
          acoes: [n(f.acoes_investido), n(f.acoes_saldo)],
          cripto: [n(f.cripto_investido), n(f.cripto_saldo)],
          tesouro: [n(f.tesouro_investido), n(f.tesouro_saldo)],
          etfs: [n(f.etfs_investido), n(f.etfs_saldo)],
        })),
        movimentos: (movsR.data ?? []).map((m) => ({ data: String(m.data), classe: m.classe as Classe, valor: n(m.valor) })),
      };
    }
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
          <Portfolio modo={authConfigurada ? "real" : "simulado"} inicial={posicoes} precos={await precosAtuais()} historico={historico} />
        )}
      </div></section>
    </>
  );
}
