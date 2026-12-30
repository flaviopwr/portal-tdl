import { unstable_cache } from "next/cache";
import { unzipSync } from "fflate";
import { ultimoDiaUtil } from "./fechamento";
import { modo, buscarBytes, buscarJson, buscarTexto } from "./fontes/rede";
import {
  catalogoTesouro, lerBrapiLista, lerBrapiPagina, lerCarteiraB3, lerCoinGecko, lerCoinGeckoMercado, lerCotahist, lerCsvTesouro, lerKlinesBinance, lerPtax, lerHgFinance, lerRss,
  mensaisTesouro, montarRankings, selecionarPrincipais,
  type AtivoB3, type CriptoTop, type TituloCatalogo,
} from "./fontes/leitores";
import { CRIPTOS } from "./portfolio";
import { noticiasExemplo, rankingsExemplo, tesouroExemplo, tickerExemplo } from "./exemplo";
import { aplicarFechamento, fechamentoValido, lerFechamentoTesouro, sessaoAnterior, sessaoTesouro, type FechamentoTesouro } from "./tesouro-fechamento";
import type { Noticia, Noticias, Rankings, Tesouro, Ticker } from "./tipos";
import CARTEIRA_RESERVA from "./carteira-ibovespa.json";

/** Nomes curtos das empresas, para a tabela não mostrar "ITAUUNIBANCO". */
const NOMES = new Map(CARTEIRA_RESERVA.results.map((r) => [r.cod, r.asset]));

/** Tempo de cache de cada bloco, em segundos. */
export const CACHE = {
  ticker: 900, // HG Brasil atualiza a cada 15 a 45 min no pregão
  rankings: 1800, // brapi gratuita tem cerca de 30 min de atraso
  carteira: 86400, // a carteira do Ibovespa muda a cada 4 meses
  tesouro: 21600, // o CSV oficial sai uma vez por dia
  noticias: 900,
  ativosB3: 1800, // portfolio: lista completa da B3 (ações, FIIs, BDRs, ETFs)
  cripto: 600, // CoinGecko sem chave: poucas chamadas por minuto
  criptoTop: 600,
  ptax: 21600, // dólar PTAX de datas passadas não muda; o de hoje sai às 13h
  criptoHistorico: 43200, // fechamentos diários da Binance: o passado não muda
};

const agora = () => new Date().toISOString();

function registrar(bloco: string, e: unknown) {
  console.error(`[dados] ${bloco}: ${e instanceof Error ? e.message : String(e)}`);
}

/* ---------- Ticker: HG Brasil ---------- */
export async function obterTicker(): Promise<Ticker> {
  if (modo === "exemplo") return tickerExemplo;
  try {
    const chave = process.env.HG_BRASIL_KEY;
    if (!chave && modo !== "fixtures") throw new Error("HG_BRASIL_KEY não configurada");
    const json = await buscarJson(`https://api.hgbrasil.com/finance?key=${encodeURIComponent(chave ?? "")}`, {
      revalidar: CACHE.ticker,
      tags: ["ticker"],
      fixture: "hgbrasil-finance.json",
    });
    return { itens: lerHgFinance(json), origem: { fonte: "HG Brasil", atualizadoEm: agora(), exemplo: false } };
  } catch (e) {
    registrar("ticker", e);
    return tickerExemplo;
  }
}

/* ---------- Altas e baixas: brapi + carteira da B3 ---------- */
const PARAMS_B3 = Buffer.from(JSON.stringify({ language: "pt-br", pageNumber: 1, pageSize: 120, index: "IBOV", segment: "1" })).toString("base64");

async function obterCarteira(): Promise<Map<string, string>> {
  try {
    const json = await buscarJson(`https://sistemaswebb3-listados.b3.com.br/indexProxy/indexCall/GetPortfolioDay/${PARAMS_B3}`, {
      revalidar: CACHE.carteira,
      tags: ["carteira"],
      fixture: "b3-carteira-ibov.json",
    });
    return lerCarteiraB3(json);
  } catch (e) {
    registrar("carteira B3 (usando a lista gravada)", e);
    return lerCarteiraB3(CARTEIRA_RESERVA);
  }
}

