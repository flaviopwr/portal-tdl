"use client";

import { useEffect, useRef } from "react";

/** Janela de aviso (confirmação e sucesso), com foco preso dentro e Esc para fechar. */
export function Aviso({ titulo, perigoso, largo, aoFechar, children }: { titulo: string; perigoso?: boolean; largo?: boolean; aoFechar: () => void; children: React.ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    (caixa.current?.querySelector<HTMLElement>("[data-foco]") ?? caixa.current)?.focus();
    return () => {
      document.body.style.overflow = "";
      antes?.focus?.();
    };
  }, []);
  function teclado(e: React.KeyboardEvent) {
    if (e.key === "Escape") aoFechar();
    if (e.key !== "Tab" || !caixa.current) return;
    const f = [...caixa.current.querySelectorAll<HTMLElement>("button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])")];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
      e.preventDefault();
      f[0].focus();
    }
  }
  return (
    <div className="scrim" onKeyDown={teclado}>
      <div className={`aviso-caixa${perigoso ? " perigoso" : ""}${largo ? " largo" : ""}`} role="dialog" aria-modal="true" aria-labelledby="aviso-titulo" ref={caixa} tabIndex={-1}>
        <h2 id="aviso-titulo">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
