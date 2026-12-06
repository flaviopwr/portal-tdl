import type { Metadata } from "next";
import { Calculadoras, ChamadaConta } from "@/components/Calculadoras";

export const metadata: Metadata = {
  title: "Calculadoras",
  description: "Calculadoras grátis de juros compostos, reserva de emergência, aporte para uma meta e tempo até a meta, com os seus números.",
};

const ATALHOS = [
  { href: "#juros", rotulo: "Juros compostos" },
  { href: "#reserva", rotulo: "Reserva de emergência" },
  { href: "#aporte", rotulo: "Aporte para uma meta" },
  { href: "#tempo", rotulo: "Tempo até a meta" },
];

export default function Pagina() {
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Ferramentas grátis</div>
        <h1 className="display">Calculadoras</h1>
        <p>Simule com os seus números. O que você digita fica só no seu navegador e não é enviado ao portal.</p>
        <nav className="calc-atalhos" aria-label="Calculadoras desta página">
          {ATALHOS.map((a) => <a key={a.href} href={a.href}>{a.rotulo}</a>)}
        </nav>
      </div></section>
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">
        <Calculadoras />
        <p className="note calc-aviso">
          Simulações educacionais, sem impostos, taxas nem inflação, com aportes no fim de cada mês e a rentabilidade anual convertida para a mensal equivalente.
          Não são promessa de rentabilidade nem recomendação de investimento. Para pensar em poder de compra, use uma rentabilidade acima da inflação.
        </p>
        <ChamadaConta />
      </div></section>
    </>
  );
}
