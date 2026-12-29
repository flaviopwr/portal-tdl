import { CartaoCriptoTop, Ticker } from "@/components/Blocos";
import { FormBusca } from "@/components/Interativos";
import { NumerosDoDia, QuadroMercado } from "@/components/QuadroMercado";
import { obterCriptoTop, obterRankings, obterTesouro, obterTicker } from "@/lib/dados";
import { resumoSemanal } from "@/lib/relatorios";

// Página regenerada no servidor a cada 15 minutos; o visitante nunca chama as APIs.
export const revalidate = 900;
// Mais perto da B3 e do Tesouro.
export const preferredRegion = "gru1";

export default async function Inicio() {
  const [ticker, tesouro, rankings, criptos, resumo] = await Promise.all([obterTicker(), obterTesouro(), obterRankings(), obterCriptoTop(), resumoSemanal()]);
  return (
    <>
      <section className="hero" aria-labelledby="h-inicio">
        <div className="wrap">
          <div className="eyebrow">Relatórios e análises</div>
          <h1 className="display" id="h-inicio">Navegando pelos mercados</h1>
          <FormBusca id="q-inicio" />
        </div>
      </section>

      <Ticker dados={ticker} />

      <section className="band" aria-label="Mercado em destaque">
        <div className="wrap inicio-numeros"><NumerosDoDia ticker={ticker} resumo={resumo} /></div>
        <div className="wrap" style={{ marginTop: 32 }}>
          <QuadroMercado ticker={ticker} tesouro={tesouro} rankings={rankings} />
        </div>
        <div className="wrap cols" style={{ marginTop: 24 }}>
          <CartaoCriptoTop dados={criptos} />
        </div>
      </section>
    </>
  );
}
