"use server";

/**
 * Ações do Portfolio que rodam no servidor. O navegador nunca vê o código anônimo da carteira
 * nem as chaves: ele manda o formulário, o servidor confere o login, calcula o código e chama o banco.
 */
import { ativoExiste, donoDe, faltaConfigurar, precoMercado, rpc } from "@/lib/carteira-servidor";
import { obterPtax } from "@/lib/dados";
import type { HistoricoMensal } from "@/lib/fechamento";
import { buscarHistorico } from "@/lib/historico";
import { precoCripto, validarOperacao, type FormOperacao, type Operacao } from "@/lib/operacoes";
import { hojeSP, type Foto } from "@/lib/patrimonio";
import { CLASSES, type Classe } from "@/lib/portfolio";
import { criarClienteServidor } from "@/lib/supabase/servidor";

type Resposta<T = undefined> = { ok: true; dados: T } | { ok: false; erro: string };

const CLASSES_OK = new Set<string>(CLASSES.map((c) => c.id));

async function donoLogado(): Promise<string | null> {
  if (faltaConfigurar().length) return null;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  return typeof id === "string" && id ? donoDe(id) : null;
}

function mensagem(erro: string): string {
  if (/Venda maior/i.test(erro)) return "A venda fica maior que a quantidade que você tinha nessa data. Confira as operações.";
  if (/Limite de/i.test(erro)) return erro.replace(/^.*?(Limite)/, "$1");
  if (/futuro/i.test(erro)) return "A data não pode ser no futuro.";
  return "Não foi possível salvar agora. Tente de novo.";
}

/** Dólar PTAX de venda do dia (ou do último dia útil antes). Dado público do Banco Central. */
export async function dolarDoDia(data: string): Promise<{ data: string; dolar: number } | null> {
  if (typeof data !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hojeSP() || data < "1990-01-01") return null;
  return obterPtax(data);
}

export async function incluirOperacao(form: FormOperacao): Promise<Resposta<Operacao>> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo para salvar." };
  if (!form || !CLASSES_OK.has(form.classe)) return { ok: false, erro: "Classe inválida." };
  const ativo = form.classe === "tesouro" ? String(form.ativo ?? "").trim() : String(form.ativo ?? "").trim().toUpperCase();
  const existe = await ativoExiste(form.classe, ativo);
  const v = validarOperacao({ ...form, ativo }, () => existe, hojeSP());
  if (!v.ok) return { ok: false, erro: Object.values(v.erros)[0] ?? "Confira os campos." };
  const d = v.dados;

  let preco = d.preco;
  let precoUsd: number | null = null;
  let dolar: number | null = null;
  if (d.classe === "cripto") {
    const ptax = await obterPtax(d.data);
    if (!ptax) return { ok: false, erro: "Não consegui a cotação do dólar (PTAX) agora. Tente de novo em alguns minutos." };
    dolar = ptax.dolar;
    ({ preco, preco_usd: precoUsd } = precoCripto(d.valor_usd!, d.quantidade, dolar));
  }

  const { data: id, erro } = await rpc<string>("carteira_incluir_operacao", {
    p_dono: dono, p_classe: d.classe, p_ativo: d.ativo, p_tipo: d.tipo, p_data: d.data,
    p_quantidade: d.quantidade, p_preco: preco, p_taxas: d.taxas, p_preco_usd: precoUsd, p_dolar: dolar,
    p_preco_mercado: d.data < hojeSP() ? await precoMercado(d.classe, d.ativo) : null,
  });
  if (erro || !id) return { ok: false, erro: mensagem(erro ?? "") };
  return { ok: true, dados: { id: String(id), classe: d.classe, ativo: d.ativo, tipo: d.tipo, data: d.data, quantidade: d.quantidade, preco, taxas: d.taxas, preco_usd: precoUsd, dolar } };
}

export async function apagarOperacao(id: string, classe: Classe, ativo: string): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!/^[0-9a-f-]{36}$/i.test(String(id)) || !CLASSES_OK.has(classe)) return { ok: false, erro: "Operação inválida." };
  const { erro } = await rpc("carteira_apagar_operacao", { p_dono: dono, p_id: id, p_preco_mercado: await precoMercado(classe, String(ativo)) });
  if (erro) return { ok: false, erro: /Venda maior/i.test(erro) ? "Não dá para apagar esta compra: as vendas depois dela ficariam maiores que a quantidade em carteira. Apague a venda primeiro." : "Não foi possível apagar agora. Tente de novo." };
  return { ok: true, dados: undefined };
}

export async function apagarAtivo(classe: Classe, ativo: string): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  if (!CLASSES_OK.has(classe) || typeof ativo !== "string" || ativo.length > 80) return { ok: false, erro: "Ativo inválido." };
  const { erro } = await rpc("carteira_apagar_ativo", { p_dono: dono, p_classe: classe, p_ativo: ativo, p_preco_mercado: await precoMercado(classe, ativo) });
  return erro ? { ok: false, erro: "Não foi possível remover agora. Tente de novo." } : { ok: true, dados: undefined };
}

/** Foto de hoje com os valores da tela (a tarefa das 19h regrava com os preços de fechamento). */
export async function gravarFotoHoje(foto: Foto): Promise<Resposta> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "sem sessão" };
  const n = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 && x < 1e13 ? Math.round(x * 100) / 100 : 0;
  };
  const { erro } = await rpc("carteira_gravar_foto", {
    p_dono: dono,
    p_foto: {
      data: hojeSP(),
      acoes_investido: n(foto?.acoes?.[0]), acoes_saldo: n(foto?.acoes?.[1]),
      cripto_investido: n(foto?.cripto?.[0]), cripto_saldo: n(foto?.cripto?.[1]),
      tesouro_investido: n(foto?.tesouro?.[0]), tesouro_saldo: n(foto?.tesouro?.[1]),
      etfs_investido: n(foto?.etfs?.[0]), etfs_saldo: n(foto?.etfs?.[1]),
    },
  });
  return erro ? { ok: false, erro } : { ok: true, dados: undefined };
}

/**
 * Fechamentos mensais de um ativo a partir de um mês (AAAA-MM), para o gráfico depois de uma compra com data passada.
 * São dados de mercado públicos; pede login só para o portal não virar uma fonte aberta de consultas.
 */
export async function historicoDoAtivo(classe: Classe, ativo: string, desde: string): Promise<HistoricoMensal | null> {
  if (!(await donoLogado())) return null;
  if (!CLASSES_OK.has(classe) || typeof desde !== "string" || !/^\d{4}-\d{2}$/.test(desde)) return null;
  const nome = classe === "tesouro" ? String(ativo ?? "").trim() : String(ativo ?? "").trim().toUpperCase();
  if (!nome || !(await ativoExiste(classe, nome))) return null;
  return buscarHistorico([{ classe, ativo: nome, desde }], hojeSP(), 8000);
}