export async function obterRankings(): Promise<Rankings> {
  if (modo === "exemplo") return rankingsExemplo;
  try {
    const token = process.env.BRAPI_TOKEN;
    const url = new URL("https://brapi.dev/api/quote/list");
    url.searchParams.set("type", "stock");
    url.searchParams.set("limit", "2000");
    if (token) url.searchParams.set("token", token);
    const [json, carteira] = await Promise.all([
      buscarJson(url.toString(), { revalidar: CACHE.rankings, tags: ["rankings"], fixture: "brapi-quote-list.json" }),
      obterCarteira(),
    ]);
    const { altas, baixas } = montarRankings(lerBrapiLista(json), carteira, 10, NOMES);
    return { altas, baixas, origem: { fonte: "brapi e B3", atualizadoEm: agora(), exemplo: false } };
  } catch (e) {
    registrar("rankings", e);
    return rankingsExemplo;
  }
}

/* ---------- Tesouro: CSV oficial do Tesouro Transparente ---------- */
const CSV_TESOURO =
  "https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/precotaxatesourodireto.csv";

// O CSV tem cerca de 14 MiB: grande demais para o cache de fetch (2 MB).
// Guardamos só o resultado já processado, que tem poucos KB.
const tesouroProcessado = unstable_cache(
  async (): Promise<{ tesouro: Tesouro; catalogo: TituloCatalogo[] }> => {
    const texto = await buscarTexto(CSV_TESOURO, { revalidar: false, timeoutMs: 30000, charset: "latin1", fixture: "tesouro.csv" });
    const { dataBase, linhas } = lerCsvTesouro(texto);
    return {
      tesouro: {
        dataBase,
        titulos: selecionarPrincipais(linhas),
        origem: { fonte: "Tesouro Transparente", atualizadoEm: agora(), exemplo: false },
      },
      catalogo: catalogoTesouro(linhas),
    };
  },
  ["tesouro-principais-v3"],
  { revalidate: CACHE.tesouro, tags: ["tesouro"] },
);

export async function obterTesouro(): Promise<Tesouro> {
  if (modo === "exemplo") return tesouroExemplo;
  try {
    return (await tesouroProcessado()).tesouro;
  } catch (e) {
    registrar("tesouro", e);
    return tesouroExemplo;
  }
}

/* ---------- Portfolio: preços de todos os ativos ---------- */

/**
 * Preço de resgate das 18h, do site do Tesouro Direto. A chave do cache é o dia da sessão: a primeira consulta
 * depois das 18h30 lê a fonte uma vez, e o resultado vale até as 18h30 do próximo dia útil.
 * Se vier preço do meio do dia, dá erro de propósito, para não ficar guardado.
 */
const fechamentoTesouro = unstable_cache(
  async (sessao: string): Promise<FechamentoTesouro> => {
    const json = await buscarJson("https://www.tesourodireto.com.br/o/rentabilidade/resgatar", {
      revalidar: false, timeoutMs: 8000, headers: { Accept: "application/json" }, fixture: "tesourodireto-resgatar.json",
    });
    const f = lerFechamentoTesouro(json);
    if (!fechamentoValido(f, sessao, new Date())) throw new Error(`preço de ${f.data} ${f.hora} não é o fechamento de ${sessao}`);
    return f;
  },
  ["tesouro-fechamento-v1"],
  { revalidate: false, tags: ["tesouro-fechamento"] },
);

/** Depois de uma falha, espera 10 minutos antes de tentar a mesma sessão de novo (não atrasa cada visita). */
const falhouEm = new Map<string, number>();

async function obterFechamentoTesouro(): Promise<FechamentoTesouro | null> {
  const sessao = sessaoTesouro(new Date());
  for (const s of [sessao, sessaoAnterior(sessao)]) {
    if (Date.now() - (falhouEm.get(s) ?? 0) < 600_000) continue;
    try {
      return await fechamentoTesouro(s);
    } catch (e) {
      falhouEm.set(s, Date.now());
      registrar("fechamento do Tesouro", e);
    }
  }
  return null;
}

/**
 * Todos os títulos do Tesouro com o preço de resgate das 18h (o do home broker depois do fechamento).
 * Se o site do Tesouro Direto estiver fora, usa o preço da manhã do arquivo oficial; `hora` fica nula.
 */
