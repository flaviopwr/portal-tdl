/**
 * Calculadoras abertas (/ferramentas/calculadoras). Contas puras, sem rede, testáveis.
 * Convenções: taxas informadas ao ano e convertidas para o mês equivalente; aportes no fim de cada mês;
 * sem impostos nem taxas. Nas calculadoras de meta, a inflação corrige o valor da meta ao longo do tempo
 * (o aporte mensal fica fixo em reais).
 */

/** Taxa mensal equivalente a uma taxa anual em %: 12% ao ano → 0,9489% ao mês. */
export function taxaMensal(anualPct: number): number {
  return Math.pow(1 + anualPct / 100, 1 / 12) - 1;
}

/** Fator de crescimento de uma série de aportes mensais iguais: ((1+i)^n − 1) / i. */
export function fatorSerie(i: number, n: number): number {
  return i === 0 ? n : (Math.pow(1 + i, n) - 1) / i;
}

/** Um mês da simulação: o que entrou do bolso (aportes, inclusive o valor inicial), o que rendeu (juros) e o total. */
export type Ponto = { mes: number; aportes: number; juros: number; total: number; meta?: number };

/** Mês a mês: saldo = saldo anterior × (1 + i) + aporte. Com meta, inclui a meta corrigida pela inflação em cada mês. */
export function serie(p: { inicial: number; mensal: number; taxaAnual: number; meses: number; meta?: number; inflacaoAnual?: number }): Ponto[] {
  const i = taxaMensal(p.taxaAnual);
  const pi = taxaMensal(p.inflacaoAnual ?? 0);
  const pontos: Ponto[] = [];
  let total = p.inicial;
  for (let m = 0; m <= p.meses; m++) {
    if (m > 0) total = total * (1 + i) + p.mensal;
    const aportes = p.inicial + p.mensal * m;
    const ponto: Ponto = { mes: m, aportes, juros: total - aportes, total };
    if (p.meta !== undefined) ponto.meta = p.meta * Math.pow(1 + pi, m);
    pontos.push(ponto);
  }
  return pontos;
}

export type ResultadoJuros = { final: number; investido: number; juros: number; meses: number; serie: Ponto[] };

/** Quanto o dinheiro vira com aporte inicial, aportes mensais, taxa e prazo. */
export function jurosCompostos(p: { inicial: number; mensal: number; taxaAnual: number; anos: number }): ResultadoJuros {
  const meses = Math.round(p.anos * 12);
  const s = serie({ inicial: p.inicial, mensal: p.mensal, taxaAnual: p.taxaAnual, meses });
  const fim = s[s.length - 1];
  return { final: fim.total, investido: fim.aportes, juros: fim.juros, meses, serie: s };
}

/** Situação de renda → quantos meses de gasto essencial guardar (referência usual de educação financeira). */
export const PERFIS_RENDA = [
  { id: "estavel", rotulo: "Servidor ou renda muito estável", curto: "Muito estável", meses: 3 },
  { id: "clt", rotulo: "Carteira assinada (CLT)", curto: "CLT", meses: 6 },
  { id: "variavel", rotulo: "Autônomo ou renda variável", curto: "Autônomo ou variável", meses: 12 },
] as const;
export type PerfilRenda = (typeof PERFIS_RENDA)[number]["id"];

export type ResultadoReserva = { meses: number; ideal: number; falta: number; mesesParaCompletar: number | null; serie: Ponto[] };

/** Prazo máximo simulado (100 anos). */
const LIMITE_MESES = 1200;

/** Tamanho da reserva de emergência e em quantos meses ela fica completa, guardando um valor por mês com rendimento. */
export function reservaEmergencia(p: { gastoMensal: number; perfil: PerfilRenda; guardado: number; aporteMensal: number; taxaAnual?: number }): ResultadoReserva {
  const meses = PERFIS_RENDA.find((x) => x.id === p.perfil)?.meses ?? 6;
  const ideal = p.gastoMensal * meses;
  const falta = Math.max(0, ideal - p.guardado);
  const i = taxaMensal(p.taxaAnual ?? 0);
  let mesesParaCompletar: number | null = null;
  if (falta === 0) mesesParaCompletar = 0;
  else if (p.aporteMensal > 0 || (p.guardado > 0 && i > 0)) {
    let saldo = p.guardado;
    for (let m = 1; m <= LIMITE_MESES; m++) {
      saldo = saldo * (1 + i) + p.aporteMensal;
      if (saldo >= ideal - 1e-6) {
        mesesParaCompletar = m;
        break;
      }
    }
  }
  // O gráfico mostra até a reserva ficar completa (pelo menos 12 meses; 24 se ela não fica completa)
  const horizonte = mesesParaCompletar === null ? 24 : Math.min(Math.max(mesesParaCompletar, 12), 600);
  const s = serie({ inicial: p.guardado, mensal: p.aporteMensal, taxaAnual: p.taxaAnual ?? 0, meses: horizonte, meta: ideal });
  return { meses, ideal, falta, mesesParaCompletar, serie: s };
}

export type ResultadoAporte = { aporte: number; jaChega: boolean; metaCorrigida: number; investido: number; juros: number; serie: Ponto[] };

