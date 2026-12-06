import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ESCALAS,
  aporteParaMeta,
  escala,
  jurosCompostos,
  mesesPorExtenso,
  pontosResumo,
  posicaoNaEscala,
  reservaEmergencia,
  serie,
  taxaMensal,
  tempoAteMeta,
} from "../lib/calculadoras";

const perto = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test("taxa mensal equivalente", () => {
  perto(taxaMensal(12), 0.0094888, 1e-6);
  assert.equal(taxaMensal(0), 0);
  // 12 meses na taxa mensal devolvem a taxa anual
  perto(Math.pow(1 + taxaMensal(10), 12) - 1, 0.1, 1e-12);
});

test("série mês a mês: aportes + juros = total, em todos os pontos", () => {
  const s = serie({ inicial: 1000, mensal: 200, taxaAnual: 8, meses: 30 });
  assert.equal(s.length, 31);
  assert.equal(s[0].total, 1000);
  assert.equal(s[0].juros, 0);
  for (const p of s) perto(p.aportes + p.juros, p.total, 1e-9);
  assert.equal(s[30].aportes, 1000 + 200 * 30);
  // meta corrigida pela inflação mês a mês
  const m = serie({ inicial: 0, mensal: 0, taxaAnual: 0, meses: 24, meta: 1000, inflacaoAnual: 10 });
  perto(m[12].meta!, 1100, 1e-9);
  perto(m[24].meta!, 1210, 1e-9);
});

test("juros compostos: só o inicial cresce pela taxa anual", () => {
  const r = jurosCompostos({ inicial: 1000, mensal: 0, taxaAnual: 10, anos: 2 });
  perto(r.final, 1210);
  assert.equal(r.investido, 1000);
  perto(r.juros, 210);
  assert.equal(r.meses, 24);
  assert.equal(r.serie.length, 25);
  perto(r.serie[12].total, 1100);
});

test("juros compostos: aportes mensais sem juros somam o investido", () => {
  const r = jurosCompostos({ inicial: 500, mensal: 100, taxaAnual: 0, anos: 1 });
  assert.equal(r.final, 1700);
  assert.equal(r.juros, 0);
});

