import type { Metadata } from "next";

export const metadata: Metadata = { title: "Termos de uso" };

export default function Pagina() {
  return (
    <section className="page-head band"><div className="wrap">
      <div className="eyebrow">Institucional</div>
      <h1 className="display">Termos de uso</h1>
      <p>Este texto será publicado antes da abertura do portal (fase 6), junto com o aviso de cookies exigido pela LGPD.</p>
    </div></section>
  );
}
