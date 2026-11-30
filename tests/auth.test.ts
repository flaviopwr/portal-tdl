import { test } from "node:test";
import assert from "node:assert/strict";
import { primeiroNome, proximoSeguro, traduzirErro } from "../lib/auth-util";

test("Redirecionamento: só caminhos internos", () => {
  assert.equal(proximoSeguro("/estrategia"), "/estrategia");
  assert.equal(proximoSeguro("/conta/nova-senha"), "/conta/nova-senha");
  assert.equal(proximoSeguro("//golpe.com"), "/");
  assert.equal(proximoSeguro("https://golpe.com"), "/");
  assert.equal(proximoSeguro("/\\golpe.com"), "/");
  assert.equal(proximoSeguro(null), "/");
});

test("Primeiro nome para o cabeçalho", () => {
  assert.equal(primeiroNome({ nome: "Maria da Silva" }), "Maria");
  assert.equal(primeiroNome({ full_name: "João Souza" }), "João");
  assert.equal(primeiroNome({ name: "Ana" }), "Ana");
  assert.equal(primeiroNome({}, "carlos@exemplo.com"), "carlos");
  assert.equal(primeiroNome(undefined, null), "membro");
});

test("Erros do Supabase em português", () => {
  assert.equal(traduzirErro("Invalid login credentials"), "E-mail ou senha incorretos.");
  assert.match(traduzirErro("Email not confirmed"), /Confirme seu e-mail/);
  assert.match(traduzirErro("User already registered"), /já tem conta/);
  assert.match(traduzirErro("Email address not authorized"), /ainda não está aberto/);
  assert.match(traduzirErro("email rate limit exceeded"), /Muitas tentativas/);
  assert.equal(traduzirErro("qualquer coisa"), "Algo deu errado. Tente de novo.");
});

import { emailAtivo, provedoresAtivos } from "../lib/supabase/config";

test("Botões de login: só o que estiver ligado", () => {
  assert.deepEqual(provedoresAtivos(undefined, false), ["google", "x", "facebook"]); // simulado
  assert.deepEqual(provedoresAtivos(undefined, true), ["google"]); // padrão com Supabase
  assert.deepEqual(provedoresAtivos("google, x", true), ["google", "x"]);
  assert.deepEqual(provedoresAtivos("instagram", true), []);
  assert.equal(emailAtivo(undefined, true), false);
  assert.equal(emailAtivo("sim", true), true);
  assert.equal(emailAtivo(undefined, false), true);
});

test("URL do Supabase: aceita a forma com /rest/v1/ e barras sobrando", async () => {
  const { normalizarUrlSupabase } = await import("../lib/supabase/config");
  const certa = "https://pyjmsgmelxhekfyxqzga.supabase.co";
  assert.equal(normalizarUrlSupabase(`${certa}/rest/v1/`), certa);
  assert.equal(normalizarUrlSupabase(` ${certa}/auth/v1 `), certa);
  assert.equal(normalizarUrlSupabase(`${certa}/`), certa);
  assert.equal(normalizarUrlSupabase(certa), certa);
  assert.equal(normalizarUrlSupabase(undefined), "");
});
