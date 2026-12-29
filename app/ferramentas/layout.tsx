import type { ReactNode } from "react";
import { AbasFerramentas } from "@/components/AbasFerramentas";

/** Página Ferramentas: título e abas fixos; só o conteúdo da aba muda. */
export default function Ferramentas({ children }: { children: ReactNode }) {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Organize e simule</div>
        <h1 className="display">Ferramentas</h1>
      </div></section>
      <section className="band" style={{ paddingTop: 8 }}><div className="wrap">
        <AbasFerramentas />
        {children}
      </div></section>
    </>
  );
}
