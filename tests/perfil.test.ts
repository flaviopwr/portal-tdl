import { test } from "node:test";
import assert from "node:assert/strict";
import { anosNascimento, formatarTelefone, inicial, normalizarTelefone, validarPerfil, type PerfilForm } from "../lib/perfil";
import { fotoDoProvedor, nomeCompleto, primeiroNome } from "../lib/auth-util";

const vazio: PerfilForm = { nome: "Flávio Roberto de Oliveira", telefone: "", ano_nascimento: "", corretora: "", faixa_investida: "", estado: "", cidade: "" };

test("Perfil: telefone com máscara e só dígitos no banco", () => {
  assert.equal(formatarTelefone("41992150707"), "(41) 99215-0707");
  assert.equal(formatarTelefone("4133334444"), "(41) 3333-4444");
  assert.equal(formatarTelefone("+55 (41) 99215-0707"), "(41) 99215-0707");
  assert.equal(formatarTelefone("4"), "(4");
  assert.equal(normalizarTelefone("(41) 99215-0707"), "41992150707");
});

test("Perfil: ano de nascimento só para maiores de 18", () => {
  const anos = anosNascimento(2026);
  assert.equal(anos[0], 2008);
  assert.equal(anos.at(-1), 1920);
  const r = validarPerfil({ ...vazio, ano_nascimento: "2010" }, 2026);
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.erros.ano_nascimento ?? "" : "", /maiores de 18/);
});

test("Perfil: campos opcionais vazios viram nulo; nome obrigatório", () => {
  const r = validarPerfil({ ...vazio, nome: "  Flávio   Oliveira " }, 2026);
  assert.deepEqual(r, { ok: true, dados: { nome: "Flávio Oliveira", telefone: null, ano_nascimento: null, corretora: null, faixa_investida: null, estado: null, cidade: null } });
  const sem = validarPerfil({ ...vazio, nome: " " }, 2026);
  assert.equal(sem.ok, false);
});

test("Perfil: listas fechadas para corretora, faixa e estado", () => {
  const r = validarPerfil({ ...vazio, telefone: "(41) 99215-0707", ano_nascimento: "1980", corretora: "XP Investimentos", faixa_investida: "50k-200k", estado: "pr", cidade: "Curitiba" }, 2026);
  assert.deepEqual(r.ok && r.dados, { nome: vazio.nome, telefone: "41992150707", ano_nascimento: 1980, corretora: "XP Investimentos", faixa_investida: "50k-200k", estado: "PR", cidade: "Curitiba" });
  const ruim = validarPerfil({ ...vazio, corretora: "Golpe Invest", faixa_investida: "123456", estado: "XX", telefone: "123" }, 2026);
  assert.equal(ruim.ok, false);
  assert.deepEqual(Object.keys(!ruim.ok ? ruim.erros : {}).sort(), ["corretora", "estado", "faixa_investida", "telefone"]);
});

test("Perfil: inicial do círculo e nome completo", () => {
  assert.equal(inicial("flávio roberto"), "F");
  assert.equal(inicial("", "zé@x.com"), "Z");
  assert.equal(inicial(null, null), "M");
  const meta = { full_name: "Flávio Roberto de Oliveira", avatar_url: "https://lh3.googleusercontent.com/a/x" };
  assert.equal(nomeCompleto(meta), "Flávio Roberto de Oliveira");
  assert.equal(nomeCompleto({ ...meta, nome_portal: "Flávio Oliveira" }), "Flávio Oliveira");
  assert.equal(primeiroNome(meta), "Flávio");
  assert.equal(fotoDoProvedor(meta), "https://lh3.googleusercontent.com/a/x");
  assert.equal(fotoDoProvedor({ picture: "http://inseguro" }), null);
});
