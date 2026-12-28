import { test } from "node:test";
import assert from "node:assert/strict";
import { donoDe, donoDiarioDe, donoWealthDe } from "../lib/carteira-servidor";
import { anoAAno, calcularTotais, dividaHoje, financiamentosDoBem, formVazio, lerItem, lerTotais, liquido, mesAMes, mesesEntre, nomeItem, oQueMudou, paraForm, proximoNum, SUBS, totalBens, validarItem, type FormItem, type Item, type TipoItem, type Totais } from "../lib/wealth";

const hoje = "2026-12-28";
const item = (tipo: TipoItem, f: Partial<FormItem>, id = "a", num = 1): Item => {
  const r = validarItem({ ...formVazio(tipo, hoje), ...f }, hoje);
  assert.ok(r.ok, r.ok ? "" : r.erro);
  return { ...r.dados, id, num, dolar: null };
};
const erro = (tipo: TipoItem, f: Partial<FormItem>) => { const r = validarItem({ ...formVazio(tipo, hoje), ...f }, hoje); return r.ok ? null : r.erro; };

test("Wealth: validação de bens, contas e dívidas", () => {
  assert.match(erro("imovel", { valor: "500.000" })!, /aquisição/);
  assert.equal(erro("imovel", { valor: "R$ 500.000,00", aquisicao: "2019-03-15", compra: "380.000" }), null);
  assert.match(erro("imovel", { valor: "1", aquisicao: "2027-01-01" })!, /futuro/);
  assert.match(erro("conta", { valor: "-200" })!, /cheque especial/);
  assert.equal(erro("conta", { valor: "0" }), null);
  assert.match(erro("conta", { valor: "10", em: "2026-12-29" })!, /futuro/);
  assert.match(erro("conta", { valor: "10", moeda: "EUR" })!, /reais ou dólares/);
  assert.match(erro("divida", { valor: "" })!, /falta pagar/);
  assert.match(erro("divida", { sub: "cartao" })!, /fatura/);
  assert.match(erro("divida", { sub: "cartao", parcelados: [{ parcela: "300", faltam: "0" }] })!, /parcelada/);
  assert.match(erro("divida", { valor: "10", faltam: "2,5" })!, /inteiro/);
  assert.match(erro("conta", { tipo: "toString" as never })!, /Tipo/);
  assert.equal(new Set(SUBS.divida.map((s) => s.id)).size, SUBS.divida.length);
});

test("Wealth: item vai e volta do banco e do formulário sem mudar", () => {
  const i = item("divida", { sub: "fin_veiculo", valor: "18.000", parcela: "650", juros: "1,45", faltam: "36", bem: "x1" });
  assert.deepEqual(lerItem("a", JSON.parse(JSON.stringify(i))), i);
  const r = validarItem(paraForm(i), hoje);
  assert.ok(r.ok); assert.equal(r.dados.juros, 1.45); assert.equal(r.dados.bem, "x1");
  assert.equal(lerItem("a", { tipo: "imovel" }), null);
});

test("Wealth: meses completos", () => {
  assert.equal(mesesEntre("2026-11-28", hoje), 1);
  assert.equal(mesesEntre("2026-11-29", hoje), 0);
  assert.equal(mesesEntre("2026-01-31", "2026-02-28"), 1);
  assert.equal(mesesEntre("2025-12-28", hoje), 12);
});

