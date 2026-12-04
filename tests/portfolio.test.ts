import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calcularCarteira, lerNumero, porcentagem, reais, validarPosicao, type Posicao } from "../lib/portfolio";
import { catalogoTesouro, lerBrapiPagina, lerCoinGecko, lerCsvTesouro, nomeTitulo } from "../lib/fontes/leitores";

const fx = (n: string, enc: BufferEncoding = "utf8") => readFileSync(new URL(`../fixtures/${n}`, import.meta.url), enc);

test("Portfolio: saldo, variação e % da carteira inteira", () => {
  const pos: Posicao[] = [
    { id: "1", classe: "acoes", ativo: "PETR4", quantidade: 100, preco_medio: 30 },
    { id: "2", classe: "acoes", ativo: "VALE3", quantidade: 10, preco_medio: 60 },
    { id: "3", classe: "cripto", ativo: "BTC", quantidade: 0.01, preco_medio: 300000 },
    { id: "4", classe: "etfs", ativo: "XXXX11", quantidade: 10, preco_medio: 100 },
  ];
  const precos: Record<string, number> = { PETR4: 33, VALE3: 54, BTC: 330000 };
  const r = calcularCarteira(pos, (p) => (precos[p.ativo] ? { preco: precos[p.ativo] } : null));
  // saldos: PETR4 3300, VALE3 540, BTC 3300, XXXX11 sem cotação → 1000 (preço médio)
  assert.equal(r.total.saldo, 8140);
  assert.equal(r.total.investido, 3000 + 600 + 3000 + 1000);
  const acoes = r.sessoes.find((s) => s.classe === "acoes")!;
  assert.equal(acoes.investido, 3600);
  assert.equal(acoes.saldo, 3840);
  assert.ok(Math.abs(acoes.variacao! - (3840 / 3600 - 1)) < 1e-12);
  assert.equal(acoes.linhas[0].ativo, "PETR4"); // maior saldo primeiro
  assert.ok(Math.abs(acoes.linhas[0].pctCarteira - 3300 / 8140) < 1e-12);
  assert.ok(Math.abs(acoes.linhas[1].variacao! - -0.1) < 1e-12);
  const etfs = r.sessoes.find((s) => s.classe === "etfs")!;
  assert.equal(etfs.semCotacao, 1);
  assert.equal(etfs.linhas[0].variacao, null);
  assert.equal(r.sessoes.find((s) => s.classe === "tesouro")!.linhas.length, 0);
});

test("Portfolio: números no formato brasileiro", () => {
  assert.equal(lerNumero("1.234,56"), 1234.56);
  assert.equal(lerNumero("R$ 15.200,00"), 15200);
  assert.equal(lerNumero("0,0525"), 0.0525);
  assert.equal(lerNumero("1234.5"), 1234.5);
  assert.equal(lerNumero("1.000"), 1000);
  assert.ok(Number.isNaN(lerNumero("abc")));
  assert.ok(Number.isNaN(lerNumero("")));
  assert.equal(porcentagem(0.1234), "+12,34%");
  assert.equal(porcentagem(-0.05), "-5,00%");
  assert.equal(reais(1234.5).replace(/\s/g, " "), "R$ 1.234,50");
});

test("Portfolio: validação do formulário de ativo", () => {
  const existe = (c: string, a: string) => (c === "acoes" ? a === "PETR4" : c === "cripto" ? a === "BTC" : a === "Tesouro Selic|2029-03-01");
  const ok = validarPosicao({ classe: "acoes", ativo: "petr4", quantidade: "100", preco_medio: "32,10" }, existe);
  assert.deepEqual(ok, { ok: true, dados: { classe: "acoes", ativo: "PETR4", quantidade: 100, preco_medio: 32.1 } });
  const t = validarPosicao({ classe: "tesouro", ativo: "Tesouro Selic|2029-03-01", quantidade: "1,5", preco_medio: "16.480,00" }, existe);
  assert.equal(t.ok, true);
  const ruim = validarPosicao({ classe: "acoes", ativo: "XPTO9", quantidade: "0", preco_medio: "" }, existe);
  assert.deepEqual(Object.keys(!ruim.ok ? ruim.erros : {}).sort(), ["ativo", "preco_medio", "quantidade"]);
  const casas = validarPosicao({ classe: "tesouro", ativo: "Tesouro Selic|2029-03-01", quantidade: "1,234", preco_medio: "10" }, existe);
  assert.match(!casas.ok ? casas.erros.quantidade ?? "" : "", /2 casas/);
  assert.equal(validarPosicao({ classe: "cripto", ativo: "btc", quantidade: "0,00012345", preco_medio: "300000" }, existe).ok, true);
});

test("Portfolio: catálogo do Tesouro com preço de resgate e nomes", () => {
  const { linhas } = lerCsvTesouro(fx("tesouro.csv", "latin1"));
  const cat = catalogoTesouro(linhas);
  const selic = cat.find((t) => t.id === "Tesouro Selic|2029-03-01")!;
  assert.equal(selic.nome, "Tesouro Selic 2029");
  assert.equal(selic.pu, 17562.05);
  assert.ok(cat.some((t) => t.nome === "Tesouro Renda+ 2065"));
  assert.equal(nomeTitulo("Tesouro IPCA+ com Juros Semestrais", "2045-05-15"), "Tesouro IPCA+ com Juros Semestrais 2045");
  assert.equal(nomeTitulo("Tesouro Educa+", "2048-12-15"), "Tesouro Educa+ (vence em 15/12/2048)");
});

test("Portfolio: lista completa da B3 (com ETFs) e preços de cripto", () => {
  const { ativos, temMais } = lerBrapiPagina(JSON.parse(fx("brapi-quote-list-todos.json")));
  assert.equal(temMais, false);
  const bova = ativos.find((a) => a.ticker === "BOVA11")!;
  assert.equal(bova.subTipo, "etf");
  assert.equal(bova.preco, 171.85);
  assert.ok(ativos.some((a) => a.ticker === "PETR4"));
  const cg = lerCoinGecko(JSON.parse(fx("coingecko-simple-price.json")));
  assert.equal(cg.get("bitcoin")?.preco, 331250);
  assert.equal(cg.get("pepe")?.preco, 0.0000521);
  assert.throws(() => lerCoinGecko({}), /nenhum preço/);
});
