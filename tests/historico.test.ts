import { test } from "node:test";
import assert from "node:assert/strict";
import { lerCotahist, lerKlinesBinance, mensaisTesouro } from "../lib/fontes/leitores";

test("Tesouro mensal: PU de venda no último dia útil de cada mês e calendário de fins de mês", () => {
  const csv = [
    "Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha",
    "Tesouro Selic;01/03/2029;27/11/2026;0,05;0,06;17000,00;16990,00;16990,00",
    "Tesouro Selic;01/03/2029;30/11/2026;0,05;0,06;17010,00;17000,50;17000,50",
    "Tesouro IPCA+;15/08/2040;30/11/2026;6,9;7,0;1500,00;1490,10;1490,10",
    "Tesouro Selic;01/03/2029;30/10/2026;0,05;0,06;16800,00;16790,00;16790,00",
    "Tesouro Selic;01/03/2029;29/10/2026;0,05;0,06;16790,00;16780,00;16780,00",
    "Tesouro Selic;01/03/2029;28/12/2014;0,05;0,06;6000,00;5990,00;5990,00",
  ].join("\n");
  const r = mensaisTesouro(csv, "2016-01-01");
  assert.deepEqual(r.fimDeMes, { "2026-11": "2026-11-30", "2026-10": "2026-10-30" });
  assert.deepEqual(r.precos["Tesouro Selic|2029-03-01"], { "2026-11": 17000.5, "2026-10": 16790 });
  assert.deepEqual(r.precos["Tesouro IPCA+|2040-08-15"], { "2026-11": 1490.1 });
});

/** Uma linha do COTAHIST com 245 posições. */
function linha(data: string, ticker: string, tpmerc: string, preult: number, fatcot = 1): string {
  const c = Array(245).fill(" ");
  const pos = (ini: number, txt: string) => [...txt].forEach((ch, i) => (c[ini - 1 + i] = ch));
  pos(1, "01");
  pos(3, data.replace(/-/g, ""));
  pos(11, "02");
  pos(13, ticker.padEnd(12));
  pos(25, tpmerc);
  pos(109, String(Math.round(preult * 100)).padStart(13, "0"));
  pos(211, String(fatcot).padStart(7, "0"));
  return c.join("");
}

test("B3 COTAHIST: fechamento à vista no último pregão em que cada código negociou", () => {
  const txt = [
    "00COTAHIST.2026BOVESPA 20261201" + " ".repeat(214),
    linha("2026-11-27", "PETR4", "010", 35.1),
    linha("2026-11-30", "PETR4", "010", 36.25),
    linha("2026-11-30", "PETRK360", "070", 1.2), // opção: fica de fora
    linha("2026-11-26", "XPTO3", "010", 4.5), // não negociou no último dia: vale o último fechamento
    linha("2026-11-30", "BOVA11", "010", 1520, 10), // fator de cotação
    linha("2026-11-30", "PETR4F", "020", 36.3), // fracionário: fica de fora
    "99COTAHIST.2026BOVESPA 20261201" + " ".repeat(214),
  ].join("\r\n");
  const r = lerCotahist(new TextEncoder().encode(txt));
  assert.equal(r.data, "2026-11-30");
  assert.deepEqual(r.fechamentos, { PETR4: 36.25, XPTO3: 4.5, BOVA11: 152 });
});

test("Binance: fechamento diário por data (UTC)", () => {
  const dia = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
  const json = [
    [dia("2026-11-29"), "500000", "510000", "490000", "505000.5", "10", dia("2026-11-29") + 864e5 - 1],
    [dia("2026-11-30"), "505000", "520000", "500000", "515000", "12", dia("2026-11-30") + 864e5 - 1],
  ];
  const m = lerKlinesBinance(json);
  assert.equal(m.get("2026-11-30"), 515000);
  assert.equal(m.get("2026-11-29"), 505000.5);
  assert.throws(() => lerKlinesBinance({ code: -1121, msg: "Invalid symbol." }));
});
