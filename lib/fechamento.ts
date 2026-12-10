/**
 * Fechamento mensal da carteira a partir das operações (sem rede; testável).
 *
 * Cada mês fecha no último dia útil: a posição é a que existia naquela data (pelas datas das compras e vendas)
 * e o valor usa o preço de fechamento do ativo nesse dia. O mês atual usa a cotação mais recente.
 * A rentabilidade de cada mês desconta o dinheiro que entrou ou saiu (método de Dietz modificado).
 */
import { ordenar, type Operacao } from "./operacoes";
import { inicioPeriodo, type Periodo, type Ponto } from "./patrimonio";
import type { Classe } from "./portfolio";

/** Fechamento de cada mês por ativo: "classe|ativo" → { "AAAA-MM": preço em reais }. */
export type PrecosMensais = Record<string, Record<string, number>>;

export type HistoricoMensal = {
  precos: PrecosMensais;
  /** Último dia útil de cada mês (AAAA-MM → AAAA-MM-DD), pelo calendário do Tesouro Direto. */
  fimDeMes: Record<string, string>;
};

export const chaveAtivo = (classe: Classe, ativo: string) => `${classe}|${ativo}`;

const EPS = 1e-8;
const DIA = 864e5;
const CLASSES: Classe[] = ["acoes", "cripto", "tesouro", "etfs"];

