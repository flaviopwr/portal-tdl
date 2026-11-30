import type { Metadata } from "next";
import { ItemDocumento } from "@/components/Interativos";
import { ConteudoMembros } from "@/components/Membros";
import { analises, destaquesSemana, proximaEdicao, relatorios } from "@/lib/conteudo";
import { dataBR, pct, seta } from "@/lib/formatos";

export const metadata: Metadata = { title: "Estratégia" };

export default async function Estrategia() {
  const r = relatorios[0];
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Estratégia</div>
        <h1 className="display">Relatórios e análises do grupo</h1>
        <p>O relatório semanal sai toda sexta. As análises aprofundam os temas que mexem com a carteira.</p>
      </div></section>
      <section className="band" style={{ paddingTop: 28 }}><div className="wrap">
        <ConteudoMembros
          previa={
            <div className="list" style={{ marginTop: 18 }}>
              {[r, ...analises].map((d) => (
                <article className="item" key={d.id}>
                  <div className="meta"><span className="tag">{d.tipo}</span><span>{dataBR(d.data)}</span></div>
                  <h3>{d.titulo}</h3>
                </article>
              ))}
            </div>
          }
        >
          <article className="card" style={{ marginBottom: 24 }}>
            <div><div className="eyebrow">{r.tipo} · Edição de {dataBR(r.data)}</div><h2 className="display" style={{ marginTop: 4 }}>Semana de 23 a 27 de novembro</h2><div className="rule" /></div>
            <div className="report">
              <p style={{ margin: 0, flex: "1 1 320px", color: "var(--muted)" }}>{r.resumo}</p>
              <div className="facts">
                {destaquesSemana.map((d) => (
                  <div key={d.nome}><span>{d.nome}</span><strong style={{ color: d.variacao >= 0 ? "var(--up)" : "var(--down)" }}>{seta(d.variacao)} {pct(d.variacao)}</strong></div>
                ))}
              </div>
            </div>
            <p className="note">O PDF de cada edição entra no portal na fase 5. Próxima edição: sexta, {dataBR(proximaEdicao)}.</p>
          </article>
          <div className="eyebrow" style={{ margin: "8px 0 14px" }}>Análises</div>
          <div className="list">{analises.map((d) => <ItemDocumento key={d.id} d={d} />)}</div>
        </ConteudoMembros>
      </div></section>
    </>
  );
}
