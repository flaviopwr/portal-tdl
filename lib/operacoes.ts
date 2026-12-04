/** Operações da carteira (compra e venda com data): posição, preço médio, fluxos e validação. Sem rede; testável. */
import { lerNumero, type Classe, type Posicao } from "./portfolio";
import type { Movimento } from "./patrimonio";

export type Tipo = "compra" | "venda";

export type Operacao = {
  id: string;
  classe: Classe;
  ativo: string;
  tipo: Tipo;
  /** AAAA-MM-DD */
  data: string;
  quantidade: number;
  /** Preço unitário em reais (cripto: convertido pelo dólar PTAX do dia). */
  preco: number;
  /** Corretagem, emolumentos e outras taxas da nota, em reais. */
  taxas: number;
  /** Só cripto: preço unitário em dólar e a cotação usada. */
  preco_usd?: number | null;
  dolar?: number | null;
};

/** Ações e ETFs têm taxas; cripto é informada em dólar; Tesouro só preço unitário. */
export const CAMPOS: Record<Classe, { taxas: boolean; dolar: boolean }> = {
  acoes: { taxas: true, dolar: false },
  etfs: { taxas: true, dolar: false },
  cripto: { taxas: false, dolar: true },
  tesouro: { taxas: false, dolar: false },
};

export const LIMITE_OPERACOES = 5000;

const EPS = 1e-8;

/** Ordem de cálculo: por data; no mesmo dia, compras antes das vendas. */
export function ordenar(ops: Operacao[]): Operacao[] {
  return [...ops].sort((a, b) => a.data.localeCompare(b.data) || (a.tipo === b.tipo ? 0 : a.tipo === "compra" ? -1 : 1));
}

const chave = (o: { classe: Classe; ativo: string }) => `${o.classe}|${o.ativo}`;

/**
 * Posições a partir das operações (preço médio como a Receita e as corretoras usam):
 * compra soma ao custo (quantidade × preço + taxas); venda baixa a quantidade sem mudar o preço médio.
 * Devolve erro se alguma venda passar da quantidade que havia na data.
 */
export function posicoesDeOperacoes(ops: Operacao[]): { ok: true; posicoes: Posicao[] } | { ok: false; erro: string; ativo: string } {
  const estado = new Map<string, { classe: Classe; ativo: string; q: number; custo: number }>();
  for (const o of ordenar(ops)) {
    const k = chave(o);
    const e = estado.get(k) ?? { classe: o.classe, ativo: o.ativo, q: 0, custo: 0 };
    if (o.tipo === "compra") {
      e.custo += o.quantidade * o.preco + (o.taxas || 0);
      e.q += o.quantidade;
    } else {
      if (o.quantidade > e.q + EPS) return { ok: false, erro: "A venda é maior que a quantidade que você tinha nessa data.", ativo: o.ativo };
      const pm = e.q > 0 ? e.custo / e.q : 0;
      e.q -= o.quantidade;
      e.custo = pm * e.q;
    }
    estado.set(k, e);
  }
  const posicoes: Posicao[] = [];
  for (const [k, e] of estado) {
    if (e.q <= EPS) continue;
    posicoes.push({ id: k, classe: e.classe, ativo: e.ativo, quantidade: arred(e.q, 8), preco_medio: e.custo / e.q });
  }
  return { ok: true, posicoes };
}

/**
 * Valor que entra (+) ou sai (−) da carteira, para a rentabilidade descontar dinheiro novo.
 * Operação de hoje: valor da nota (com taxas). Operação de data passada: preço de mercado de agora,
 * porque o portal acompanha a carteira a partir de quando ela é cadastrada (igual ao banco de dados).
 */
export function fluxoDaOperacao(o: Pick<Operacao, "tipo" | "data" | "quantidade" | "preco" | "taxas">, hoje: string, precoMercado: number | null): number {
  const sinal = o.tipo === "compra" ? 1 : -1;
  if (o.data >= hoje || precoMercado === null || !(precoMercado > 0)) {
    return o.tipo === "compra" ? o.quantidade * o.preco + (o.taxas || 0) : -(o.quantidade * o.preco - (o.taxas || 0));
  }
  return sinal * o.quantidade * precoMercado;
}

/** Soma movimentos do mesmo dia e classe (como o banco guarda). */
export function somarMovimento(lista: Movimento[], m: Movimento): Movimento[] {
  if (!Number.isFinite(m.valor) || Math.abs(m.valor) < 0.005) return lista;
  const i = lista.findIndex((x) => x.data === m.data && x.classe === m.classe);
  if (i < 0) return [...lista, { ...m, valor: arred(m.valor, 2) }];
  const n = [...lista];
  n[i] = { ...n[i], valor: arred(n[i].valor + m.valor, 2) };
  return n;
}

