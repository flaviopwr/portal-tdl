import type { Metadata } from "next";
import { textoLegal } from "@/lib/legal";

export const metadata: Metadata = { title: "Termos de uso" };
export const dynamic = "force-static";

export default function Pagina() {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Institucional</div>
        <h1 className="display">Termos de uso</h1>
      </div></section>
      <section className="band" style={{ paddingTop: 20 }}><div className="wrap">
        {/* Texto próprio do portal (content/legal/termos.md), sem conteúdo de terceiros */}
        <article className="juridico" dangerouslySetInnerHTML={{ __html: textoLegal("termos") }} />
      </div></section>
    </>
  );
}