/**
 * Quanto investir por mês para chegar a uma meta num prazo, considerando o que já existe.
 * A meta é informada em dinheiro de hoje e corrigida pela inflação até o fim do prazo.
 */
export function aporteParaMeta(p: { meta: number; anos: number; inicial: number; taxaAnual: number; inflacaoAnual?: number }): ResultadoAporte {
  const i = taxaMensal(p.taxaAnual);
  const n = Math.round(p.anos * 12);
  const metaCorrigida = p.meta * Math.pow(1 + (p.inflacaoAnual ?? 0) / 100, n / 12);
  const doInicial = p.inicial * Math.pow(1 + i, n);
  const jaChega = n <= 0 || doInicial >= metaCorrigida;
  const aporte = jaChega ? 0 : (metaCorrigida - doInicial) / fatorSerie(i, n);
  const s = serie({ inicial: p.inicial, mensal: aporte, taxaAnual: p.taxaAnual, meses: Math.max(n, 0), meta: p.meta, inflacaoAnual: p.inflacaoAnual });
  const fim = s[s.length - 1];
  return { aporte, jaChega, metaCorrigida, investido: fim.aportes, juros: fim.juros, serie: s };
}

export type ResultadoTempo = { meses: number | null; metaCorrigida: number | null; serie: Ponto[] };

/**
 * Em quantos meses o patrimônio alcança a meta (nulo se não alcança em 100 anos).
 * A meta é informada em dinheiro de hoje e cresce com a inflação mês a mês.
 */
export function tempoAteMeta(p: { meta: number; inicial: number; mensal: number; taxaAnual: number; inflacaoAnual?: number }): ResultadoTempo {
  const i = taxaMensal(p.taxaAnual);
  const pi = taxaMensal(p.inflacaoAnual ?? 0);
  let saldo = p.inicial;
  let meses: number | null = null;
  if (saldo >= p.meta) meses = 0;
  else {
    for (let m = 1; m <= LIMITE_MESES; m++) {
      saldo = saldo * (1 + i) + p.mensal;
      if (saldo >= p.meta * Math.pow(1 + pi, m) - 1e-6) {
        meses = m;
        break;
      }
    }
  }
  const horizonte = meses === null ? 30 * 12 : Math.max(meses, 12);
  const s = serie({ inicial: p.inicial, mensal: p.mensal, taxaAnual: p.taxaAnual, meses: horizonte, meta: p.meta, inflacaoAnual: p.inflacaoAnual });
  return { meses, metaCorrigida: meses === null ? null : p.meta * Math.pow(1 + pi, meses), serie: s };
}

/** Até quantos meses o gráfico e a tabela mostram mês a mês. */
export const LIMITE_MENSAL = 60;

/**
 * Pontos para o gráfico e a tabela: mês a mês até 5 anos; acima disso, um ponto por ano (e o último mês, se cair no meio do ano).
 */
export function pontosResumo(s: Ponto[]): { pontos: Ponto[]; unidade: "mes" | "ano" } {
  const ultimo = s.length - 1;
  if (ultimo <= LIMITE_MENSAL) return { pontos: s, unidade: "mes" };
  const pontos = s.filter((p) => p.mes % 12 === 0);
  if (ultimo % 12 !== 0) pontos.push(s[ultimo]);
  return { pontos, unidade: "ano" };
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

/** Valores de uma barra de arrastar: de 0 até o limite de cada faixa, no passo dela. [[10000, 500], [100000, 5000]] → 0, 500, …, 10000, 15000, … */
export function escala(faixas: [limite: number, passo: number][], inicio = 0): number[] {
  const v: number[] = [inicio];
  let atual = inicio;
  for (const [limite, passo] of faixas) {
    while (atual + passo <= limite + 1e-9) {
      atual = Math.round((atual + passo) * 100) / 100;
      v.push(atual);
    }
  }
  return v;
}

/** Posição na escala mais próxima de um valor. */
export function posicaoNaEscala(valores: number[], valor: number): number {
  let melhor = 0;
  for (let k = 1; k < valores.length; k++) if (Math.abs(valores[k] - valor) < Math.abs(valores[melhor] - valor)) melhor = k;
  return melhor;
}

export const ESCALAS = {
  /** Valores guardados e metas: até R$ 10 milhões. */
  patrimonio: escala([[10_000, 500], [100_000, 2_500], [1_000_000, 25_000], [10_000_000, 250_000]]),
  /** Aportes mensais: até R$ 50 mil. */
  aporte: escala([[1_000, 50], [5_000, 100], [20_000, 500], [50_000, 1_000]]),
  /** Gasto essencial por mês: de R$ 500 a R$ 50 mil. */
  gasto: escala([[5_000, 100], [20_000, 500], [50_000, 1_000]], 500),
  /** Rentabilidade e inflação ao ano: 0% a 20%, de 0,25 em 0,25. */
  taxa: escala([[20, 0.25]]),
  inflacao: escala([[15, 0.25]]),
  /** Prazo: 1 a 50 anos. */
  anos: escala([[50, 1]], 1),
};
