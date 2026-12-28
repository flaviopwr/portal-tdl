"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ResumoAtivos } from "@/lib/wealth";
import { CtxAtivos } from "./ResumoAtivos";

/** Abas da página Portfolio. A carteira fica montada mesmo escondida (não perde o estado ao trocar de aba). */
const ABAS = [
  { id: "portfolio", rotulo: "Ativos" },
  { id: "wealth", rotulo: "Wealth" },
  { id: "cenarios", rotulo: "Gerador de cenários" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

export function AbasPortfolio({ children, wealth }: { children: ReactNode; wealth: ReactNode }) {
  const [resumo, setResumo] = useState<ResumoAtivos | null>(null);
  const ctx = useMemo(() => ({ resumo, informar: setResumo }), [resumo]);
  const [aba, setAba] = useState<Aba>("portfolio");
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  // Endereço com #wealth ou #cenarios abre direto na aba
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
    <CtxAtivos.Provider value={ctx}>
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
      {/* A Wealth também fica montada: guarda o mês quando a pessoa abre o Portfolio em qualquer aba */}
      <div role="tabpanel" id="painel-wealth" aria-labelledby="aba-wealth" hidden={aba !== "wealth"} tabIndex={0}>{wealth}</div>
      <div role="tabpanel" id="painel-cenarios" aria-labelledby="aba-cenarios" hidden={aba !== "cenarios"} tabIndex={0}>
        <div className="em-breve"><span className="display">Em breve</span></div>
      </div>
    </CtxAtivos.Provider>
  );
}
