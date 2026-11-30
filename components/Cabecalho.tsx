"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSessao } from "./Sessao";

const MENU = [
  { href: "/noticias", rotulo: "Notícias" },
  { href: "/mercado", rotulo: "Mercado" },
  { href: "/estrategia", rotulo: "Estratégia" },
];

export function Cabecalho() {
  const caminho = usePathname();
  const { membro, usuario, abrirLogin, sair } = useSessao();
  const [aberto, setAberto] = useState(false);
  useEffect(() => setAberto(false), [caminho]);

  return (
    <header className={`top${aberto ? " menu-open" : ""}`} id="top">
      <div className="wrap">
        <Link className="brand" href="/" aria-label="Tio da Lancha, página inicial">
          <svg className="crest" width="56" height="56" aria-hidden="true"><use href="#crest-sm" /></svg>
          <svg className="flag" width="84" height="54" aria-hidden="true"><use href="#flag" /></svg>
          <span className="word">Tio da Lancha</span>
        </Link>
        <nav className="nav" aria-label="Menu principal">
          {MENU.map((m) => (
            <Link key={m.href} className="link" href={m.href} aria-current={caminho.startsWith(m.href) ? "page" : undefined}>
              {m.rotulo}
            </Link>
          ))}
          {membro ? (
            <>
              <span className="who">Olá, {usuario?.nome ?? "membro"}</span>
              <button type="button" className="pill ghost" onClick={sair}>Sair</button>
            </>
          ) : (
            <button type="button" className="pill" onClick={() => abrirLogin("entrar")}>Entrar</button>
          )}
        </nav>
        <button
          type="button"
          className="burger"
          aria-expanded={aberto}
          aria-controls="top"
          aria-label={aberto ? "Fechar menu" : "Abrir menu"}
          onClick={() => setAberto((a) => !a)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" stroke="#F4F1E8" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}
