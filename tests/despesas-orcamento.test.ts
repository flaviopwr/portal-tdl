import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CATEGORIAS, type Lancamento } from "../lib/diario";
import { decodificar } from "../lib/importacao";
import { conferirComDiario, lerCategoria, lerForma, lerPlanilhaDespesas, marcarRepetidas } from "../lib/importacao-despesas";
import { compararOrcamento, lerFormOrcamento, limparOrcamento } from "../lib/orcamento";

const HOJE = "2026-12-29";
const ler = (t: string) => { const r = lerPlanilhaDespesas(t, HOJE); assert.ok("linhas" in r, "erro" in r ? r.erro : ""); return r.linhas; };
const D = (id: string, categoria: string, data: string, valor: number, tipo: Lancamento["tipo"] = "despesa"): Lancamento => ({ id, tipo, categoria, forma: "banco", data, valor });

test("modelo: todas as linhas de exemplo entram", () => {
  const l = ler(decodificar(readFileSync("public/modelos/modelo-importacao-despesas.csv")));
  assert.equal(l.length, 6);
  assert.ok(l.every((x) => x.situacao === "pronta"));
  assert.deepEqual(l[4].dados, { tipo: "despesa", categoria: "internet_celular", forma: "banco", data: "2026-12-12", valor: 159.9 });
});

test("cada categoria é aceita pelo próprio nome, e os apelidos não se confundem", () => {
  for (const c of CATEGORIAS.despesa) { assert.equal(lerCategoria(c.rotulo), c.id); assert.equal(lerCategoria(c.rotulo.toUpperCase()), c.id); }
  assert.equal(lerCategoria("Luz"), "energia");
  assert.equal(lerCategoria("Salário"), null);
  assert.equal(lerForma(""), "banco"); assert.equal(lerForma("Cartão de crédito"), "banco"); assert.equal(lerForma("Dinheiro"), "dinheiro"); assert.equal(lerForma("fiado"), null);
});

test("linhas com erro ficam marcadas com o motivo e não atrapalham as outras", () => {
  const l = ler("Data;Categoria;Forma;Valor\n31/02/2026;Moradia;;10\n30/12/2026;Moradia;;10\n01/12/2026;Barco;;10\n01/12/2026;Moradia;;abc\n01/12/2026;Moradia;;0\n01/12/2026;Moradia;Pix;R$ 1.234,56");
  assert.deepEqual(l.map((x) => x.situacao), ["erro", "erro", "erro", "erro", "erro", "pronta"]);
  assert.match(l[1].motivo!, /futuro/);
  assert.equal(l[5].dados!.valor, 1234.56);
  assert.equal(l[5].linha, 7);
});

test("carregar mesmo com erro: categoria e forma têm ajuste; data e valor inválidos não", () => {
  const l = ler("Data;Categoria;Forma;Valor\n01/12/2026;Barco;Fiado;500\n01/12/2026;;;10\n31/02/2026;Barco;;10\n01/12/2026;Barco;;abc\n30/12/2026;Barco;;10");
  assert.deepEqual(l[0].ajuste, { dados: { tipo: "despesa", categoria: "outras", forma: "banco", data: "2026-12-01", valor: 500 }, como: "entra em Outras e como Banco" });
  assert.equal(l[1].ajuste!.dados.categoria, "outras");
  assert.ok(l.every((x) => x.situacao === "erro" && x.dados === null));
  assert.deepEqual(l.slice(2).map((x) => x.ajuste), [undefined, undefined, undefined]);
  // reenviar depois de carregar com ajuste: a linha já está no Diário
  const de = conferirComDiario(l, [D("1", "outras", "2026-12-01", 500)]);
  assert.deepEqual(de.map((x) => x.situacao), ["repetida", "erro", "erro", "erro", "erro"]);
});

