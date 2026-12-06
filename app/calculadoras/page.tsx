import type { Metadata } from "next";
import { Calculadoras, ChamadaConta } from "@/components/Calculadoras";

export const metadata: Metadata = {
  title: "Calculadoras",
  description: "Calculadoras grátis de juros compostos, reserva de emergência, aporte para uma meta e tempo até a meta, com inflação, gráfico de evolução e a fórmula de cada conta.",
};

export default function Pagina() {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Ferramentas grátis</div>
        <h1 className="display">Calculadoras</h1>
        <p>Arraste as barras e simule com os seus números. O que você ajusta fica só no seu navegador e não é enviado ao portal.</p>
      </div></section>
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">
        <Calculadoras />
        <p className="note calc-aviso">
          Simulações educacionais, sem impostos nem taxas, com aportes no fim de cada mês e as taxas anuais convertidas para a mensal equivalente.
          Nas calculadoras de meta, a meta é corrigida pela inflação informada para preservar o poder de compra; os demais valores são nominais.
          Não são promessa de rentabilidade nem recomendação de investimento.
        </p>
        <ChamadaConta />
      </div></section>
    </>
  );
}
