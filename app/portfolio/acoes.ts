"use server";

/**
 * Ações do Portfolio que rodam no servidor. O navegador nunca vê o código anônimo da carteira
 * nem as chaves: ele manda o formulário, o servidor confere o login, calcula o código e chama o banco.
 */
import { ativoExiste, donoDe, faltaConfigurar, precoMercado, rpc } from "@/lib/carteira-servidor";
import { conferirComCarteira, LOTE, ordemDeGravacao, validarImportada, valoresCripto, type OperacaoImportada } from "@/lib/importacao";
import { obterPtax } from "@/lib/dados";
import type { HistoricoMensal } from "@/lib/fechamento";
import { buscarHistorico } from "@/lib/historico";
import { LIMITE_OPERACOES, posicoesDeOperacoes, precoCripto, validarOperacao, type FormOperacao, type Operacao } from "@/lib/operacoes";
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

/** Operações gravadas da carteira (o banco é a fonte da verdade para classe, ativo e tipo). */
async function lerOperacoes(dono: string): Promise<Operacao[] | null> {
  const { data, erro } = await rpc<{ operacoes: Record<string, unknown>[] }>("carteira_ler", { p_dono: dono, p_desde: hojeSP() });
  if (erro || !data) return null;
  const n = (v: unknown) => Number(v) || 0;
  return data.operacoes.map((o) => ({
    id: String(o.id), classe: o.classe as Classe, ativo: String(o.ativo), tipo: o.tipo === "venda" ? "venda" : "compra",
    data: String(o.data), quantidade: n(o.quantidade), preco: n(o.preco), taxas: n(o.taxas),
    preco_usd: o.preco_usd === null ? null : n(o.preco_usd), dolar: o.dolar === null ? null : n(o.dolar),
  }));
}

/**
 * Edita data, quantidade, preço (ou valor em US$) e taxas de uma operação. O ativo e o tipo nunca mudam.
 * Confere a carteira inteira com a mudança antes de gravar; depois grava a nova e apaga a antiga numa ordem
 * que nunca deixa uma venda maior que a posição (compra: inclui e apaga; venda: apaga e inclui),
 * desfazendo o primeiro passo se o segundo falhar.
 */
export async function editarOperacao(id: string, form: FormOperacao): Promise<{ ok: true; dados: Operacao } | { ok: false; erro: string; restaurada?: Operacao }> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo para salvar." };
  if (!/^[0-9a-f-]{36}$/i.test(String(id)) || !form) return { ok: false, erro: "Operação inválida." };
  const ops = await lerOperacoes(dono);
  if (!ops) return { ok: false, erro: "Não foi possível salvar agora. Tente de novo." };
  const antiga = ops.find((o) => o.id === id);
  if (!antiga) return { ok: false, erro: "Esta operação não existe mais. Atualize a página." };

  const hoje = hojeSP();
  const v = validarOperacao({ ...form, classe: antiga.classe, ativo: antiga.ativo, tipo: antiga.tipo }, () => true, hoje);
  if (!v.ok) return { ok: false, erro: Object.values(v.erros)[0] ?? "Confira os campos." };
  const d = v.dados;
  let preco = d.preco;
  let precoUsd: number | null = null;
  let dolar: number | null = null;
  if (antiga.classe === "cripto") {
    const ptax = await obterPtax(d.data);
    if (!ptax) return { ok: false, erro: "Não consegui a cotação do dólar (PTAX) agora. Tente de novo em alguns minutos." };
    dolar = ptax.dolar;
    ({ preco, preco_usd: precoUsd } = precoCripto(d.valor_usd!, d.quantidade, dolar));
  }
  const nova: Operacao = { ...antiga, data: d.data, quantidade: d.quantidade, preco, taxas: antiga.classe === "acoes" || antiga.classe === "etfs" ? d.taxas : 0, preco_usd: precoUsd, dolar };
  const teste = posicoesDeOperacoes(ops.map((o) => (o.id === id ? nova : o)));
  if (!teste.ok) return { ok: false, erro: antiga.tipo === "compra"
    ? "Com essa mudança, uma venda depois desta compra fica maior que a quantidade em carteira. Confira as operações."
    : "A venda fica maior que a quantidade que você tinha nessa data. Confira as operações." };

  const mercado = await precoMercado(antiga.classe, antiga.ativo);
  const incluir = (o: Operacao) => rpc<string>("carteira_incluir_operacao", {
    p_dono: dono, p_classe: o.classe, p_ativo: o.ativo, p_tipo: o.tipo, p_data: o.data,
    p_quantidade: o.quantidade, p_preco: o.preco, p_taxas: o.taxas, p_preco_usd: o.preco_usd ?? null, p_dolar: o.dolar ?? null,
    p_preco_mercado: o.data < hoje ? mercado : null,
  });
  const apagar = (opId: string) => rpc("carteira_apagar_operacao", { p_dono: dono, p_id: opId, p_preco_mercado: mercado });
  const falhou = { ok: false as const, erro: "Não foi possível salvar agora. Tente de novo." };

  if (antiga.tipo === "compra") {
    const r = await incluir(nova);
    if (r.erro || !r.data) return { ok: false, erro: mensagem(r.erro ?? "") };
    const a = await apagar(id);
    if (a.erro) {
      await apagar(String(r.data)); // desfaz: volta a ficar só a operação antiga
      return falhou;
    }
    return { ok: true, dados: { ...nova, id: String(r.data) } };
  }
  const a = await apagar(id);
  if (a.erro) return falhou;
  const r = await incluir(nova);
  if (r.erro || !r.data) {
    const volta = await incluir(antiga); // desfaz: regrava a venda antiga
    if (volta.erro || !volta.data) {
      console.error(`[portfolio] editar: não consegui regravar a venda antiga: ${volta.erro}`);
      return { ok: false, erro: "Não foi possível salvar, e a venda antiga não pôde ser regravada. Atualize a página e registre a venda de novo." };
    }
    // A venda antiga voltou com um código novo: a tela troca o código para continuar editando e apagando
    return { ok: false, erro: mensagem(r.erro ?? ""), restaurada: { ...antiga, id: String(volta.data) } };
  }
  return { ok: true, dados: { ...nova, id: String(r.data) } };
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

