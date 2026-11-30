import type { Documento } from "./tipos";

/**
 * Relatórios e análises do grupo. Até a fase 5 ficam aqui no código;
 * depois passam para o banco (Supabase), com o PDF de cada edição.
 */
export const relatorios: Documento[] = [
  {
    id: "relatorio-2026-11-27",
    tipo: "Relatório semanal",
    data: "2026-11-27",
    titulo: "Relatório Semanal de Mercados · semana de 23 a 27 de novembro de 2026",
    resumo:
      "Ibovespa +6,13%, Nasdaq +6,68%, Dow Jones +5,46%, dólar −7,26% e Bitcoin −2,12% na semana. Trabuco na Fazenda, Tesouro de volta ao nível pré-eleição e os próximos passos do Copom.",
  },
];

export const destaquesSemana = [
  { nome: "Ibovespa", variacao: 6.13 },
  { nome: "Nasdaq", variacao: 6.68 },
  { nome: "Dow Jones", variacao: 5.46 },
  { nome: "Dólar", variacao: -7.26 },
  { nome: "Bitcoin", variacao: -2.12 },
];

export const proximaEdicao = "2026-12-04";

export const analises: Documento[] = [
  {
    id: "estrategia-pos-eleicao-2026",
    tipo: "Análise",
    data: "2026-10-29",
    titulo: "Estratégia de investimentos pós-eleição 2026",
    resumo:
      "Cenários para os próximos 6 a 12 meses, o que fazer com Tesouro e ações, e como se proteger com reserva Selic e dólar.",
  },
  {
    id: "metodo-real-investor",
    tipo: "Análise",
    data: "Nov/2026",
    titulo: "O método da Real Investor",
    resumo: "Como a gestora monta uma carteira com mais de 30 ações e ainda bate o Ibovespa.",
  },
];

export const indicadores = [
  { nome: "Selic", valor: "13,75%" },
  { nome: "Próximo Copom", valor: "09/12" },
];
