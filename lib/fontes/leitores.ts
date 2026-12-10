/**
 * Leitores puros: recebem a resposta crua de cada fonte e devolvem os dados no formato do portal.
 * Não fazem rede, então podem ser testados com as respostas gravadas em fixtures/.
 */
import { XMLParser } from "fast-xml-parser";
import { capitalizar, isoDeBR, normalizar, numero, numeroBR } from "../formatos";
import type { AcaoRanking, ItemTicker, Noticia, Tema, TituloTesouro } from "../tipos";

/* ---------------- HG Brasil: GET https://api.hgbrasil.com/finance?key=... ---------------- */

type HgValor = { points?: number | null; variation?: number | null; buy?: number | null; last?: number | null; format?: string[] };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function lerHgFinance(json: unknown): ItemTicker[] {
  const j = json as { valid_key?: boolean; results?: Record<string, Record<string, HgValor>> };
  if (!j || typeof j !== "object" || !j.results) throw new Error("HG Brasil: resposta sem 'results'");
  if (j.valid_key === false) throw new Error("HG Brasil: chave inválida");
  const s = j.results.stocks ?? {};
  const c = j.results.currencies ?? {};
  const b = j.results.bitcoin ?? {};

  const indice = (nome: string, v: HgValor | undefined, dec: number, sufixo = ""): ItemTicker | null => {
    if (!v) return null;
    const pts = num(v.points);
    const variacao = num(v.variation);
    if (pts === null && variacao === null) return null;
    return { nome, valor: pts !== null ? `${numero(pts, dec)}${sufixo}` : "", variacao, periodo: "dia" };
  };

  const itens: (ItemTicker | null)[] = [
    indice("Ibovespa", s.IBOVESPA, 0, " pts"),
    indice("Nasdaq", s.NASDAQ, 2),
    indice("Dow Jones", s.DOWJONES, 2),
  ];

  const usd = c.USD;
  if (usd && num(usd.buy) !== null) {
    itens.push({ nome: "Dólar", valor: `R$ ${numero(usd.buy as number, 4)}`, variacao: num(usd.variation), periodo: "dia" });
  }

  // Bitcoin em dólar (blockchain.info); se não vier, em reais.
  const bc = b.blockchain_info;
  if (bc && num(bc.last) !== null && (bc.format?.[0] ?? "USD") === "USD") {
    itens.push({ nome: "Bitcoin", valor: `US$ ${numero(bc.last as number, 0)}`, variacao: num(bc.variation), periodo: "dia" });
  } else if (c.BTC && num(c.BTC.buy) !== null) {
    itens.push({ nome: "Bitcoin", valor: `R$ ${numero(c.BTC.buy as number, 0)}`, variacao: num(c.BTC.variation), periodo: "dia" });
  }

  const ok = itens.filter((x): x is ItemTicker => x !== null);
  if (ok.length === 0) throw new Error("HG Brasil: nenhum ativo reconhecido na resposta");
  return ok;
}

/* ---------------- B3: carteira do dia do Ibovespa (GetPortfolioDay) ---------------- */

export function lerCarteiraB3(json: unknown): Map<string, string> {
  const j = json as { results?: { cod?: string; asset?: string }[] };
  const lista = Array.isArray(j?.results) ? j.results : [];
  const mapa = new Map<string, string>();
  for (const r of lista) {
    if (!r?.cod) continue;
    const nome = String(r.asset ?? r.cod).trim();
    mapa.set(String(r.cod).trim().toUpperCase(), nome === nome.toUpperCase() ? capitalizar(nome) : nome);
  }
  if (mapa.size < 40) throw new Error(`B3: carteira com só ${mapa.size} ações`);
  return mapa;
}

/* ---------------- brapi: GET https://brapi.dev/api/quote/list ---------------- */

export type AcaoLista = { ticker: string; nome: string; preco: number | null; variacao: number };

export function lerBrapiLista(json: unknown): AcaoLista[] {
  const j = json as { stocks?: { stock?: string; name?: string; close?: number; change?: number }[] };
  if (!Array.isArray(j?.stocks)) throw new Error("brapi: resposta sem 'stocks'");
  return j.stocks
    .filter((s) => s?.stock && typeof s.change === "number" && Number.isFinite(s.change))
    .map((s) => ({
      ticker: String(s.stock).toUpperCase(),
      nome: String(s.name ?? s.stock),
      preco: num(s.close),
      variacao: s.change as number,
    }));
}

