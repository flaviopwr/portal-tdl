import { test } from "node:test";
import assert from "node:assert/strict";
import { comFotoDeHoje, mensal, rotulosMensais, hojeSP, inicioPeriodo, marcasEixo, montarSerie, reaisCurto, resumoSerie, type Foto } from "../lib/patrimonio";

const f = (data: string, acoes: [number, number], cripto: [number, number] = [0, 0]): Foto => ({ data, acoes, cripto, tesouro: [0, 0], etfs: [0, 0] });
const perto = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("Patrimônio: rentabilidade desconta aportes; drawdown a partir do pico", () => {
  const fotos = [f("2026-12-01", [1000, 1000]), f("2026-12-02", [1000, 1100]), f("2026-12-03", [1500, 1600]), f("2026-12-04", [1500, 1320])];
  const movs = [{ data: "2026-12-03", classe: "acoes" as const, valor: 500 }];
  const s = montarSerie(fotos, movs, ["acoes"], "inicio", "2026-12-04");
  assert.deepEqual(s.map((p) => p.saldo), [1000, 1100, 1600, 1320]);
  perto(s[1].indice, 1.1);
  perto(s[2].indice, 1.1); // o aporte de 500 não conta como ganho
  perto(s[3].indice, 1.1 * (1320 / 1600));
  perto(s[3].drawdown, 1320 / 1600 - 1);
  assert.equal(s[2].drawdown, 0);
  const r = resumoSerie(s);
  perto(r.rentabilidade!, 1.1 * (1320 / 1600) - 1);
  perto(r.piorQueda, -0.175);
});

test("Patrimônio: soma só as classes escolhidas e corta pelo período", () => {
  const fotos = [f("2025-06-30", [100, 100], [50, 50]), f("2026-01-02", [100, 110], [50, 40]), f("2026-12-04", [100, 120], [50, 60])];
  assert.deepEqual(montarSerie(fotos, [], ["acoes", "cripto"], "inicio", "2026-12-04").map((p) => p.saldo), [150, 150, 180]);
  assert.deepEqual(montarSerie(fotos, [], ["cripto"], "ano", "2026-12-04").map((p) => p.saldo), [40, 60]);
  assert.equal(inicioPeriodo("5a", "2026-12-04"), "2021-12-04");
  assert.equal(inicioPeriodo("10a", "2026-12-04"), "2016-12-04");
  assert.equal(inicioPeriodo("inicio", "2026-12-04"), null);
  assert.equal(resumoSerie(montarSerie([fotos[0]], [], ["acoes"], "inicio", "2026-12-04")).rentabilidade, null);
});

test("Patrimônio: foto de hoje substitui a gravada; série mês a mês", () => {
  const fotos = [f("2026-12-03", [1, 1]), f("2026-12-04", [1, 2])];
  assert.deepEqual(comFotoDeHoje(fotos, f("2026-12-04", [1, 3])).map((x) => x.acoes[1]), [1, 3]);
  // 10/10 a 04/12: fim de outubro, de novembro e o dia de hoje (mês atual)
  const dias = Array.from({ length: 56 }, (_, i) => new Date(Date.UTC(2026, 9, 10 + i)).toISOString().slice(0, 10));
  const valores = dias.map((d) => (d === "2026-10-31" ? 130 : d === "2026-11-30" ? 104 : 120));
  const serie = mensal(montarSerie(dias.map((d, i) => f(d, [100, valores[i]])), [], ["acoes"], "inicio", "2026-12-04"));
  assert.deepEqual(serie.map((p) => p.data), ["2026-10-31", "2026-11-30", "2026-12-04"]);
  assert.deepEqual(serie.map((p) => p.saldo), [130, 104, 120]);
  // drawdown refeito sobre os meses: pico em outubro (130), queda em novembro para 104 (−20%)
  assert.equal(Number(serie[1].drawdown.toFixed(4)), -0.2);
  assert.deepEqual(rotulosMensais(serie, "2026-12-04"), ["outubro de 2026", "novembro de 2026", "dezembro de 2026 (até hoje)"]);
  // abaixo do início do período também conta como queda
  const queda = mensal(montarSerie([f("2026-11-10", [100, 100]), f("2026-11-30", [100, 90])], [], ["acoes"], "inicio", "2026-12-04"));
  assert.equal(Number(queda[0].drawdown.toFixed(4)), -0.1);
  assert.deepEqual(mensal([]), []);
});

test("Patrimônio: eixo e formatos", () => {
  assert.deepEqual(marcasEixo(0, 100), [0, 25, 50, 75, 100]);
  assert.deepEqual(marcasEixo(-0.18, 0), [-0.2, -0.15, -0.1, -0.05, 0]);
  assert.equal(reaisCurto(142577), "R$ 142,6 mil");
  assert.equal(reaisCurto(1250000), "R$ 1,3 mi");
  assert.equal(reaisCurto(950), "R$ 950");
  assert.equal(hojeSP(new Date("2026-12-05T02:30:00Z")), "2026-12-04");
});
