import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConteudoMembros } from "@/components/Membros";
import { AbrirLoginAuto } from "@/components/Sessao";
import { obterMembro } from "@/lib/auth";
import { destaquesSemana, relatorios } from "@/lib/conteudo";
import { dataBR, pct, seta } from "@/lib/formatos";
import { ID_RELATORIO, listarRelatorios, resumoSemanal, type Relatorio, type ResumoSemanal } from "@/lib/relatorios";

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

function CartaoRelatorio({ lista, configurado, erro, resumo }: { lista: Relatorio[]; configurado: boolean; erro: boolean; resumo: ResumoSemanal | null }) {
  const r = relatorios[0];
  const ultimo = lista[0];
  const data = ultimo?.data ?? resumo?.data ?? r.data;
  // Resumo e variações só aparecem se forem da mesma edição do PDF: primeiro o arquivo que a rotina salva
  // toda sexta ao lado do PDF (Resumo_Semanal_<data>.json); sem ele, o texto em lib/conteudo.ts.
  const texto =
    resumo && resumo.data === data
      ? { resumo: resumo.resumo, destaques: resumo.destaques }
      : r.data === data
        ? { resumo: r.resumo, destaques: destaquesSemana }
        : null;
  return (
    <article className="card" style={{ marginBottom: 24 }}>
      <div><div className="eyebrow">Relatório semanal · Edição de {dataBR(data)}</div><h2 className="display" style={{ marginTop: 4 }}>{semanaDe(data)}</h2><div className="rule" /></div>
      {texto && (
        <div className="report">
          <p style={{ margin: 0, flex: "1 1 320px", color: "var(--muted)" }}>{texto.resumo}</p>
          <div className="facts">
            {texto.destaques.map((d) => (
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
    </article>
  );
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Estrategia({ searchParams }: Props) {
  // Link do relatório aberto sem login (ex.: mensagem do WhatsApp): depois de entrar, segue direto para o PDF.
  const abrir = (await searchParams).abrir;
  const alvo = typeof abrir === "string" && ID_RELATORIO.test(abrir) ? abrir : null;
  if (alvo && (await obterMembro())) redirect(`/relatorios/${alvo}`);

  const r = relatorios[0];
  const [rel, resumo] = await Promise.all([listarRelatorios(), resumoSemanal()]);
  // Prévia para quem não entrou: data e semana do PDF mais recente da pasta (atualiza sozinha toda sexta)
  const ultimo = rel.itens[0];
  const previa = ultimo
    ? { id: ultimo.id, tipo: r.tipo, data: ultimo.data, titulo: `Relatório Semanal de Mercados · ${semanaDe(ultimo.data).replace(/^Semana/, "semana")} de ${ultimo.data.slice(0, 4)}` }
    : r;
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Estratégia</div>
        <h1 className="display">Relatórios e análises do grupo</h1>
      </div></section>
      <section className="band" style={{ paddingTop: 28 }}><div className="wrap">
        {alvo && <AbrirLoginAuto />}
        <ConteudoMembros
          previa={
            <div className="list" style={{ marginTop: 18 }}>
              {[previa].map((d) => (
                <article className="item" key={d.id}>
                  <div className="meta"><span className="tag">{d.tipo}</span><span>{dataBR(d.data)}</span></div>
                  <h3>{d.titulo}</h3>
                </article>
              ))}
            </div>
          }
        >
          <CartaoRelatorio lista={rel.itens} configurado={rel.configurado} erro={rel.erro} resumo={resumo} />
        </ConteudoMembros>
      </div></section>
    </>
  );
}
