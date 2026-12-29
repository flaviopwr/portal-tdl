import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { edicaoRecente, fraseDaSemana, LIMITE_X, semanaDe, tamanhoNoX, textosDoAviso } from "../lib/aviso";
import { lerResumoSemanal } from "../lib/relatorios";

const r5 = lerResumoSemanal(JSON.parse(readFileSync("fixtures/Resumo_Semanal_2026-12-25.json", "utf8")))!;

test("faixa: vale de sexta até a quinta seguinte", () => {
  assert.equal(edicaoRecente("2026-12-25", "2026-12-25"), true);
  assert.equal(edicaoRecente("2026-12-25", "2026-12-31"), true);
  assert.equal(edicaoRecente("2026-12-25", "2027-01-01"), false);
  assert.equal(edicaoRecente("2026-12-25", "2026-12-24"), false);
});

test("semana na virada do mês", () => {
  assert.equal(semanaDe("2026-12-25"), "Semana de 21 a 25 de dezembro");
  assert.equal(semanaDe("2027-01-01"), "Semana de 28 de dezembro a 1 de janeiro");
});

test("a frase da semana não repete as variações", () => {
  assert.match(fraseDaSemana(r5.resumo), /^Chips caem/);
  assert.equal(fraseDaSemana("Ibovespa +1,00% e dólar −0,50% na semana."), "");
  assert.equal(fraseDaSemana("Semana calma nos mercados."), "Semana calma nos mercados.");
});

test("textos: variações certas, endereço e aviso educacional em todos", () => {
  const t = textosDoAviso(r5);
  for (const x of Object.values(t)) { assert.match(x, /Edição #5/); assert.match(x, /[Nn]ão é recomendação/); }
  assert.match(t.whatsapp, /Dólar ▼ 0,51%/);
  assert.match(t.whatsapp, /Ibovespa ▲ 1,17%/);
  assert.match(t.whatsapp, /https:\/\/tiodalanchaclub\.com\.br\/estrategia/);
  assert.match(t.instagram, /Link na bio/);
});

test("X: cabe no limite, com frase curta ou longa, sem cortar no meio", () => {
  assert.equal(tamanhoNoX("abc tiodalanchaclub.com.br/estrategia"), 27);
  assert.equal(tamanhoNoX("⚓"), 2);
  assert.ok(tamanhoNoX(textosDoAviso(r5).x) <= LIMITE_X);
  const curta = textosDoAviso({ ...r5, resumo: "Ibovespa +1,17% na semana. Semana calma." });
  assert.match(curta.x, /Semana calma\./);
  assert.ok(tamanhoNoX(curta.x) <= LIMITE_X);
});
