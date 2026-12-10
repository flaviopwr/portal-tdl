import { NextResponse, type NextRequest } from "next/server";
import { bancoAnonimo, migrarSeNecessario } from "@/lib/carteira-servidor";
import { obterAtivosB3, obterCatalogoTesouro, obterCriptos } from "@/lib/dados";
import { aquecerHistorico } from "@/lib/historico";
import { hojeSP } from "@/lib/patrimonio";
import { CRIPTOS } from "@/lib/portfolio";
import { authConfigurada } from "@/lib/supabase/config";

/**
 * Tarefa diária da Vercel (vercel.json › crons, 19h17 em Brasília):
 * 1. consulta o banco, para o Supabase grátis não pausar;
 * 2. termina a migração para a carteira anônima, se ainda faltar;
 * 3. grava a foto de cada carteira com os preços do dia;
 * 4. deixa guardados os fechamentos mensais grátis (Tesouro e os 12 meses que a B3 publica) para o Dashboard.
 * Se alguma fonte de preço estiver fora, não grava a foto do dia (melhor um dia sem ponto do que um ponto errado).
 */
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const inicio = Date.now();
  const segredo = process.env.CRON_SECRET;
  if (segredo && request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!authConfigurada) return NextResponse.json({ ok: true, supabase: "não configurado" });
  const supabase = bancoAnonimo();

  const { error: erroAtivo } = await supabase.from("perfis").select("id", { count: "exact", head: true });

  let fotos: number | string = "sem FOTOS_CHAVE";
  const chave = process.env.FOTOS_CHAVE;
  let migracao = "sem FOTOS_CHAVE";
  if (chave) {
    migracao = await migrarSeNecessario();
    const [b3, cripto, tesouro] = await Promise.all([obterAtivosB3(), obterCriptos(), obterCatalogoTesouro()]);
    const faltando = [!b3.ativos.length && "B3", !cripto.precos.size && "cripto", !tesouro.titulos.length && "Tesouro"].filter(Boolean);
    if (faltando.length) {
      fotos = `não gravou: fonte fora (${faltando.join(", ")})`;
    } else {
      const precos = {
        b3: Object.fromEntries(b3.ativos.map((a) => [a.ticker, a.preco])),
        cripto: Object.fromEntries(CRIPTOS.flatMap((c) => (cripto.precos.has(c.id) ? [[c.simbolo, cripto.precos.get(c.id)!.preco]] : []))),
        tesouro: Object.fromEntries(tesouro.titulos.map((t) => [t.id, t.pu])),
      };
      const { data, error } = await supabase.rpc("gravar_fotos_patrimonio", { p_chave: chave, p_data: hojeSP(), p_precos: precos });
      fotos = error ? `erro: ${error.message}` : Number(data);
    }
  }

  const historico = await aquecerHistorico(Math.max(5000, 50000 - (Date.now() - inicio))).catch((e) => `erro: ${e instanceof Error ? e.message : String(e)}`);

  const ok = !erroAtivo && typeof fotos !== "string" ? true : !erroAtivo && fotos === "sem FOTOS_CHAVE";
  return NextResponse.json({ ok, em: new Date().toISOString(), banco: erroAtivo?.message ?? "ok", migracao, fotos, historico }, { status: ok ? 200 : 500 });
}