/** Cruza a lista da brapi com a carteira do Ibovespa e devolve as 10 maiores altas e baixas. */
export function montarRankings(lista: AcaoLista[], carteira: Map<string, string>, n = 10, nomes?: Map<string, string>) {
  const vistos = new Set<string>();
  const doIndice: AcaoRanking[] = [];
  for (const a of lista) {
    if (!carteira.has(a.ticker) || vistos.has(a.ticker)) continue;
    vistos.add(a.ticker);
    const nome = nomes?.get(a.ticker) ?? (a.nome && a.nome.toUpperCase() !== a.ticker ? a.nome : carteira.get(a.ticker)!);
    doIndice.push({ ...a, nome });
  }
  if (doIndice.length < n) throw new Error(`brapi: só ${doIndice.length} ações do Ibovespa na lista`);
  const ord = [...doIndice].sort((x, y) => y.variacao - x.variacao);
  return { altas: ord.slice(0, n), baixas: ord.slice(-n).reverse(), cobertura: doIndice.length };
}

/* ---------------- Tesouro Transparente: precotaxatesourodireto.csv ---------------- */

type LinhaTesouro = { tipo: string; vencimento: string; taxaCompra: number; puVenda: number; puBase: number };

/** Lê o CSV inteiro e devolve só as linhas da data-base mais recente. */
export function lerCsvTesouro(texto: string): { dataBase: string; linhas: LinhaTesouro[] } {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/);
  const cab = (linhas[0] ?? "").split(";").map(normalizar);
  const col = (...nomes: string[]) => cab.findIndex((h) => nomes.some((n) => h === n || h.startsWith(n)));
  const iTipo = col("tipo titulo");
  const iVenc = col("data vencimento");
  const iBase = col("data base");
  const iTaxa = col("taxa compra manha", "taxa compra");
  const iPuVenda = col("pu venda manha", "pu venda");
  const iPuBase = col("pu base manha", "pu base");
  if ([iTipo, iVenc, iBase, iTaxa].some((i) => i < 0)) throw new Error("Tesouro: cabeçalho do CSV não reconhecido");

  let maior = "";
  const porData = new Map<string, LinhaTesouro[]>();
  for (let k = 1; k < linhas.length; k++) {
    const l = linhas[k];
    if (!l) continue;
    const c = l.split(";");
    const base = isoDeBR(c[iBase] ?? "");
    const venc = isoDeBR(c[iVenc] ?? "");
    if (!base || !venc) continue;
    if (base < maior) continue; // só interessa a data mais recente
    if (base > maior) {
      maior = base;
      porData.clear();
    }
    const arr = porData.get(base) ?? [];
    arr.push({
      tipo: (c[iTipo] ?? "").trim(),
      vencimento: venc,
      taxaCompra: numeroBR(c[iTaxa] ?? ""),
      puVenda: iPuVenda >= 0 ? numeroBR(c[iPuVenda] ?? "") : NaN,
      puBase: iPuBase >= 0 ? numeroBR(c[iPuBase] ?? "") : NaN,
    });
    porData.set(base, arr);
  }
  if (!maior) throw new Error("Tesouro: CSV sem linhas válidas");
  return { dataBase: maior, linhas: porData.get(maior) ?? [] };
}

const TIPOS: { tipo: TituloTesouro["tipo"]; nome: string; rotulo: (ano: number) => string; taxa: (t: number) => string }[] = [
  { tipo: "selic", nome: "tesouro selic", rotulo: (a) => `Tesouro Selic ${a}`, taxa: (t) => `Selic + ${numero(t, 4)}%` },
  { tipo: "prefixado", nome: "tesouro prefixado", rotulo: (a) => `Prefixado ${a}`, taxa: (t) => `${numero(t, 2)}%` },
  { tipo: "ipca", nome: "tesouro ipca+", rotulo: (a) => `IPCA+ ${a}`, taxa: (t) => `IPCA + ${numero(t, 2)}%` },
  // O Renda+ "2065" vence em 2084: o nome usa o ano de início da renda, 19 anos antes.
  { tipo: "renda", nome: "tesouro renda+ aposentadoria extra", rotulo: (a) => `Renda+ ${a - 19}`, taxa: (t) => `IPCA + ${numero(t, 2)}%` },
];

