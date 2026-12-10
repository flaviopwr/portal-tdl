import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  CATEGORIAS, TODAS_CATEGORIAS, chaveCategoria, consolidarDiario, consolidarMensal, dataValida, filtrar,
  lancamentosDeExemplo, maisRecentes, mesesComLancamento, mesesDoPeriodo, nomeMes, porCategoria, totais, validarLancamento,
  type Lancamento,
} from "../lib/diario";
import { donoDe, donoDiarioDe } from "../lib/carteira-servidor";

const L = (id: string, tipo: Lancamento["tipo"], categoria: string, data: string, valor: number, forma: Lancamento["forma"] = "banco"): Lancamento =>
  ({ id, tipo, categoria, forma, data, valor });

test("Diário: 4 categorias de receita e 16 de despesa, terminando em Outras", () => {
  assert.deepEqual(CATEGORIAS.receita.map((c) => c.rotulo), ["Salário", "Vendas", "Aluguel", "Outros"]);
  assert.equal(CATEGORIAS.despesa.length, 16);
  assert.equal(CATEGORIAS.despesa.at(-1)!.rotulo, "Outras");
  assert.equal(new Set(TODAS_CATEGORIAS).size, 20);
  // Os ids passam na regra do banco (^[a-z_]{2,30}$)
  for (const t of ["receita", "despesa"] as const) for (const c of CATEGORIAS[t]) assert.match(c.id, /^[a-z_]{2,30}$/);
});

test("Diário: validação do formulário", () => {
  const hoje = "2026-12-10";
  const ok = validarLancamento({ tipo: "despesa", categoria: "supermercado", forma: "banco", data: "2026-12-09", valor: "1.234,567" }, hoje);
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.dados, { tipo: "despesa", categoria: "supermercado", forma: "banco", data: "2026-12-09", valor: 1234.57 });

  const erro = (f: Partial<Parameters<typeof validarLancamento>[0]>) => {
    const r = validarLancamento({ tipo: "receita", categoria: "salario", forma: "dinheiro", data: "2026-12-01", valor: "100", ...f }, hoje);
    return r.ok ? null : Object.values(r.erros)[0];
  };
  assert.equal(erro({}), null);
  assert.match(erro({ categoria: "supermercado" })!, /categoria/); // categoria de despesa numa receita
  assert.match(erro({ forma: "cartao" })!, /dinheiro ou pelo banco/);
  assert.match(erro({ data: "2026-12-11" })!, /futuro/);
  assert.match(erro({ data: "2026-02-30" })!, /Informe a data/);
  assert.match(erro({ data: "1999-12-31" })!, /2000/);
  assert.match(erro({ valor: "0" })!, /maior que zero/);
  assert.match(erro({ valor: "abc" })!, /maior que zero/);
  assert.match(erro({ valor: "0,001" })!, /mínimo/);
  assert.match(erro({ tipo: "x" as never })!, /Tipo/);
  assert.ok(dataValida("2028-02-29"));
  assert.ok(!dataValida("2026-02-29"));
});

const LANCS: Lancamento[] = [
  L("1", "receita", "salario", "2026-10-05", 5000),
  L("2", "despesa", "moradia", "2026-10-08", 2000),
  L("3", "despesa", "supermercado", "2026-10-11", 300.1),
  L("4", "despesa", "supermercado", "2026-10-19", 0.2),
  L("5", "receita", "vendas", "2026-12-03", 450.5, "dinheiro"),
  L("6", "despesa", "farmacia", "2026-12-03", 80, "dinheiro"),
  L("7", "despesa", "supermercado", "2026-12-09", 199.9),
];

test("Diário: totais em centavos, sem erro de arredondamento", () => {
  const t = totais(LANCS);
  assert.equal(t.receitas, 5450.5);
  assert.equal(t.despesas, 2580.2);
  assert.equal(t.saldo, 2870.3);
  assert.equal(t.n, 7);
  assert.equal(totais([L("a", "despesa", "outras", "2026-01-01", 0.1), L("b", "despesa", "outras", "2026-01-01", 0.2)]).despesas, 0.3);
});

