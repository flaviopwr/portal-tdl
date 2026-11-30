/**
 * Aceita a URL do projeto mesmo colada com /rest/v1/ ou /auth/v1/ no fim
 * (o painel do Supabase mostra as duas formas). O correto é só https://xxxx.supabase.co.
 */
export function normalizarUrlSupabase(valor: string | undefined): string {
  return (valor ?? "").trim().replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/i, "").replace(/\/+$/, "");
}

export const SUPABASE_URL = normalizarUrlSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
export const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();

/** Sem as duas variáveis, o portal usa o login simulado (como na prévia). */
export const authConfigurada = Boolean(SUPABASE_URL && SUPABASE_KEY);

export type Provedor = "google" | "x" | "facebook";
const TODOS: Provedor[] = ["google", "x", "facebook"];

/**
 * Quais botões aparecem no popup. Só liste o que já estiver ligado no Supabase,
 * senão o clique cai numa página de erro do Supabase.
 * Ex.: NEXT_PUBLIC_LOGIN_PROVEDORES=google   (padrão com Supabase: só Google)
 */
export function provedoresAtivos(valor = process.env.NEXT_PUBLIC_LOGIN_PROVEDORES, configurada = authConfigurada): Provedor[] {
  if (!configurada) return TODOS; // login simulado: mostra todos
  const lista = (valor ?? "google").split(",").map((s) => s.trim().toLowerCase());
  return TODOS.filter((p) => lista.includes(p));
}

/** E-mail e senha só quando houver SMTP próprio no Supabase: NEXT_PUBLIC_LOGIN_EMAIL=sim */
export function emailAtivo(valor = process.env.NEXT_PUBLIC_LOGIN_EMAIL, configurada = authConfigurada): boolean {
  if (!configurada) return true;
  return (valor ?? "").trim().toLowerCase() === "sim";
}
