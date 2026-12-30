import type { Metadata } from "next";
import { AbasPortfolio } from "@/components/AbasPortfolio";
import { AvisoPrivacidade } from "@/components/AvisoPrivacidade";
import { Portfolio, PortfolioEntrar, type Precos } from "@/components/Portfolio";
import { Wealth } from "@/components/Wealth";
import { obterAtivosB3, obterCatalogoTesouro, obterCriptos, obterPtax } from "@/lib/dados";
import { lerItem, lerTotais, type Fechamento, type Item } from "@/lib/wealth";
import { donoDe, donoWealthDe, faltaConfigurar, migrarSeNecessario, rpc } from "@/lib/carteira-servidor";
import type { HistoricoMensal } from "@/lib/fechamento";
import { ativosDasOperacoes, buscarHistorico } from "@/lib/historico";
import type { Operacao } from "@/lib/operacoes";
import { hojeSP, type Foto, type Movimento } from "@/lib/patrimonio";
import type { Classe } from "@/lib/portfolio";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Portfolio", robots: { index: false } };
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";
// O histórico que não chega a tempo termina de carregar depois da resposta (after)
export const maxDuration = 60;

function Cabeca() {
  return (
    <section className="page-head"><div className="wrap">
      <div className="eyebrow">Área do membro</div>
      <h1 className="display">Portfolio</h1>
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
    tesouroHora: tesouro.hora,
  };
}

type LidoWealth = { itens: { id: string; dados: unknown }[]; fechamentos: { mes: string; manual: boolean; totais: unknown }[] };
type Lido = { operacoes: Record<string, unknown>[]; fotos: Record<string, unknown>[]; fluxos: Record<string, unknown>[] };

export default async function Pagina() {
  let operacoes: Operacao[] | null = null;
  let historico: { fotos: Foto[]; movimentos: Movimento[] } | null = null;
  let mensal: HistoricoMensal | null = null;
  let falta: string[] = [];
  let wealth: { itens: Item[]; fechamentos: Fechamento[] } | null = null;

  if (authConfigurada) {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    const id = data?.claims?.sub;
    if (typeof id !== "string" || !id) {
      // Sem login: abre o login aqui mesmo; depois de entrar, a pessoa volta para /portfolio.
      return (
        <>
          <Cabeca />
          <section className="band" style={{ paddingTop: 8 }}><div className="wrap"><AbasPortfolio wealth={<p className="note">Entre para ver o seu patrimônio.</p>}><PortfolioEntrar /></AbasPortfolio></div></section>
        </>
      );
    }
    falta = faltaConfigurar();
    if (!falta.length) {
      await migrarSeNecessario();
      const desde = `${Number(hojeSP().slice(0, 4)) - 10}-01-01`;
      const [{ data: lido, erro }, , w] = await Promise.all([
        rpc<Lido>("carteira_ler", { p_dono: donoDe(id), p_desde: desde }),
        // Só a data do último acesso, pelo código anônimo: conta as carteiras ativas no painel (falha em silêncio antes do SQL 0006)
        rpc("carteira_registrar_acesso", { p_dono: donoDe(id) }),
        rpc<LidoWealth>("wealth_ler", { p_dono: donoWealthDe(id) }),
      ]);
      if (w.erro || !w.data) console.error(`[wealth] ler: ${w.erro}`); // antes do SQL 0008, a aba avisa que ainda não está disponível
      else wealth = {
        itens: w.data.itens.flatMap((i) => lerItem(i.id, i.dados) ?? []),
        fechamentos: w.data.fechamentos.flatMap((f) => { const totais = lerTotais(f.totais); return totais ? [{ mes: f.mes, manual: f.manual === true, totais }] : []; }),
      };
      if (erro || !lido) {
        console.error(`[portfolio] ler carteira: ${erro}`);
        falta = ["SQL 0005"];
      } else {
        const n = (v: unknown) => Number(v) || 0;
        operacoes = lido.operacoes.map((o) => ({
          id: String(o.id), classe: o.classe as Classe, ativo: String(o.ativo), tipo: o.tipo === "venda" ? "venda" : "compra",
          data: String(o.data), quantidade: n(o.quantidade), preco: n(o.preco), taxas: n(o.taxas),
          preco_usd: o.preco_usd === null ? null : n(o.preco_usd), dolar: o.dolar === null ? null : n(o.dolar),
        }));
        historico = {
          fotos: lido.fotos.map((f) => ({
            data: String(f.data),
            acoes: [n(f.acoes_investido), n(f.acoes_saldo)],
            cripto: [n(f.cripto_investido), n(f.cripto_saldo)],
            tesouro: [n(f.tesouro_investido), n(f.tesouro_saldo)],
            etfs: [n(f.etfs_investido), n(f.etfs_saldo)],
          })),
          movimentos: lido.fluxos.map((m) => ({ data: String(m.data), classe: m.classe as Classe, valor: n(m.valor) })),
        };
        // Fechamentos mensais dos ativos da carteira (Tesouro Transparente, B3 e Binance)
        mensal = await buscarHistorico(ativosDasOperacoes(operacoes));
      }
    }
  }

  const ptax = await obterPtax(hojeSP());
  const abaWealth = authConfigurada && !wealth ? (
    <p className="note">A Wealth ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0008_wealth.sql</code> no Supabase.)</p>
  ) : (
    <Wealth modo={authConfigurada ? "real" : "simulado"} inicial={wealth} dolar={ptax?.dolar ?? null} dolarEm={ptax?.data ?? null} hoje={hojeSP()} />
  );

  return (
    <>
      <Cabeca />
      <section className="band" style={{ paddingTop: 8 }}><div className="wrap">
        <AbasPortfolio wealth={abaWealth}>
        {/* Balão de privacidade: volta a cada entrada na página (só na área de quem está logado) */}
        <AvisoPrivacidade />
        {falta.length ? (
          <p className="err" role="alert">
            O Portfolio ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0005_carteira_anonima.sql</code> no Supabase e confira na Vercel as variáveis {falta.filter((f) => f !== "SQL 0005" && f !== "Supabase").join(" e ") || "FOTOS_CHAVE e CARTEIRA_PSEUDONIMO"}.)
          </p>
        ) : (
          <Portfolio modo={authConfigurada ? "real" : "simulado"} inicial={operacoes} precos={await precosAtuais()} historico={historico} mensal={mensal} />
        )}
        </AbasPortfolio>
      </div></section>
    </>
  );
}
