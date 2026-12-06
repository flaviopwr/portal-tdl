/**
 * Calculadoras abertas (/calculadoras). Contas puras, sem rede, testáveis.
 * Convenções: taxa informada ao ano e convertida para o mês equivalente; aportes no fim de cada mês;
 * sem impostos, taxas nem inflação (a página avisa).
 */

/** Taxa mensal equivalente a uma taxa anual em %: 12% ao ano → 0,9489% ao mês. */
export function taxaMensal(anualPct: number): number {
  return Math.pow(1 + anualPct / 100, 1 / 12) - 1;
}

/** Fator de crescimento de uma série de aportes mensais iguais: ((1+i)^n − 1) / i. */
function fatorSerie(i: number, n: number): number {
  return i === 0 ? n : (Math.pow(1 + i, n) - 1) / i;
}

export type ResultadoJuros = { final: number; investido: number; juros: number; meses: number; anoAno: { ano: number; investido: number; saldo: number }[] };

/** Quanto o dinheiro vira com aporte inicial, aportes mensais, taxa e prazo. */
export function jurosCompostos(p: { inicial: number; mensal: number; taxaAnual: number; anos: number }): ResultadoJuros {
  const i = taxaMensal(p.taxaAnual);
  const meses = Math.round(p.anos * 12);
  const saldoEm = (m: number) => p.inicial * Math.pow(1 + i, m) + p.mensal * fatorSerie(i, m);
  const final = saldoEm(meses);
  const investido = p.inicial + p.mensal * meses;
  const anoAno = [];
  for (let a = 1; a <= Math.ceil(meses / 12); a++) {
    const m = Math.min(a * 12, meses);
    anoAno.push({ ano: a, investido: p.inicial + p.mensal * m, saldo: saldoEm(m) });
  }
  return { final, investido, juros: final - investido, meses, anoAno };
}

/** Situação de renda → quantos meses de gasto essencial guardar (referência usual de educação financeira). */
export const PERFIS_RENDA = [
  { id: "estavel", rotulo: "Servidor público ou renda muito estável", meses: 3 },
  { id: "clt", rotulo: "Carteira assinada (CLT)", meses: 6 },
  { id: "variavel", rotulo: "Autônomo, empresário ou renda variável", meses: 12 },
] as const;
export type PerfilRenda = (typeof PERFIS_RENDA)[number]["id"];

export type ResultadoReserva = { meses: number; ideal: number; falta: number; mesesParaCompletar: number | null };

/** Tamanho da reserva de emergência, quanto falta e em quantos meses ela fica completa guardando um valor por mês. */
export function reservaEmergencia(p: { gastoMensal: number; perfil: PerfilRenda; guardado: number; aporteMensal: number }): ResultadoReserva {
  const meses = PERFIS_RENDA.find((x) => x.id === p.perfil)?.meses ?? 6;
  const ideal = p.gastoMensal * meses;
  const falta = Math.max(0, ideal - p.guardado);
  const mesesParaCompletar = falta === 0 ? 0 : p.aporteMensal > 0 ? Math.ceil(falta / p.aporteMensal - 1e-9) : null;
  return { meses, ideal, falta, mesesParaCompletar };
}

export type ResultadoAporte = { aporte: number; jaChega: boolean; investido: number; juros: number };

/** Quanto investir por mês para chegar a uma meta num prazo, considerando o que já existe. */
export function aporteParaMeta(p: { meta: number; anos: number; inicial: number; taxaAnual: number }): ResultadoAporte {
  const i = taxaMensal(p.taxaAnual);
  const n = Math.round(p.anos * 12);
  const doInicial = p.inicial * Math.pow(1 + i, n);
  if (n <= 0 || doInicial >= p.meta) return { aporte: 0, jaChega: doInicial >= p.meta, investido: p.inicial, juros: Math.max(0, doInicial - p.inicial) };
  const aporte = (p.meta - doInicial) / fatorSerie(i, n);
  const investido = p.inicial + aporte * n;
  return { aporte, jaChega: false, investido, juros: p.meta - investido };
}

/** Em quantos meses o patrimônio chega à meta (nulo se nunca chega, ex.: sem aporte nem dinheiro guardado). */
export function tempoAteMeta(p: { meta: number; inicial: number; mensal: number; taxaAnual: number }): number | null {
  if (p.inicial >= p.meta) return 0;
  const i = taxaMensal(p.taxaAnual);
  if (i === 0) return p.mensal > 0 ? Math.ceil((p.meta - p.inicial) / p.mensal - 1e-9) : null;
  // inicial·(1+i)^n + mensal·((1+i)^n − 1)/i = meta  →  (1+i)^n = (meta·i + mensal) / (inicial·i + mensal)
  const base = p.inicial * i + p.mensal;
  if (base <= 0) return null;
  const n = Math.log((p.meta * i + p.mensal) / base) / Math.log(1 + i);
  return Number.isFinite(n) ? Math.max(0, Math.ceil(n - 1e-9)) : null;
}

/** 27 meses → "2 anos e 3 meses". */
export function mesesPorExtenso(meses: number): string {
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  const pa = a === 1 ? "1 ano" : `${a} anos`;
  const pm = m === 1 ? "1 mês" : `${m} meses`;
  if (a === 0) return pm;
  if (m === 0) return pa;
  return `${pa} e ${pm}`;
}

/** Texto digitado em reais ou porcentagem ("1.500,50", "1500.5", "10") → número; vazio ou inválido → 0. */
export function lerValor(s: string): number {
  const t = s.replace(/[R$\s%]/g, "");
  if (!t) return 0;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}