export async function obterCatalogoTesouro(): Promise<{ titulos: TituloCatalogo[]; dataBase: string | null; hora: string | null }> {
  if (modo === "exemplo") return { titulos: [], dataBase: null, hora: null };
  const [t, f] = await Promise.all([
    tesouroProcessado().catch((e) => {
      registrar("catálogo do Tesouro", e);
      return null;
    }),
    obterFechamentoTesouro(),
  ]);
  const manha = t?.catalogo ?? [];
  const dataManha = t?.tesouro.dataBase ?? null;
  if (f && (!dataManha || f.data >= dataManha)) return { titulos: aplicarFechamento(manha, f), dataBase: f.data, hora: f.hora };
  return { titulos: manha, dataBase: dataManha, hora: null };
}

/** Ações, FIIs, BDRs e ETFs da B3 com o último preço (brapi, sem token, até 4 páginas de 1.000). */
export async function obterAtivosB3(): Promise<{ ativos: AtivoB3[]; atualizadoEm: string | null }> {
  if (modo === "exemplo") return { ativos: [], atualizadoEm: null };
  try {
    const ativos: AtivoB3[] = [];
    for (let pagina = 1; pagina <= 4; pagina++) {
      const url = new URL("https://brapi.dev/api/quote/list");
      url.searchParams.set("limit", "1000");
      url.searchParams.set("page", String(pagina));
      if (process.env.BRAPI_TOKEN) url.searchParams.set("token", process.env.BRAPI_TOKEN);
      const json = await buscarJson(url.toString(), { revalidar: CACHE.ativosB3, tags: ["ativos-b3"], fixture: "brapi-quote-list-todos.json" });
      const { ativos: lote, temMais } = lerBrapiPagina(json);
      ativos.push(...lote.map((a) => ({ ...a, nome: a.nome === a.ticker ? (NOMES.get(a.ticker) ?? a.nome) : a.nome })));
      if (!temMais || modo === "fixtures") break;
    }
    if (!ativos.length) throw new Error("brapi: lista vazia");
    return { ativos, atualizadoEm: agora() };
  } catch (e) {
    registrar("ativos da B3", e);
    return { ativos: [], atualizadoEm: null };
  }
}

/** Preço em reais das criptos aceitas no Portfolio (CoinGecko, uma chamada para todas). */
export async function obterCriptos(): Promise<{ precos: Map<string, { preco: number; variacaoDia: number | null }>; atualizadoEm: string | null }> {
  if (modo === "exemplo") return { precos: new Map(), atualizadoEm: null };
  try {
    const url = new URL("https://api.coingecko.com/api/v3/simple/price");
    url.searchParams.set("ids", CRIPTOS.map((c) => c.id).join(","));
    url.searchParams.set("vs_currencies", "brl");
    url.searchParams.set("include_24hr_change", "true");
    const chave = process.env.COINGECKO_DEMO_KEY;
    const json = await buscarJson(url.toString(), {
      revalidar: CACHE.cripto,
      tags: ["cripto"],
      fixture: "coingecko-simple-price.json",
      headers: chave ? { "x-cg-demo-api-key": chave } : undefined,
    });
    return { precos: lerCoinGecko(json), atualizadoEm: agora() };
  } catch (e) {
    registrar("cripto", e);
    return { precos: new Map(), atualizadoEm: null };
  }
}

/** Top 10 criptos por valor de mercado, em reais (página inicial). */
export async function obterCriptoTop(): Promise<{ itens: CriptoTop[]; atualizadoEm: string | null; exemplo: boolean }> {
  try {
    if (modo === "exemplo") throw new Error("modo exemplo");
    const url = new URL("https://api.coingecko.com/api/v3/coins/markets");
    url.searchParams.set("vs_currency", "brl");
    url.searchParams.set("order", "market_cap_desc");
    url.searchParams.set("per_page", "10");
    url.searchParams.set("page", "1");
    url.searchParams.set("price_change_percentage", "24h");
    const chave = process.env.COINGECKO_DEMO_KEY;
    const json = await buscarJson(url.toString(), {
      revalidar: CACHE.criptoTop,
      tags: ["cripto-top"],
      fixture: "coingecko-markets.json",
      headers: chave ? { "x-cg-demo-api-key": chave } : undefined,
    });
    return { itens: lerCoinGeckoMercado(json, 10), atualizadoEm: agora(), exemplo: false };
  } catch (e) {
    if (modo !== "exemplo") registrar("cripto top 10", e);
    return { itens: [], atualizadoEm: null, exemplo: false };
  }
}

