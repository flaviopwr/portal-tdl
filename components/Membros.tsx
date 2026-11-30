import type { ReactNode } from "react";
import { obterMembro } from "@/lib/auth";
import { authConfigurada } from "@/lib/supabase/config";
import { AreaMembrosSimulada, Bloqueio } from "./Sessao";

/**
 * Conteúdo só para membros.
 * Com Supabase: o servidor nem envia o conteúdo a visitantes; eles veem o bloqueio e a prévia.
 * Sem Supabase (pré-lançamento): desfoque no navegador, com login simulado.
 */
export async function ConteudoMembros({ children, previa }: { children: ReactNode; previa?: ReactNode }) {
  if (!authConfigurada) return <AreaMembrosSimulada>{children}</AreaMembrosSimulada>;
  const membro = await obterMembro();
  if (membro) return <>{children}</>;
  return (
    <>
      <Bloqueio />
      {previa}
    </>
  );
}
