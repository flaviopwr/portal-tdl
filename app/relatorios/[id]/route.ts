import { NextResponse, type NextRequest } from "next/server";
import { obterMembro } from "@/lib/auth";
import { baixarRelatorio, ID_RELATORIO, IDS_ANTIGOS, idAtualDoAntigo, listarRelatorios } from "@/lib/relatorios";
import { authConfigurada } from "@/lib/supabase/config";

/**
 * Entrega o PDF do relatório semanal só para membros logados.
 * O arquivo continua privado no Google Drive; o portal busca e repassa, sem gravar cópia.
 */
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";
export const maxDuration = 30;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!authConfigurada || !(await obterMembro())) {
    // Sem login: vai para a Estratégia, que abre o login e, depois de entrar, traz a pessoa de volta a este relatório.
    const volta = ID_RELATORIO.test(id) ? `/estrategia?abrir=${encodeURIComponent(id)}` : "/estrategia";
    return NextResponse.redirect(new URL(volta, request.url), 303);
  }
  const arquivo = await baixarRelatorio(id);
  if (!arquivo && IDS_ANTIGOS[id]) {
    // Link de antes da mudança para a Reports_TDL: segue para a cópia da mesma edição
    const novo = idAtualDoAntigo(id, (await listarRelatorios()).itens);
    if (novo) return NextResponse.redirect(new URL(`/relatorios/${novo}`, request.url), 308);
  }
  if (!arquivo) return new NextResponse("Relatório não encontrado.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse(arquivo.corpo, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${arquivo.relatorio.nome.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      ...(arquivo.relatorio.tamanho ? { "Content-Length": String(arquivo.relatorio.tamanho) } : {}),
    },
  });
}
