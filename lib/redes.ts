/** Perfis oficiais do Tio da Lancha (Instagram e YouTube criados em 07/12/2026, X em 10/12/2026, todos com o Gmail da marca).
 *  `videos`: canais onde saem os vídeos curtos da semana (bloco "Siga o Tio" da página /comece). */
export const REDES = [
  { id: "instagram", rotulo: "Instagram", usuario: "@tiodalanchaclub", href: "https://www.instagram.com/tiodalanchaclub/", videos: true },
  { id: "youtube", rotulo: "YouTube", usuario: "@Tiodalanchaclub", href: "https://www.youtube.com/@Tiodalanchaclub", videos: true },
  { id: "x", rotulo: "X", usuario: "@Tiodalanchaclub", href: "https://x.com/Tiodalanchaclub", videos: false },
] as const;

/** Convite do grupo do WhatsApp (28/12/2026). Fica fora de REDES porque não é um perfil (não entra no `sameAs` nem usa rel="me").
 *  Se o link do convite for redefinido no WhatsApp, trocar aqui. */
export const GRUPO_WHATSAPP = "https://chat.whatsapp.com/E91oYRNKmyW36eO9OruHpf";
