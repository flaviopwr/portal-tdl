import { CartaoCriptoTop, CartaoRanking, CartaoTesouro, Ticker } from "@/components/Blocos";
import { FormBusca } from "@/components/Interativos";
import { obterCriptoTop, obterRankings, obterTesouro, obterTicker } from "@/lib/dados";

// Página regenerada no servidor a cada 15 minutos; o visitante nunca chama as APIs.
export const revalidate = 900;
// Mais perto da B3 e do Tesouro.
export const preferredRegion = "gru1";

export default async function Inicio() {
  const [ticker, tesouro, rankings, criptos] = await Promise.all([obterTicker(), obterTesouro(), obterRankings(), obterCriptoTop()]);
  return (
    <>
      <section className="hero" aria-labelledby="h-inicio">
        <div className="wrap">
          <div className="eyebrow">Relatórios e análises</div>
          <h1 className="display" id="h-inicio">Navegando pelos mercados, semana a semana</h1>
          <FormBusca id="q-inicio" />
        </div>
      </section>

      <Ticker dados={ticker} />

      <section className="band" aria-label="Mercado em destaque">
        <div className="wrap cols">
          <CartaoTesouro dados={tesouro} />
          <CartaoRanking dados={rankings} lado="altas" />
          <CartaoRanking dados={rankings} lado="baixas" />
        </div>
        <div className="wrap cols" style={{ marginTop: 24 }}>
          <CartaoCriptoTop dados={criptos} />
        </div>
      </section>
    </>
  );
}
