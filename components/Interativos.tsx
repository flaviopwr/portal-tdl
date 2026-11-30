"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { dataBR, normalizar } from "@/lib/formatos";
import type { Documento, Noticia } from "@/lib/tipos";
import { Bloqueio, useSessao } from "./Sessao";

/* ---------- Busca ---------- */

export function FormBusca({ id, inicial = "", sugestoes = true, placeholder }: { id: string; inicial?: string; sugestoes?: boolean; placeholder?: string }) {
  const router = useRouter();
  const ir = (q: string) => router.push(`/busca?q=${encodeURIComponent(q.trim())}`);
  return (
    <>
      <form
        className="search"
        role="search"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          ir(String(new FormData(e.currentTarget).get("q") ?? ""));
        }}
      >
        <label className="sr" htmlFor={id}>Buscar relatórios e análises</label>
        <input id={id} type="search" name="q" defaultValue={inicial} autoComplete="off" placeholder={placeholder ?? "Busque por ativo, tema ou data. Ex.: ITUB4, Renda+, Copom"} />
        <button className="btn" type="submit">Buscar</button>
      </form>
      {sugestoes && (
        <div className="chips">
          <span>Mais buscados:</span>
          {["Relatório semanal", "Tesouro", "Copom", "Dólar", "Bitcoin"].map((q) => (
            <button key={q} type="button" className="chip" onClick={() => ir(q)}>{q}</button>
          ))}
        </div>
      )}
    </>
  );
}

function Marcado({ texto, termo }: { texto: string; termo: string }) {
  if (!termo) return <>{texto}</>;
  const i = normalizar(texto).indexOf(normalizar(termo));
  if (i < 0) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, i)}
      <mark>{texto.slice(i, i + termo.length)}</mark>
      {texto.slice(i + termo.length)}
    </>
  );
}

export function ItemNoticia({ n, termo = "", bloqueado = false }: { n: Noticia; termo?: string; bloqueado?: boolean }) {
  return (
    <article className="item">
      <div className="meta">
        <span className="tag">{n.tema}</span>
        <span>{n.fonte}</span>
        {n.data && <span>{dataBR(n.data)}</span>}
      </div>
      <h3>
        {bloqueado || !n.link ? <Marcado texto={n.titulo} termo={termo} /> : <a href={n.link} target="_blank" rel="noopener noreferrer"><Marcado texto={n.titulo} termo={termo} /></a>}
      </h3>
      {!bloqueado && n.resumo && <p><Marcado texto={n.resumo} termo={termo} /></p>}
    </article>
  );
}

export function ItemDocumento({ d, termo = "", bloqueado = false }: { d: Documento; termo?: string; bloqueado?: boolean }) {
  return (
    <article className="item">
      <div className="meta">
        <span className="tag">{d.tipo}</span>
        <span>{dataBR(d.data)}</span>
      </div>
      <h3><Link href="/estrategia"><Marcado texto={d.titulo} termo={termo} /></Link></h3>
      {!bloqueado && d.resumo && <p><Marcado texto={d.resumo} termo={termo} /></p>}
    </article>
  );
}

export function ResultadosBusca({ documentos, noticias, bloqueadoServidor }: { documentos: Documento[]; noticias: Noticia[]; bloqueadoServidor: boolean | null }) {
  const termo = (useSearchParams().get("q") ?? "").trim();
  const { membro } = useSessao();
  // null = sem Supabase: decide pelo login simulado no navegador.
  const bloqueado = bloqueadoServidor ?? !membro;
  const nq = normalizar(termo);
  const docs = documentos.filter((d) => !nq || normalizar(`${d.tipo} ${d.titulo} ${d.resumo}`).includes(nq));
  const nots = noticias.filter((n) => !nq || normalizar(`${n.tema} ${n.fonte} ${n.titulo} ${n.resumo}`).includes(nq));
  const total = docs.length + nots.length;
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Busca</div>
        <h1 className="display">Relatórios, análises e notícias</h1>
        <FormBusca id="q-busca" inicial={termo} sugestoes={false} placeholder="Ativo, tema ou data" />
        <p style={{ marginTop: 16 }} aria-live="polite">
          {termo ? `${total} resultado${total === 1 ? "" : "s"} para “${termo}”` : "Todo o acervo"}
        </p>
      </div></section>
      <section className="band" style={{ paddingTop: 20 }}><div className="wrap list">
        {bloqueado && total > 0 && <Bloqueio />}
        {docs.map((d) => <ItemDocumento key={d.id} d={d} termo={termo} bloqueado={bloqueado} />)}
        {nots.map((n, i) => <ItemNoticia key={n.link || `n${i}`} n={n} termo={termo} bloqueado={bloqueado} />)}
        {total === 0 && <div className="empty">Nada encontrado para “{termo}”. Tente um ativo (ITUB4), um título do Tesouro ou um tema como Copom.</div>}
      </div></section>
    </>
  );
}

/* ---------- Notícias com filtro de tema ---------- */

export function ListaNoticias({ itens }: { itens: Noticia[] }) {
  const temas = useMemo(() => ["Todas", ...Array.from(new Set(itens.map((n) => n.tema)))], [itens]);
  const [tema, setTema] = useState("Todas");
  const vis = itens.filter((n) => tema === "Todas" || n.tema === tema);
  return (
    <>
      <div className="chips" role="group" aria-label="Filtrar por tema" style={{ marginBottom: 20 }}>
        {temas.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={t === tema} onClick={() => setTema(t)}>{t}</button>
        ))}
      </div>
      <div className="list">{vis.map((n) => <ItemNoticia key={n.link} n={n} />)}</div>
    </>
  );
}
