"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { inicial } from "@/lib/perfil";
import { useSessao } from "./Sessao";

/** Botão redondo com a inicial do membro e o menu: nome completo, Painel do capitão (só para o admin), Configurações e Sair. */
export function MenuPerfil() {
  const { usuario, sair } = useSessao();
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const idMenu = useId();

  useEffect(() => setAberto(false), [caminho]);

  // O servidor responde se esta conta é a do capitão: a lista de administradores não vai para o navegador
  const [capitao, setCapitao] = useState(false);
  const conta = usuario ? usuario.email ?? usuario.nomeCompleto : null;
  useEffect(() => {
    setCapitao(false);
    if (!conta) return;
    let vivo = true;
    fetch("/api/capitao", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((r) => { if (vivo) setCapitao(r?.capitao === true); }).catch(() => {});
    return () => { vivo = false; };
  }, [conta]);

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
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    caixa.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  if (!usuario) return null;
  const nome = usuario.nomeCompleto;

  function setas(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const itens = [...(caixa.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = itens.indexOf(document.activeElement as HTMLElement);
    const proximo = e.key === "ArrowDown" ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
    itens[proximo]?.focus();
  }

  return (
    <div className="perfil" ref={caixa}>
      <button
        ref={botao}
        type="button"
        className="perfil-botao"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={idMenu}
        aria-label={`Perfil de ${nome}`}
        title={nome}
        onClick={() => setAberto((a) => !a)}
      >
        <svg className="perfil-linhas" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="perfil-thumb" aria-hidden="true">
          {usuario.foto ? <Image src={usuario.foto} alt="" width={34} height={34} /> : inicial(nome, usuario.email)}
        </span>
      </button>
      {aberto && (
        <div className="perfil-menu" id={idMenu} role="menu" aria-label="Menu do perfil" onKeyDown={setas}>
          <div className="perfil-nome" role="presentation">{nome}</div>
          {capitao && (
            <Link role="menuitem" href="/conta/capitao" onClick={() => setAberto(false)}>
              <span>Painel do capitão</span>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="7" />
                <circle cx="12" cy="12" r="2" />
                <path d="M12 1.5V10M12 14v8.5M1.5 12H10M14 12h8.5M4.6 4.6l6 6M13.4 13.4l6 6M19.4 4.6l-6 6M10.6 13.4l-6 6" />
              </svg>
            </Link>
          )}
          <Link role="menuitem" href="/conta/configuracoes" onClick={() => setAberto(false)}>
            <span>Configurações</span>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setAberto(false);
              void sair();
            }}
          >
            <span>Sair</span>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
