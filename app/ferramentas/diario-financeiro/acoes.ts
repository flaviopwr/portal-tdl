"use server";

/**
 * Ações do Diário financeiro que rodam no servidor. O navegador nunca vê o código anônimo nem as chaves:
 * ele manda o formulário, o servidor confere o login, calcula o código e chama o banco.
 */
import { donoDiarioDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import { validarLancamento, type DadosLancamento, type FormLancamento, type Lancamento, type TipoLanc } from "@/lib/diario";
import { LIMITE_LINHAS } from "@/lib/importacao";
import { marcarRepetidas } from "@/lib/importacao-despesas";
import { limparOrcamento, type Orcamento } from "@/lib/orcamento";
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

const SEM_SQL = /could not find|does not exist|schema cache/i;

/**
 * Importa as despesas da planilha: confere cada uma de novo, pula as que já estão no Diário e grava tudo numa vez só
 * (entram todas ou nenhuma). O arquivo não é enviado nem guardado, só as linhas prontas.
 */
export async function importarDespesas(itens: DadosLancamento[]): Promise<{ ok: true; gravadas: number; repetidas: number } | { ok: false; erro: string }> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo e importe o arquivo outra vez." };
  if (!Array.isArray(itens) || !itens.length || itens.length > LIMITE_LINHAS) return { ok: false, erro: "Lista de despesas inválida." };
  const hoje = hojeSP();
  const linhas: { dados: DadosLancamento; situacao: "pronta" }[] = [];
  for (const i of itens) {
    const v = validarLancamento({ tipo: "despesa", categoria: String(i?.categoria), forma: String(i?.forma), data: String(i?.data), valor: Number(i?.valor).toFixed(2).replace(".", ",") }, hoje);
    if (!v.ok) return { ok: false, erro: Object.values(v.erros)[0] ?? "Confira as linhas da planilha." };
    linhas.push({ dados: v.dados, situacao: "pronta" });
  }
  const { data: lido, erro: e1 } = await rpc<Lancamento[]>("diario_ler", { p_dono: dono });
  if (e1 || !Array.isArray(lido)) return { ok: false, erro: "Não foi possível importar agora. Tente de novo." };
  const novas = marcarRepetidas(linhas, lido.map((l) => ({ ...l, data: String(l.data), valor: Number(l.valor) }))).filter((l) => l.situacao === "pronta").map(({ dados: d }) => ({ categoria: d.categoria, forma: d.forma, data: d.data, valor: d.valor }));
  if (!novas.length) return { ok: true, gravadas: 0, repetidas: itens.length };
  const { data: n, erro } = await rpc<number>("diario_importar", { p_dono: dono, p_itens: novas });
  if (erro) return { ok: false, erro: SEM_SQL.test(erro) ? "A importação ainda não está disponível. (Administrador: rode o SQL 0009 no Supabase.)" : mensagem(erro) };
  return { ok: true, gravadas: Number(n) || 0, repetidas: itens.length - novas.length };
}

/** Troca o orçamento inteiro (um valor por categoria de despesa). */
export async function salvarOrcamento(orcamento: Orcamento): Promise<Resposta<Orcamento>> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo para salvar." };
  const limpo = limparOrcamento(orcamento);
  const { erro } = await rpc("diario_orcamento_salvar", { p_dono: dono, p_itens: limpo });
  if (erro) {
    console.error(`[diario] orçamento: ${erro}`);
    return { ok: false, erro: "Não foi possível salvar o orçamento agora. Tente de novo." };
  }
  return { ok: true, dados: limpo };
}