/**
 * Títulos mostrados no portal, na ordem. Atualize quando o Tesouro mudar os títulos à venda
 * (normalmente em janeiro). Se algum tipo ficar sem título, entra a regra de reserva abaixo.
 */
export const TESOURO_PREFERIDOS = [
  "Tesouro Selic 2031",
  "Prefixado 2029",
  "Prefixado 2032",
  "IPCA+ 2032",
  "IPCA+ 2040",
  "IPCA+ 2050",
  "Renda+ 2065",
];

/** Reserva: quantos títulos de cada tipo entram (os de vencimento mais longo). */
const RESERVA: Record<TituloTesouro["tipo"], number> = { selic: 1, prefixado: 2, ipca: 3, renda: 1 };

/**
 * Escolhe os títulos principais: os da lista acima que existirem no arquivo do dia e,
 * para cada tipo (Selic, Prefixado, IPCA+, Renda+) que ficar de fora, os mais longos à venda.
 * Assim a coluna sempre mostra os quatro tipos, sem encher de títulos curtos de um tipo só.
 */
export function selecionarPrincipais(linhas: LinhaTesouro[], preferidos: string[] = TESOURO_PREFERIDOS): TituloTesouro[] {
  const porTipo = new Map<TituloTesouro["tipo"], TituloTesouro[]>();
  for (const t of TIPOS) {
    const doTipo = linhas
      .filter((l) => normalizar(l.tipo) === t.nome && Number.isFinite(l.taxaCompra) && l.taxaCompra > 0)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
      .map((l) => ({ nome: t.rotulo(Number(l.vencimento.slice(0, 4))), tipo: t.tipo, vencimento: l.vencimento, taxa: t.taxa(l.taxaCompra) }));
    porTipo.set(t.tipo, doTipo);
  }
  const todos = [...porTipo.values()].flat();
  const escolhidos = preferidos.map((n) => todos.find((t) => t.nome === n)).filter((t): t is TituloTesouro => Boolean(t));
  for (const t of TIPOS) {
    if (escolhidos.some((e) => e.tipo === t.tipo)) continue;
    escolhidos.push(...(porTipo.get(t.tipo) ?? []).slice(-RESERVA[t.tipo]));
  }
  if (escolhidos.length === 0) throw new Error("Tesouro: nenhum título principal à venda na data mais recente");
  const ordem = TIPOS.map((t) => t.tipo);
  return escolhidos.sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || a.vencimento.localeCompare(b.vencimento));
}

/* ---------------- Portfolio: catálogo de títulos, lista completa da B3 e cripto ---------------- */

export type TituloCatalogo = { id: string; nome: string; vencimento: string; pu: number };

/** Nome que o investidor reconhece: "Tesouro IPCA+ 2035", "Tesouro Renda+ 2065" (vence em 2084). */
export function nomeTitulo(tipo: string, vencimento: string): string {
  const ano = Number(vencimento.slice(0, 4));
  const t = normalizar(tipo);
  if (t.startsWith("tesouro renda+")) return `Tesouro Renda+ ${ano - 19}`;
  if (t.startsWith("tesouro educa+")) return `Tesouro Educa+ (vence em ${vencimento.slice(8, 10)}/${vencimento.slice(5, 7)}/${ano})`;
  return `${tipo.trim()} ${ano}`;
}

