import type { Metadata } from "next";
import { CartaoRanking, CartaoTesouro, LinhaOrigem } from "@/components/Blocos";
import { indicadores } from "@/lib/conteudo";
import { obterRankings, obterTesouro, obterTicker } from "@/lib/dados";
import { pct, sentido, seta } from "@/lib/formatos";
import { resumoSemanal } from "@/lib/relatorios";

export const metadata: Metadata = { title: "Mercado" };
export const revalidate = 900;
export const preferredRegion = "gru1";

export default async function Mercado() {
  const [ticker, tesouro, rankings, resumo] = await Promise.all([obterTicker(), obterTesouro(), obterRankings(), resumoSemanal()]);
  const ibov = ticker.itens.find((t) => t.nome === "Ibovespa");
  const dolar = ticker.itens.find((t) => t.nome === "Dólar");
  const stats = [
    ibov && { k: "Ibovespa no dia", v: ibov.variacao !== null ? `${ibov.variacao >= 0 ? "+" : "−"}${pct(ibov.variacao)}` : ibov.valor },
    dolar && { k: "Dólar", v: dolar.valor },
    // Selic e próximo Copom vêm do resumo que a rotina de sexta salva no Drive; sem ele, de lib/conteudo.ts
    ...indicadores.map((i) => ({ k: i.nome, v: resumo?.indicadores.find((x) => x.nome === i.nome)?.valor ?? i.valor })),
  ].filter(Boolean) as { k: string; v: string }[];

  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Mercado</div>
        <h1 className="display">Bolsas, câmbio e renda fixa</h1>
        <p>Índices, dólar, bitcoin, Tesouro Direto e as maiores altas e baixas do Ibovespa num só lugar.</p>
        <div className="stats">
          {stats.map((s) => <div className="stat" key={s.k}><div className="k">{s.k}</div><div className="v">{s.v}</div></div>)}
        </div>
      </div></section>
      <section className="band" style={{ paddingTop: 32 }}><div className="wrap cols">
        <article className="card" style={{ flexBasis: 520 }}>
          <div><div className="eyebrow">Cotações</div><h2 className="display" style={{ marginTop: 4 }}>Índices, câmbio e cripto</h2><div className="rule" /></div>
          <table>
            <thead><tr><th scope="col">Ativo</th><th scope="col" className="num">Último</th><th scope="col" className="num">No dia</th></tr></thead>
            <tbody>
              {ticker.itens.map((t) => (
                <tr key={t.nome}>
                  <td style={{ fontWeight: 600 }}>{t.nome}</td>
                  <td className="num">{t.valor || "—"}</td>
                  <td className="num">{t.variacao !== null ? <span className={`chg ${sentido(t.variacao)}`}>{seta(t.variacao)} {pct(t.variacao)}</span> : <span className="dash">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <LinhaOrigem origem={ticker.origem} className="note" />
        </article>
        <CartaoTesouro dados={tesouro} comVencimento />
        <CartaoRanking dados={rankings} lado="altas" titulo="Maiores altas" />
        <CartaoRanking dados={rankings} lado="baixas" titulo="Maiores baixas" />
      </div></section>
    </>
  );
}
