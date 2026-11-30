import { NextResponse, type NextRequest } from "next/server";
import { proximoSeguro } from "@/lib/auth-util";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/**
 * Volta do Google, X e Facebook, e dos links de e-mail no modelo padrão do Supabase
 * (confirmação de cadastro e nova senha). Troca o código pela sessão e segue para "next".
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = proximoSeguro(url.searchParams.get("next"));
  const base = origemPublica(request, url);

  if (authConfigurada && code) {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${base}${next}`);
  }
  const motivo = url.searchParams.get("error_code") ?? url.searchParams.get("error") ?? "link";
  return NextResponse.redirect(`${base}/auth/erro?motivo=${encodeURIComponent(motivo)}`);
}

/** Na Vercel, o endereço público vem no cabeçalho x-forwarded-host. */
function origemPublica(request: NextRequest, url: URL) {
  const host = request.headers.get("x-forwarded-host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  if (host && process.env.NODE_ENV !== "development") return `${proto}://${host}`;
  return url.origin;
}
