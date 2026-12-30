import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL, authConfigurada } from "@/lib/supabase/config";

/**
 * Chamado uma vez por dia pela Vercel (vercel.json › crons).
 * Faz uma consulta simples ao banco para o Supabase grátis não pausar o projeto por inatividade.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!authConfigurada) return NextResponse.json({ ok: true, supabase: "não configurado" });
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { error } = await supabase.from("perfis").select("id", { count: "exact", head: true });
  return NextResponse.json({ ok: !error, em: new Date().toISOString(), erro: error?.message ?? null }, { status: error ? 500 : 200 });
}