test("categoria nova em Despesas aparece no Orçamento e na importação, e vice-versa", () => {
  const ids = CATEGORIAS.despesa.map((c) => c.id);
  assert.deepEqual(compararOrcamento({}, [], "2026-12").linhas.map((l) => l.categoria), ids);
  CATEGORIAS.despesa.push({ id: "categoria_nova", rotulo: "Categoria nova" });
  try {
    assert.equal(compararOrcamento({}, [], "2026-12").linhas.at(-1)!.rotulo, "Categoria nova");
    assert.deepEqual(lerFormOrcamento({ categoria_nova: "10" }), { ok: true, orcamento: { categoria_nova: 10 } });
    assert.deepEqual(limparOrcamento({ categoria_nova: 10 }), { categoria_nova: 10 });
    assert.equal(lerCategoria("Categoria nova"), "categoria_nova");
  } finally { CATEGORIAS.despesa.pop(); }
});

test("valor negativo: aceito se o arquivo inteiro for assim, recusado se misturado", () => {
  assert.deepEqual(ler("Data,Categoria,Valor\n01/12/2026,Mercado,-50.00\n02/12/2026,Mercado,-20").map((x) => x.dados?.valor), [50, 20]);
  assert.deepEqual(ler("Data;Categoria;Valor\n01/12/2026;Mercado;-50\n02/12/2026;Mercado;20").map((x) => x.situacao), ["erro", "pronta"]);
});

test("arquivo sem coluna obrigatória, vazio ou grande demais", () => {
  const e = (t: string) => { const r = lerPlanilhaDespesas(t, HOJE); return "erro" in r ? r.erro : ""; };
  assert.match(e("Data;Valor\n01/12/2026;10"), /Categoria/);
  assert.match(e(""), /vazio/);
  assert.match(e("Data;Categoria;Valor"), /só o cabeçalho/);
  assert.match(e("Data;Categoria;Valor\n" + "01/12/2026;Mercado;1\n".repeat(2001)), /máximo/);
});

test("repetidas: reenviar não duplica, e duas despesas iguais no arquivo valem duas", () => {
  const l = ler("Data;Categoria;Valor\n01/12/2026;Transporte;4,90\n01/12/2026;Transporte;4,90\n01/12/2026;Transporte;4,90");
  const s = (ex: Lancamento[]) => marcarRepetidas(l, ex).map((x) => x.situacao);
  assert.deepEqual(s([]), ["pronta", "pronta", "pronta"]);
  assert.deepEqual(s([D("1", "transporte", "2026-12-01", 4.9)]), ["repetida", "pronta", "pronta"]);
  assert.deepEqual(s([1, 2, 3].map((i) => D(String(i), "transporte", "2026-12-01", 4.9))), ["repetida", "repetida", "repetida"]);
  assert.deepEqual(s([D("1", "transporte", "2026-12-01", 4.9, "receita")]), ["pronta", "pronta", "pronta"]);
});

test("orçamento: compara só o mês, só despesas, e fecha o total", () => {
  const r = compararOrcamento({ supermercado: 100.1, lazer: 50 }, [
    D("1", "supermercado", "2026-12-01", 60.05), D("2", "supermercado", "2026-12-02", 60.05), D("3", "supermercado", "2026-11-30", 999), D("4", "outras", "2026-12-05", 10), D("5", "outros", "2026-12-05", 5000, "receita"),
  ], "2026-12");
  const s = r.linhas.find((l) => l.categoria === "supermercado")!;
  assert.deepEqual([s.orcado, s.gasto, s.disponivel], [100.1, 120.1, -20]);
  assert.equal(r.linhas.length, 16);
  assert.deepEqual([r.orcado, r.gasto, r.disponivel, r.foraDoOrcamento], [150.1, 130.1, 20, 10]);
  assert.equal(r.linhas.find((l) => l.categoria === "outras")!.disponivel, null);
});

test("orçamento: formulário e dados do banco", () => {
  assert.deepEqual(lerFormOrcamento({ moradia: "2.150,00", lazer: "", farmacia: "0" }), { ok: true, orcamento: { moradia: 2150 } });
  assert.equal(lerFormOrcamento({ moradia: "abc" }).ok, false);
  assert.equal(lerFormOrcamento({ moradia: "-5" }).ok, false);
  assert.deepEqual(limparOrcamento({ moradia: "10.50", salario: 5, lazer: -1, x: 2 }), { moradia: 10.5 });
  assert.deepEqual(limparOrcamento(null), {});
});
