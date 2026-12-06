"use client";

import { useSessao } from "./Sessao";

/** Botão principal da página /comece: cadastro para visitantes; para quem já é membro, o relatório da semana. */
export function BotaoComece({ claro }: { claro?: boolean }) {
  const { membro, abrirLogin } = useSessao();
  if (membro) return <a className="pill" href="/estrategia">Ver o relatório da semana</a>;
  return (
    <button type="button" className={claro ? "pill" : "btn"} onClick={() => abrirLogin("criar")}>
      Criar conta grátis
    </button>
  );
}
