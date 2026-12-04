"use server";

import { donoDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";

type Resposta = { ok: true } | { ok: false; erro: string };

/**
 * Excluir conta: apaga a carteira (pelo código anônimo) e depois a conta.
 * Se a carteira ainda não estiver configurada no banco, segue só com a conta.
 */
export async function excluirConta(): Promise<Resposta> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (typeof id !== "string" || !id) return { ok: false, erro: "Sua sessão expirou. Entre de novo para excluir a conta." };
  if (!faltaConfigurar().length) {
    const { erro } = await rpc("carteira_apagar_tudo", { p_dono: donoDe(id) });
    if (erro && !/could not find|does not exist|schema cache/i.test(erro)) {
      console.error(`[conta] apagar carteira: ${erro}`);
      return { ok: false, erro: "Não foi possível excluir a conta agora. Tente de novo." };
    }
  }
  const { error } = await supabase.rpc("excluir_minha_conta");
  if (error) {
    console.error(`[conta] excluir: ${error.message}`);
    return { ok: false, erro: "Não foi possível excluir a conta agora. Tente de novo." };
  }
  return { ok: true };
}
