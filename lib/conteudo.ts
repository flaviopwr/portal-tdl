import type { Documento } from "./tipos";

/**
 * Relatórios e análises do grupo. Até a fase 5 ficam aqui no código;
 * depois passam para o banco (Supabase), com o PDF de cada edição.
 */
export const relatorios: Documento[] = [
  {
    id: "relatorio-2026-12-11",
    tipo: "Relatório semanal",
    data: "2026-12-11",
    titulo: "Relatório Semanal de Mercados · semana de 7 a 11 de dezembro de 2026",
    resumo:
      "Ibovespa −3,00%, Nasdaq −2,48%, Dow Jones −3,48%, dólar +0,88% e Bitcoin +1,01% na semana. Fed sobe os juros para 4,00%–4,25%, pacote fiscal desidratado pesa na bolsa e Copom mantém a Selic em 13,75%.",
  },
];

export const destaquesSemana = [
  { nome: "Ibovespa", variacao: -3.0 },
  { nome: "Nasdaq", variacao: -2.48 },
  { nome: "Dow Jones", variacao: -3.48 },
  { nome: "Dólar", variacao: 0.88 },
  { nome: "Bitcoin", variacao: 1.01 },
];

export const proximaEdicao = "2026-12-18";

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
  { nome: "Próximo Copom", valor: "27/01" },
];
