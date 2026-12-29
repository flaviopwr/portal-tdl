import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { fraseDaSemana, semanaDe } from "@/lib/aviso";
import { acessoCapitao, edicaoAtual } from "@/lib/avisar-servidor";
import { pct } from "@/lib/formatos";

export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

const ativo = (nome: string) => readFile(path.join(process.cwd(), "assets/aviso", nome));
const MARINHO = "#0B1F3A", OURO = "#C9A54E", CREME = "#F4F1E8", ALTA = "#1E7A4E", BAIXA = "#B8322A";

/** Imagem do aviso, 1080 × 1350 (4:5: serve para WhatsApp, Instagram e X). Só a foto do próprio Tio, em assets/aviso/tio.jpg. */
export async function GET() {
  if ((await acessoCapitao()) !== "ok") return new Response("Não encontrado", { status: 404 });
  const { resumo: r } = await edicaoAtual();
  if (!r) return new Response("Resumo da edição ainda não disponível", { status: 404 });
  const [foto, bebas, i400, i600, i700] = await Promise.all(["tio.jpg", "bebas.woff", "inter-400.woff", "inter-600.woff", "inter-700.woff"].map(ativo));
  const frase = fraseDaSemana(r.resumo);
  return new ImageResponse(
    (
      <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: MARINHO, fontFamily: "Inter", position: "relative" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/jpeg;base64,${foto.toString("base64")}`} width={1080} height={700} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        <div style={{ position: "absolute", top: 0, left: 0, width: 1080, height: 702, background: `linear-gradient(90deg, rgba(11,31,58,.94) 0%, rgba(11,31,58,.72) 38%, rgba(11,31,58,0) 66%)` }} />
        <div style={{ position: "absolute", top: 330, left: 0, width: 1080, height: 374, background: `linear-gradient(180deg, rgba(11,31,58,0) 0%, ${MARINHO} 82%)` }} />

        <div style={{ position: "absolute", top: 52, left: 60, display: "flex", alignItems: "center" }}>
          <svg width="84" height="84" viewBox="0 0 160 160">
            <circle cx="80" cy="80" r="74" fill={MARINHO} stroke={OURO} strokeWidth="5" />
            <circle cx="80" cy="80" r="62" fill="none" stroke={OURO} strokeWidth="2.5" strokeDasharray="5 5" />
            <circle cx="80" cy="47" r="6" fill="none" stroke={CREME} strokeWidth="4" />
            <line x1="64" y1="58" x2="96" y2="58" stroke={CREME} strokeWidth="5" strokeLinecap="round" />
            <line x1="80" y1="53" x2="80" y2="116" stroke={CREME} strokeWidth="3" />
            <rect x="73" y="66" width="14" height="36" rx="2" fill="#3FBF8A" />
            <path d="M52,98 Q57,118 80,120 Q103,118 108,98" fill="none" stroke={CREME} strokeWidth="5" strokeLinecap="round" />
          </svg>
          <span style={{ fontFamily: "Bebas", fontSize: 50, letterSpacing: 3, color: OURO, marginLeft: 20 }}>TIO DA LANCHA</span>
        </div>

        <div style={{ position: "absolute", top: 190, left: 60, display: "flex", flexDirection: "column", fontFamily: "Bebas", color: CREME, fontSize: 136, lineHeight: 0.95, letterSpacing: 2 }}>
          <span>Saiu o</span><span>relatório</span><span>da semana</span>
        </div>
        <div style={{ position: "absolute", top: 598, left: 60, display: "flex", alignItems: "center", fontSize: 30, fontWeight: 600, color: CREME }}>
          {r.edicao ? <span style={{ background: OURO, color: MARINHO, borderRadius: 999, padding: "8px 24px", marginRight: 20, fontWeight: 700 }}>{`Edição #${r.edicao}`}</span> : null}
          <span>{semanaDe(r.data)}</span>
        </div>

        <div style={{ position: "absolute", top: 690, left: 60, width: 960, display: "flex", flexDirection: "column", background: CREME, borderRadius: 28, padding: "10px 40px" }}>
          {r.destaques.slice(0, 5).map((d, i) => (
            <div key={d.nome} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 66, borderTop: i ? "2px solid #DDD6C4" : "0", color: MARINHO, fontSize: 36, fontWeight: 600 }}>
              <span>{d.nome}</span>
              <span style={{ display: "flex", alignItems: "center", color: d.variacao >= 0 ? ALTA : BAIXA, fontWeight: 700 }}>
                <svg width="26" height="24" viewBox="0 0 26 24" style={{ marginRight: 14 }}><path d={d.variacao >= 0 ? "M13 2 L25 22 L1 22 Z" : "M1 2 L25 2 L13 22 Z"} fill={d.variacao >= 0 ? ALTA : BAIXA} /></svg>
                {pct(d.variacao)}
              </span>
            </div>
          ))}
        </div>

        <div style={{ position: "absolute", top: 1062, left: 60, width: 960, height: 150, display: "flex", alignItems: "center", color: CREME, fontSize: frase.length > 180 ? 27 : 31, lineHeight: 1.38 }}>{frase || "Os números que mexeram com o mercado, explicados sem economês."}</div>
        <div style={{ position: "absolute", bottom: 52, left: 60, width: 960, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ background: OURO, color: MARINHO, fontWeight: 700, fontSize: 32, borderRadius: 999, padding: "14px 34px" }}>tiodalanchaclub.com.br</span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", color: "#C9D2E0", fontSize: 22, lineHeight: 1.35 }}><span>Conteúdo educacional.</span><span>Não é recomendação de investimento.</span></span>
        </div>
      </div>
    ),
    {
      width: 1080, height: 1350,
      fonts: [
        { name: "Bebas", data: bebas, weight: 400 }, { name: "Inter", data: i400, weight: 400 }, { name: "Inter", data: i600, weight: 600 }, { name: "Inter", data: i700, weight: 700 },
      ],
      headers: { "Cache-Control": "private, max-age=300" },
    },
  );
}
