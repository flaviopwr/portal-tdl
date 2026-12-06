"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/** Abas da página Portfolio. A carteira fica montada mesmo escondida (não perde o estado ao trocar de aba). */
const ABAS = [
  { id: "portfolio", rotulo: "Portfolio" },
  { id: "calculadoras", rotulo: "Calculadoras" },
  { id: "cenarios", rotulo: "Gerador de cenários" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const CALCULADORAS = [
  { href: "/calculadoras#juros", titulo: "Juros compostos", texto: "Quanto o dinheiro vira com aportes e tempo" },
  { href: "/calculadoras#reserva", titulo: "Reserva de emergência", texto: "Quanto guardar para os imprevistos" },
  { href: "/calculadoras#aporte", titulo: "Aporte para uma meta", texto: "Quanto investir por mês para chegar lá" },
  { href: "/calculadoras#tempo", titulo: "Tempo até a meta", texto: "Em quanto tempo o barco chega ao porto" },
];

export function AbasPortfolio({ children }: { children: ReactNode }) {
  const [aba, setAba] = useState<Aba>("portfolio");
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  // Endereço com #calculadoras ou #cenarios abre direto na aba
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (ABAS.some((a) => a.id === h)) setAba(h as Aba);
  }, []);

  function escolher(id: Aba, foco = false) {
    setAba(id);
    history.replaceState(null, "", id === "portfolio" ? window.location.pathname + window.location.search : `#${id}`);
    if (foco) botoes.current[ABAS.findIndex((a) => a.id === id)]?.focus();
  }

  function teclado(e: KeyboardEvent) {
    const i = ABAS.findIndex((a) => a.id === aba);
    const proxima = e.key === "ArrowRight" ? (i + 1) % ABAS.length : e.key === "ArrowLeft" ? (i - 1 + ABAS.length) % ABAS.length : e.key === "Home" ? 0 : e.key === "End" ? ABAS.length - 1 : -1;
    if (proxima < 0) return;
    e.preventDefault();
    escolher(ABAS[proxima].id, true);
  }

  return (
    <>
      <div className="abas" role="tablist" aria-label="Seções do Portfolio" onKeyDown={teclado}>
        {ABAS.map((a, i) => (
          <button
            key={a.id}
            ref={(el) => { botoes.current[i] = el; }}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            tabIndex={aba === a.id ? 0 : -1}
            className={aba === a.id ? "ativa" : undefined}
            onClick={() => escolher(a.id)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="painel-portfolio" aria-labelledby="aba-portfolio" hidden={aba !== "portfolio"}>
        {children}
      </div>
      {ABAS.slice(1).map((a) => (
        <div key={a.id} role="tabpanel" id={`painel-${a.id}`} aria-labelledby={`aba-${a.id}`} hidden={aba !== a.id} tabIndex={0}>
          {a.id === "calculadoras" ? (
            // As calculadoras ficam numa página aberta (aparece no Google); aqui, atalhos para elas.
            <div className="calc-links">
              {CALCULADORAS.map((c) => (
                <a key={c.href} href={c.href} className="calc-link">
                  <strong>{c.titulo}</strong>
                  <span>{c.texto}</span>
                </a>
              ))}
            </div>
          ) : (
            <div className="em-breve">
              <span className="display">Em breve</span>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