test("Diário: consolidação mensal por categoria, com meses vazios", () => {
  const m = consolidarMensal(LANCS, ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(m.map((x) => [x.mes, x.receitas, x.despesas, x.saldo]), [["2026-10", 5000, 2300.3, 2699.7], ["2026-11", 0, 0, 0], ["2026-12", 450.5, 279.9, 170.6]]);
  assert.equal(m[0].porCategoria[chaveCategoria("despesa", "supermercado")], 300.3);
  assert.equal(m[2].porCategoria[chaveCategoria("receita", "vendas")], 450.5);
  assert.deepEqual(m[1].porCategoria, {});
});

test("Diário: consolidação diária do mês, até hoje no mês atual, com saldo acumulado", () => {
  const d = consolidarDiario(LANCS, "2026-12", "2026-12-10");
  assert.equal(d.length, 10);
  assert.deepEqual(d[2], { data: "2026-12-03", receitas: 450.5, despesas: 80, saldo: 370.5, acumulado: 370.5, n: 2 });
  assert.deepEqual(d[8], { data: "2026-12-09", receitas: 0, despesas: 199.9, saldo: -199.9, acumulado: 170.6, n: 1 });
  assert.equal(d[9].acumulado, 170.6);
  assert.equal(consolidarDiario(LANCS, "2026-10", "2026-12-10").length, 31);
  assert.equal(consolidarDiario([], "2028-02", "2028-12-10").length, 29);
  assert.equal(consolidarDiario([], "2027-01", "2026-12-10").length, 0);
});

test("Diário: filtro de categoria e ranking por categoria", () => {
  const sel = new Set([chaveCategoria("despesa", "supermercado"), chaveCategoria("receita", "vendas")]);
  assert.deepEqual(filtrar(LANCS, sel).map((l) => l.id), ["3", "4", "5", "7"]);
  assert.equal(filtrar(LANCS, null).length, 7);
  const r = porCategoria(LANCS, "despesa");
  assert.deepEqual(r.map((x) => [x.rotulo, x.valor, x.n]), [["Moradia", 2000, 1], ["Supermercado", 500.2, 3], ["Farmácia", 80, 1]]);
  assert.ok(Math.abs(r.reduce((a, x) => a + x.fatia, 0) - 1) < 1e-12);
});

test("Diário: meses do período e listas", () => {
  assert.equal(mesesDoPeriodo("12m", "2026-12-10", []).length, 12);
  assert.deepEqual(mesesDoPeriodo("12m", "2026-12-10", []).slice(0, 2), ["2026-01", "2026-02"]);
  assert.deepEqual(mesesDoPeriodo("ano", "2026-03-10", []), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(mesesDoPeriodo("tudo", "2026-12-10", LANCS), ["2026-10", "2026-11", "2026-12"]);
  assert.equal(mesesDoPeriodo("tudo", "2026-12-10", [L("v", "despesa", "outras", "2001-01-01", 1)])[0], "2016-12");
  assert.deepEqual(mesesComLancamento(LANCS), ["2026-12", "2026-10"]);
  assert.equal(nomeMes("2026-03"), "março de 2026");
  assert.deepEqual(maisRecentes(LANCS).slice(0, 3).map((l) => l.id), ["7", "5", "6"]);
});

test("Diário: exemplo do login simulado só tem datas até hoje e categorias válidas", () => {
  const ex = lancamentosDeExemplo("2026-12-10");
  assert.ok(ex.length > 100);
  assert.ok(ex.every((l) => l.data <= "2026-12-10" && l.data >= "2026-07-01"));
  assert.ok(ex.every((l) => validarLancamento({ ...l, valor: String(l.valor).replace(".", ",") }, "2026-12-10").ok));
  assert.deepEqual(lancamentosDeExemplo("2026-12-10"), ex); // sempre o mesmo
});

test("Diário: código anônimo próprio, diferente do da carteira", () => {
  const chave = "k".repeat(40);
  const id = "8f1c0e2a-1111-4222-8333-944455556666";
  assert.match(donoDiarioDe(id, chave), /^[0-9a-f]{64}$/);
  assert.notEqual(donoDiarioDe(id, chave), donoDe(id, chave));
  assert.equal(donoDiarioDe(id, chave), createHmac("sha256", chave).update(`diario|${id}`).digest("hex"));
  assert.throws(() => donoDiarioDe(id, "curta"));
});
