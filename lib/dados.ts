import { unstable_cache } from "next/cache";
import { modo, buscarJson, buscarTexto } from "./fontes/rede";
import { lerBrapiLista, lerCarteiraB3, lerCsvTesouro, lerHgFinance, lerRss, montarRankings, selecionarPrincipais } from "./fontes/leitores";
import { noticiasExemplo, rankingsExemplo, tesouroExemplo, tickerExemplo } from "./exemplo";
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
  async (): Promise<Tesouro> => {
    const texto = await buscarTexto(CSV_TESOURO, { revalidar: false, timeoutMs: 30000, charset: "latin1", fixture: "tesouro.csv" });
    const { dataBase, linhas } = lerCsvTesouro(texto);
    return {
      dataBase,
      titulos: selecionarPrincipais(linhas),
      origem: { fonte: "Tesouro Transparente", atualizadoEm: agora(), exemplo: false },
    };
  },
  ["tesouro-principais-v2"],
  { revalidate: CACHE.tesouro, tags: ["tesouro"] },
);

export async function obterTesouro(): Promise<Tesouro> {
  if (modo === "exemplo") return tesouroExemplo;
  try {
    return await tesouroProcessado();
  } catch (e) {
    registrar("tesouro", e);
    return tesouroExemplo;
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
