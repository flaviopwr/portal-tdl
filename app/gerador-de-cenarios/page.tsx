import type { Metadata } from "next";
import { EmConstrucao } from "@/components/EmConstrucao";

export const metadata: Metadata = {
  title: "Gerador de cenários",
  description: "Gerador de cenários do Tio da Lancha: ferramenta em construção.",
  robots: { index: false, follow: true },
};

export default function Pagina() {
  return (
    <EmConstrucao
      titulo="Gerador de cenários"
      texto="Simule cenários diferentes para as suas metas e veja como cada um muda o caminho até lá."
    />
  );
}
