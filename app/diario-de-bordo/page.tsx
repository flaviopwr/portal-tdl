import type { Metadata } from "next";
import { EmConstrucao } from "@/components/EmConstrucao";

export const metadata: Metadata = {
  title: "Diário de bordo",
  description: "Diário de bordo do Tio da Lancha: ferramenta em construção.",
  robots: { index: false, follow: true },
};

export default function Pagina() {
  return (
    <EmConstrucao
      titulo="Diário de bordo"
      texto="Um espaço para registrar as suas decisões de investimento e o motivo de cada uma, e voltar a elas depois com calma."
    />
  );
}
