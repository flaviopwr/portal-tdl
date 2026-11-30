import type { Metadata } from "next";
import { LinhaOrigem } from "@/components/Blocos";
import { ListaNoticias } from "@/components/Interativos";
import { ConteudoMembros } from "@/components/Membros";
import { obterNoticias } from "@/lib/dados";

export const metadata: Metadata = { title: "Notícias" };

export default async function Noticias() {
  const noticias = await obterNoticias();
  const previa = (
    <div className="list" style={{ marginTop: 18 }}>
      {noticias.itens.slice(0, 4).map((n) => (
        <article className="item" key={n.link}>
          <div className="meta"><span className="tag">{n.tema}</span><span>{n.fonte}</span></div>
          <h3>{n.titulo}</h3>
        </article>
      ))}
    </div>
  );
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Notícias</div>
        <h1 className="display">O que movimentou o mercado</h1>
        <p>Manchetes dos principais portais, atualizadas automaticamente. Cada uma leva para a matéria completa no site de origem.</p>
      </div></section>
      <section className="band" style={{ paddingTop: 28 }}><div className="wrap">
        <ConteudoMembros previa={previa}>
          <ListaNoticias itens={noticias.itens} />
        </ConteudoMembros>
        <div style={{ marginTop: 16 }}><LinhaOrigem origem={noticias.origem} extra="título e resumo publicados por cada portal" /></div>
      </div></section>
    </>
  );
}