export type FormOperacao = {
  classe: Classe;
  ativo: string;
  tipo: Tipo;
  data: string;
  quantidade: string;
  /** Ações, ETFs e Tesouro: preço unitário em reais. */
  preco: string;
  taxas: string;
  /** Cripto: valor total da operação em dólares. */
  valor_usd: string;
};

export type DadosOperacao = Omit<Operacao, "id" | "preco" | "preco_usd" | "dolar"> & { preco: number; valor_usd: number | null };

type Erros = Partial<Record<"ativo" | "tipo" | "data" | "quantidade" | "preco" | "taxas" | "valor_usd", string>>;

/**
 * Confere o formulário. `existe` diz se o ativo está na lista da fonte; `hoje` é a data de São Paulo.
 * Para cripto o preço em reais é calculado depois, com o dólar PTAX do dia (preco fica 0 aqui).
 */
export function validarOperacao(f: FormOperacao, existe: (classe: Classe, ativo: string) => boolean, hoje: string):
  { ok: true; dados: DadosOperacao } | { ok: false; erros: Erros } {
  const erros: Erros = {};
  const campos = CAMPOS[f.classe];
  const ativo = f.classe === "tesouro" ? f.ativo.trim() : f.ativo.trim().toUpperCase();
  if (!ativo) erros.ativo = "Escolha o ativo.";
  else if (!existe(f.classe, ativo)) erros.ativo = f.classe === "acoes" || f.classe === "etfs" ? "Código não encontrado na B3." : "Escolha um item da lista.";
  if (f.tipo !== "compra" && f.tipo !== "venda") erros.tipo = "Escolha compra ou venda.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data) || Number.isNaN(Date.parse(`${f.data}T12:00:00Z`))) erros.data = "Informe a data da operação.";
  else if (f.data > hoje) erros.data = "A data não pode ser no futuro.";
  else if (f.data < "1990-01-01") erros.data = "Data muito antiga.";

  const q = lerNumero(f.quantidade);
  const casas = f.classe === "cripto" ? 8 : f.classe === "tesouro" ? 2 : 6;
  if (!Number.isFinite(q) || q <= 0) erros.quantidade = "Informe uma quantidade maior que zero.";
  else if (q > 1e12) erros.quantidade = "Quantidade grande demais.";
  else if (Math.abs(Number(q.toFixed(casas)) - q) > 1e-12) erros.quantidade = `Use no máximo ${casas} casas decimais.`;

  let preco = 0;
  let valorUsd: number | null = null;
  if (campos.dolar) {
    const v = lerNumero(f.valor_usd.replace(/US\$|\$/g, ""));
    if (!Number.isFinite(v) || v <= 0) erros.valor_usd = f.tipo === "venda" ? "Informe quanto você recebeu, em dólares." : "Informe quanto você pagou, em dólares.";
    else if (v > 1e12) erros.valor_usd = "Valor grande demais.";
    else valorUsd = v;
  } else {
    preco = lerNumero(f.preco);
    if (!Number.isFinite(preco) || preco <= 0) erros.preco = "Informe o preço unitário em reais.";
    else if (preco > 1e12) erros.preco = "Preço grande demais.";
  }

  let taxas = 0;
  if (campos.taxas && f.taxas.trim()) {
    taxas = lerNumero(f.taxas);
    if (!Number.isFinite(taxas) || taxas < 0) erros.taxas = "Informe as taxas em reais (ou deixe em branco).";
    else if (Number.isFinite(q) && Number.isFinite(preco) && preco > 0 && taxas > q * preco) erros.taxas = "As taxas estão maiores que o valor da operação.";
  }

  if (Object.keys(erros).length) return { ok: false, erros };
  return { ok: true, dados: { classe: f.classe, ativo, tipo: f.tipo, data: f.data, quantidade: q, preco, taxas: arred(taxas, 2), valor_usd: valorUsd } };
}

/** Converte o valor total em dólar para preço unitário em reais (e em dólar). */
export function precoCripto(valorUsd: number, quantidade: number, dolar: number): { preco: number; preco_usd: number } {
  return { preco: arred((valorUsd * dolar) / quantidade, 8), preco_usd: arred(valorUsd / quantidade, 8) };
}

/** Total da nota: compra = q × p + taxas; venda = q × p − taxas. */
export function totalOperacao(o: Pick<Operacao, "tipo" | "quantidade" | "preco" | "taxas">): number {
  return o.quantidade * o.preco + (o.tipo === "compra" ? 1 : -1) * (o.taxas || 0);
}

export function arred(v: number, casas: number): number {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}
