import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aplicarFechamento, fechamentoValido, lerFechamentoTesouro, sessaoTesouro } from "../lib/tesouro-fechamento";

const f = lerFechamentoTesouro(JSON.parse(readFileSync(new URL("../fixtures/tesourodireto-resgatar.json", import.meta.url), "utf8")));
const br = (s: string) => new Date(`${s}:00-03:00`);

test("Fechamento do Tesouro: o dia vira às 18h30 de Brasília e pula o fim de semana", () => {
  assert.equal(sessaoTesouro(br("2026-12-30T18:29")), "2026-12-29");
  assert.equal(sessaoTesouro(br("2026-12-30T18:30")), "2026-12-30");
  assert.equal(sessaoTesouro(br("2026-12-30T23:59")), "2026-12-30");
  assert.equal(sessaoTesouro(br("2027-01-02T19:00")), "2027-01-01"); // sábado
  assert.equal(sessaoTesouro(br("2027-01-04T09:00")), "2027-01-01"); // segunda cedo
});

test("Fechamento do Tesouro: recusa preço do meio do dia e aceita feriado depois das 20h", () => {
  const agora = br("2026-12-30T18:31");
  assert.equal(fechamentoValido({ data: "2026-12-30", hora: "18:00" }, "2026-12-30", agora), true);
  assert.equal(fechamentoValido({ data: "2026-12-30", hora: "15:10" }, "2026-12-30", agora), false);
  assert.equal(fechamentoValido({ data: "2026-12-30", hora: "11:00" }, "2026-12-29", br("2026-12-30T11:05")), false);
  assert.equal(fechamentoValido({ data: "2026-12-31", hora: "18:00" }, "2027-01-01", br("2027-01-01T18:31")), false);
  assert.equal(fechamentoValido({ data: "2026-12-31", hora: "18:00" }, "2027-01-01", br("2027-01-01T20:01")), true);
});

test("Fechamento do Tesouro: troca o preço e mantém o identificador da carteira", () => {
  assert.equal(f.data, "2026-12-29");
  assert.equal(f.hora, "18:00");
  const id = "Tesouro Renda+ Aposentadoria Extra|2064-12-15";
  const base = { nome: "Tesouro Renda+ 2045", vencimento: "2064-12-15" };
  const r = aplicarFechamento([{ id, pu: 725.87, ...base }, { id: "Tesouro X|2099-01-01", pu: 10, nome: "X", vencimento: "2099-01-01" }], f);
  assert.deepEqual(r.map((t) => [t.id, t.pu]), [[id, 733.2], ["Tesouro X|2099-01-01", 10]]);
  assert.ok(aplicarFechamento([], f).some((t) => t.id === id));
});
