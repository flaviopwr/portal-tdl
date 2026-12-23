/**
 * Crédito "Desenvolvido por PWR Insights".
 * Regra da marca (decisão do dono, 23/12/2026):
 * - fundo escuro → logo claro (o marinho vira branco; o azul do "W" continua azul);
 * - fundo claro → logo nas cores originais, numa etiqueta branca.
 */
export function CreditoPWR({ fundo }: { fundo: "escuro" | "claro" }) {
  return (
    <span className={`credito-pwr ${fundo}`}>
      <span>Desenvolvido por</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={fundo === "escuro" ? "/marcas/pwr-insights-claro.png" : "/marcas/pwr-insights.png"}
        alt="PWR Insights"
        width={469}
        height={74}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
