import { ehCapitao } from "./admin";
import { obterMembro } from "./auth";
import { listarRelatorios, resumoSemanal, type ResumoSemanal } from "./relatorios";
import { authConfigurada } from "./supabase/config";

export type Acesso = "ok" | "sem-login" | "negado";

/** Página e imagem do aviso: só o capitão. Sem Supabase (prévia no computador), abre com os dados de exemplo. */
export async function acessoCapitao(): Promise<Acesso> {
  if (!authConfigurada) return "ok";
  const membro = await obterMembro();
  if (!membro) return "sem-login";
  return ehCapitao(membro.email) ? "ok" : "negado";
}

/** Resumo e PDF da edição mais recente. O resumo só vale se for da mesma edição do PDF. */
export async function edicaoAtual(): Promise<{ data: string | null; pdf: string | null; resumo: ResumoSemanal | null }> {
  const [{ itens }, resumo] = await Promise.all([listarRelatorios(), resumoSemanal()]);
  const ultimo = itens[0];
  return { data: ultimo?.data ?? null, pdf: ultimo?.id ?? null, resumo: ultimo && resumo?.data === ultimo.data ? resumo : null };
}