/** Dólar PTAX de venda (Banco Central) na data, ou no último dia útil antes dela. */
export async function obterPtax(data: string): Promise<{ data: string; dolar: number } | null> {
  const mmddaaaa = (iso: string) => `${iso.slice(5, 7)}-${iso.slice(8, 10)}-${iso.slice(0, 4)}`;
  const inicio = new Date(Date.parse(`${data}T12:00:00Z`) - 10 * 864e5).toISOString().slice(0, 10);
  const url =
    "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)" +
    `?@dataInicial='${mmddaaaa(inicio)}'&@dataFinalCotacao='${mmddaaaa(data)}'&$format=json&$select=cotacaoVenda,dataHoraCotacao`;
  try {
    const json = await buscarJson(url, { revalidar: CACHE.ptax, tags: ["ptax"], fixture: "bcb-ptax.json", timeoutMs: 10000 });
    return lerPtax(json, data);
  } catch (e) {
    registrar("dólar PTAX", e);
    return null;
  }
}

/* ---------- Histórico mensal do Portfolio (fontes grátis) ---------- */

/** Anos de histórico guardados (o maior período do gráfico é 10 anos). */
export const ANOS_HISTORICO = 11;

/** Meses entre `mes` (AAAA-MM) e o mês atual. */
function mesesAtras(mes: string, agora = new Date()): number {
  const [a, m] = mes.split("-").map(Number);
  return (agora.getUTCFullYear() - a) * 12 + (agora.getUTCMonth() + 1 - m);
}

/** Tesouro: preço de resgate de cada título no último dia útil de cada mês, e o calendário de fins de mês. */
const tesouroMensal = unstable_cache(
  async () => {
    const texto = await buscarTexto(CSV_TESOURO, { revalidar: false, timeoutMs: 30000, charset: "latin1", fixture: "tesouro.csv" });
    return mensaisTesouro(texto, `${new Date().getUTCFullYear() - ANOS_HISTORICO}-01-01`);
  },
  ["tesouro-mensal-v1"],
  { revalidate: CACHE.tesouro, tags: ["tesouro"] },
);

export async function obterTesouroMensal(): Promise<{ precos: Record<string, Record<string, number>>; fimDeMes: Record<string, string> } | null> {
  if (modo === "exemplo") return null;
  try {
    return await tesouroMensal();
  } catch (e) {
    registrar("Tesouro mensal", e);
    return null;
  }
}

/**
 * B3: fechamento de todos os códigos à vista no último pregão do mês, pela série histórica mensal oficial
 * (COTAHIST_M). A B3 publica só os últimos 12 meses; cada mês lido fica guardado sem prazo (o passado não muda).
 */
const b3Mes = unstable_cache(
  async (mes: string): Promise<{ data: string | null; fechamentos: Record<string, number> }> => {
    const url = `https://bvmf.bmfbovespa.com.br/InstDados/SerHist/COTAHIST_M${mes.slice(5, 7)}${mes.slice(0, 4)}.ZIP`;
    try {
      const arquivos = unzipSync(await buscarBytes(url, { timeoutMs: 45000 }));
      const txt = Object.values(arquivos)[0];
      if (!txt?.length) throw new Error("B3: arquivo vazio");
      const lido = lerCotahist(txt);
      if (!Object.keys(lido.fechamentos).length) throw new Error("B3: nenhuma cotação no arquivo");
      return lido;
    } catch (e) {
      // Fora da janela de 12 meses o arquivo não existe mais: guarda vazio para não tentar a cada visita
      if (mesesAtras(mes) > 13) return { data: null, fechamentos: {} };
      throw e;
    }
  },
  ["b3-cotahist-mes-v1"],
  { revalidate: false, tags: ["b3-historico"] },
);

export async function obterB3Mes(mes: string): Promise<{ data: string | null; fechamentos: Record<string, number> } | null> {
  if (modo === "exemplo" || !/^\d{4}-\d{2}$/.test(mes)) return null;
  try {
    return await b3Mes(mes);
  } catch (e) {
    registrar(`B3 ${mes}`, e);
    return null;
  }
}

