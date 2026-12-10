import Link from "next/link";

/** Página de uma ferramenta que ainda está sendo construída: título, o que ela vai fazer e o caminho para as calculadoras. */
export function EmConstrucao({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Ferramentas</div>
        <h1 className="display">{titulo}</h1>
        <p>{texto}</p>
      </div></section>
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">
        <div className="obra">
          <svg className="obra-icone" width="44" height="44" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
            <path d="M24 9v6M24 33v6M9 24h6M33 24h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M24 17l3 7-3 7-3-7z" fill="currentColor" />
          </svg>
          <div>
            <span className="obra-selo">Em construção</span>
            <strong>Esta ferramenta ainda está no estaleiro</strong>
            <p>Avisamos por aqui quando ela estiver pronta. Enquanto isso, as calculadoras já estão abertas para você simular com os seus números.</p>
          </div>
          <Link className="pill" href="/calculadoras">Abrir as calculadoras</Link>
        </div>
      </div></section>
    </>
  );
}
