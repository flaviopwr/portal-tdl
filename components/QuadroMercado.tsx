import { indicadores } from "@/lib/conteudo";
import { pct, sentido, seta } from "@/lib/formatos";
import type { ResumoSemanal } from "@/lib/relatorios";
import type { Rankings, Tesouro, Ticker } from "@/lib/tipos";
import { CartaoRanking, CartaoTesouro, LinhaOrigem } from "./Blocos";

/** Quatro números do dia: Ibovespa, dólar, Selic e próximo Copom. Fica na página inicial. */
export function NumerosDoDia({ ticker, resumo }: { ticker: Ticker; resumo: ResumoSemanal | null }) {
  const ibov = ticker.itens.find((t) => t.nome === "Ibovespa");
  const dolar = ticker.itens.find((t) => t.nome === "Dólar");
  const stats = [
    ibov && { k: "Ibovespa no dia", v: ibov.variacao !== null ? `${ibov.variacao >= 0 ? "+" : "−"}${pct(ibov.variacao)}` : ibov.valor },
    dolar && { k: "Dólar", v: dolar.valor },
    // Selic e próximo Copom vêm do resumo que a rotina de sexta salva no Drive; sem ele, de lib/conteudo.ts
    ...indicadores.map((i) => ({ k: i.nome, v: resumo?.indicadores.find((x) => x.nome === i.nome)?.valor ?? i.valor })),
  ].filter(Boolean) as { k: string; v: string }[];
  return (
    <div className="stats">
      {stats.map((s) => <div className="stat" key={s.k}><div className="k">{s.k}</div><div className="v">{s.v}</div></div>)}
    </div>
  );
}

/** Cotações, Tesouro Direto e as maiores altas e baixas, dois cartões por linha. */
export function QuadroMercado({ ticker, tesouro, rankings }: { ticker: Ticker; tesouro: Tesouro; rankings: Rankings }) {
  return (
    <div className="quadro">
      <article className="card" id="cotacoes">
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
      <CartaoTesouro dados={tesouro} comVencimento id="tesouro" />
      <CartaoRanking dados={rankings} lado="altas" titulo="Maiores altas" id="altas-e-baixas" />
      <CartaoRanking dados={rankings} lado="baixas" titulo="Maiores baixas" />
    </div>
  );
}
