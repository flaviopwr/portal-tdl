import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Cabecalho } from "@/components/Cabecalho";
import { ModalLogin } from "@/components/ModalLogin";
import { Rodape } from "@/components/Rodape";
import { FaixaPrevia, SessaoProvider } from "@/components/Sessao";
import { Simbolos } from "@/components/Simbolos";

export const metadata: Metadata = {
  metadataBase: new URL("https://tiodalanchaclub.com.br"),
  title: { default: "Tio da Lancha · Portal", template: "%s · Tio da Lancha" },
  description: "Cotações, Tesouro Direto, notícias, relatórios e estratégia para os membros do grupo Tio da Lancha.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0B1F3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        <Simbolos />
        <SessaoProvider>
          <Cabecalho />
          <FaixaPrevia />
          <main id="conteudo">{children}</main>
          <Rodape />
          <ModalLogin />
        </SessaoProvider>
      </body>
    </html>
  );
}
