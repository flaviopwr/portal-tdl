import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";
export async function GET() {
  const t = Date.now();
  try {
    const r = await fetch("https://www.tesourodireto.com.br/o/rentabilidade/resgatar", { cache: "no-store", headers: { "User-Agent": "PortalTDL/0.3 (+https://tiodalanchaclub.com.br)", Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
    const txt = await r.text();
    let j: any = null; try { j = JSON.parse(txt); } catch {}
    return NextResponse.json({ status: r.status, ms: Date.now() - t, tipo: r.headers.get("content-type"), bytes: txt.length, inicio: j ? null : txt.slice(0, 300), exemplo: j?.TesouroLegado?.[0], lista: j?.TesouroLegado?.map((x: any) => [x.treasuryBondName, x.maturityDate, x.unitaryRedemptionValue, x.lastMarketPricingDate]) });
  } catch (e) { return NextResponse.json({ erro: String(e), ms: Date.now() - t }); }
}
