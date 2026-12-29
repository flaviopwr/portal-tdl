"use client";

import { useEffect, useState } from "react";
import { LIMITE_X, tamanhoNoX, type Textos } from "@/lib/aviso";
import { REDES } from "@/lib/redes";
import { IconeRede } from "./IconeRede";

const IMAGEM = "/conta/capitao/avisar/imagem";
type Canal = keyof Textos;

/** Conferir e enviar o aviso da semana. Nada sai sozinho: cada botão abre o canal com o conteúdo pronto. */
export function AvisarMembros({ textos, pdf, arquivo }: { textos: Textos; pdf: string | null; arquivo: string }) {
  const [t, setT] = useState(textos);
  const [foto, setFoto] = useState<File | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [podeEnviar, setPodeEnviar] = useState(false);
  const [msg, setMsg] = useState<{ canal: Canal; texto: string } | null>(null);

  // A imagem já fica carregada: o celular só deixa compartilhar no instante do toque
  useEffect(() => {
    fetch(IMAGEM).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => {
      const f = new File([b], arquivo, { type: "image/png" });
      setFoto(f);
      setPodeEnviar(typeof navigator.canShare === "function" && navigator.canShare({ files: [f] }));
    }).catch(() => setFalhou(true));
  }, [arquivo]);

  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (!foto) return; const u = URL.createObjectURL(foto); setUrl(u); return () => URL.revokeObjectURL(u); }, [foto]);

  async function copiar(c: Canal) {
    try { await navigator.clipboard.writeText(t[c]); setMsg({ canal: c, texto: "Texto copiado." }); }
    catch { setMsg({ canal: c, texto: "Não consegui copiar. Selecione o texto e copie à mão." }); }
  }
  function compartilhar(c: Canal) {
    if (!foto) return;
    // O texto também vai para a área de transferência: em alguns celulares o app recebe só a imagem
    navigator.clipboard?.writeText(t[c]).then(() => setMsg({ canal: c, texto: "Se o texto não aparecer junto com a imagem, é só colar: ele já está copiado." }), () => {});
    navigator.share({ files: [foto], text: t[c] }).catch((e: Error) => { if (e.name !== "AbortError") setMsg({ canal: c, texto: "O celular não abriu o compartilhamento. Baixe a imagem e copie o texto." }); });
  }

  const cartao = (c: Canal, titulo: string, dica: string, botoes: React.ReactNode, contador?: React.ReactNode) => (
    <article className="card av-canal">
      <h2><IconeRede id={c} /> {titulo}</h2>
      <p className="note">{dica}</p>
      <label className="sr-only" htmlFor={`av-${c}`}>Texto para {titulo}</label>
      <textarea id={`av-${c}`} value={t[c]} rows={c === "x" ? 9 : 13} onChange={(e) => setT((x) => ({ ...x, [c]: e.target.value }))} />
      {contador}
      <div className="av-botoes">{botoes}</div>
      <p className="note av-msg" role="status">{msg?.canal === c ? msg.texto : ""}</p>
    </article>
  );
  const Copiar = ({ c }: { c: Canal }) => <button type="button" className="ghostbtn-claro" onClick={() => copiar(c)}>Copiar texto</button>;
  const Enviar = ({ c, nome }: { c: Canal; nome: string }) => (podeEnviar ? <button type="button" className="pill" onClick={() => compartilhar(c)}>{nome}</button> : null);
  const insta = REDES.find((r) => r.id === "instagram")!.href;
  const nx = tamanhoNoX(t.x);

  return (
    <div className="av">
      <div className="av-lado">
        <div className="card av-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} width={1080} height={1350} alt="Imagem do aviso: variações e frase da semana" /> : <p className="note">{falhou ? "Não consegui montar a imagem. Atualize a página." : "Montando a imagem…"}</p>}
        </div>
        <div className="av-botoes">
          {url && <a className="ghostbtn-claro av-link" href={url} download={arquivo}>Baixar imagem</a>}
          {pdf && <a className="ghostbtn-claro av-link" href={`/relatorios/${pdf}`} target="_blank" rel="noopener">Conferir no PDF</a>}
        </div>
        <p className="note">Confira os números antes de enviar. Se algo estiver errado, não envie: a imagem sai do resumo salvo pela rotina e precisa ser corrigida lá.</p>
      </div>
      <div className="av-canais">
        {cartao("whatsapp", "WhatsApp", podeEnviar ? "Toque em Enviar, escolha o WhatsApp e depois o grupo." : "No celular, um botão envia a imagem e o texto juntos. Aqui, envie o texto e anexe a imagem baixada.", <>
          <Enviar c="whatsapp" nome="Enviar no WhatsApp" />
          <a className={podeEnviar ? "ghostbtn-claro av-link" : "pill av-link"} href={`https://wa.me/?text=${encodeURIComponent(t.whatsapp)}`} target="_blank" rel="noopener noreferrer">{podeEnviar ? "Só o texto" : "Abrir com o texto"}</a>
          <Copiar c="whatsapp" /></>)}
        {cartao("instagram", "Instagram", "Publique a imagem no feed e cole o texto na legenda.", <><Enviar c="instagram" nome="Enviar ao Instagram" /><Copiar c="instagram" /><a className="ghostbtn-claro av-link" href={insta} target="_blank" rel="noopener noreferrer">Abrir o Instagram</a></>)}
        {cartao("x", "X", "O botão abre o post com o texto pronto; anexe a imagem baixada.", <>
          <a className="pill av-link" href={`https://x.com/intent/post?text=${encodeURIComponent(t.x)}`} target="_blank" rel="noopener noreferrer">Abrir o post</a><Copiar c="x" /></>,
          <p className={`note${nx > LIMITE_X ? " down" : ""}`}>{nx} de {LIMITE_X} caracteres{nx > LIMITE_X ? ": encurte o texto" : ""}</p>)}
        <p className="note">No portal, a faixa &quot;Saiu a edição&quot; aparece sozinha para quem está logado, até a quinta-feira seguinte.</p>
      </div>
    </div>
  );
}
