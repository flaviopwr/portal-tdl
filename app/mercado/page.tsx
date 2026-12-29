import type { Metadata } from "next";
import { NumerosDoDia, QuadroMercado } from "@/components/QuadroMercado";
import { obterRankings, obterTesouro, obterTicker } from "@/lib/dados";
import { resumoSemanal } from "@/lib/relatorios";

export const metadata: Metadata = { title: "Mercado" };
export const revalidate = 900;
export const preferredRegion = "gru1";

export default async function Mercado() {
  const [ticker, tesouro, rankings, resumo] = await Promise.all([obterTicker(), obterTesouro(), obterRankings(), resumoSemanal()]);
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow">Mercado</div>
        <h1 className="display">Bolsas, câmbio e renda fixa</h1>
        <p>Índices, dólar, bitcoin, Tesouro Direto e as maiores altas e baixas do Ibovespa num só lugar.</p>
        <NumerosDoDia ticker={ticker} resumo={resumo} />
      </div></section>
      <section className="band" style={{ paddingTop: 32 }}><div className="wrap">
        <QuadroMercado ticker={ticker} tesouro={tesouro} rankings={rankings} />
      </div></section>
    </>
  );
}
