import Link from "next/link";

/** Aba de uma ferramenta que ainda está sendo construída: o que ela vai fazer e o caminho para as calculadoras. */
export function EmConstrucao({ texto }: { texto: string }) {
  return (
    <>
      <p className="aba-frase">{texto}</p>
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
        <Link className="pill" href="/ferramentas/calculadoras">Abrir as calculadoras</Link>
      </div>
    </>
  );
}
