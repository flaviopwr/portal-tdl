"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MenuPerfil } from "./MenuPerfil";
import { useSessao } from "./Sessao";

type Link_ = { href: string; rotulo: string };
type Grupo = { rotulo: string; id: string; filhos: Link_[] };
type Item = Link_ | Grupo;

const MENU: Item[] = [
  { href: "/noticias", rotulo: "Notícias" },
  { href: "/mercado", rotulo: "Mercado" },
  { href: "/estrategia", rotulo: "Estratégia" },
  {
    rotulo: "Ferramentas",
    id: "ferramentas",
    filhos: [
      { href: "/diario-de-bordo", rotulo: "Diário de bordo" },
      { href: "/gerador-de-cenarios", rotulo: "Gerador de cenários" },
      { href: "/calculadoras", rotulo: "Calculadoras" },
    ],
  },
  { href: "/portfolio", rotulo: "Portfolio" },
];

const ehGrupo = (i: Item): i is Grupo => "filhos" in i;

/** Abre no passar do mouse só no computador; no celular, abre e fecha com o toque. */
const comMouse = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (min-width: 941px)").matches;

function Submenu({ grupo, caminho }: { grupo: Grupo; caminho: string }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const ativo = grupo.filhos.some((f) => caminho.startsWith(f.href));
  const painel = `submenu-${grupo.id}`;

  useEffect(() => setAberto(false), [caminho]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberto(false);
        botao.current?.focus();
      }
    };
    const foco = (e: FocusEvent) => {
      if (e.target instanceof Node && !caixa.current?.contains(e.target)) setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    document.addEventListener("focusin", foco);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("focusin", foco);
    };
  }, [aberto]);

  return (
    <div
      ref={caixa}
      className={`drop${aberto ? " aberto" : ""}`}
      onMouseEnter={() => comMouse() && setAberto(true)}
      onMouseLeave={() => comMouse() && setAberto(false)}
    >
      <button
        ref={botao}
        type="button"
        className={`link drop-btn${ativo ? " ativo" : ""}`}
        aria-expanded={aberto}
        aria-controls={painel}
        onClick={() => setAberto((a) => !a)}
      >
        {grupo.rotulo}
        <svg className="drop-seta" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <ul className="drop-painel" id={painel}>
        {grupo.filhos.map((f) => (
          <li key={f.href}>
            <Link href={f.href} aria-current={caminho.startsWith(f.href) ? "page" : undefined} onClick={() => setAberto(false)}>
              {f.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Cabecalho() {
  const caminho = usePathname();
  const { membro, abrirLogin } = useSessao();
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
          {MENU.map((m) =>
            ehGrupo(m) ? (
              <Submenu key={m.id} grupo={m} caminho={caminho} />
            ) : (
              <Link key={m.href} className="link" href={m.href} aria-current={caminho.startsWith(m.href) ? "page" : undefined}>
                {m.rotulo}
              </Link>
            ),
          )}
        </nav>
        <div className="acoes">
          {membro ? <MenuPerfil /> : <button type="button" className="pill" onClick={() => abrirLogin("entrar")}>Entrar</button>}
        </div>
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
