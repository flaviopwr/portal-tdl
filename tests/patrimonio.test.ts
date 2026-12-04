import { test } from "node:test";
import assert from "node:assert/strict";
import { agrupar, comFotoDeHoje, hojeSP, inicioPeriodo, marcasEixo, montarSerie, reaisCurto, resumoSerie, type Foto } from "../lib/patrimonio";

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

test("Patrimônio: foto de hoje substitui a gravada; barras agrupadas", () => {
  const fotos = [f("2026-12-03", [1, 1]), f("2026-12-04", [1, 2])];
  assert.deepEqual(comFotoDeHoje(fotos, f("2026-12-04", [1, 3])).map((x) => x.acoes[1]), [1, 3]);
  const dias = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  const serie = montarSerie(dias.map((d, i) => f(d, [100, 100 + i])), [], ["acoes"], "inicio", "2026-12-04");
  const semanas = agrupar(serie, 120);
  assert.ok(semanas.length <= 60 && semanas.length >= 57, String(semanas.length));
  assert.equal(semanas.at(-1)!.data, serie.at(-1)!.data);
  assert.equal(agrupar(serie.slice(0, 50)).length, 50);
});

test("Patrimônio: eixo e formatos", () => {
  assert.deepEqual(marcasEixo(0, 100), [0, 25, 50, 75, 100]);
  assert.deepEqual(marcasEixo(-0.18, 0), [-0.2, -0.15, -0.1, -0.05, 0]);
  assert.equal(reaisCurto(142577), "R$ 142,6 mil");
  assert.equal(reaisCurto(1250000), "R$ 1,3 mi");
  assert.equal(reaisCurto(950), "R$ 950");
  assert.equal(hojeSP(new Date("2026-12-05T02:30:00Z")), "2026-12-04");
});
