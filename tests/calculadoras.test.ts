import { test } from "node:test";
import assert from "node:assert/strict";
import { aporteParaMeta, jurosCompostos, lerValor, mesesPorExtenso, reservaEmergencia, taxaMensal, tempoAteMeta } from "../lib/calculadoras";

const perto = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("taxa mensal equivalente", () => {
  perto(taxaMensal(12), 0.0094888, 1e-6);
  assert.equal(taxaMensal(0), 0);
  // 12 meses na taxa mensal devolvem a taxa anual
  perto(Math.pow(1 + taxaMensal(10), 12) - 1, 0.1, 1e-12);
});

test("juros compostos: só o inicial cresce pela taxa anual", () => {
  const r = jurosCompostos({ inicial: 1000, mensal: 0, taxaAnual: 10, anos: 2 });
  perto(r.final, 1210);
  assert.equal(r.investido, 1000);
  perto(r.juros, 210);
  assert.equal(r.meses, 24);
  assert.equal(r.anoAno.length, 2);
  perto(r.anoAno[0].saldo, 1100);
});

test("juros compostos: aportes mensais sem juros somam o investido", () => {
  const r = jurosCompostos({ inicial: 500, mensal: 100, taxaAnual: 0, anos: 1 });
  assert.equal(r.final, 1700);
  assert.equal(r.juros, 0);
});

test("juros compostos: série de aportes confere com a soma mês a mês", () => {
  const p = { inicial: 2000, mensal: 300, taxaAnual: 9, anos: 5 };
  const i = taxaMensal(p.taxaAnual);
  let saldo = p.inicial;
  for (let m = 0; m < 60; m++) saldo = saldo * (1 + i) + p.mensal;
  perto(jurosCompostos(p).final, saldo, 1e-6);
});

test("reserva de emergência por situação de renda", () => {
  const r = reservaEmergencia({ gastoMensal: 4000, perfil: "clt", guardado: 6000, aporteMensal: 1000 });
  assert.equal(r.meses, 6);
  assert.equal(r.ideal, 24000);
  assert.equal(r.falta, 18000);
  assert.equal(r.mesesParaCompletar, 18);
  assert.equal(reservaEmergencia({ gastoMensal: 4000, perfil: "variavel", guardado: 0, aporteMensal: 0 }).mesesParaCompletar, null);
  assert.equal(reservaEmergencia({ gastoMensal: 1000, perfil: "estavel", guardado: 5000, aporteMensal: 0 }).mesesParaCompletar, 0);
  assert.equal(reservaEmergencia({ gastoMensal: 1000, perfil: "estavel", guardado: 2500, aporteMensal: 200 }).mesesParaCompletar, 3);
});

test("aporte para uma meta fecha a conta", () => {
  const p = { meta: 100000, anos: 10, inicial: 10000, taxaAnual: 8 };
  const r = aporteParaMeta(p);
  assert.equal(r.jaChega, false);
  const confere = jurosCompostos({ inicial: p.inicial, mensal: r.aporte, taxaAnual: p.taxaAnual, anos: p.anos });
  perto(confere.final, p.meta, 1e-6);
  perto(r.investido + r.juros, p.meta, 1e-6);
  // sem juros: divide o que falta pelos meses
  perto(aporteParaMeta({ meta: 12000, anos: 1, inicial: 0, taxaAnual: 0 }).aporte, 1000);
  // o que já existe chega sozinho
  const ja = aporteParaMeta({ meta: 1000, anos: 10, inicial: 800, taxaAnual: 10 });
  assert.equal(ja.jaChega, true);
  assert.equal(ja.aporte, 0);
});

test("tempo até a meta", () => {
  assert.equal(tempoAteMeta({ meta: 1000, inicial: 1000, mensal: 0, taxaAnual: 5 }), 0);
  assert.equal(tempoAteMeta({ meta: 1200, inicial: 0, mensal: 100, taxaAnual: 0 }), 12);
  assert.equal(tempoAteMeta({ meta: 1000, inicial: 0, mensal: 0, taxaAnual: 10 }), null);
  // ida e volta com os juros compostos
  const n = tempoAteMeta({ meta: 500000, inicial: 20000, mensal: 1500, taxaAnual: 9 })!;
  const antes = jurosCompostos({ inicial: 20000, mensal: 1500, taxaAnual: 9, anos: (n - 1) / 12 }).final;
  const depois = jurosCompostos({ inicial: 20000, mensal: 1500, taxaAnual: 9, anos: n / 12 }).final;
  assert.ok(antes < 500000 && depois >= 500000);
  // só com o dinheiro guardado, sem aporte
  const s = tempoAteMeta({ meta: 2000, inicial: 1000, mensal: 0, taxaAnual: 10 })!;
  assert.ok(Math.pow(1.1, s / 12) >= 2 && Math.pow(1.1, (s - 1) / 12) < 2);
});

test("meses por extenso e leitura de valores", () => {
  assert.equal(mesesPorExtenso(0), "0 meses");
  assert.equal(mesesPorExtenso(1), "1 mês");
  assert.equal(mesesPorExtenso(12), "1 ano");
  assert.equal(mesesPorExtenso(27), "2 anos e 3 meses");
  assert.equal(mesesPorExtenso(25), "2 anos e 1 mês");
  assert.equal(lerValor("1.500,50"), 1500.5);
  assert.equal(lerValor("R$ 2.000"), 2000);
  assert.equal(lerValor("1500.5"), 1500.5);
  assert.equal(lerValor("10%"), 10);
  assert.equal(lerValor(""), 0);
  assert.equal(lerValor("abc"), 0);
  assert.equal(lerValor("-5"), 0);
});
