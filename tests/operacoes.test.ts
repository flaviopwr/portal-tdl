import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  fluxoDaOperacao, posicoesDeOperacoes, precoCripto, somarMovimento, totalOperacao, validarOperacao,
  type FormOperacao, type Operacao,
} from "../lib/operacoes";
import { lerCoinGeckoMercado, lerPtax } from "../lib/fontes/leitores";
import { idAtualDoAntigo, lerListaDrive, lerListaResumos, lerResumoSemanal, pastasDosRelatorios, trocarTokenVercel, type Pasta } from "../lib/relatorios";
import { donoDe } from "../lib/carteira-servidor";

const fx = (n: string) => readFileSync(new URL(`../fixtures/${n}`, import.meta.url), "utf8");
const op = (o: Partial<Operacao> & Pick<Operacao, "tipo" | "data" | "quantidade" | "preco">): Operacao => ({
  id: Math.random().toString(36).slice(2), classe: "acoes", ativo: "PETR4", taxas: 0, ...o,
});

test("Operações: preço médio soma taxas na compra e não muda na venda", () => {
  const r = posicoesDeOperacoes([
    op({ tipo: "compra", data: "2025-01-10", quantidade: 100, preco: 30, taxas: 10 }),
    op({ tipo: "compra", data: "2025-02-10", quantidade: 100, preco: 40, taxas: 10 }),
    op({ tipo: "venda", data: "2025-03-10", quantidade: 50, preco: 45, taxas: 5 }),
  ]);
  assert.ok(r.ok);
  const [p] = r.posicoes;
  assert.equal(p.quantidade, 150);
  assert.equal(Number(p.preco_medio.toFixed(6)), 35.1); // (3000 + 10 + 4000 + 10) / 200
});

test("Operações: venda maior que a posição na data é recusada (mesmo com compra depois)", () => {
  const r = posicoesDeOperacoes([
    op({ tipo: "compra", data: "2025-01-10", quantidade: 10, preco: 30 }),
    op({ tipo: "venda", data: "2025-02-10", quantidade: 20, preco: 31 }),
    op({ tipo: "compra", data: "2025-03-10", quantidade: 50, preco: 32 }),
  ]);
  assert.equal(r.ok, false);
});

test("Operações: vender tudo tira o ativo; compra e venda no mesmo dia, compra primeiro", () => {
  const r = posicoesDeOperacoes([
    op({ tipo: "venda", data: "2025-01-10", quantidade: 10, preco: 31 }),
    op({ tipo: "compra", data: "2025-01-10", quantidade: 10, preco: 30 }),
    op({ classe: "etfs", ativo: "BOVA11", tipo: "compra", data: "2025-01-10", quantidade: 5, preco: 100 }),
  ]);
  assert.ok(r.ok);
  assert.deepEqual(r.posicoes.map((p) => p.ativo), ["BOVA11"]);
});

test("Fluxo: operação de hoje pelo valor da nota; de data passada pelo preço de mercado", () => {
  const hoje = "2026-12-04";
  assert.equal(fluxoDaOperacao({ tipo: "compra", data: hoje, quantidade: 10, preco: 30, taxas: 5 }, hoje, 35), 305);
  assert.equal(fluxoDaOperacao({ tipo: "venda", data: hoje, quantidade: 10, preco: 30, taxas: 5 }, hoje, 35), -295);
  assert.equal(fluxoDaOperacao({ tipo: "compra", data: "2025-01-02", quantidade: 10, preco: 30, taxas: 5 }, hoje, 35), 350);
  assert.equal(fluxoDaOperacao({ tipo: "venda", data: "2025-01-02", quantidade: 10, preco: 30, taxas: 5 }, hoje, 35), -350);
  // sem preço de mercado, usa o valor da nota
  assert.equal(fluxoDaOperacao({ tipo: "compra", data: "2025-01-02", quantidade: 10, preco: 30, taxas: 0 }, hoje, null), 300);
  assert.equal(totalOperacao({ tipo: "venda", quantidade: 10, preco: 30, taxas: 5 }), 295);
});

test("Fluxo: movimentos do mesmo dia e classe se somam", () => {
  let m = somarMovimento([], { data: "2026-12-04", classe: "acoes", valor: 100 });
  m = somarMovimento(m, { data: "2026-12-04", classe: "acoes", valor: -40.004 });
  m = somarMovimento(m, { data: "2026-12-04", classe: "cripto", valor: 0.001 }); // irrelevante
  assert.deepEqual(m, [{ data: "2026-12-04", classe: "acoes", valor: 60 }]);
});

