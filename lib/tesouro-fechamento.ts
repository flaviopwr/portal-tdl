/**
 * Preço de resgate do fim do dia no Tesouro Direto (o mesmo que o home broker mostra depois das 18h).
 * A última atualização do dia sai às 18h; o portal lê uma vez, a partir das 18h30 de Brasília.
 */
import { nomeTitulo, type TituloCatalogo } from "./fontes/leitores";

export type FechamentoTesouro = { data: string; hora: string; titulos: TituloCatalogo[] };

const DIA = 864e5;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Data e hora de Brasília (UTC-3, sem horário de verão). */
function brasilia(agora: Date): { data: string; hora: string } {
  const s = new Date(agora.getTime() - 3 * 36e5).toISOString();
  return { data: s.slice(0, 10), hora: s.slice(11, 16) };
}

/** Dia de semana anterior à data. */
export function sessaoAnterior(data: string): string {
  let t = Date.parse(`${data}T12:00:00Z`) - DIA;
  while ([0, 6].includes(new Date(t).getUTCDay())) t -= DIA;
  return iso(t);
}

/** O dia cujo fechamento vale agora: hoje a partir das 18h30 de um dia de semana; antes disso, o dia de semana anterior. */
export function sessaoTesouro(agora: Date): string {
  const { data, hora } = brasilia(agora);
  const util = ![0, 6].includes(new Date(`${data}T12:00:00Z`).getUTCDay());
  return util && hora >= "18:30" ? data : sessaoAnterior(data);
}

/** Lê a resposta do site do Tesouro Direto. Ignora o Tesouro Reserva (24x7), que não tem fechamento. */
export function lerFechamentoTesouro(json: unknown): FechamentoTesouro {
  const lista = (json as { TesouroLegado?: unknown })?.TesouroLegado;
  if (!Array.isArray(lista)) throw new Error("Tesouro Direto: resposta não reconhecida");
  let ultima = "";
  const titulos: TituloCatalogo[] = [];
  for (const t of lista as Record<string, unknown>[]) {
    const tipo = String(t.treasuryBondName ?? "").replace(/\s+\d{4}\s*$/, "").trim();
    const vencimento = String(t.maturityDate ?? "").slice(0, 10);
    const pu = Number(t.unitaryRedemptionValue);
    const quando = String(t.lastMarketPricingDate ?? "");
    if (!tipo || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento) || !(pu > 0) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(quando)) continue;
    if (quando > ultima) ultima = quando;
    titulos.push({ id: `${tipo}|${vencimento}`, nome: nomeTitulo(tipo, vencimento), vencimento, pu });
  }
  if (!titulos.length) throw new Error("Tesouro Direto: nenhum preço de resgate");
  return { data: ultima.slice(0, 10), hora: ultima.slice(11, 16), titulos };
}

/**
 * O preço lido é mesmo o último da sessão? Recusa preço do meio do dia.
 * Depois das 20h aceita o que houver: é feriado ou dia em que o Tesouro encerrou mais cedo.
 */
export function fechamentoValido(f: { data: string; hora: string }, sessao: string, agora: Date): boolean {
  if (f.data > sessao) return false;
  if (f.data === sessao && f.hora >= "18:00") return true;
  const b = brasilia(agora);
  return b.data > sessao || b.hora >= "20:00";
}

const chave = (id: string) => id.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

/** Troca o preço da manhã pelo do fim do dia, mantendo os identificadores já gravados nas carteiras. */
export function aplicarFechamento(manha: TituloCatalogo[], f: FechamentoTesouro): TituloCatalogo[] {
  if (!manha.length) return f.titulos;
  const pus = new Map(f.titulos.map((t) => [chave(t.id), t.pu]));
  return manha.map((t) => ({ ...t, pu: pus.get(chave(t.id)) ?? t.pu }));
}
