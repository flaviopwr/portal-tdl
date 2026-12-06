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
import { Embarque } from "@/components/Embarque";
import { ModalLogin } from "@/components/ModalLogin";
import { Rodape } from "@/components/Rodape";
import { FaixaPrevia, SessaoProvider } from "@/components/Sessao";
import { Simbolos } from "@/components/Simbolos";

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
        <Simbolos />
        <SessaoProvider>
          <Cabecalho />
          <FaixaPrevia />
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
