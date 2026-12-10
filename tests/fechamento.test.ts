import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveAtivo, fechamentos, listaMeses, mesAnterior, serieMensal, ultimoDiaUtil, type HistoricoMensal } from "../lib/fechamento";
import type { Operacao } from "../lib/operacoes";

const perto = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, `${a} ≠ ${b}`);
const op = (id: string, ativo: string, tipo: "compra" | "venda", data: string, quantidade: number, preco: number, classe: Operacao["classe"] = "acoes"): Operacao =>
  ({ id, classe, ativo, tipo, data, quantidade, preco, taxas: 0 });

test("Fechamento: meses, mês anterior e último dia útil", () => {
  assert.deepEqual(listaMeses("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  assert.equal(mesAnterior("2026-01"), "2025-12");
  assert.equal(mesAnterior("2026-10"), "2026-09");
  assert.equal(ultimoDiaUtil("2026-05"), "2026-05-29"); // 31/05/2026 é domingo
  assert.equal(ultimoDiaUtil("2026-11"), "2026-11-30");
  assert.equal(ultimoDiaUtil("2025-12", { "2025-12": "2025-12-30" }), "2025-12-30"); // 31/12 não tem pregão
});

test("Fechamento: posição na data de cada mês, preço do fim do mês e cotação atual no mês corrente", () => {
  const ops = [op("1", "PETR4", "compra", "2026-09-15", 100, 30), op("2", "PETR4", "compra", "2026-10-20", 100, 34)];
  const hist: HistoricoMensal = { precos: { [chaveAtivo("acoes", "PETR4")]: { "2026-09": 32, "2026-10": 35, "2026-11": 33 } }, fimDeMes: {} };
  const fs = fechamentos(ops, hist, () => 36, "2026-12-10");
  assert.deepEqual(fs.map((f) => [f.mes, f.data]), [["2026-09", "2026-09-30"], ["2026-10", "2026-10-30"], ["2026-11", "2026-11-30"], ["2026-12", "2026-12-10"]]);
  assert.deepEqual(fs.map((f) => f.classes.acoes.saldo), [3200, 7000, 6600, 7200]);
  assert.deepEqual(fs.map((f) => f.classes.acoes.investido), [3000, 6400, 6400, 6400]);
  assert.equal(fs[1].classes.acoes.fluxos.length, 1);
  assert.deepEqual(fs.flatMap((f) => f.semPreco), []);
});

test("Fechamento: compra depois do último dia útil entra no mês seguinte; venda baixa a posição", () => {
  const ops = [
    op("1", "BTC", "compra", "2026-10-31", 1, 100, "cripto"), // sábado, depois do fechamento de 30/10
    op("2", "BTC", "venda", "2026-11-10", 0.5, 120, "cripto"),
  ];
  const hist: HistoricoMensal = { precos: { "cripto|BTC": { "2026-10": 90, "2026-11": 130 } }, fimDeMes: {} };
  const fs = fechamentos(ops, hist, () => 140, "2026-12-05");
  assert.equal(fs[0].classes.cripto.saldo, 0);
  assert.equal(fs[1].classes.cripto.saldo, 65);
  assert.equal(fs[1].classes.cripto.investido, 50);
  assert.deepEqual(fs[1].classes.cripto.fluxos.map((x) => x.valor), [100, -60]);
  assert.equal(fs[2].classes.cripto.saldo, 70);
});

test("Fechamento: sem fechamento usa o último conhecido; sem nenhum, o preço médio, e avisa", () => {
  const ops = [op("1", "VALE3", "compra", "2026-07-10", 10, 60)];
  const hist: HistoricoMensal = { precos: { "acoes|VALE3": { "2026-09": 66 } }, fimDeMes: {} };
  const fs = fechamentos(ops, hist, () => null, "2026-11-03");
  assert.deepEqual(fs.map((f) => f.classes.acoes.saldo), [600, 600, 660, 660, 660]);
  assert.deepEqual(fs.map((f) => f.semPreco.length), [1, 1, 0, 0, 0]);
});

test("Fechamento: rentabilidade mensal desconta aportes (Dietz) e o período parte do fechamento anterior", () => {
  // compra de 100 em 15/09, vale 110 no fim de setembro; aporte de 100 no último dia útil de outubro; tudo vale 231 em novembro
  const ops = [op("1", "X", "compra", "2026-09-15", 10, 10), op("2", "X", "compra", "2026-10-30", 10, 11)];
  const hist: HistoricoMensal = { precos: { "acoes|X": { "2026-09": 11, "2026-10": 11, "2026-11": 11.55 } }, fimDeMes: {} };
  const fs = fechamentos(ops, hist, () => 11.55, "2026-12-01");
  const { pontos, rentabilidade } = serieMensal(fs, ["acoes"], "inicio", "2026-12-01");
  assert.deepEqual(pontos.map((p) => p.saldo), [110, 220, 231, 231]);
  perto(pontos[0].indice, 1.1); // 10% em setembro
  perto(pontos[1].indice, 1.1); // outubro: o aporte não conta como ganho
  perto(pontos[2].indice, 1.1 * 1.05);
  perto(rentabilidade!, 1.1 * 1.05 - 1);
  const ano = serieMensal(fs, ["acoes"], "ano", "2026-12-01");
  assert.equal(ano.pontos.length, 4); // tudo em 2026
  const so2027 = serieMensal(fechamentos(ops, hist, () => 10.395, "2027-01-15"), ["acoes"], "ano", "2027-01-15");
  assert.equal(so2027.pontos.length, 1);
  perto(so2027.rentabilidade!, -0.1); // de 11,55 (fechamento de dezembro) para 10,395
  perto(so2027.pontos[0].drawdown, -0.1);
});

test("Fechamento: classes escolhidas e carteira vazia", () => {
  const ops = [op("1", "PETR4", "compra", "2026-11-03", 10, 30), op("2", "BTC", "compra", "2026-11-03", 1, 300, "cripto")];
  const fs = fechamentos(ops, { precos: {}, fimDeMes: {} }, (c) => (c === "cripto" ? 330 : 33), "2026-11-20");
  assert.equal(serieMensal(fs, ["cripto"], "inicio", "2026-11-20").pontos[0].saldo, 330);
  assert.equal(serieMensal(fs, ["acoes", "cripto"], "inicio", "2026-11-20").pontos[0].saldo, 660);
  assert.deepEqual(fechamentos([], { precos: {}, fimDeMes: {} }, () => 1, "2026-11-20"), []);
});