test("juros compostos: confere com a fórmula fechada", () => {
  const p = { inicial: 2000, mensal: 300, taxaAnual: 9, anos: 5 };
  const i = taxaMensal(p.taxaAnual);
  const n = 60;
  const fechada = p.inicial * Math.pow(1 + i, n) + (p.mensal * (Math.pow(1 + i, n) - 1)) / i;
  perto(jurosCompostos(p).final, fechada, 1e-6);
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

test("reserva com rendimento completa antes e o gráfico vai até o prazo", () => {
  const sem = reservaEmergencia({ gastoMensal: 4000, perfil: "clt", guardado: 0, aporteMensal: 500 });
  const com = reservaEmergencia({ gastoMensal: 4000, perfil: "clt", guardado: 0, aporteMensal: 500, taxaAnual: 10 });
  assert.equal(sem.mesesParaCompletar, 48);
  assert.ok(com.mesesParaCompletar! < 48);
  const ult = com.serie[com.serie.length - 1];
  assert.equal(ult.mes, com.mesesParaCompletar);
  assert.ok(ult.total >= com.ideal);
  assert.ok(com.serie[com.serie.length - 2].total < com.ideal);
  assert.ok(ult.juros > 0);
  // só o rendimento sobre o que já está guardado também completa
  assert.ok(reservaEmergencia({ gastoMensal: 1000, perfil: "estavel", guardado: 2500, aporteMensal: 0, taxaAnual: 12 }).mesesParaCompletar! > 0);
});

test("aporte para uma meta fecha a conta (sem inflação)", () => {
  const p = { meta: 100000, anos: 10, inicial: 10000, taxaAnual: 8 };
  const r = aporteParaMeta(p);
  assert.equal(r.jaChega, false);
  assert.equal(r.metaCorrigida, 100000);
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

test("aporte para uma meta corrigida pela inflação", () => {
  const r = aporteParaMeta({ meta: 100000, anos: 10, inicial: 0, taxaAnual: 10, inflacaoAnual: 5 });
  perto(r.metaCorrigida, 100000 * Math.pow(1.05, 10), 1e-6);
  const fim = r.serie[r.serie.length - 1];
  perto(fim.total, r.metaCorrigida, 1e-6);
  perto(fim.meta!, r.metaCorrigida, 1e-6);
  assert.ok(r.aporte > aporteParaMeta({ meta: 100000, anos: 10, inicial: 0, taxaAnual: 10 }).aporte);
  // a inflação pode fazer o que já existe deixar de bastar
  assert.equal(aporteParaMeta({ meta: 1000, anos: 10, inicial: 800, taxaAnual: 3, inflacaoAnual: 4 }).jaChega, false);
});

test("tempo até a meta (sem inflação)", () => {
  assert.equal(tempoAteMeta({ meta: 1000, inicial: 1000, mensal: 0, taxaAnual: 5 }).meses, 0);
  assert.equal(tempoAteMeta({ meta: 1200, inicial: 0, mensal: 100, taxaAnual: 0 }).meses, 12);
  assert.equal(tempoAteMeta({ meta: 1000, inicial: 0, mensal: 0, taxaAnual: 10 }).meses, null);
  // ida e volta com os juros compostos
  const n = tempoAteMeta({ meta: 500000, inicial: 20000, mensal: 1500, taxaAnual: 9 }).meses!;
  const antes = jurosCompostos({ inicial: 20000, mensal: 1500, taxaAnual: 9, anos: (n - 1) / 12 }).final;
  const depois = jurosCompostos({ inicial: 20000, mensal: 1500, taxaAnual: 9, anos: n / 12 }).final;
  assert.ok(antes < 500000 && depois >= 500000);
  // só com o dinheiro guardado, sem aporte
  const s = tempoAteMeta({ meta: 2000, inicial: 1000, mensal: 0, taxaAnual: 10 }).meses!;
  assert.ok(Math.pow(1.1, s / 12) >= 2 && Math.pow(1.1, (s - 1) / 12) < 2);
});

test("tempo até a meta com inflação: leva mais tempo e pode não chegar", () => {
  const base = { meta: 1000000, inicial: 50000, mensal: 2000, taxaAnual: 10 };
  const sem = tempoAteMeta(base).meses!;
  const com = tempoAteMeta({ ...base, inflacaoAnual: 4 });
  assert.ok(com.meses! > sem);
  const pt = com.serie[com.meses!];
  assert.ok(pt.total >= pt.meta! - 1e-6);
  assert.ok(com.serie[com.meses! - 1].total < com.serie[com.meses! - 1].meta!);
  perto(com.metaCorrigida!, 1000000 * Math.pow(1.04, com.meses! / 12), 1e-3);
  // rentabilidade abaixo da inflação e sem aporte: nunca alcança
  assert.equal(tempoAteMeta({ meta: 2000, inicial: 1000, mensal: 0, taxaAnual: 3, inflacaoAnual: 5 }).meses, null);
});

test("resumo dos pontos: mês a mês até 5 anos, depois por ano com o último mês", () => {
  const curta = serie({ inicial: 0, mensal: 1, taxaAnual: 0, meses: 60 });
  assert.equal(pontosResumo(curta).unidade, "mes");
  assert.equal(pontosResumo(curta).pontos.length, 61);
  const longa = serie({ inicial: 0, mensal: 1, taxaAnual: 0, meses: 125 });
  const r = pontosResumo(longa);
  assert.equal(r.unidade, "ano");
  assert.deepEqual(r.pontos.map((p) => p.mes), [0, 12, 24, 36, 48, 60, 72, 84, 96, 108, 120, 125]);
});

test("escalas das barras de arrastar", () => {
  assert.deepEqual(escala([[10, 5], [30, 10]]), [0, 5, 10, 20, 30]);
  assert.deepEqual(escala([[3, 1]], 1), [1, 2, 3]);
  for (const [nome, v] of Object.entries(ESCALAS)) {
    for (let k = 1; k < v.length; k++) assert.ok(v[k] > v[k - 1], `${nome} não é crescente`);
  }
  // os valores iniciais das calculadoras estão nas escalas
  for (const x of [0, 1000, 10000, 50000, 500000, 1000000, 10000000]) assert.ok(ESCALAS.patrimonio.includes(x), `patrimônio ${x}`);
  for (const x of [0, 500, 2000, 50000]) assert.ok(ESCALAS.aporte.includes(x), `aporte ${x}`);
  assert.ok(ESCALAS.gasto.includes(4000));
  assert.ok(ESCALAS.taxa.includes(10) && ESCALAS.taxa.includes(10.25));
  assert.ok(ESCALAS.inflacao.includes(4) && ESCALAS.inflacao[ESCALAS.inflacao.length - 1] === 15);
  assert.equal(ESCALAS.anos[0], 1);
  assert.equal(ESCALAS.anos[ESCALAS.anos.length - 1], 50);
  assert.equal(posicaoNaEscala([0, 5, 10, 20], 12), 2);
  assert.equal(posicaoNaEscala([0, 5, 10, 20], 999), 3);
});

test("meses por extenso", () => {
  assert.equal(mesesPorExtenso(0), "0 meses");
  assert.equal(mesesPorExtenso(1), "1 mês");
  assert.equal(mesesPorExtenso(12), "1 ano");
  assert.equal(mesesPorExtenso(27), "2 anos e 3 meses");
  assert.equal(mesesPorExtenso(25), "2 anos e 1 mês");
});