/** "2026-01" → "2025-12". */
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/** Meses de `de` até `ate` (AAAA-MM), inclusive. */
export function listaMeses(de: string, ate: string): string[] {
  const out: string[] = [];
  let [a, m] = de.split("-").map(Number);
  const [af, mf] = ate.split("-").map(Number);
  while (a < af || (a === af && m <= mf)) {
    out.push(`${a}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return out;
}

/** Último dia útil do mês: o do calendário recebido ou, sem ele, o último dia de semana do mês. */
export function ultimoDiaUtil(mes: string, fimDeMes: Record<string, string> = {}): string {
  if (fimDeMes[mes]) return fimDeMes[mes];
  const [a, m] = mes.split("-").map(Number);
  let t = Date.UTC(a, m, 0);
  while ([0, 6].includes(new Date(t).getUTCDay())) t -= DIA;
  return new Date(t).toISOString().slice(0, 10);
}

const dias = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / DIA);

export type ClasseNoMes = { saldo: number; investido: number; fluxos: { data: string; valor: number }[] };

export type Fechamento = {
  mes: string;
  /** Data do fechamento: último dia útil do mês, ou hoje no mês atual. */
  data: string;
  atual: boolean;
  classes: Record<Classe, ClasseNoMes>;
  /** Ativos que entraram pelo preço médio de compra por falta de fechamento histórico ("classe|ativo"). */
  semPreco: string[];
};

/**
 * Fecha todos os meses desde a primeira operação até o mês atual.
 * Operação feita depois do último dia útil (num sábado, por exemplo) entra no mês seguinte.
 * Sem fechamento do ativo no mês, vale o último fechamento conhecido; sem nenhum, o preço médio de compra.
 */
export function fechamentos(
  ops: Operacao[],
  historico: HistoricoMensal,
  atual: (classe: Classe, ativo: string) => number | null,
  hoje: string,
): Fechamento[] {
  if (!ops.length) return [];
  const ord = ordenar(ops);
  const mesHoje = hoje.slice(0, 7);
  const meses = listaMeses(ord[0].data.slice(0, 7), mesHoje);
  const estado = new Map<string, { classe: Classe; ativo: string; q: number; custo: number }>();
  const ultimo = new Map<string, number>();
  const saida: Fechamento[] = [];
  let i = 0;

  for (const mes of meses) {
    const ehAtual = mes === mesHoje;
    const data = ehAtual ? hoje : ultimoDiaUtil(mes, historico.fimDeMes);
    const classes = Object.fromEntries(CLASSES.map((c) => [c, { saldo: 0, investido: 0, fluxos: [] }])) as unknown as Record<Classe, ClasseNoMes>;

    for (; i < ord.length && (ehAtual || ord[i].data <= data); i++) {
      const o = ord[i];
      const k = chaveAtivo(o.classe, o.ativo);
      const e = estado.get(k) ?? { classe: o.classe, ativo: o.ativo, q: 0, custo: 0 };
      if (o.tipo === "compra") {
        e.custo += o.quantidade * o.preco + (o.taxas || 0);
        e.q += o.quantidade;
        classes[o.classe].fluxos.push({ data: o.data, valor: o.quantidade * o.preco + (o.taxas || 0) });
      } else {
        const pm = e.q > 0 ? e.custo / e.q : 0;
        e.q = Math.max(0, e.q - o.quantidade);
        e.custo = pm * e.q;
        classes[o.classe].fluxos.push({ data: o.data, valor: -(o.quantidade * o.preco - (o.taxas || 0)) });
      }
      estado.set(k, e);
    }

    const semPreco: string[] = [];
    for (const [k, e] of estado) {
      if (e.q <= EPS) continue;
      const historicoMes = ehAtual ? undefined : historico.precos[k]?.[mes];
      let p = ehAtual ? atual(e.classe, e.ativo) : historicoMes ?? null;
      if (p !== null && Number.isFinite(p) && p > 0) ultimo.set(k, p);
      else p = ultimo.get(k) ?? null;
      if (p === null) {
        p = e.custo / e.q;
        semPreco.push(k);
      }
      classes[e.classe].saldo += e.q * p;
      classes[e.classe].investido += e.custo;
    }
    saida.push({ mes, data, atual: ehAtual, classes, semPreco });
  }
  return saida;
}

/**
 * Série do período para as classes escolhidas: um ponto por mês.
 * O índice de rentabilidade é calculado desde a primeira operação e rebaseado no fechamento anterior
 * ao início do período (ex.: "Ano atual" parte do fechamento de dezembro). O drawdown é a queda do
 * índice em relação ao maior valor anterior dentro do período.
 */
export function serieMensal(fs: Fechamento[], classes: Classe[], periodo: Periodo, hoje: string): { pontos: Ponto[]; rentabilidade: number | null } {
  const todos: (Ponto & { mes: string })[] = [];
  let indice = 1;
  let anterior: { data: string; saldo: number } | null = null;
  for (const f of fs) {
    const saldo = classes.reduce((a, c) => a + f.classes[c].saldo, 0);
    const investido = classes.reduce((a, c) => a + f.classes[c].investido, 0);
    const fluxos = classes.flatMap((c) => f.classes[c].fluxos);
    if (fluxos.length || (anterior && anterior.saldo > 0)) {
      // Sem saldo no fechamento anterior, o período começa no primeiro aporte (que vale o período inteiro)
      const comeco = anterior && anterior.saldo > 0 ? anterior.data : fluxos.reduce((m, x) => (x.data < m ? x.data : m), f.data);
      const periodoDias = Math.max(1, dias(comeco, f.data));
      const somaFluxos = fluxos.reduce((a, x) => a + x.valor, 0);
      const ponderado = fluxos.reduce((a, x) => a + x.valor * Math.max(0, Math.min(1, dias(x.data, f.data) / periodoDias)), 0);
      const base = (anterior?.saldo ?? 0) + ponderado;
      if (base > 0) {
        const r = (saldo - (anterior?.saldo ?? 0) - somaFluxos) / base;
        if (Number.isFinite(r) && r > -1) indice *= 1 + r;
      }
    }
    todos.push({ mes: f.mes, data: f.data, saldo, investido, indice, drawdown: 0 });
    anterior = { data: f.data, saldo };
  }

  const inicio = inicioPeriodo(periodo, hoje);
  const dentro = inicio ? todos.filter((p) => p.data >= inicio) : todos;
  const antes = inicio ? todos.filter((p) => p.data < inicio).at(-1) : undefined;
  const base = antes?.indice ?? 1;
  let pico = 1;
  const pontos: Ponto[] = dentro.map((p) => {
    const i = p.indice / base;
    pico = Math.max(pico, i);
    return { data: p.data, saldo: p.saldo, investido: p.investido, indice: i, drawdown: i / pico - 1 };
  });
  return { pontos, rentabilidade: pontos.length ? pontos[pontos.length - 1].indice - 1 : null };
}
