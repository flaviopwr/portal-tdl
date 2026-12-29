import { test } from "node:test";
import assert from "node:assert/strict";
import { limparRespostas, primeiroPasso } from "../lib/embarque";

test("Embarque: respostas fora da lista viram vazio", () => {
  assert.deepEqual(limparRespostas({ objetivo: "carteira", horizonte: "longo", experiencia: "avancado" }), {
    objetivo: "carteira",
    horizonte: "longo",
    experiencia: "avancado",
  });
  assert.deepEqual(limparRespostas({ objetivo: "ficar-rico", horizonte: "", experiencia: null }), { objetivo: null, horizonte: null, experiencia: null });
  assert.deepEqual(limparRespostas({}), { objetivo: null, horizonte: null, experiencia: null });
});

test("Embarque: primeiro passo leva sempre a uma ferramenta do portal", () => {
  const vazio = { objetivo: null, horizonte: null, experiencia: null } as const;
  assert.equal(primeiroPasso({ ...vazio, objetivo: "orcamento" }).href, "/ferramentas/calculadoras#reserva");
  assert.equal(primeiroPasso({ ...vazio, objetivo: "carteira" }).href, "/portfolio");
  assert.equal(primeiroPasso({ ...vazio, objetivo: "aposentadoria" }).href, "/ferramentas/calculadoras#aporte");
  // quem está começando, ou com prazo curto, vai primeiro para a reserva
  assert.equal(primeiroPasso({ objetivo: "comecar", horizonte: "longo", experiencia: "iniciante" }).href, "/ferramentas/calculadoras#reserva");
  assert.equal(primeiroPasso({ objetivo: "comecar", horizonte: "curto", experiencia: "intermediario" }).href, "/ferramentas/calculadoras#reserva");
  assert.equal(primeiroPasso({ objetivo: "comecar", horizonte: "longo", experiencia: "intermediario" }).href, "/ferramentas/calculadoras#juros");
  assert.equal(primeiroPasso(vazio).href, "/ferramentas/calculadoras");
  for (const o of ["orcamento", "comecar", "carteira", "aposentadoria", null] as const) {
    const p = primeiroPasso({ ...vazio, objetivo: o });
    assert.ok(p.titulo && p.texto && p.botao && p.href.startsWith("/"));
  }
});

import { admins, ehCapitao } from "../lib/admin";

test("Painel do capitão: só os e-mails da lista", () => {
  assert.deepEqual(admins(""), ["flaviopwr@gmail.com"]);
  assert.equal(ehCapitao("FlavioPWR@gmail.com", ""), true);
  assert.equal(ehCapitao("outro@gmail.com", ""), false);
  assert.equal(ehCapitao(null, ""), false);
  assert.equal(ehCapitao("b@x.com", " a@x.com, B@x.com "), true);
  assert.equal(ehCapitao("flaviopwr@gmail.com", "a@x.com"), false);
});