/** Fechamentos diários de um par da Binance desde `desde` (AAAA-MM-DD). Nulo se o par não existir. */
async function klinesBinance(par: string, desde: string): Promise<Map<string, number> | null> {
  const out = new Map<string, number>();
  let inicio = Date.parse(`${desde}T00:00:00Z`);
  for (let pagina = 0; pagina < 6 && inicio < Date.now(); pagina++) {
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=${par}&interval=1d&startTime=${inicio}&limit=1000`;
    let json: unknown;
    try {
      json = await buscarJson(url, { revalidar: CACHE.criptoHistorico, tags: ["cripto-historico"], fixture: "binance-klines.json", timeoutMs: 10000 });
    } catch (e) {
      if (pagina === 0 && /respondeu 400/.test(String(e))) return null; // par inexistente
      throw e;
    }
    const lote = lerKlinesBinance(json);
    for (const [d, p] of lote) out.set(d, p);
    if (lote.size < 1000) break;
    inicio = Date.parse(`${[...lote.keys()].at(-1)}T00:00:00Z`) + 864e5;
  }
  return out;
}

/**
 * Cripto: preço em reais no último dia útil de cada mês (fechamento diário da Binance, em UTC).
 * Usa o par em reais (BTCBRL); sem ele, ou antes de ele existir, o par em dólar (USDT) convertido pelo USDTBRL.
 */
export async function obterCriptoMensal(simbolo: string, meses: string[], fimDeMes: Record<string, string>): Promise<Record<string, number>> {
  if (modo === "exemplo" || !meses.length || !/^[A-Z0-9]{2,10}$/.test(simbolo)) return {};
  const desde = `${meses[0]}-01`;
  try {
    const diario = simbolo === "USDT" ? ((await klinesBinance("USDTBRL", desde)) ?? new Map()) : ((await klinesBinance(`${simbolo}BRL`, desde)) ?? new Map<string, number>());
    const primeiro = [...diario.keys()].sort()[0];
    if (simbolo !== "USDT" && (!primeiro || primeiro > ultimoDiaUtil(meses[0], fimDeMes))) {
      const [usdt, dolar] = await Promise.all([klinesBinance(`${simbolo}USDT`, desde), klinesBinance("USDTBRL", desde)]);
      if (usdt && dolar) for (const [d, p] of usdt) if (!diario.has(d) && dolar.has(d)) diario.set(d, p * dolar.get(d)!);
    }
    const out: Record<string, number> = {};
    for (const mes of meses) {
      let t = Date.parse(`${ultimoDiaUtil(mes, fimDeMes)}T00:00:00Z`);
      for (let volta = 0; volta < 4; volta++, t -= 864e5) {
        const p = diario.get(new Date(t).toISOString().slice(0, 10));
        if (p) { out[mes] = p; break; }
      }
    }
    return out;
  } catch (e) {
    registrar(`cripto histórico ${simbolo}`, e);
    return {};
  }
}

/* ---------- Notícias: RSS ---------- */
// O feed de Mercados do InfoMoney veio vazio em 30/11/2026; usamos o feed geral e filtramos pelas categorias.
export const FEEDS: { fonte: string; url: string; fixture: string; categorias?: string[] }[] = [
  {
    fonte: "InfoMoney",
    url: "https://www.infomoney.com.br/feed/",
    fixture: "rss-infomoney.xml",
    categorias: ["Mercados", "Economia", "Onde Investir", "Investimentos", "Renda Fixa", "Ações", "Câmbio", "Dólar", "Criptomoedas", "Bitcoin", "Tesouro Direto", "Fundos Imobiliários", "Dividendos", "Ibovespa", "Juros", "Selic", "Inflação", "Política Econômica", "Resultados", "Balanços"],
  },
  { fonte: "Money Times", url: "https://www.moneytimes.com.br/mercados/feed/", fixture: "rss-moneytimes.xml" },
];

export async function obterNoticias(limite = 24): Promise<Noticias> {
  if (modo === "exemplo") return noticiasExemplo;
  const resultados = await Promise.allSettled(
    FEEDS.map(async (f) =>
      lerRss(await buscarTexto(f.url, { revalidar: CACHE.noticias, tags: ["noticias"], fixture: f.fixture }), f.fonte, { categorias: f.categorias }),
    ),
  );
  const itens: Noticia[] = [];
  const ok: string[] = [];
  resultados.forEach((r, i) => {
    if (r.status === "fulfilled") {
      itens.push(...r.value);
      ok.push(FEEDS[i].fonte);
    } else registrar(`notícias ${FEEDS[i].fonte}`, r.reason);
  });
  if (itens.length === 0) return noticiasExemplo;
  const vistos = new Set<string>();
  const unicos = itens
    .filter((n) => (vistos.has(n.link) ? false : (vistos.add(n.link), true)))
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""))
    .slice(0, limite);
  return { itens: unicos, origem: { fonte: ok.join(" e "), atualizadoEm: agora(), exemplo: false } };
}
