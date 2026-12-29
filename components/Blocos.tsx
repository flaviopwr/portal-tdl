import { dataBR, dataHoraBR, pct, sentido, seta } from "@/lib/formatos";
import type { CriptoTop } from "@/lib/fontes/leitores";
import type { AcaoRanking, Origem, Rankings, Tesouro, Ticker as TickerT } from "@/lib/tipos";

export function LinhaOrigem({ origem, extra, className = "" }: { origem: Origem; extra?: string; className?: string }) {
  if (origem.exemplo) {
    return <p className={`origem ex ${className}`}>{origem.aviso ?? "Dados de exemplo."} {extra}</p>;
  }
  return (
    <p className={`origem ${className}`}>
      Fonte: {origem.fonte}
      {origem.atualizadoEm ? ` · consultado em ${dataHoraBR(origem.atualizadoEm)}` : ""}
      {extra ? ` · ${extra}` : ""}
    </p>
  );
}

export function Ticker({ dados }: { dados: TickerT }) {
  const itens = [...dados.itens, ...dados.itens];
  return (
    <section className="ticker" aria-label="Cotações">
      <div className="tick-view" tabIndex={0} aria-label="Cotações em rolagem; passe o mouse para pausar">
        <div className="tick-track">
          {itens.map((t, i) => (
            <div className="tick" key={i} aria-hidden={i >= dados.itens.length ? true : undefined}>
              <span className="n">{t.nome}</span>
              {t.valor && <span className="v">{t.valor}</span>}
              {t.variacao !== null && (
                <span className="c" style={{ color: t.variacao >= 0 ? "#6FDDAE" : "#FF9A92" }}>
                  {seta(t.variacao)} {pct(t.variacao)}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="wrap">
        <LinhaOrigem origem={dados.origem} extra="variação no dia" className="tick-origem" />
      </div>
    </section>
  );
}

function Cabeca({ olho, titulo }: { olho: string; titulo: string }) {
  return (
    <div>
      <div className="eyebrow">{olho}</div>
      <h2 className="display" style={{ marginTop: 4 }}>{titulo}</h2>
      <div className="rule" />
    </div>
  );
}

export function CartaoTesouro({ dados, comVencimento = false, id }: { dados: Tesouro; comVencimento?: boolean; id?: string }) {
  const semTaxa = dados.titulos.some((t) => !t.taxa);
  return (
    <article id={id} className="card" style={comVencimento ? { flexBasis: 520 } : undefined}>
      <Cabeca olho="Renda fixa" titulo="Tesouro Direto" />
      <table>
        <thead>
          <tr>
            <th scope="col">Título</th>
            {comVencimento && <th scope="col">Vencimento</th>}
            <th scope="col" className="num">Taxa</th>
          </tr>
        </thead>
        <tbody>
          {dados.titulos.map((t) => (
            <tr key={t.nome}>
              {comVencimento ? (
                <>
                  <td style={{ fontWeight: 600 }}>{t.nome}</td>
                  <td>{dataBR(t.vencimento)}</td>
                </>
              ) : (
                <td>
                  <div style={{ fontWeight: 600 }}>{t.nome}</div>
                  <div className="sub">Vence em {dataBR(t.vencimento)}</div>
                </td>
              )}
              <td className="num" style={{ fontWeight: 600 }}>{t.taxa ?? <span className="dash" title="Sem taxa de compra nesta data">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <LinhaOrigem
        origem={dados.origem}
        extra={[dados.dataBase && !dados.origem.exemplo ? `taxas de compra de ${dataBR(dados.dataBase)}` : "", semTaxa ? "— = sem taxa de compra nesta data" : ""].filter(Boolean).join(" · ")}
        className="note"
      />
    </article>
  );
}

function Linhas({ acoes, completar }: { acoes: AcaoRanking[]; completar: boolean }) {
  const faltam = completar ? Math.max(0, 10 - acoes.length) : 0;
  return (
    <tbody>
      {acoes.map((a, i) => (
        <tr key={a.ticker}>
          <td>
            <span className="pos">{i + 1}</span>
            <span className="tk">{a.ticker}</span>
            <span className="co">{a.nome}</span>
          </td>
          <td className="num"><span className={`chg ${sentido(a.variacao)}`}>{seta(a.variacao)} {pct(a.variacao)}</span></td>
        </tr>
      ))}
      {Array.from({ length: faltam }, (_, k) => (
        <tr key={`v${k}`} aria-hidden="true">
          <td style={{ padding: "14px 0" }}><span className="pos">{acoes.length + k + 1}</span><span className="bar" style={{ width: `${[62, 54, 68, 48, 58][k % 5]}%` }} /></td>
          <td className="num" style={{ padding: "14px 0" }}><span className="bar" style={{ width: 64 }} /></td>
        </tr>
      ))}
    </tbody>
  );
}

export function CartaoRanking({ dados, lado, titulo, id }: { dados: Rankings; lado: "altas" | "baixas"; titulo?: string; id?: string }) {
  const acoes = dados[lado];
  return (
    <article className="card" id={id}>
      <Cabeca olho="Ibovespa no dia" titulo={titulo ?? (lado === "altas" ? "Top 10 maiores altas" : "Top 10 maiores baixas")} />
      <table>
        <thead>
          <tr>
            <th scope="col">Ação</th>
            <th scope="col" className="num">Variação</th>
          </tr>
        </thead>
        <Linhas acoes={acoes} completar />
      </table>
      <LinhaOrigem origem={dados.origem} extra={dados.origem.exemplo ? "" : "atraso de cerca de 30 min"} className="note" />
    </article>
  );
}

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 6 : 2 });

/** R$ 10,3 tri · R$ 845,2 bi · R$ 12,4 mi */
export function reaisGrande(v: number): string {
  const f = (x: number) => x.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (v >= 1e12) return `R$ ${f(v / 1e12)} tri`;
  if (v >= 1e9) return `R$ ${f(v / 1e9)} bi`;
  if (v >= 1e6) return `R$ ${f(v / 1e6)} mi`;
  return brl(v);
}

export function CartaoCriptoTop({ dados }: { dados: { itens: CriptoTop[]; atualizadoEm: string | null } }) {
  return (
    <article className="card card-cripto">
      <Cabeca olho="Cripto · valor de mercado" titulo="Top 10 criptomoedas" />
      {dados.itens.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col">Moeda</th>
              <th scope="col" className="num">Preço</th>
              <th scope="col" className="num">Variação 24h</th>
              <th scope="col" className="num cr-mc">Valor de mercado</th>
            </tr>
          </thead>
          <tbody>
            {dados.itens.map((c, i) => (
              <tr key={c.id}>
                <td>
                  <span className="pos">{c.rank || i + 1}</span>
                  <span className="tk">{c.simbolo}</span>
                  <span className="co">{c.nome}</span>
                </td>
                <td className="num">{brl(c.preco)}</td>
                <td className="num">
                  {c.variacaoDia === null ? <span className="dash">—</span> : <span className={`chg ${sentido(c.variacaoDia)}`}>{seta(c.variacaoDia)} {pct(c.variacaoDia)}</span>}
                </td>
                <td className="num cr-mc">{reaisGrande(c.marketCap)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="note" style={{ margin: 0 }}>Lista de criptomoedas indisponível no momento. Tente de novo em alguns minutos.</p>
      )}
      <p className="origem note">
        Dados de <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">CoinGecko</a>, em reais
        {dados.atualizadoEm ? ` · consultado em ${dataHoraBR(dados.atualizadoEm)}` : ""} · variação das últimas 24 horas
      </p>
    </article>
  );
}
