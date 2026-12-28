"use server";

/** Ações da aba Wealth no servidor: conferem o login, calculam o código anônimo próprio e chamam o banco. */
import { donoWealthDe, faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import { obterPtax } from "@/lib/dados";
import { hojeSP } from "@/lib/patrimonio";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { lerItem, lerTotais, proximoNum, validarItem, type DadosItem, type FormItem, type Item, type Totais } from "@/lib/wealth";

type Resposta<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };
const SESSAO = { ok: false as const, erro: "Sua sessão expirou. Entre de novo para salvar." };
const FALHOU = { ok: false as const, erro: "Não foi possível salvar agora. Tente de novo." };
const ID_OK = /^[0-9a-f-]{36}$/i;

async function donoLogado(): Promise<string | null> {
  if (faltaConfigurar().length) return null;
  const { data } = await (await criarClienteServidor()).auth.getClaims();
  const id = data?.claims?.sub;
  return typeof id === "string" && id ? donoWealthDe(id) : null;
}

export async function salvarItem(id: string | null, form: FormItem): Promise<Resposta<Item>> {
  const dono = await donoLogado();
  if (!dono) return SESSAO;
  if (id !== null && !ID_OK.test(String(id))) return { ok: false, erro: "Item inválido." };
  const hoje = hojeSP();
  const v = validarItem(form, hoje);
  if (!v.ok) return v;
  const { data: lido, erro: e1 } = await rpc<{ itens: { id: string; dados: unknown }[] }>("wealth_ler", { p_dono: dono });
  if (e1 || !lido) return FALHOU;
  const itens = lido.itens.flatMap((x) => lerItem(x.id, x.dados) ?? []);
  const antigo = id ? itens.find((i) => i.id === id) : undefined;
  if (id && !antigo) return { ok: false, erro: "Este item não existe mais. Atualize a página." };
  if (antigo && antigo.tipo !== v.dados.tipo) return { ok: false, erro: "O tipo do item não pode mudar." };
  // A dívida só pode apontar para um bem do próprio membro
  const bem = v.dados.bem && itens.some((i) => i.id === v.dados.bem && (i.tipo === "imovel" || i.tipo === "veiculo")) ? v.dados.bem : null;
  const mesmoNome = antigo && proximoNum([antigo], v.dados) > 1;
  const dolar = v.dados.moeda === "USD" ? (await obterPtax(hoje))?.dolar ?? antigo?.dolar ?? null : null;
  if (v.dados.moeda === "USD" && !dolar) return { ok: false, erro: "Não consegui a cotação do dólar agora. Tente de novo em alguns minutos." };
  const dados: DadosItem = { ...v.dados, bem, dolar, num: mesmoNome ? antigo.num : proximoNum(itens, v.dados) };
  const { data: novo, erro } = await rpc<string>("wealth_salvar", { p_dono: dono, p_id: id, p_dados: dados });
  if (erro && /Limite de/.test(erro)) return { ok: false, erro: erro.replace(/^.*?(Limite)/, "$1") };
  if (erro || !novo) return FALHOU;
  return { ok: true, dados: { ...dados, id: String(novo) } };
}

export async function apagarItem(id: string): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return SESSAO;
  if (!ID_OK.test(String(id))) return { ok: false, erro: "Item inválido." };
  const { erro } = await rpc("wealth_apagar", { p_dono: dono, p_id: id });
  return erro ? { ok: false, erro: "Não foi possível apagar agora. Tente de novo." } : { ok: true, dados: undefined };
}

/** Guarda os totais do mês atual (o último do ano vira o fechamento do ano). */
export async function guardarMes(totais: Totais): Promise<Resposta> {
  const dono = await donoLogado();
  const t = lerTotais(totais);
  if (!dono || !t) return FALHOU;
  const { erro } = await rpc("wealth_fechar", { p_dono: dono, p_mes: hojeSP().slice(0, 7), p_manual: false, p_totais: t });
  return erro ? FALHOU : { ok: true, dados: undefined };
}

/** Ano anterior informado ou corrigido pelo membro. */
export async function salvarAno(ano: number, totais: Totais): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return SESSAO;
  const t = lerTotais(totais);
  if (!t || !Number.isInteger(ano) || ano < 1990 || ano >= Number(hojeSP().slice(0, 4))) return { ok: false, erro: "Confira o ano e os valores." };
  const { erro } = await rpc("wealth_fechar", { p_dono: dono, p_mes: `${ano}-12`, p_manual: true, p_totais: t });
  return erro ? FALHOU : { ok: true, dados: undefined };
}

export async function apagarAno(ano: number): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return SESSAO;
  if (!Number.isInteger(ano)) return FALHOU;
  const { erro } = await rpc("wealth_apagar_ano", { p_dono: dono, p_ano: ano });
  return erro ? FALHOU : { ok: true, dados: undefined };
}