test("Formulário: datas, taxas e cripto em dólar", () => {
  const base: FormOperacao = { classe: "acoes", ativo: "petr4", tipo: "compra", data: "2026-12-01", quantidade: "100", preco: "32,10", taxas: "4,90", valor_usd: "" };
  const existe = () => true;
  const ok = validarOperacao(base, existe, "2026-12-04");
  assert.ok(ok.ok && ok.dados.ativo === "PETR4" && ok.dados.taxas === 4.9 && ok.dados.preco === 32.1);
  assert.equal(validarOperacao({ ...base, data: "2026-12-05" }, existe, "2026-12-04").ok, false);
  assert.equal(validarOperacao({ ...base, data: "" }, existe, "2026-12-04").ok, false);
  assert.equal(validarOperacao({ ...base, taxas: "-1" }, existe, "2026-12-04").ok, false);
  assert.equal(validarOperacao({ ...base, taxas: "" }, existe, "2026-12-04").ok, true);
  const cr = validarOperacao({ ...base, classe: "cripto", ativo: "btc", quantidade: "0,03", preco: "", taxas: "", valor_usd: "2.745,00" }, existe, "2026-12-04");
  assert.ok(cr.ok && cr.dados.valor_usd === 2745 && cr.dados.taxas === 0);
  assert.equal(validarOperacao({ ...base, classe: "cripto", ativo: "BTC", valor_usd: "" }, existe, "2026-12-04").ok, false);
  assert.deepEqual(precoCripto(2745, 0.03, 5.5), { preco: 503250, preco_usd: 91500 });
});

test("PTAX: última cotação até a data (fim de semana usa a sexta)", () => {
  const j = JSON.parse(fx("bcb-ptax.json"));
  assert.deepEqual(lerPtax(j, "2026-11-29"), { data: "2026-11-27", dolar: 5.452 });
  assert.deepEqual(lerPtax(j, "2026-12-04"), { data: "2026-12-04", dolar: 5.5207 });
  assert.throws(() => lerPtax(j, "2026-11-01"));
});

test("CoinGecko: top 10 por valor de mercado, com variação do dia", () => {
  const top = lerCoinGeckoMercado(JSON.parse(fx("coingecko-markets.json")), 10);
  assert.equal(top.length, 10);
  assert.equal(top[0].simbolo, "BTC");
  assert.ok(top.every((c, i) => i === 0 || top[i - 1].marketCap >= c.marketCap));
  assert.equal(top[0].variacaoDia, 1.24);
});

test("Relatórios: só PDFs Relatorio_Semanal, do mais novo para o mais velho", () => {
  const l = lerListaDrive(JSON.parse(fx("drive-relatorios.json")));
  assert.deepEqual(l.map((r) => r.data), ["2026-12-25", "2026-12-18", "2026-12-11", "2026-12-04", "2026-11-27", "2026-11-20", "2026-11-13"]);
  assert.equal(l[0].tamanho, 1324531);
});

test("Relatórios: acha os PDFs em Reports/<ano> com a raiz Reports_TDL e com a pasta Reports", async () => {
  // Árvore real da Reports_TDL em 27/12/2026 (ids encurtados)
  const arvore: Record<string, Pasta[]> = {
    reportsTdl0001: [
      { id: "codeFolder01", nome: "code" }, { id: "dataFolder01", nome: "data" }, { id: "logsFolder01", nome: "logs" },
      { id: "videosFold01", nome: "videos" }, { id: "reportsFold1", nome: "Reports" },
    ],
    codeFolder01: [{ id: "assetsFold01", nome: "assets" }],
    reportsFold1: [{ id: "ano2026Fold1", nome: "2026" }, { id: "rascunhos001", nome: "rascunhos" }],
  };
  const sub = async (pais: string[]) => pais.flatMap((id) => arvore[id] ?? []);
  assert.deepEqual(await pastasDosRelatorios("reportsTdl0001", sub), ["reportsTdl0001", "reportsFold1", "ano2026Fold1"]);
  assert.deepEqual(await pastasDosRelatorios("reportsFold1", sub), ["reportsFold1", "ano2026Fold1"]);
});

test("Relatórios: link antigo (id da flaviopwr) vai para a cópia da mesma edição", () => {
  const itens = lerListaDrive(JSON.parse(fx("drive-relatorios.json")));
  assert.equal(idAtualDoAntigo("19ILeqDACasOZNPuyMH1V0SaqEBjNvci4", itens), "fixtureRelatorio20261211ee");
  assert.equal(idAtualDoAntigo("1w9RBrhgUIflzdXNKsN5mDzyHelOcoGFS", itens), "fixtureRelatorio20261225gg");
  assert.equal(idAtualDoAntigo("fixtureRelatorio20261211ee", itens), null);
});