/** Todos os títulos do arquivo do dia, com o preço de resgate (PU de venda), para valorizar a carteira. */
export function catalogoTesouro(linhas: LinhaTesouro[]): TituloCatalogo[] {
  return linhas
    .map((l) => {
      const pu = Number.isFinite(l.puVenda) && l.puVenda > 0 ? l.puVenda : l.puBase;
      return { id: `${l.tipo.trim()}|${l.vencimento}`, nome: nomeTitulo(l.tipo, l.vencimento), vencimento: l.vencimento, pu };
    })
    .filter((t) => Number.isFinite(t.pu) && t.pu > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR") || a.vencimento.localeCompare(b.vencimento));
}

export type AtivoB3 = { ticker: string; nome: string; preco: number; variacaoDia: number | null; tipo: string; subTipo: string };

/** Uma página de GET https://brapi.dev/api/quote/list (ações, FIIs, BDRs e ETFs). */
export function lerBrapiPagina(json: unknown): { ativos: AtivoB3[]; temMais: boolean } {
  const j = json as { stocks?: unknown; hasNextPage?: boolean };
  if (!Array.isArray(j?.stocks)) throw new Error("brapi: resposta sem 'stocks'");
  const ativos: AtivoB3[] = [];
  for (const it of j.stocks as Record<string, unknown>[]) {
    const ticker = typeof it.stock === "string" ? it.stock.trim().toUpperCase() : "";
    const preco = typeof it.close === "number" ? it.close : NaN;
    if (!/^[A-Z0-9]{4,7}$/.test(ticker) || !Number.isFinite(preco) || preco <= 0) continue;
    ativos.push({
      ticker,
      nome: typeof it.name === "string" ? it.name : ticker,
      preco,
      variacaoDia: typeof it.change === "number" ? it.change : null,
      tipo: typeof it.type === "string" ? it.type : "",
      subTipo: typeof it.subType === "string" ? it.subType : "",
    });
  }
  return { ativos, temMais: j.hasNextPage === true };
}

/** GET https://api.coingecko.com/api/v3/simple/price?ids=…&vs_currencies=brl&include_24hr_change=true */
export function lerCoinGecko(json: unknown): Map<string, { preco: number; variacaoDia: number | null }> {
  if (!json || typeof json !== "object") throw new Error("CoinGecko: resposta vazia");
  const m = new Map<string, { preco: number; variacaoDia: number | null }>();
  for (const [id, v] of Object.entries(json as Record<string, Record<string, unknown>>)) {
    const preco = typeof v?.brl === "number" ? v.brl : NaN;
    if (!Number.isFinite(preco) || preco <= 0) continue;
    m.set(id, { preco, variacaoDia: typeof v.brl_24h_change === "number" ? v.brl_24h_change : null });
  }
  if (m.size === 0) throw new Error("CoinGecko: nenhum preço em reais");
  return m;
}

/** Top de criptos por valor de mercado (CoinGecko /coins/markets em reais). */
export type CriptoTop = { rank: number; id: string; simbolo: string; nome: string; preco: number; variacaoDia: number | null; marketCap: number };

export function lerCoinGeckoMercado(json: unknown, limite = 10): CriptoTop[] {
  if (!Array.isArray(json)) throw new Error("CoinGecko mercados: resposta inesperada");
  const lista: CriptoTop[] = [];
  for (const v of json as Record<string, unknown>[]) {
    const preco = Number(v?.current_price);
    const marketCap = Number(v?.market_cap);
    if (typeof v?.id !== "string" || !Number.isFinite(preco) || preco <= 0 || !Number.isFinite(marketCap) || marketCap <= 0) continue;
    const varDia = Number(v.price_change_percentage_24h);
    lista.push({
      rank: Number(v.market_cap_rank) || 0,
      id: v.id,
      simbolo: String(v.symbol ?? "").toUpperCase(),
      nome: String(v.name ?? v.id),
      preco,
      variacaoDia: v.price_change_percentage_24h === null || !Number.isFinite(varDia) ? null : varDia,
      marketCap,
    });
  }
  if (lista.length === 0) throw new Error("CoinGecko mercados: lista vazia");
  return lista.sort((a, b) => b.marketCap - a.marketCap).slice(0, limite).map((c, i) => ({ ...c, rank: c.rank || i + 1 }));
}

/** Dólar PTAX (venda) do Banco Central: a última cotação até a data pedida (fim de semana e feriado usam o dia útil anterior). */
export function lerPtax(json: unknown, ate: string): { data: string; dolar: number } {
  const valores = (json as { value?: unknown })?.value;
  if (!Array.isArray(valores)) throw new Error("PTAX: resposta inesperada");
  let melhor: { data: string; dolar: number } | null = null;
  for (const v of valores as Record<string, unknown>[]) {
    const dolar = Number(v?.cotacaoVenda);
    const data = String(v?.dataHoraCotacao ?? "").slice(0, 10);
    if (!Number.isFinite(dolar) || dolar <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(data) || data > ate) continue;
    if (!melhor || data >= melhor.data) melhor = { data, dolar };
  }
  if (!melhor) throw new Error("PTAX: sem cotação no período");
  return melhor;
}

/* ---------------- RSS (InfoMoney, Money Times) ---------------- */

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’" };
export function limparHtml(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

const resumir = (s: string, max = 220) => (s.length <= max ? s : s.slice(0, s.lastIndexOf(" ", max - 1)).replace(/[,;:.\s]+$/, "") + "…");

const REGRAS: [Tema, RegExp][] = [
  ["Cripto", /\b(bitcoin|cripto|ethereum|blockchain)/],
  ["Câmbio", /\b(dolar|cambio|real se|moeda|euro)\b/],
  ["Renda fixa", /\b(tesouro|selic|juros|copom|cdb|renda fixa|di futuro|treasur)/],
  ["Bolsa", /\b(ibovespa|acoes|acao|bolsa|b3|dividend|[a-z]{4}\d{1,2}\b)/],
];
export function classificar(texto: string): Tema {
  const t = normalizar(texto);
  for (const [tema, re] of REGRAS) if (re.test(t)) return tema;
  return "Economia";
}

const parser = new XMLParser({ ignoreAttributes: true, processEntities: false, trimValues: true, cdataPropName: false });

/** Assuntos que não são de mercado e às vezes aparecem nos feeds gerais. */
const FORA_DO_TEMA = /\b(loterias?|quina|mega-?sena|lotofacil|lotomania|dupla sena|timemania|dia de sorte|super sete|futebol|jogador|bbb|horoscopo|novela)\b/;

export function lerRss(xml: string, fonte: string, opcoes: { categorias?: string[] } = {}): Noticia[] {
  const doc = parser.parse(xml);
  const bruto = doc?.rss?.channel?.item;
  const itens: Record<string, unknown>[] = Array.isArray(bruto) ? bruto : bruto ? [bruto] : [];
  if (itens.length === 0) throw new Error(`RSS ${fonte}: nenhum item`);
  const aceitas = opcoes.categorias?.map(normalizar);
  const lidas = itens
    .filter((it) => {
      const cats = ([] as unknown[]).concat(it.category ?? []).map((c) => normalizar(limparHtml(String(c))));
      if (FORA_DO_TEMA.test(normalizar(`${limparHtml(String(it.title ?? ""))} ${cats.join(" ")}`))) return false;
      return !aceitas || cats.some((c) => aceitas.includes(c));
    })
    .map((it) => {
      const titulo = limparHtml(String(it.title ?? ""));
      const link = String(it.link ?? "").trim();
      const resumo = resumir(limparHtml(String(it.description ?? "")));
      const d = it.pubDate ? new Date(String(it.pubDate)) : null;
      return {
        titulo,
        link,
        fonte,
        data: d && !Number.isNaN(d.getTime()) ? d.toISOString() : null,
        resumo,
        tema: classificar(`${titulo} ${resumo}`),
      } satisfies Noticia;
    })
    .filter((n) => n.titulo && /^https?:\/\//.test(n.link));
  if (lidas.length === 0) throw new Error(`RSS ${fonte}: nenhum item de mercado`);
  return lidas;
}

/* ---------------- Histórico mensal do Portfolio ---------------- */

/**
 * Tesouro Transparente (mesmo CSV): preço de resgate (PU de venda) de cada título no último dia útil de cada mês,
 * desde `desde` (AAAA-MM-DD). As datas do arquivo servem de calendário: o último dia útil de cada mês é a maior
 * data-base daquele mês.
 */
export function mensaisTesouro(texto: string, desde: string): { precos: Record<string, Record<string, number>>; fimDeMes: Record<string, string> } {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/);
  const cab = (linhas[0] ?? "").split(";").map(normalizar);
  const col = (...nomes: string[]) => cab.findIndex((h) => nomes.some((n) => h === n || h.startsWith(n)));
  const iTipo = col("tipo titulo");
  const iVenc = col("data vencimento");
  const iBase = col("data base");
  const iPuVenda = col("pu venda manha", "pu venda");
  const iPuBase = col("pu base manha", "pu base");
  if ([iTipo, iVenc, iBase].some((i) => i < 0) || (iPuVenda < 0 && iPuBase < 0)) throw new Error("Tesouro: cabeçalho do CSV não reconhecido");
  const fimDeMes: Record<string, string> = {};
  const ultimo = new Map<string, { data: string; pu: number }>(); // "id\tmês" → maior data do mês
  for (let k = 1; k < linhas.length; k++) {
    const c = linhas[k]?.split(";");
    if (!c || c.length < 3) continue;
    const base = isoDeBR(c[iBase] ?? "");
    const venc = isoDeBR(c[iVenc] ?? "");
    if (!base || !venc || base < desde) continue;
    const mes = base.slice(0, 7);
    if (!fimDeMes[mes] || base > fimDeMes[mes]) fimDeMes[mes] = base;
    const puV = iPuVenda >= 0 ? numeroBR(c[iPuVenda] ?? "") : NaN;
    const pu = Number.isFinite(puV) && puV > 0 ? puV : iPuBase >= 0 ? numeroBR(c[iPuBase] ?? "") : NaN;
    if (!Number.isFinite(pu) || pu <= 0) continue;
    const chave = `${(c[iTipo] ?? "").trim()}|${venc}\t${mes}`;
    const atual = ultimo.get(chave);
    if (!atual || base > atual.data) ultimo.set(chave, { data: base, pu });
  }
  const precos: Record<string, Record<string, number>> = {};
  for (const [chave, v] of ultimo) {
    const [id, mes] = chave.split("\t");
    (precos[id] ??= {})[mes] = v.pu;
  }
  return { precos, fimDeMes };
}

const ascii = (b: Uint8Array, ini: number, n: number) => String.fromCharCode(...b.subarray(ini, ini + n));

/**
 * Série histórica da B3 (COTAHIST, layout de posições fixas): fechamento (PREULT ÷ FATCOT) de cada código
 * do mercado à vista (TPMERC 010: ações, units, ETFs, FIIs, BDRs) no último pregão em que negociou dentro do arquivo.
 * Também devolve a data do último pregão do arquivo.
 */
export function lerCotahist(b: Uint8Array): { data: string | null; fechamentos: Record<string, number> } {
  const vistos = new Map<string, { data: string; preco: number }>();
  let maior = "";
  for (let ini = 0; ini < b.length; ) {
    let fim = b.indexOf(10, ini);
    if (fim < 0) fim = b.length;
    // "01" (registro de cotação) e TPMERC "010" (à vista)
    if (fim - ini >= 245 && b[ini] === 48 && b[ini + 1] === 49 && b[ini + 24] === 48 && b[ini + 25] === 49 && b[ini + 26] === 48) {
      const d = ascii(b, ini + 2, 8);
      const data = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      const ticker = ascii(b, ini + 12, 12).trim();
      const fator = Number(ascii(b, ini + 210, 7)) || 1;
      const preco = Number(ascii(b, ini + 108, 13)) / 100 / fator;
      if (/^[A-Z0-9]{4,7}$/.test(ticker) && Number.isFinite(preco) && preco > 0) {
        const antes = vistos.get(ticker);
        if (!antes || data >= antes.data) vistos.set(ticker, { data, preco });
        if (data > maior) maior = data;
      }
    }
    ini = fim + 1;
  }
  const fechamentos: Record<string, number> = {};
  for (const [t, v] of vistos) fechamentos[t] = v.preco;
  return { data: maior || null, fechamentos };
}

/** Binance, GET /api/v3/klines (interval=1d): dia (UTC, AAAA-MM-DD) → preço de fechamento. */
export function lerKlinesBinance(json: unknown): Map<string, number> {
  if (!Array.isArray(json)) throw new Error("Binance: resposta inesperada");
  const out = new Map<string, number>();
  for (const k of json) {
    if (!Array.isArray(k) || typeof k[0] !== "number") continue;
    const fechamento = Number(k[4]);
    if (Number.isFinite(fechamento) && fechamento > 0) out.set(new Date(k[0]).toISOString().slice(0, 10), fechamento);
  }
  return out;
}
