"use server";

/**
 * Ações do Diário financeiro que rodam no servidor. O navegador nunca vê o código anônimo nem as chaves:
 * ele manda o formulário, o servidor confere o login, calcula o código e chama o banco.
 */
import { donoDiarioDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import { validarLancamento, type FormLancamento, type Lancamento, type TipoLanc } from "@/lib/diario";
import { hojeSP } from "@/lib/patrimonio";
import { criarClienteServidor } from "@/lib/supabase/servidor";

type Resposta<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };

async function donoLogado(): Promise<string | null> {
  if (faltaConfigurar().length) return null;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  return typeof id === "string" && id ? donoDiarioDe(id) : null;
}

const ID_OK = /^[0-9a-f-]{36}$/i;

function mensagem(erro: string): string {
  if (/Limite de/i.test(erro)) return erro.replace(/^.*?(Limite)/, "$1").replace("Diário de bordo", "Diário financeiro"); // nome antigo no SQL 0007
  if (/futuro/i.test(erro)) return "A data não pode ser no futuro.";
  return "Não foi possível salvar agora. Tente de novo.";
}

export async function incluirLancamento(form: FormLancamento): Promise<Resposta<Lancamento>> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo para salvar." };
  const v = validarLancamento(form, hojeSP());
  if (!v.ok) return { ok: false, erro: Object.values(v.erros)[0] ?? "Confira os campos." };
  const d = v.dados;
  const { data: id, erro } = await rpc<string>("diario_incluir", {
    p_dono: dono, p_tipo: d.tipo, p_categoria: d.categoria, p_forma: d.forma, p_data: d.data, p_valor: d.valor,
  });
  if (erro || !id) return { ok: false, erro: mensagem(erro ?? "") };
  return { ok: true, dados: { id: String(id), ...d } };
}

/** Edita categoria, forma, data e valor. O tipo (receita ou despesa) não muda: o banco só altera se o tipo bater. */
export async function editarLancamento(id: string, form: FormLancamento): Promise<Resposta<Lancamento>> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo para salvar." };
  if (!ID_OK.test(String(id))) return { ok: false, erro: "Lançamento inválido." };
  const v = validarLancamento(form, hojeSP());
  if (!v.ok) return { ok: false, erro: Object.values(v.erros)[0] ?? "Confira os campos." };
  const d = v.dados;
  const { data: achou, erro } = await rpc<boolean>("diario_editar", {
    p_dono: dono, p_id: id, p_tipo: d.tipo, p_categoria: d.categoria, p_forma: d.forma, p_data: d.data, p_valor: d.valor,
  });
  if (erro) return { ok: false, erro: mensagem(erro) };
  if (!achou) return { ok: false, erro: "Este lançamento não existe mais. Atualize a página." };
  return { ok: true, dados: { id: String(id), ...d } };
}

export async function apagarLancamento(id: string, tipo: TipoLanc): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!ID_OK.test(String(id)) || (tipo !== "receita" && tipo !== "despesa")) return { ok: false, erro: "Lançamento inválido." };
  const { erro } = await rpc("diario_apagar", { p_dono: dono, p_id: id });
  return erro ? { ok: false, erro: "Não foi possível apagar agora. Tente de novo." } : { ok: true, dados: undefined };
}