test("Resumo semanal: lista os Resumo_Semanal da pasta, do mais novo para o mais velho", () => {
  const l = lerListaResumos(JSON.parse(fx("drive-relatorios.json")));
  assert.deepEqual(l.map((r) => r.data), ["2026-12-25", "2026-12-18"]);
  assert.equal(l[0].nome, "Resumo_Semanal_2026-12-25.json");
});

test("Resumo semanal: lê o arquivo real da Edição #5 e recusa arquivo fora do formato", () => {
  const ok = JSON.parse(fx("Resumo_Semanal_2026-12-25.json"));
  const r = lerResumoSemanal(ok);
  assert.ok(r);
  assert.equal(r.data, "2026-12-25");
  assert.equal(r.edicao, 5);
  assert.deepEqual(r.destaques.map((d) => [d.nome, d.variacao]), [["Ibovespa", 1.17], ["Nasdaq", 1.2], ["Dow Jones", 1.95], ["Dólar", -0.51], ["Bitcoin", 5.99]]);
  assert.deepEqual(r.indicadores, [{ nome: "Selic", valor: "13,75%" }, { nome: "Próximo Copom", valor: "27/01" }]);
  assert.equal(r.proximaEdicao, "2027-01-01");
  assert.equal(lerResumoSemanal({ ...ok, versao: 2 }), null);
  assert.equal(lerResumoSemanal({ ...ok, data: "25/12/2026" }), null);
  assert.equal(lerResumoSemanal({ ...ok, resumo: "x".repeat(601) }), null);
  assert.equal(lerResumoSemanal({ ...ok, destaques: [{ nome: "Ibovespa", variacao: "1,17" }] }), null);
  assert.equal(lerResumoSemanal(null), null);
});

test("Relatórios: token da Vercel trocado no Google (STS) e acesso só leitura do Drive", async () => {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const buscar = async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    if (url.startsWith("https://sts.googleapis.com/")) return new Response(JSON.stringify({ access_token: "federado" }), { status: 200 });
    return new Response(JSON.stringify({ accessToken: "drive", expireTime: "2026-12-04T19:00:00Z" }), { status: 200 });
  };
  const t = await trocarTokenVercel("oidc-da-vercel", { projeto: "123456789012", conta: "portal-relatorios@portal-tdl.iam.gserviceaccount.com", pool: "vercel", provedor: "vercel" }, buscar);
  assert.equal(t.valor, "drive");
  assert.equal(t.expira, Date.parse("2026-12-04T19:00:00Z"));
  const sts = new URLSearchParams(String(chamadas[0].init.body));
  assert.equal(sts.get("subject_token"), "oidc-da-vercel");
  assert.equal(sts.get("audience"), "//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/vercel/providers/vercel");
  assert.equal(sts.get("grant_type"), "urn:ietf:params:oauth:grant-type:token-exchange");
  assert.match(chamadas[1].url, /serviceAccounts\/portal-relatorios@portal-tdl\.iam\.gserviceaccount\.com:generateAccessToken$/);
  assert.equal((chamadas[1].init.headers as Record<string, string>).Authorization, "Bearer federado");
  assert.deepEqual(JSON.parse(String(chamadas[1].init.body)).scope, ["https://www.googleapis.com/auth/drive.readonly"]);
  // recusa do Google vira erro com o motivo
  await assert.rejects(trocarTokenVercel("x", { projeto: "1", conta: "a", pool: "p", provedor: "v" }, async () => new Response("invalid_grant", { status: 400 })), /STS recusou/);
});

test("Carteira anônima: código estável, sem o id e igual ao do banco", () => {
  const chave = "a".repeat(64);
  const id = "4f1c2b3a-1111-2222-3333-444455556666";
  const dono = donoDe(id, chave);
  assert.match(dono, /^[0-9a-f]{64}$/);
  assert.equal(dono, donoDe(id, chave));
  assert.notEqual(dono, donoDe(id, "b".repeat(64)));
  assert.ok(!dono.includes(id.replace(/-/g, "")));
  // Mesmo cálculo do Postgres: encode(hmac(id::text, chave, 'sha256'), 'hex')
  assert.equal(dono, createHmac("sha256", chave).update(id).digest("hex"));
  assert.throws(() => donoDe(id, "curta"));
});
