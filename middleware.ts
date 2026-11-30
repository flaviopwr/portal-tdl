import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

/**
 * Renova a sessão do Supabase a cada visita, como manda a documentação oficial.
 * Não bloqueia nenhuma página: quem decide o que mostrar a visitantes são as próprias páginas.
 */
export async function middleware(request: NextRequest) {
  const url = SUPABASE_URL;
  const chave = SUPABASE_KEY;
  if (!url || !chave) return NextResponse.next({ request });

  let resposta = NextResponse.next({ request });
  const supabase = createServerClient(url, chave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => resposta.headers.set(k, v));
      },
    },
  });
  // Não colocar código entre createServerClient e getClaims (orientação do Supabase).
  try {
    await supabase.auth.getClaims();
  } catch {
    // Supabase fora do ar: segue como visitante.
  }
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
