import type { Metadata } from "next";
import { textoLegal } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de privacidade" };
export const dynamic = "force-static";

export default function Pagina() {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Institucional</div>
        <h1 className="display">Política de privacidade</h1>
      </div></section>
      <section className="band" style={{ paddingTop: 20 }}><div className="wrap">
        {/* Texto próprio do portal (content/legal/privacidade.md), sem conteúdo de terceiros */}
        <article className="juridico" dangerouslySetInnerHTML={{ __html: textoLegal("privacidade") }} />
      </div></section>
    </>
  );
}
