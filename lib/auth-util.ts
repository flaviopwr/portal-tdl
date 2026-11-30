/** Utilidades de login sem dependência de rede (testáveis). */

/** Aceita só caminhos internos ("/estrategia"), nunca "//site.com" ou "https://...". */
export function proximoSeguro(next: string | null | undefined, padrao = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return padrao;
  return next;
}

/** Primeiro nome para o cabeçalho, a partir dos dados do Supabase. */
export function primeiroNome(meta: Record<string, unknown> | undefined, email?: string | null): string {
  const bruto = [meta?.nome, meta?.full_name, meta?.name, meta?.user_name].find((v) => typeof v === "string" && v.trim()) as string | undefined;
  if (bruto) return bruto.trim().split(/\s+/)[0];
  if (email) return email.split("@")[0];
  return "membro";
}

const MENSAGENS: [RegExp, string][] = [
  [/invalid login credentials/i, "E-mail ou senha incorretos."],
  [/email not confirmed/i, "Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada."],
  [/already registered|already been registered|user already exists/i, "Este e-mail já tem conta. Use a aba Entrar."],
  [/password should be at least|weak password|weak_password/i, "Escolha uma senha mais forte, com pelo menos 8 caracteres."],
  [/rate limit|too many|over_email_send_rate_limit|security purposes/i, "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."],
  [/email address not authorized|not authorized/i, "O cadastro por e-mail ainda não está aberto. Use Google, X ou Facebook."],
  [/provider is not enabled|unsupported provider/i, "Este tipo de login ainda não foi ativado."],
  [/signups not allowed|signup is disabled/i, "Novos cadastros estão fechados no momento."],
  [/invalid email|unable to validate email/i, "Informe um e-mail válido."],
  [/fetch|network|failed to fetch/i, "Não foi possível falar com o servidor de login. Verifique sua conexão."],
];

export function traduzirErro(msg: string | undefined | null): string {
  if (!msg) return "Algo deu errado. Tente de novo.";
  for (const [re, texto] of MENSAGENS) if (re.test(msg)) return texto;
  return "Algo deu errado. Tente de novo.";
}
