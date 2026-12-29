import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Ferramentas abre na primeira aba; os endereços antigos continuam valendo (o # do endereço é mantido pelo navegador)
  async redirects() {
    return [
      { source: "/ferramentas", destination: "/ferramentas/diario-financeiro", permanent: false },
      // A página Mercado virou parte da inicial (29/12/2026)
      { source: "/mercado", destination: "/", permanent: true },
      { source: "/diario-de-bordo", destination: "/ferramentas/diario-financeiro", permanent: true },
      { source: "/calculadoras", destination: "/ferramentas/calculadoras", permanent: true },
      { source: "/gerador-de-cenarios", destination: "/ferramentas/gerador-de-cenarios", permanent: true },
    ];
  },
  // Fontes e foto da imagem do aviso semanal (lidas do disco pelo servidor)
  outputFileTracingIncludes: { "/conta/capitao/avisar/imagem": ["./assets/aviso/**"] },
  images: {
    // Foto do perfil do Google: servida pelo próprio portal (/_next/image), o navegador não chama o Google.
    remotePatterns: [{ protocol: "https", hostname: "*.googleusercontent.com" }],
  },
};

export default nextConfig;
