import { NextResponse } from "next/server";
import { acessoCapitao } from "@/lib/avisar-servidor";

export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

/** Diz só à própria pessoa se ela é o capitão, para o item do menu. Quem protege o painel é cada página dele, no servidor. */
export async function GET() {
  return NextResponse.json({ capitao: (await acessoCapitao()) === "ok" }, { headers: { "Cache-Control": "private, no-store" } });
}
