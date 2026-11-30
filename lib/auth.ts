import { authConfigurada } from "./supabase/config";
import { criarClienteServidor } from "./supabase/servidor";
import { primeiroNome } from "./auth-util";

export type Membro = { id: string; email: string | null; nome: string };

/** Quem está vendo a página. Nulo para visitante (ou se o Supabase não estiver configurado). */
export async function obterMembro(): Promise<Membro | null> {
  if (!authConfigurada) return null;
  try {
    const supabase = await criarClienteServidor();
    const { data } = await supabase.auth.getClaims();
    const c = data?.claims as { sub?: string; email?: string; user_metadata?: Record<string, unknown> } | undefined;
    if (!c?.sub) return null;
    return { id: c.sub, email: c.email ?? null, nome: primeiroNome(c.user_metadata, c.email) };
  } catch {
    return null;
  }
}
