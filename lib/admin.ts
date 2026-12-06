/**
 * Quem pode ver o painel do capitão (/conta/capitao).
 * PAINEL_ADMINS na Vercel aceita uma lista de e-mails separados por vírgula; sem ela, vale o e-mail do responsável pelo portal.
 */
const PADRAO = ["flaviopwr@gmail.com"];

export function admins(lista = process.env.PAINEL_ADMINS): string[] {
  const l = (lista ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return l.length ? l : PADRAO;
}

export function ehCapitao(email: string | null | undefined, lista?: string): boolean {
  return !!email && admins(lista).includes(email.trim().toLowerCase());
}
