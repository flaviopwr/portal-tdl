import type { Metadata, Viewport } from "next";
// Fontes servidas pelo próprio portal (sem chamar o Google Fonts a cada visita: menos dados do visitante com terceiros).
import "@fontsource/bebas-neue/400.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { AvisoGlobal } from "@/components/AvisoGlobal";
import { Cabecalho } from "@/components/Cabecalho";
import { FaixaEdicao } from "@/components/FaixaEdicao";
import { Embarque } from "@/components/Embarque";
import { ModalLogin } from "@/components/ModalLogin";
import { Rodape } from "@/components/Rodape";
import { FaixaPrevia, SessaoProvider } from "@/components/Sessao";
import { Simbolos } from "@/components/Simbolos";
import { REDES } from "@/lib/redes";

/** Dados estruturados: liga o portal aos perfis oficiais nas buscas. */
const ORGANIZACAO = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Tio da Lancha",
  url: "https://tiodalanchaclub.com.br",
  sameAs: REDES.map((r) => r.href),
};

export const metadata: Metadata = {
  metadataBase: new URL("https://tiodalanchaclub.com.br"),
  title: { default: "Tio da Lancha · Portal", template: "%s · Tio da Lancha" },
  description: "Cotações, Tesouro Direto, notícias, relatórios e estratégia para os membros do grupo Tio da Lancha.",
  // Prévia ao colar um link no WhatsApp, Instagram etc. (a imagem vem de app/opengraph-image.png)
  openGraph: { type: "website", locale: "pt_BR", siteName: "Tio da Lancha" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1F3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZACAO) }} />
        <Simbolos />
        <SessaoProvider>
          <Cabecalho />
          <FaixaPrevia />
          <FaixaEdicao />
          <main id="conteudo">{children}</main>
          <Rodape />
          <ModalLogin />
          <AvisoGlobal />
          <Embarque />
        </SessaoProvider>
      </body>
    </html>
  );
}
