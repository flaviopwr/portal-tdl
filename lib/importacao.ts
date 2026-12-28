/**
 * Importação de lançamentos por planilha (CSV): uma planilha só para ações, ETFs, cripto e Tesouro Direto.
 * Sem rede e sem banco (testável). Lê o arquivo, reconhece as colunas, confere cada linha com as mesmas
 * regras do lançamento manual e compara com a carteira (linhas repetidas e vendas sem saldo).
 * O navegador usa para a prévia; o servidor usa de novo antes de gravar.
 */
import { arred, precoCripto, type Operacao, type Tipo } from "./operacoes";
import { CLASSES, lerNumero, LIMITE_POSICOES, type Classe } from "./portfolio";

export const LIMITE_LINHAS = 2000;
export const TAMANHO_MAXIMO = 1_000_000; // bytes
export const LOTE = 40; // linhas por envio ao servidor

export type Moeda = "BRL" | "USD";
export type OperacaoImportada = { classe: Classe; ativo: string; tipo: Tipo; data: string; quantidade: number; preco: number; moeda: Moeda; taxas: number };
export type Situacao = "pronta" | "repetida" | "erro";
export type LinhaImportada = {
  /** Número da linha no arquivo (o cabeçalho é a linha 1). */
  linha: number;
  /** Texto como veio no arquivo, para mostrar na prévia quando a linha tem erro. */
  texto: { data: string; classe: string; ativo: string; tipo: string; quantidade: string; preco: string };
  op: OperacaoImportada | null;
  situacao: Situacao;
  motivo?: string;
  aviso?: string;
};

type Campo = "data" | "classe" | "ativo" | "vencimento" | "tipo" | "quantidade" | "preco" | "moeda" | "taxas";
const OBRIGATORIOS: Campo[] = ["data", "classe", "ativo", "tipo", "quantidade", "preco"];

/** Colunas do modelo, na ordem. */
export const COLUNAS_MODELO = ["Data", "Tipo de investimento", "Ativo", "Vencimento", "Tipo de ordem", "Quantidade", "Preço unitário", "Moeda", "Taxas"];

/** Nomes de coluna aceitos (sem acento, minúsculas). Colunas a mais são ignoradas. */
const NOMES: Record<Campo, string[]> = {
  data: ["data", "data do lancamento", "data da operacao", "data do negocio", "data da compra"],
  classe: ["tipo de investimento", "classe", "tipo de ativo", "categoria"],
  ativo: ["ativo", "investimento", "codigo", "codigo de negociacao", "ticker", "titulo"],
  vencimento: ["vencimento", "data de vencimento", "data do vencimento"],
  tipo: ["tipo de ordem", "ordem", "operacao", "tipo de operacao", "compra venda", "compra ou venda", "tipo de movimentacao"],
  quantidade: ["quantidade", "qtd", "qtde", "quant"],
  preco: ["preco unitario", "preco", "valor unitario", "preco r$", "preco unitario r$"],
  moeda: ["moeda"],
  taxas: ["taxas", "taxa", "custos", "corretagem", "taxas r$"],
};

export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9+$|]+/g, " ").trim();

/* ---------------- Arquivo ---------------- */

/** Texto do arquivo: UTF-8 (com ou sem BOM); se não for, Windows-1252 (o CSV comum do Excel no Windows). */
export function decodificar(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}

function contarForaDeAspas(linha: string, sep: string): number {
  let n = 0;
  let aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === sep && !aspas) n++;
  }
  return n;
}

