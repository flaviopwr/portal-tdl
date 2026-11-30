import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  classificar,
  lerBrapiLista,
  lerCarteiraB3,
  lerCsvTesouro,
  lerHgFinance,
  lerRss,
  limparHtml,
  montarRankings,
  selecionarPrincipais,
} from "../lib/fontes/leitores";

const fx = (n: string, enc: BufferEncoding = "utf8") => readFileSync(path.join(__dirname, "..", "fixtures", n), enc);

test("HG Brasil: monta o ticker com Ibovespa, Nasdaq, Dow, dólar e bitcoin", () => {
  const itens = lerHgFinance(JSON.parse(fx("hgbrasil-finance.json")));
  assert.deepEqual(itens.map((i) => i.nome), ["Ibovespa", "Nasdaq", "Dow Jones", "Dólar", "Bitcoin"]);
  assert.equal(itens[0].valor, "176.573 pts");
  assert.equal(itens[0].variacao, -0.13);
  assert.equal(itens[3].valor, "R$ 5,5156");
  assert.equal(itens[4].valor, "US$ 60.012");
});

test("HG Brasil: chave inválida vira erro (e o site cai para os dados de exemplo)", () => {
  assert.throws(() => lerHgFinance({ valid_key: false, results: {} }), /chave inválida/);
  assert.throws(() => lerHgFinance({ error: "x" }), /sem 'results'/);
});

test("Ranking: só entram ações do Ibovespa, 10 de cada lado, em ordem", () => {
  const carteira = lerCarteiraB3(JSON.parse(fx("b3-carteira-ibov.json")));
  assert.equal(carteira.size, 76);
  const nomes = new Map([["TEND3", "Tenda"]]);
  const r = montarRankings(lerBrapiLista(JSON.parse(fx("brapi-quote-list.json"))), carteira, 10, nomes);
  assert.equal(r.altas.length, 10);
  assert.equal(r.baixas.length, 10);
  assert.equal(r.altas[0].ticker, "TEND3");
  assert.equal(r.altas[0].nome, "Tenda");
  assert.equal(r.baixas[0].ticker, "NATU3");
  assert.ok(![...r.altas, ...r.baixas].some((a) => a.ticker === "OIBR3" || a.ticker === "AMER3"), "ação fora do índice entrou");
  for (let i = 1; i < 10; i++) assert.ok(r.altas[i - 1].variacao >= r.altas[i].variacao);
  for (let i = 1; i < 10; i++) assert.ok(r.baixas[i - 1].variacao <= r.baixas[i].variacao);
});

test("Carteira B3: nomes em caixa alta ficam legíveis", () => {
  const m = lerCarteiraB3({ results: Array.from({ length: 50 }, (_, i) => ({ cod: `AAAA${i}`, asset: "ITAUUNIBANCO" })) });
  assert.equal(m.get("AAAA1"), "Itauunibanco");
  assert.throws(() => lerCarteiraB3({ results: [] }), /só 0 ações/);
});

test("Tesouro: pega a data-base mais recente e só os títulos à venda da lista", () => {
  const { dataBase, linhas } = lerCsvTesouro(fx("tesouro.csv", "latin1"));
  assert.equal(dataBase, "2026-11-27");
  const t = selecionarPrincipais(linhas);
  // Selic 2027/2028/2029 e Prefixado 2028/2031 têm taxa no arquivo, mas não estão mais à venda
  assert.deepEqual(
    t.map((x) => `${x.nome} | ${x.taxa}`),
    [
      "Tesouro Selic 2031 | Selic + 0,1131%",
      "Prefixado 2029 | 13,80%",
      "Prefixado 2032 | 14,17%",
      "IPCA+ 2032 | IPCA + 7,35%",
      "IPCA+ 2040 | IPCA + 7,15%",
      "IPCA+ 2050 | IPCA + 7,19%",
      "Renda+ 2065 | IPCA + 6,98%",
    ],
  );
});

test("Tesouro: se a lista ficar velha, cada tipo ainda aparece com os vencimentos mais longos", () => {
  const { linhas } = lerCsvTesouro(fx("tesouro.csv", "latin1"));
  const t = selecionarPrincipais(linhas, ["Tesouro Selic 2099", "IPCA+ 2040"]);
  assert.deepEqual(t.map((x) => x.nome), [
    "Tesouro Selic 2031",
    "Prefixado 2031",
    "Prefixado 2032",
    "IPCA+ 2040",
    "Renda+ 2065",
  ]);
  assert.deepEqual(new Set(selecionarPrincipais(linhas, []).map((x) => x.tipo)), new Set(["selic", "prefixado", "ipca", "renda"]));
});

test("Tesouro: cabeçalho desconhecido vira erro claro", () => {
  assert.throws(() => lerCsvTesouro("a;b;c\n1;2;3"), /cabeçalho/);
});

test("RSS: lê título, link, data e resumo sem HTML; descarta item sem link", () => {
  const n = lerRss(fx("rss-infomoney.xml"), "InfoMoney");
  assert.deepEqual(n.map((x) => x.link.split("/")[3]), ["mercados", "onde-investir", "mundo"]);
  assert.equal(n[1].titulo, "Tesouro tem “circuit breaker” e taxas fecham em forte queda após “sim” de Trabuco");
  assert.equal(n[1].tema, "Renda fixa");
  assert.ok(!n[0].resumo.includes("<"));
  assert.equal(n[0].data, "2026-11-27T20:30:00.000Z");
});

test("RSS: feed geral filtrado por categoria, sem loterias", () => {
  const n = lerRss(fx("rss-infomoney.xml"), "InfoMoney", { categorias: ["Mercados", "Onde Investir"] });
  assert.deepEqual(n.map((x) => x.titulo.slice(0, 16)), ["Ibovespa anda de", "Tesouro tem “cir"]);
  assert.throws(() => lerRss(fx("rss-infomoney.xml"), "InfoMoney", { categorias: ["Esportes"] }), /nenhum item de mercado/);
});

test("Classificação de temas e limpeza de HTML", () => {
  assert.equal(classificar("Bitcoin cai 3%"), "Cripto");
  assert.equal(classificar("Dólar fecha em queda"), "Câmbio");
  assert.equal(classificar("PETR4 sobe com petróleo"), "Bolsa");
  assert.equal(classificar("IBGE divulga PIB"), "Economia");
  assert.equal(limparHtml("<p>A &amp; B&#8230;</p>"), "A & B…");
});
