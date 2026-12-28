import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { conferirComCarteira, decodificar, idTesouro, lerCsv, lerPlanilha, MODELO_CSV, ordemDeGravacao, previa, valoresCripto, type Contexto, type OperacaoImportada } from "../lib/importacao";
import type { Operacao } from "../lib/operacoes";

const TITULOS = [
  "Tesouro IPCA+|2032-08-15", "Tesouro Prefixado|2032-01-01", "Tesouro Selic|2027-03-01", "Tesouro Selic|2029-03-01",
  "Tesouro Renda+ Aposentadoria Extra|2064-12-15", "Tesouro IPCA+ com Juros Semestrais|2035-05-15",
];
const B3 = new Set(["BBSE3", "BRAP4", "BBDC4", "PETR4", "BOVA11"]);
const ctx: Contexto = {
  existe: (c, a) => (c === "tesouro" ? TITULOS.includes(a) : c === "cripto" ? ["BTC", "ETH"].includes(a) : B3.has(a)),
  titulosTesouro: TITULOS,
  hoje: "2026-12-28",
};
const CAB = "Data;Tipo de investimento;Ativo;Vencimento;Tipo de ordem;Quantidade;Preço unitário;Moeda;Taxas";

test("Importação: CSV com ponto e vírgula, aspas, BOM e quebra de linha do Windows", () => {
  assert.deepEqual(lerCsv('\uFEFFa;b;c\r\n1;"x;y";"di""z"\r\n'), [["a", "b", "c"], ["1", "x;y", 'di"z']]);
  assert.deepEqual(lerCsv('a,b\n"1,5",2\n'), [["a", "b"], ["1,5", "2"]]);
  assert.deepEqual(lerCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
});

test("Importação: arquivo do Excel no Windows (Windows-1252) vira texto com acento", () => {
  const bytes = new Uint8Array([0x50, 0x72, 0x65, 0xe7, 0x6f]); // "Preço" em Windows-1252
  assert.equal(decodificar(bytes), "Preço");
  assert.equal(decodificar(new TextEncoder().encode("\uFEFFPreço")), "Preço");
});

test("Importação: as linhas das telas do dono (ações e Tesouro) viram operações", () => {
  const csv = [
    "Ativo;Tipo de investimento;Tipo de ordem;Quantidade;Preço unitário;Total;Quantidade Total;Data do lançamento;Fonte",
    "BBSE3;Ações;Compra;100;R$ 35,54;R$ 3.554,00;700;17/12/2026;B3",
    "BBDC4;Ações;Compra;1.100;R$ 13,81;R$ 15.191,00;1100;10/12/2026;B3",
  ].join("\n");
  const r = lerPlanilha(csv, ctx);
  assert.ok("linhas" in r);
  assert.deepEqual(r.linhas.map((l) => [l.situacao, l.op?.ativo, l.op?.quantidade, l.op?.preco, l.op?.data]), [
    ["pronta", "BBSE3", 100, 35.54, "2026-12-17"],
    ["pronta", "BBDC4", 1100, 13.81, "2026-12-10"],
  ]);

  const tesouro = [
    "Investimento;Tipo de investimento;Tipo de ordem;Vencimento;Quantidade;Preço unitário;Total;Data do lançamento",
    "TESOURO IPCA+ 2032;Tesouro Direto;Compra;15/08/2032;3,20;R$ 3.124,96;R$ 9.999,872;17/11/2026",
    "TESOURO RENDA+ APOSENTADORIA EXTRA 2045;Tesouro Direto;Compra;15/12/2064;7,02;R$ 711,97;R$ 4.998,0294;14/08/2026",
    "TESOURO SELIC 2027;Tesouro Direto;Venda;01/03/2027;2,14;R$ 19.670,23;R$ 42.094,2922;13/08/2026",
  ].join("\n");
  const t = lerPlanilha(tesouro, ctx);
  assert.ok("linhas" in t);
  assert.deepEqual(t.linhas.map((l) => [l.op?.ativo, l.op?.tipo, l.op?.quantidade, l.op?.preco]), [
    ["Tesouro IPCA+|2032-08-15", "compra", 3.2, 3124.96],
    ["Tesouro Renda+ Aposentadoria Extra|2064-12-15", "compra", 7.02, 711.97],
    ["Tesouro Selic|2027-03-01", "venda", 2.14, 19670.23],
  ]);
});

test("Importação: título do Tesouro sem vencimento usa o ano do nome (Renda+ vence 19 anos depois)", () => {
  assert.deepEqual(idTesouro("Tesouro IPCA+ 2032", null, TITULOS), { id: "Tesouro IPCA+|2032-08-15" });
  assert.deepEqual(idTesouro("TESOURO RENDA+ APOSENTADORIA EXTRA 2045", null, TITULOS), { id: "Tesouro Renda+ Aposentadoria Extra|2064-12-15" });
  assert.deepEqual(idTesouro("Tesouro IPCA+ com Juros Semestrais 2035", null, TITULOS), { id: "Tesouro IPCA+ com Juros Semestrais|2035-05-15" });
  assert.ok("erro" in idTesouro("Tesouro IPCA+ 2029", null, TITULOS));
  assert.ok("erro" in idTesouro("Tesouro IPCA+ 2032", "2032-05-15", TITULOS));
  assert.ok("erro" in idTesouro("Tesouro Educa+ 2040", null, TITULOS));
});

test("Importação: cada linha errada diz o motivo; o resto entra", () => {
  const csv = [
    CAB,
    "10/12/2026;Ações;BBSE3F;;Compra;10;35,00;;", // fracionário vira BBSE3
    "10/12/2026;FII;HGLG11;;Compra;10;160,00;;",
    "10/12/2026;Ações;XPTO3;;Compra;10;10,00;;",
    "31/02/2026;Ações;PETR4;;Compra;10;30,00;;",
    "10/01/2027;Ações;PETR4;;Compra;10;30,00;;",
    "10/12/2026;Ações;PETR4;;Troca;10;30,00;;",
    "10/12/2026;Ações;PETR4;;Compra;10;30,00;US$;",
    "10/12/2026;Tesouro Direto;Tesouro Selic 2029;01/03/2029;Compra;1,234;16000;;",
    "10/12/2026;Tesouro Direto;Tesouro Selic 2029;01/03/2029;Compra;1,5;16000;;2,00",
    "10/12/2026;Cripto;BTC;;Compra;0,01;90000;US$;",
    "10/12/2026;Cripto;DOGE;;Compra;100;1;;",
    "10/12/2026;Ações;PETR4;;Compra;10;30,00;;400",
  ].join("\n");
  const r = lerPlanilha(csv, ctx);
  assert.ok("linhas" in r);
  const s = r.linhas.map((l) => (l.situacao === "pronta" ? `ok ${l.op!.ativo}` : l.motivo!));
  assert.equal(s[0], "ok BBSE3");
  assert.match(s[1], /use Ações, ETFs, Cripto ou Tesouro Direto/);
  assert.match(s[2], /não encontrado na B3/);
  assert.match(s[3], /Data inválida/);
  assert.match(s[4], /futuro/);
  assert.match(s[5], /Compra ou Venda/);
  assert.match(s[6], /Só cripto aceita preço em US\$/);
  assert.match(s[7], /2 casas decimais/);
  assert.equal(s[8], "ok Tesouro Selic|2029-03-01");
  assert.equal(r.linhas[8].op!.taxas, 0);
  assert.match(r.linhas[8].aviso ?? "", /Taxas ignoradas/);
  assert.equal(s[9], "ok BTC");
  assert.equal(r.linhas[9].op!.moeda, "USD");
  assert.match(s[10], /fora da lista/);
  assert.match(s[11], /taxas estão maiores/);
  assert.deepEqual(r.linhas.map((l) => l.linha).slice(0, 3), [2, 3, 4]);
});

test("Importação: cabeçalho sem as colunas obrigatórias e arquivo vazio", () => {
  const r = lerPlanilha("Ativo;Quantidade\nPETR4;10", ctx);
  assert.ok("erro" in r && /Data, Tipo de investimento, Tipo de ordem, Preço unitário/.test(r.erro));
  assert.ok("erro" in lerPlanilha("\n\n", ctx));
  assert.ok("erro" in lerPlanilha(CAB + "\n", ctx));
});

const op = (o: Partial<OperacaoImportada>): OperacaoImportada => ({ classe: "acoes", ativo: "PETR4", tipo: "compra", data: "2026-01-10", quantidade: 100, preco: 30, moeda: "BRL", taxas: 0, ...o });
const ex = (o: Partial<Operacao>): Operacao => ({ id: "x", classe: "acoes", ativo: "PETR4", tipo: "compra", data: "2026-01-10", quantidade: 100, preco: 30, taxas: 0, ...o });

test("Importação: linha que já está na carteira é pulada (cada lançamento conta uma vez)", () => {
  const existentes = [ex({})];
  const r = conferirComCarteira([op({}), op({}), op({ preco: 30.5 })], existentes);
  assert.deepEqual(r.map((x) => x.situacao), ["repetida", "pronta", "pronta"]);
});

test("Importação: venda sem as compras anteriores dá erro; com a compra mais antiga no fim do arquivo, entra", () => {
  const semCompra = conferirComCarteira([op({ tipo: "venda", quantidade: 10 })], []);
  assert.equal(semCompra[0].situacao, "erro");
  assert.match(semCompra[0].motivo!, /Venda maior que a quantidade/);
  const foraDeOrdem = [op({ tipo: "venda", data: "2026-03-01", quantidade: 50 }), op({ data: "2026-01-02", quantidade: 50 })];
  assert.deepEqual(conferirComCarteira(foraDeOrdem, []).map((x) => x.situacao), ["pronta", "pronta"]);
  assert.deepEqual(ordemDeGravacao(foraDeOrdem.map((o) => ({ op: o }))).map((x) => x.op.tipo), ["compra", "venda"]);
  // A compra que já está na carteira também conta para a venda da planilha
  assert.deepEqual(conferirComCarteira([op({ tipo: "venda", data: "2026-02-01", quantidade: 60 })], [ex({})]).map((x) => x.situacao), ["pronta"]);
});

test("Importação: cripto em reais ou em dólar vira o mesmo preço em reais pelo PTAX", () => {
  const usd = valoresCripto(op({ classe: "cripto", ativo: "BTC", quantidade: 0.01, preco: 90000, moeda: "USD" }), 5);
  assert.deepEqual(usd, { preco: 450000, preco_usd: 90000 });
  const brl = valoresCripto(op({ classe: "cripto", ativo: "BTC", quantidade: 0.01, preco: 450000, moeda: "BRL" }), 5);
  assert.deepEqual(brl, { preco: 450000, preco_usd: 90000 });
});

test("Importação: o modelo para baixar é o do código e todas as linhas de exemplo entram", () => {
  const arquivo = readFileSync(path.join(process.cwd(), "public", "modelos", "modelo-importacao-portfolio.csv"), "utf8");
  assert.equal(arquivo, "\uFEFF" + MODELO_CSV);
  const r = previa(decodificar(new TextEncoder().encode(arquivo)), { ...ctx, titulosTesouro: TITULOS }, []);
  assert.equal(r.erro, undefined);
  assert.deepEqual(r.linhas.map((l) => l.situacao), Array(7).fill("pronta"));
});