/**
 * Importação por planilha: grava um lote (até LOTE linhas), em ordem de data. O navegador manda os lotes
 * em ordem; o servidor confere tudo de novo (ativos, números, repetidas e vendas) antes de gravar.
 * Linhas que já estão na carteira são puladas, então reenviar o mesmo arquivo não duplica nada.
 */
export async function importarOperacoes(lote: OperacaoImportada[]): Promise<{ ok: true; gravadas: number; repetidas: number } | { ok: false; erro: string; gravadas: number }> {
  const dono = await donoLogado();
  if (!dono) return { ok: false, erro: "Sua sessão expirou. Entre de novo e importe o arquivo outra vez (o que já entrou não se repete).", gravadas: 0 };
  if (!Array.isArray(lote) || lote.length === 0 || lote.length > LOTE) return { ok: false, erro: "Lote inválido.", gravadas: 0 };

  const hoje = hojeSP();
  const ativos = new Map<string, boolean>();
  for (const op of lote) {
    const k = `${op?.classe}|${op?.ativo}`;
    if (!ativos.has(k)) ativos.set(k, CLASSES_OK.has(op?.classe) && typeof op?.ativo === "string" && op.ativo.length <= 80 && (await ativoExiste(op.classe, op.ativo)));
  }
  for (const op of lote) {
    const e = validarImportada(op, (c, a) => ativos.get(`${c}|${a}`) === true, hoje);
    if (e) return { ok: false, erro: e, gravadas: 0 };
  }

  const ops = await lerOperacoes(dono);
  if (!ops) return { ok: false, erro: "Não foi possível importar agora. Tente de novo.", gravadas: 0 };
  const conf = conferirComCarteira(lote, ops);
  const venda = conf.find((c) => c.situacao === "erro");
  if (venda) return { ok: false, erro: venda.motivo ?? "Confira as vendas da planilha.", gravadas: 0 };
  const novas = ordemDeGravacao(lote.map((op, i) => ({ op, i })).filter(({ i }) => conf[i].situacao === "pronta"));
  if (ops.length + novas.length > LIMITE_OPERACOES) return { ok: false, erro: `Limite de ${LIMITE_OPERACOES.toLocaleString("pt-BR")} operações na carteira.`, gravadas: 0 };

  const ptax = new Map<string, number | null>();
  const mercado = new Map<string, number | null>();
  let gravadas = 0;
  for (const { op } of novas) {
    let preco = op.preco;
    let precoUsd: number | null = null;
    let dolar: number | null = null;
    if (op.classe === "cripto") {
      if (!ptax.has(op.data)) ptax.set(op.data, (await obterPtax(op.data))?.dolar ?? null);
      dolar = ptax.get(op.data) ?? null;
      if (!dolar) return { ok: false, erro: "Não consegui a cotação do dólar (PTAX) agora. Importe o arquivo de novo em alguns minutos (o que já entrou não se repete).", gravadas };
      ({ preco, preco_usd: precoUsd } = valoresCripto(op, dolar));
    }
    const k = `${op.classe}|${op.ativo}`;
    if (op.data < hoje && !mercado.has(k)) mercado.set(k, await precoMercado(op.classe, op.ativo));
    const { data: id, erro } = await rpc<string>("carteira_incluir_operacao", {
      p_dono: dono, p_classe: op.classe, p_ativo: op.ativo, p_tipo: op.tipo, p_data: op.data,
      p_quantidade: op.quantidade, p_preco: preco, p_taxas: op.taxas, p_preco_usd: precoUsd, p_dolar: dolar,
      p_preco_mercado: op.data < hoje ? mercado.get(k) ?? null : null,
    });
    if (erro || !id) return { ok: false, erro: mensagem(erro ?? ""), gravadas };
    gravadas++;
  }
  return { ok: true, gravadas, repetidas: lote.length - novas.length };
}
