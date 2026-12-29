import { NextResponse } from "next/server";
import { edicaoAtual } from "@/lib/avisar-servidor";

export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

/** Número e data da edição mais recente, para a faixa do portal. Informação pública (a prévia da Estratégia já mostra a data). */
export async function GET() {
  const { data, resumo } = await edicaoAtual();
  return NextResponse.json({ edicao: resumo?.edicao ?? null, data }, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=600" } });
}
