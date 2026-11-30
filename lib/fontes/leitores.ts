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

type LinhaTesouro = { tipo: string; vencimento: string; taxaCompra: number };

/** Lê o CSV inteiro e devolve só as linhas da data-base mais recente. */
export function lerCsvTesouro(texto: string): { dataBase: string; linhas: LinhaTesouro[] } {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/);
  const cab = (linhas[0] ?? "").split(";").map(normalizar);
  const col = (...nomes: string[]) => cab.findIndex((h) => nomes.some((n) => h === n || h.startsWith(n)));
  const iTipo = col("tipo titulo");
  const iVenc = col("data vencimento");
  const iBase = col("data base");
  const iTaxa = col("taxa compra manha", "taxa compra");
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
    arr.push({ tipo: (c[iTipo] ?? "").trim(), vencimento: venc, taxaCompra: numeroBR(c[iTaxa] ?? "") });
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
