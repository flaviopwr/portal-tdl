/** Evolução patrimonial e drawdown do Portfolio (sem rede; testável). */
import type { Classe } from "./portfolio";

export const CLASSES_IDS: Classe[] = ["acoes", "cripto", "tesouro", "etfs"];

/** Uma foto diária da carteira: [investido, saldo] por classe. */
export type Foto = { data: string } & Record<Classe, [number, number]>;
/** Aporte (+) ou retirada (−) a preço de mercado, registrado ao incluir, editar ou remover um ativo. */
export type Movimento = { data: string; classe: Classe; valor: number };

export type Periodo = "ano" | "inicio" | "5a" | "10a";
export const PERIODOS: { id: Periodo; rotulo: string }[] = [
  { id: "ano", rotulo: "Ano atual" },
  { id: "inicio", rotulo: "Desde o início" },
  { id: "5a", rotulo: "5 anos" },
  { id: "10a", rotulo: "10 anos" },
];

export type Ponto = { data: string; saldo: number; investido: number; indice: number; drawdown: number };

/** Data de hoje em São Paulo, AAAA-MM-DD. */
export function hojeSP(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function inicioPeriodo(p: Periodo, hoje: string): string | null {
  const ano = Number(hoje.slice(0, 4));
  if (p === "ano") return `${ano}-01-01`;
  if (p === "5a") return `${ano - 5}${hoje.slice(4)}`;
  if (p === "10a") return `${ano - 10}${hoje.slice(4)}`;
  return null;
}

/**
 * Série do período para as classes escolhidas.
 * A rentabilidade (índice) desconta aportes e retiradas: r = (saldo − fluxo do dia) / saldo de ontem − 1.
 * O drawdown é a queda do índice em relação ao maior valor anterior dentro do período.
 */
export function montarSerie(fotos: Foto[], movimentos: Movimento[], classes: Classe[], periodo: Periodo, hoje: string): Ponto[] {
  const inicio = inicioPeriodo(periodo, hoje);
  const fluxo = new Map<string, number>();
  for (const m of movimentos) if (classes.includes(m.classe)) fluxo.set(m.data, (fluxo.get(m.data) ?? 0) + m.valor);
  const ordenadas = [...fotos].filter((f) => !inicio || f.data >= inicio).sort((a, b) => a.data.localeCompare(b.data));
  const pontos: Ponto[] = [];
  let indice = 1;
  let pico = 1;
  let anterior: number | null = null;
  for (const f of ordenadas) {
    const saldo = classes.reduce((a, c) => a + (f[c]?.[1] ?? 0), 0);
    const investido = classes.reduce((a, c) => a + (f[c]?.[0] ?? 0), 0);
    if (anterior !== null && anterior > 0) {
      const r = (saldo - (fluxo.get(f.data) ?? 0)) / anterior - 1;
      if (Number.isFinite(r) && r > -1) indice *= 1 + r;
    }
    pico = Math.max(pico, indice);
    pontos.push({ data: f.data, saldo, investido, indice, drawdown: indice / pico - 1 });
    anterior = saldo;
  }
  return pontos;
}

/** Junta a foto de agora (calculada na tela) às fotos gravadas, trocando a de hoje se já existir. */
export function comFotoDeHoje(fotos: Foto[], hoje: Foto): Foto[] {
  return [...fotos.filter((f) => f.data !== hoje.data), hoje];
}

/**
 * Mês a mês: o último dia gravado de cada mês. O mês atual termina na foto de hoje, feita com as cotações mais recentes.
 * A rentabilidade continua calculada dia a dia (mais precisa com aportes no meio do mês) e o índice parte de 1 no início
 * do período; o drawdown é refeito sobre os meses, com o início do período como primeiro pico.
 */
export function mensal(pontos: Ponto[]): Ponto[] {
  const fimDoMes = new Map<string, Ponto>();
  for (const p of pontos) fimDoMes.set(p.data.slice(0, 7), p);
  let pico = pontos.length ? pontos[0].indice : 1;
  return [...fimDoMes.values()].map((p) => {
    pico = Math.max(pico, p.indice);
    return { ...p, drawdown: p.indice / pico - 1 };
  });
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** Rótulo de cada ponto mensal: "novembro de 2026", "dezembro de 2026 (até hoje)". */
export function rotulosMensais(pontos: Ponto[], hoje: string): string[] {
  return pontos.map((p) => {
    const [a, m] = p.data.split("-");
    const mes = `${MESES[Number(m) - 1]} de ${a}`;
    return p.data === hoje ? `${mes} (até hoje)` : mes;
  });
}

/** Rentabilidade do período (índice final − 1) e o pior drawdown. */
export function resumoSerie(pontos: Ponto[]): { rentabilidade: number | null; piorQueda: number } {
  if (pontos.length < 2) return { rentabilidade: null, piorQueda: 0 };
  return { rentabilidade: pontos[pontos.length - 1].indice - 1, piorQueda: Math.min(...pontos.map((p) => p.drawdown)) };
}

/** Marcas "bonitas" para o eixo: 4 a 6 valores redondos cobrindo [min, max]. */
export function marcasEixo(min: number, max: number, alvo = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    min -= d;
    max += d;
  }
  const bruto = (max - min) / alvo;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto) ?? 10 * pot;
  const ini = Math.floor(min / passo) * passo;
  const marcas: number[] = [];
  for (let v = ini; v <= max + passo * 0.5; v += passo) marcas.push(Number(v.toFixed(10)) || 0);
  return marcas;
}

/** R$ curto para eixos: R$ 950, R$ 12 mil, R$ 1,2 mi. */
export function reaisCurto(v: number): string {
  const a = Math.abs(v);
  const s = v < 0 ? "−" : "";
  if (a >= 1e6) return `${s}R$ ${(a / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `${s}R$ ${(a / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `${s}R$ ${a.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}
