/** Orçamento do Diário financeiro: um valor mensal por categoria de despesa. Sem rede (testável). */
import { CATEGORIAS, categoriaDe, type Lancamento } from "./diario";
import { lerNumero } from "./portfolio";

export type Orcamento = Record<string, number>;
const cent = (v: number) => Math.round(v * 100);

/** Confere o que vem do banco ou do navegador: só categorias de despesa, com valor positivo. */
export function limparOrcamento(o: unknown): Orcamento {
  const s: Orcamento = {};
  if (!o || typeof o !== "object") return s;
  for (const c of CATEGORIAS.despesa) {
    const v = Number((o as Record<string, unknown>)[c.id]);
    if (Number.isFinite(v) && v >= 0.01 && v <= 1e9) s[c.id] = cent(v) / 100;
  }
  return s;
}

/** Formulário → orçamento. Campo vazio ou zero tira a categoria. */
export function lerFormOrcamento(form: Record<string, string>): { ok: true; orcamento: Orcamento } | { ok: false; categoria: string; erro: string } {
  const orcamento: Orcamento = {};
  for (const c of CATEGORIAS.despesa) {
    const t = (form[c.id] ?? "").trim();
    if (!t) continue;
    const v = lerNumero(t);
    if (!Number.isFinite(v) || v < 0) return { ok: false, categoria: c.id, erro: `${c.rotulo}: informe um valor em reais, como 1.250,00.` };
    if (v > 1e9) return { ok: false, categoria: c.id, erro: `${c.rotulo}: valor alto demais.` };
    if (cent(v) > 0) orcamento[c.id] = cent(v) / 100;
  }
  return { ok: true, orcamento };
}

export type LinhaOrcamento = { categoria: string; rotulo: string; orcado: number | null; gasto: number; disponivel: number | null; uso: number | null };
export type ResumoOrcamento = { linhas: LinhaOrcamento[]; orcado: number; gasto: number; disponivel: number; foraDoOrcamento: number };

/** Uma linha por categoria, na ordem do Diário, com o gasto do mês escolhido. */
export function compararOrcamento(o: Orcamento, lancs: Lancamento[], mes: string): ResumoOrcamento {
  const gasto = new Map<string, number>();
  for (const l of lancs) if (l.tipo === "despesa" && l.data.slice(0, 7) === mes) gasto.set(l.categoria, (gasto.get(l.categoria) ?? 0) + cent(l.valor));
  let to = 0, tg = 0, fora = 0;
  const linhas = CATEGORIAS.despesa.map((c): LinhaOrcamento => {
    const g = gasto.get(c.id) ?? 0;
    const v = o[c.id] ? cent(o[c.id]) : null;
    tg += g;
    if (v === null) fora += g;
    else to += v;
    return { categoria: c.id, rotulo: categoriaDe("despesa", c.id)!.rotulo, orcado: v === null ? null : v / 100, gasto: g / 100, disponivel: v === null ? null : (v - g) / 100, uso: v === null ? null : g / v };
  });
  return { linhas, orcado: to / 100, gasto: tg / 100, disponivel: (to - tg) / 100, foraDoOrcamento: fora / 100 };
}

export const ORCAMENTO_EXEMPLO: Orcamento = {
  moradia: 2150, energia: 230, agua_gas: 130, internet_celular: 160, supermercado: 1500, restaurantes: 250, combustivel: 520, transporte: 80,
  plano_saude: 690, farmacia: 120, educacao: 480, lazer: 300, assinaturas: 60, dividas: 320,
};