/** CSV com separador ";" (Excel em português), "," ou tabulação; aspas e quebras de linha dentro de aspas. */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const primeira = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = ([";", "\t", ","] as const).map((s) => [s, contarForaDeAspas(primeira, s)] as const).sort((a, b) => b[1] - a[1])[0][0];
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += ch;
  }
  if (campo !== "" || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

/* ---------------- Campos ---------------- */

const CLASSE_DE: [RegExp, Classe][] = [
  [/^(acao|acoes)$/, "acoes"],
  [/^etfs?$/, "etfs"],
  [/^(cripto|criptos|criptomoeda|criptomoedas|criptoativo|criptoativos)$/, "cripto"],
  [/^(tesouro|tesouro direto|titulo publico|titulos publicos)$/, "tesouro"],
];

export function lerClasse(s: string): Classe | null {
  const n = normalizar(s);
  return CLASSE_DE.find(([re]) => re.test(n))?.[1] ?? null;
}

export function lerTipo(s: string): Tipo | null {
  const n = normalizar(s);
  if (/^(compra|c|aplicacao|comprar)$/.test(n)) return "compra";
  if (/^(venda|v|resgate|vender)$/.test(n)) return "venda";
  return null;
}

export function lerMoeda(s: string): Moeda | null {
  const n = normalizar(s).replace(/\s/g, "");
  if (!n || ["r$", "brl", "real", "reais"].includes(n)) return "BRL";
  if (["us$", "usd", "$", "dolar", "dolares", "u$"].includes(n)) return "USD";
  return null;
}

/** "17/12/2026", "7/1/2026" ou "2026-12-17" → "2026-12-17". Data que não existe → null. */
export function lerData(s: string): string | null {
  const t = s.trim();
  let a: number, m: number, d: number;
  let r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (r) [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const numero = (s: string) => lerNumero(s.replace(/R\$|US\$|U\$|\$/gi, ""));

/**
 * Título do Tesouro pelo nome e pelo vencimento: "Tesouro IPCA+ 2032" + 15/08/2032 → "Tesouro IPCA+|2032-08-15".
 * Sem vencimento, usa o ano do nome (no Renda+, o nome traz o ano de início da renda, 19 anos antes do vencimento).
 */
export function idTesouro(nome: string, vencimento: string | null, ids: string[]): { id: string } | { erro: string } {
  const bruto = nome.trim();
  if (ids.includes(bruto)) return { id: bruto };
  const m = /^(.*?)\s+(\d{4})$/.exec(bruto);
  const base = normalizar(m ? m[1] : bruto);
  const ano = m ? Number(m[2]) : null;
  const doTipo = ids.filter((id) => normalizar(id.split("|")[0]) === base);
  if (!doTipo.length) return { erro: "Título não encontrado no Tesouro Direto (confira o nome ou se já venceu)." };
  if (vencimento) {
    const achou = doTipo.find((id) => id.endsWith(`|${vencimento}`));
    return achou ? { id: achou } : { erro: "Não há esse título com esse vencimento no Tesouro Direto (confira o vencimento ou se já venceu)." };
  }
  if (ano === null) return { erro: "Informe o vencimento do título." };
  const anoVenc = base.startsWith("tesouro renda+") ? ano + 19 : ano;
  const achados = doTipo.filter((id) => id.endsWith(`|${anoVenc}`) || id.split("|")[1]?.startsWith(`${anoVenc}-`));
  if (achados.length === 1) return { id: achados[0] };
  return { erro: achados.length ? "Há mais de um título com esse ano: informe o vencimento." : "Título não encontrado no Tesouro Direto (confira o ano ou se já venceu)." };
}

const CASAS: Record<Classe, number> = { acoes: 6, etfs: 6, cripto: 8, tesouro: 2 };
const CLASSES_OK = new Set<string>(CLASSES.map((c) => c.id));

/**
 * Confere uma operação já montada (também no servidor, que não confia no navegador).
 * `existe` diz se o ativo está na lista da fonte (B3, CoinGecko ou Tesouro).
 */
export function validarImportada(op: OperacaoImportada, existe: (classe: Classe, ativo: string) => boolean, hoje: string): string | null {
  if (!op || !CLASSES_OK.has(op.classe)) return "Tipo de investimento inválido.";
  if (op.tipo !== "compra" && op.tipo !== "venda") return "Tipo de ordem inválido: use Compra ou Venda.";
  if (typeof op.ativo !== "string" || !op.ativo || op.ativo.length > 80) return "Ativo inválido.";
  if (!existe(op.classe, op.ativo)) return op.classe === "acoes" || op.classe === "etfs" ? "Código não encontrado na B3." : op.classe === "cripto" ? "Moeda fora da lista do portal." : "Título não encontrado no Tesouro Direto.";
  if (typeof op.data !== "string" || lerData(op.data) !== op.data) return "Data inválida: use dd/mm/aaaa.";
  if (op.data > hoje) return "A data não pode ser no futuro.";
  if (op.data < "1990-01-01") return "Data muito antiga.";
  const q = op.quantidade;
  if (typeof q !== "number" || !Number.isFinite(q) || q <= 0) return "Informe uma quantidade maior que zero.";
  if (q > 1e12) return "Quantidade grande demais.";
  if (Math.abs(Number(q.toFixed(CASAS[op.classe])) - q) > 1e-12) return `Quantidade com mais de ${CASAS[op.classe]} casas decimais.`;
  if (typeof op.preco !== "number" || !Number.isFinite(op.preco) || op.preco <= 0) return "Informe o preço unitário.";
  if (op.preco > 1e12) return "Preço grande demais.";
  if (op.moeda !== "BRL" && op.moeda !== "USD") return "Moeda inválida: use R$ ou US$.";
  if (op.moeda === "USD" && op.classe !== "cripto") return "Só cripto aceita preço em US$; ações, ETFs e Tesouro vão em reais.";
  if (typeof op.taxas !== "number" || !Number.isFinite(op.taxas) || op.taxas < 0) return "Taxas inválidas.";
  if (op.taxas > 0 && op.classe !== "acoes" && op.classe !== "etfs") return "Taxas só valem para ações e ETFs.";
  if (op.taxas > q * op.preco) return "As taxas estão maiores que o valor da operação.";
  return null;
}

/* ---------------- Planilha → linhas ---------------- */

export type Contexto = {
  existe: (classe: Classe, ativo: string) => boolean;
  /** Ids dos títulos do Tesouro ("Tipo|AAAA-MM-DD"). */
  titulosTesouro: string[];
  hoje: string;
};

function colunas(cabecalho: string[]): Partial<Record<Campo, number>> {
  const mapa: Partial<Record<Campo, number>> = {};
  cabecalho.forEach((nome, i) => {
    const n = normalizar(nome);
    for (const [campo, nomes] of Object.entries(NOMES) as [Campo, string[]][]) {
      if (mapa[campo] === undefined && nomes.includes(n)) { mapa[campo] = i; break; }
    }
  });
  return mapa;
}

/** Lê a planilha inteira. Linhas vazias são puladas. */
export function lerPlanilha(texto: string, ctx: Contexto): { linhas: LinhaImportada[] } | { erro: string } {
  const tabela = lerCsv(texto);
  const ini = tabela.findIndex((l) => l.some((c) => c.trim()));
  if (ini < 0) return { erro: "O arquivo está vazio." };
  const mapa = colunas(tabela[ini]);
  const faltam = OBRIGATORIOS.filter((c) => mapa[c] === undefined);
  if (faltam.length) {
    const nomes: Record<Campo, string> = { data: "Data", classe: "Tipo de investimento", ativo: "Ativo", vencimento: "Vencimento", tipo: "Tipo de ordem", quantidade: "Quantidade", preco: "Preço unitário", moeda: "Moeda", taxas: "Taxas" };
    return { erro: `Não encontrei as colunas: ${faltam.map((c) => nomes[c]).join(", ")}. Use o modelo (a primeira linha precisa ter os nomes das colunas).` };
  }
  const dados = tabela.slice(ini + 1).map((celulas, i) => ({ celulas, linha: ini + i + 2 })).filter((l) => l.celulas.some((c) => c.trim()));
  if (!dados.length) return { erro: "A planilha não tem lançamentos (só o cabeçalho)." };
  if (dados.length > LIMITE_LINHAS) return { erro: `A planilha tem ${dados.length.toLocaleString("pt-BR")} lançamentos; o máximo por arquivo é ${LIMITE_LINHAS.toLocaleString("pt-BR")}. Divida em mais de um arquivo.` };

  const linhas = dados.map(({ celulas, linha }): LinhaImportada => {
    const c = (campo: Campo) => (mapa[campo] === undefined ? "" : (celulas[mapa[campo]!] ?? "").trim());
    const texto = { data: c("data"), classe: c("classe"), ativo: c("ativo"), tipo: c("tipo"), quantidade: c("quantidade"), preco: c("preco") };
    const erro = (motivo: string): LinhaImportada => ({ linha, texto, op: null, situacao: "erro", motivo });

    const classe = lerClasse(texto.classe);
    if (!classe) return erro("Tipo de investimento: use Ações, ETFs, Cripto ou Tesouro Direto.");
    const tipo = lerTipo(texto.tipo);
    if (!tipo) return erro("Tipo de ordem: use Compra ou Venda.");
    const data = lerData(texto.data);
    if (!data) return erro("Data inválida: use dd/mm/aaaa.");
    const moeda = lerMoeda(c("moeda"));
    if (!moeda) return erro("Moeda: deixe vazia ou use R$ ou US$.");

    let ativo = texto.ativo;
    if (!ativo) return erro("Informe o ativo.");
    if (classe === "tesouro") {
      const venc = c("vencimento");
      const vencimento = venc ? lerData(venc) : null;
      if (venc && !vencimento) return erro("Vencimento inválido: use dd/mm/aaaa.");
      const r = idTesouro(ativo, vencimento, ctx.titulosTesouro);
      if ("erro" in r) return erro(r.erro);
      ativo = r.id;
    } else {
      ativo = ativo.toUpperCase().replace(/\s+/g, "");
      // Mercado fracionário (BBSE3F) é o mesmo papel (BBSE3)
      if ((classe === "acoes" || classe === "etfs") && !ctx.existe(classe, ativo) && /^[A-Z0-9]{4,6}F$/.test(ativo) && ctx.existe(classe, ativo.slice(0, -1))) ativo = ativo.slice(0, -1);
    }

    const quantidade = numero(texto.quantidade);
    const preco = numero(texto.preco);
    const taxasTexto = c("taxas");
    const taxasLidas = taxasTexto ? numero(taxasTexto) : 0;
    if (!Number.isFinite(quantidade)) return erro("Quantidade inválida.");
    if (!Number.isFinite(preco)) return erro("Preço unitário inválido.");
    if (!Number.isFinite(taxasLidas)) return erro("Taxas inválidas.");
    // Taxas em Tesouro e cripto: o portal não usa (o PU e o valor em US$ já são o que você pagou)
    const semTaxas = classe !== "acoes" && classe !== "etfs";
    const taxas = semTaxas ? 0 : arred(taxasLidas, 2);
    const op: OperacaoImportada = { classe, ativo, tipo, data, quantidade, preco, moeda, taxas };
    const e = validarImportada(op, ctx.existe, ctx.hoje);
    if (e) return erro(e);
    return { linha, texto, op, situacao: "pronta", aviso: semTaxas && taxasLidas > 0 ? "Taxas ignoradas (só valem para ações e ETFs)." : undefined };
  });
  return { linhas };
}

/* ---------------- Comparação com a carteira ---------------- */

const chaveAtivo = (o: { classe: Classe; ativo: string }) => `${o.classe}|${o.ativo}`;

function mesmaOperacao(n: OperacaoImportada, e: Operacao): boolean {
  if (n.classe !== e.classe || n.ativo !== e.ativo || n.tipo !== e.tipo || n.data !== e.data) return false;
  if (Math.abs(n.quantidade - e.quantidade) > 1e-6 * Math.max(1, e.quantidade)) return false;
  const ref = n.classe === "cripto" && n.moeda === "USD" ? e.preco_usd : e.preco;
  if (ref === null || ref === undefined) return false;
  return Math.abs(n.preco - ref) <= Math.max(0.005, ref * 1e-4);
}

/** Ordem de gravação: por data; no mesmo dia, compras antes das vendas; no resto, a ordem do arquivo. */
export function ordemDeGravacao<T extends { op: OperacaoImportada }>(itens: T[]): T[] {
  return itens.map((x, i) => ({ x, i }))
    .sort((a, b) => a.x.op.data.localeCompare(b.x.op.data) || (a.x.op.tipo === b.x.op.tipo ? 0 : a.x.op.tipo === "compra" ? -1 : 1) || a.i - b.i)
    .map(({ x }) => x);
}

/**
 * Marca as linhas que já estão na carteira (mesmo ativo, data, ordem, quantidade e preço; cada lançamento
 * da carteira só conta uma vez) e as vendas maiores que a quantidade que havia na data, contando a carteira
 * e as outras linhas da planilha. Devolve, para cada operação, a situação na mesma ordem.
 */
export function conferirComCarteira(novas: (OperacaoImportada | null)[], existentes: Operacao[]): { situacao: Situacao; motivo?: string }[] {
  const res: { situacao: Situacao; motivo?: string }[] = novas.map((op) => (op ? { situacao: "pronta" } : { situacao: "erro" }));
  const livres = [...existentes];
  novas.forEach((op, i) => {
    if (!op) return;
    const j = livres.findIndex((e) => mesmaOperacao(op, e));
    if (j >= 0) { livres.splice(j, 1); res[i] = { situacao: "repetida", motivo: "Já está na carteira." }; }
  });

  type Mov = { data: string; tipo: Tipo; k: string; q: number; nova: number | null; ordem: number };
  const movs: Mov[] = [
    ...existentes.map((e, i) => ({ data: e.data, tipo: e.tipo, k: chaveAtivo(e), q: e.quantidade, nova: null, ordem: i })),
    ...novas.flatMap((op, i) => (op && res[i].situacao === "pronta" ? [{ data: op.data, tipo: op.tipo, k: chaveAtivo(op), q: op.quantidade, nova: i, ordem: existentes.length + i }] : [])),
  ].sort((a, b) => a.data.localeCompare(b.data) || (a.tipo === b.tipo ? 0 : a.tipo === "compra" ? -1 : 1) || a.ordem - b.ordem);
  const pos = new Map<string, number>();
  for (const m of movs) {
    const tem = pos.get(m.k) ?? 0;
    if (m.tipo === "compra") pos.set(m.k, tem + m.q);
    else if (m.q > tem + 1e-8) {
      if (m.nova !== null) res[m.nova] = { situacao: "erro", motivo: `Venda maior que a quantidade na data (${arred(Math.max(tem, 0), 8).toLocaleString("pt-BR")}). Faltam as compras anteriores.` };
      else pos.set(m.k, tem - m.q); // a carteira já gravada é conferida pelo banco
    } else pos.set(m.k, tem - m.q);
  }
  return res;
}

/** Prévia completa: lê a planilha e compara com a carteira. */
export function previa(texto: string, ctx: Contexto, existentes: Operacao[]): { linhas: LinhaImportada[]; erro?: string } {
  const r = lerPlanilha(texto, ctx);
  if ("erro" in r) return { linhas: [], erro: r.erro };
  const conf = conferirComCarteira(r.linhas.map((l) => l.op), existentes);
  const linhas = r.linhas.map((l, i) => (l.situacao === "pronta" && conf[i].situacao !== "pronta" ? { ...l, situacao: conf[i].situacao, motivo: conf[i].motivo } : l));
  const prontas = linhas.filter((l) => l.situacao === "pronta");
  const ativos = new Set([...existentes.map(chaveAtivo), ...prontas.map((l) => chaveAtivo(l.op!))]);
  if (ativos.size > LIMITE_POSICOES) return { linhas, erro: `Com esta planilha a carteira passaria de ${LIMITE_POSICOES} ativos, o limite do portal.` };
  return { linhas };
}

/** Preço em reais e em dólar de uma compra ou venda de cripto, pelo PTAX da data. */
export function valoresCripto(op: OperacaoImportada, dolar: number): { preco: number; preco_usd: number } {
  const valorUsd = op.moeda === "USD" ? op.quantidade * op.preco : (op.quantidade * op.preco) / dolar;
  return precoCripto(valorUsd, op.quantidade, dolar);
}

/** Conteúdo do modelo (com exemplos de cada tipo; as linhas de exemplo devem ser apagadas). */
export const MODELO_CSV = [
  COLUNAS_MODELO.join(";"),
  "12/03/2025;Ações;PETR4;;Compra;200;31,80;;4,90",
  "14/10/2025;Ações;PETR4;;Venda;50;38,20;;4,90",
  "05/02/2025;ETFs;BOVA11;;Compra;20;128,30;;0",
  "10/03/2025;Tesouro Direto;Tesouro Selic 2029;01/03/2029;Compra;1,50;16480,00;;",
  "01/07/2025;Tesouro Direto;Tesouro Prefixado 2032;01/01/2032;Compra;6,20;610,45;;",
  "18/11/2025;Cripto;BTC;;Compra;0,03;91500,00;US$;",
  "02/06/2025;Cripto;ETH;;Compra;0,5;14000,00;R$;",
].join("\r\n") + "\r\n";