test("Wealth: baixa mensal das dívidas (SAC, Price, sem juros e cartão)", () => {
  const sac = item("divida", { sub: "fin_imovel", valor: "120.000", juros: "1", faltam: "120", sistema: "sac", em: "2026-10-28" });
  assert.deepEqual(dividaHoje(sac, hoje), { saldo: 118000, estimado: true, porMes: 2180, quitacao: "2036-10" });
  // Price: 1.000 a 1% em 12x = 88,85; depois de 1 mês, 1.000 × 1,01 − 88,85 = 921,15
  const price = item("divida", { sub: "emp_pessoal", valor: "1.000", juros: "1", faltam: "12", em: "2026-11-28" });
  assert.deepEqual(dividaHoje(price, hoje), { saldo: 921.15, estimado: true, porMes: 88.85, quitacao: "2027-11" });
  assert.equal(dividaHoje(item("divida", { sub: "emp_pessoas", valor: "1.000", faltam: "10", em: "2026-09-28" }), hoje).saldo, 700);
  assert.equal(dividaHoje(item("divida", { sub: "emp_pessoal", valor: "1.000", faltam: "2", em: "2026-01-28" }), hoje).saldo, 0);
  assert.equal(dividaHoje(item("divida", { sub: "cheque_especial", valor: "500", em: "2026-01-28" }), hoje).saldo, 500);
  const cartao = item("divida", { sub: "cartao", valor: "1.500", parcelados: [{ parcela: "300", faltam: "6" }] });
  assert.deepEqual(dividaHoje(cartao, hoje), { saldo: 3300, estimado: false, porMes: 300, quitacao: "2027-06" });
  assert.equal(dividaHoje({ ...cartao, em: "2026-10-28" }, hoje).saldo, 2700);
});

test("Wealth: totais em reais, com dólar, e financiamento separado da garantia", () => {
  const itens = [
    item("conta", { valor: "1.000", moeda: "USD", pais: "Estados Unidos" }, "c"),
    item("renda_fixa", { valor: "45.000" }, "r"),
    item("imovel", { valor: "500.000", aquisicao: "2019-03-15" }, "i"),
    item("divida", { sub: "fin_imovel", valor: "200.000", bem: "i" }, "f"),
    item("divida", { sub: "emp_garantia", valor: "10.000", bem: "i" }, "g"),
  ];
  const t = calcularTotais(itens, { classes: [{ classe: "acoes", saldo: 5000 }], completo: true }, hoje, 5.5);
  assert.equal(t.conta, 5500); assert.equal(t.investimentos, 50000); assert.equal(t.dividas, 210000);
  assert.equal(totalBens(t), 555500); assert.equal(liquido(t), 345500);
  assert.deepEqual(financiamentosDoBem(itens, "i").map((x) => x.id), ["f"]);
  assert.equal(calcularTotais([{ ...itens[0], dolar: 5 }], null, hoje, null).conta, 5000);
});

test("Wealth: nomes automáticos por tipo", () => {
  const a = item("divida", { sub: "emp_pessoal", valor: "1" }, "a", 2);
  assert.equal(nomeItem(a), "Empréstimo 2");
  assert.equal(proximoNum([a], { tipo: "divida", sub: "cheque_especial" }), 3);
  assert.equal(proximoNum([a], { tipo: "divida", sub: "cartao" }), 1);
});

const T = (investimentos: number, dividas = 0): Totais => ({ investimentos, conta: 0, imovel: 0, veiculo: 0, previdencia: 0, empresa: 0, dividas });
test("Wealth: ano a ano usa o último fechamento do ano e o valor de agora", () => {
  const f = [{ mes: "2024-12", manual: true, totais: T(100) }, { mes: "2025-06", manual: false, totais: T(150) }, { mes: "2025-11", manual: false, totais: T(200, 50) }, { mes: "2026-03", manual: false, totais: T(1) }];
  const l = anoAAno(f, T(300, 30), hoje);
  assert.deepEqual(l.map((x) => [x.ano, liquido(x.totais), x.variacao, x.pct]), [[2024, 100, null, null], [2025, 150, 50, 0.5], [2026, 270, 120, 0.8]]);
  assert.equal(anoAAno([f[0]], T(5), hoje)[1].variacao, null); // falta 2025: não compara
  assert.deepEqual(mesAMes(f, T(300), hoje), [{ mes: "2026-03", valor: 1 }, { mes: "2026-12", valor: 300 }]);
  const m = oQueMudou(T(200, 50), T(300, 30));
  assert.equal(m.reduce((a, x) => a + x.valor, 0), 120);
  assert.equal(m.at(-1)!.rotulo, "Redução das dívidas");
  assert.equal(lerTotais({ ...T(1), conta: -1 }), null);
});

test("Wealth: código anônimo próprio", () => {
  const k = "k".repeat(40);
  assert.equal(new Set([donoDe("u", k), donoDiarioDe("u", k), donoWealthDe("u", k)]).size, 3);
});
