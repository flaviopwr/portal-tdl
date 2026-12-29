"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { edicaoRecente, type Edicao } from "@/lib/aviso";
import { hojeSP } from "@/lib/patrimonio";
import { useSessao } from "./Sessao";

const CHAVE = "tdl-edicao-vista";
const vista = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };

/** Faixa "Saiu a Edição #N" para quem está logado. Some ao fechar ou ao abrir a Estratégia, e volta na edição seguinte. */
export function FaixaEdicao() {
  const { membro } = useSessao();
  const caminho = usePathname();
  const [ed, setEd] = useState<Edicao | null>(null);

  useEffect(() => {
    if (!membro) return setEd(null);
    let vivo = true;
    fetch("/api/edicao").then((r) => (r.ok ? r.json() : null)).then((e: Edicao | null) => {
      if (vivo && e?.data && edicaoRecente(e.data, hojeSP()) && vista() !== e.data) setEd(e);
    }).catch(() => {});
    return () => { vivo = false; };
  }, [membro]);

  const naEstrategia = caminho.startsWith("/estrategia");
  const fechar = () => { if (ed) try { localStorage.setItem(CHAVE, ed.data); } catch { /* sem armazenamento: some só nesta visita */ } setEd(null); };
  useEffect(() => { if (ed && naEstrategia) fechar(); });

  if (!ed || naEstrategia || caminho.startsWith("/conta/capitao")) return null;
  return (
    <div className="faixa-ed" role="status">
      <p><strong>Saiu {ed.edicao ? `a Edição #${ed.edicao}` : "a edição nova"} do relatório semanal.</strong> <Link href="/estrategia">Ler agora</Link></p>
      <button type="button" aria-label="Fechar aviso" onClick={fechar}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></button>
    </div>
  );
}
