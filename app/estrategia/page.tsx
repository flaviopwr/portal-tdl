import type { Metadata } from "next";
import { ItemDocumento } from "@/components/Interativos";
import { ConteudoMembros } from "@/components/Membros";
import { analises, destaquesSemana, proximaEdicao, relatorios } from "@/lib/conteudo";
import { dataBR, pct, seta } from "@/lib/formatos";
import { hojeSP } from "@/lib/patrimonio";
import { listarRelatorios, type Relatorio } from "@/lib/relatorios";

export const metadata: Metadata = { title: "Estratégia" };

const mb = (b: number | null) => (b ? `${(b / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : "");

function semanaDe(sexta: string): string {
  const fim = new Date(`${sexta}T12:00:00Z`);
  const ini = new Date(fim.getTime() - 4 * 864e5);
  const mes = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return mes(ini) === mes(fim)
    ? `Semana de ${ini.getUTCDate()} a ${fim.getUTCDate()} de ${mes(fim)}`
    : `Semana de ${ini.getUTCDate()} de ${mes(ini)} a ${fim.getUTCDate()} de ${mes(fim)}`;
}

/** Próxima sexta-feira (hoje, se for sexta e a edição de hoje ainda não saiu). */
function proximaSexta(hoje: string, ultima: string | undefined): string {
  let d = new Date(`${hoje}T12:00:00Z`);
  for (let i = 0; i < 14; i++) {
    const iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() === 5 && (!ultima || iso > ultima)) return iso;
    d = new Date(d.getTime() + 864e5);
  }
  return proximaEdicao;
}

function CartaoRelatorio({ lista, configurado, erro }: { lista: Relatorio[]; configurado: boolean; erro: boolean }) {
  const r = relatorios[0];
  const ultimo = lista[0];
  const data = ultimo?.data ?? r.data;
  // O resumo escrito e os destaques só aparecem se forem da mesma edição do PDF
  const temResumo = !ultimo || ultimo.data === r.data;
  return (
    <article className="card" style={{ marginBottom: 24 }}>
      <div><div className="eyebrow">Relatório semanal · Edição de {dataBR(data)}</div><h2 className="display" style={{ marginTop: 4 }}>{semanaDe(data)}</h2><div className="rule" /></div>
      {temResumo && (
        <div className="report">
          <p style={{ margin: 0, flex: "1 1 320px", color: "var(--muted)" }}>{r.resumo}</p>
          <div className="facts">
            {destaquesSemana.map((d) => (
              <div key={d.nome}><span>{d.nome}</span><strong style={{ color: d.variacao >= 0 ? "var(--up)" : "var(--down)" }}>{seta(d.variacao)} {pct(d.variacao)}</strong></div>
            ))}
          </div>
        </div>
      )}
      {ultimo ? (
        <div className="rel-acoes">
          <a className="btn rel-btn" href={`/relatorios/${ultimo.id}`} target="_blank" rel="noopener">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5zM14 3v5h5M9 13h6M9 17h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Abrir o relatório (PDF)
          </a>
          <span className="note">{[mb(ultimo.tamanho), "abre em uma nova aba"].filter(Boolean).join(" · ")}</span>
        </div>
      ) : (
        <p className="note">
          {!configurado
            ? "O link do PDF aparece aqui assim que o Google Drive estiver ligado ao portal."
            : erro
              ? "Não foi possível consultar o relatório agora. Tente de novo em alguns minutos."
              : "Nenhum relatório na pasta ainda."}
        </p>
      )}
      {lista.length > 1 && (
        <details className="rel-anteriores">
          <summary>Edições anteriores</summary>
          <ul>
            {lista.slice(1, 9).map((x) => (
              <li key={x.id}><a href={`/relatorios/${x.id}`} target="_blank" rel="noopener">Relatório de {dataBR(x.data)}</a>{x.tamanho ? <span> · {mb(x.tamanho)}</span> : null}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="note">Novo relatório toda sexta à noite: o link se atualiza sozinho. Próxima edição: sexta, {dataBR(proximaSexta(hojeSP(), ultimo?.data))}.</p>
    </article>
  );
}

export default async function Estrategia() {
  const r = relatorios[0];
  const rel = await listarRelatorios();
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
          <CartaoRelatorio lista={rel.itens} configurado={rel.configurado} erro={rel.erro} />
          <div className="eyebrow" style={{ margin: "8px 0 14px" }}>Análises</div>
          <div className="list">{analises.map((d) => <ItemDocumento key={d.id} d={d} />)}</div>
        </ConteudoMembros>
      </div></section>
    </>
  );
}
