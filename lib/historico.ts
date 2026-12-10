/**
 * Histórico mensal de preços para o Dashboard do Portfolio (só roda no servidor).
 * Fontes grátis: Tesouro Transparente (títulos e calendário de fins de mês), série histórica mensal da B3
 * (ações e ETFs, últimos 12 meses) e Binance (cripto, em reais). Sem fechamento, o Dashboard usa o preço de compra.
 */
import { after } from "next/server";
import { ANOS_HISTORICO, obterB3Mes, obterCriptoMensal, obterTesouroMensal } from "./dados";
import { chaveAtivo, listaMeses, mesAnterior, type HistoricoMensal, type PrecosMensais } from "./fechamento";
import type { Operacao } from "./operacoes";
import { hojeSP } from "./patrimonio";
import type { Classe } from "./portfolio";

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Roda as tarefas com no máximo `n` ao mesmo tempo. */
function emFila(tarefas: (() => Promise<void>)[], n: number): Promise<void> {
  let i = 0;
  const trabalhador = async () => {
    while (i < tarefas.length) await tarefas[i++]().catch(() => undefined);
  };
  return Promise.all(Array.from({ length: Math.min(n, tarefas.length) }, trabalhador)).then(() => undefined);
}

/** Meses que precisam de fechamento: do primeiro mês com operação até o último mês já fechado. */
function mesesNecessarios(desde: string, hoje: string): string[] {
  const limite = `${Number(hoje.slice(0, 4)) - ANOS_HISTORICO}-01`;
  const ultimoFechado = mesAnterior(hoje.slice(0, 7));
  const inicio = desde < limite ? limite : desde;
  return inicio > ultimoFechado ? [] : listaMeses(inicio, ultimoFechado);
}

type Ativo = { classe: Classe; ativo: string; desde: string };

/**
 * Busca os fechamentos dos ativos pedidos. Espera no máximo `prazoMs`; o que não chegar a tempo continua
 * carregando depois da resposta (fica guardado para a próxima visita) e o mês usa o preço de compra.
 */
export async function buscarHistorico(ativos: Ativo[], hoje = hojeSP(), prazoMs = 8000): Promise<HistoricoMensal> {
  const precos: PrecosMensais = {};
  const fimDeMes: Record<string, string> = {};
  if (!ativos.length) return { precos, fimDeMes };
  const desdeGeral = ativos.reduce((m, a) => (a.desde < m ? a.desde : m), ativos[0].desde);
  const meses = mesesNecessarios(desdeGeral, hoje);
  if (!meses.length) return { precos, fimDeMes };
  const precisa = (a: Ativo, mes: string) => mes >= a.desde;
  const ate = Date.now() + prazoMs; // um prazo só para tudo
  const falta = () => Math.max(300, ate - Date.now());

  // Tesouro primeiro: além dos títulos, dá o calendário (último dia útil de cada mês) usado pelas criptos
  const pedidoTesouro = obterTesouroMensal();
  const tesouro = await Promise.race([pedidoTesouro, espera(falta()).then(() => null)]);
  if (!tesouro) after(() => pedidoTesouro); // o CSV termina de baixar e fica guardado
  if (tesouro) {
    for (const mes of meses) if (tesouro.fimDeMes[mes]) fimDeMes[mes] = tesouro.fimDeMes[mes];
    for (const a of ativos.filter((x) => x.classe === "tesouro")) {
      const serie = tesouro.precos[a.ativo] ?? {};
      for (const mes of meses) if (precisa(a, mes) && serie[mes]) (precos[chaveAtivo(a.classe, a.ativo)] ??= {})[mes] = serie[mes];
    }
  }

  const b3 = ativos.filter((x) => x.classe === "acoes" || x.classe === "etfs");
  const tarefasB3 = b3.length
    ? [...meses].reverse().filter((mes) => b3.some((a) => precisa(a, mes))).map((mes) => async () => {
        const r = await obterB3Mes(mes);
        if (!r) return;
        if (r.data && !fimDeMes[mes]) fimDeMes[mes] = r.data;
        for (const a of b3) {
          const p = r.fechamentos[a.ativo];
          if (p && precisa(a, mes)) (precos[chaveAtivo(a.classe, a.ativo)] ??= {})[mes] = p;
        }
      })
    : [];
  const tarefasCripto = ativos.filter((x) => x.classe === "cripto").map((a) => async () => {
    const serie = await obterCriptoMensal(a.ativo, meses.filter((m) => precisa(a, m)), fimDeMes);
    if (Object.keys(serie).length) precos[chaveAtivo(a.classe, a.ativo)] = { ...precos[chaveAtivo(a.classe, a.ativo)], ...serie };
  });

  const tudo = Promise.all([emFila(tarefasB3, 2), emFila(tarefasCripto, 3)]);
  const chegou = await Promise.race([tudo.then(() => true), espera(falta()).then(() => false)]);
  if (!chegou) after(() => tudo); // termina de carregar e guardar depois de responder
  return structuredClone({ precos, fimDeMes });
}

/** Ativos e a data a partir da qual cada um precisa de fechamento, a partir das operações. */
export function ativosDasOperacoes(ops: Operacao[]): Ativo[] {
  const m = new Map<string, Ativo>();
  for (const o of ops) {
    const k = chaveAtivo(o.classe, o.ativo);
    const mes = o.data.slice(0, 7);
    const a = m.get(k);
    if (!a || mes < a.desde) m.set(k, { classe: o.classe, ativo: o.ativo, desde: mes });
  }
  return [...m.values()];
}

/** Tarefa diária: deixa guardados o Tesouro e os últimos 12 meses da B3 (para a primeira visita não esperar). */
export async function aquecerHistorico(limiteMs = 40000): Promise<string> {
  const inicio = Date.now();
  const tesouro = await obterTesouroMensal();
  const hoje = hojeSP();
  let ok = 0;
  let falhou = 0;
  // Os 12 meses que a B3 publica, do mais recente para o mais antigo
  const ultimo = mesAnterior(hoje.slice(0, 7));
  for (const mes of listaMeses(`${Number(hoje.slice(0, 4)) - 1}-${hoje.slice(5, 7)}`, ultimo).reverse()) {
    if (Date.now() - inicio > limiteMs) break;
    if (await obterB3Mes(mes)) ok++;
    else falhou++;
  }
  return `Tesouro ${tesouro ? "ok" : "falhou"}; B3 ${ok} meses ok${falhou ? `, ${falhou} falharam` : ""}`;
}
