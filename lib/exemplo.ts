import type { Noticias, Rankings, Tesouro, Ticker } from "./tipos";

/**
 * Dados de exemplo: fechamento de sexta, 27/11/2026.
 * O site usa estes valores quando uma fonte falha ou quando DADOS_MODO=exemplo.
 * Fontes: Report TDL (índices e dólar), InfoMoney e Suno (altas, baixas e Tesouro).
 */
const AVISO = "Fonte indisponível no momento. Mostrando o fechamento de 27/11/2026.";

export const tickerExemplo: Ticker = {
  itens: [
    { nome: "Ibovespa", valor: "176.573 pts", variacao: -0.13, periodo: "dia" },
    { nome: "Nasdaq", valor: "24.129,50", variacao: null, periodo: "dia" },
    { nome: "Dow Jones", valor: "50.774,94", variacao: null, periodo: "dia" },
    { nome: "Dólar", valor: "R$ 5,5156", variacao: -4.0, periodo: "dia" },
    { nome: "Bitcoin", valor: "≈ US$ 60 mil", variacao: null, periodo: "dia" },
  ],
  origem: { fonte: "Report TDL e noticiário", atualizadoEm: "2026-11-27T20:00:00Z", exemplo: true, aviso: AVISO },
};

export const rankingsExemplo: Rankings = {
  altas: [
    { ticker: "TEND3", nome: "Tenda", preco: null, variacao: 13.02 },
    { ticker: "MRVE3", nome: "MRV", preco: null, variacao: 11.07 },
    { ticker: "HAPV3", nome: "Hapvida", preco: null, variacao: 10.0 },
    { ticker: "MGLU3", nome: "Magazine Luiza", preco: null, variacao: 9.74 },
    { ticker: "VIVA3", nome: "Vivara", preco: null, variacao: 7.68 },
  ],
  baixas: [
    { ticker: "NATU3", nome: "Natura", preco: null, variacao: -6.54 },
    { ticker: "SUZB3", nome: "Suzano", preco: null, variacao: -5.27 },
    { ticker: "TIMS3", nome: "TIM", preco: null, variacao: -4.48 },
    { ticker: "EMBJ3", nome: "Embraer", preco: null, variacao: -3.88 },
    { ticker: "USIM5", nome: "Usiminas", preco: null, variacao: -3.69 },
  ],
  origem: { fonte: "Suno", atualizadoEm: "2026-11-27T20:00:00Z", exemplo: true, aviso: AVISO },
};

export const tesouroExemplo: Tesouro = {
  dataBase: "2026-11-27",
  titulos: [
    { nome: "Tesouro Selic 2031", tipo: "selic", vencimento: "2031-03-01", taxa: "Selic + 0,1131%" },
    { nome: "Prefixado 2029", tipo: "prefixado", vencimento: "2029-01-01", taxa: "13,80%" },
    { nome: "Prefixado 2032", tipo: "prefixado", vencimento: "2032-01-01", taxa: "14,17%" },
    { nome: "IPCA+ 2032", tipo: "ipca", vencimento: "2032-08-15", taxa: "IPCA + 7,35%" },
    { nome: "IPCA+ 2040", tipo: "ipca", vencimento: "2040-08-15", taxa: "IPCA + 7,15%" },
    { nome: "IPCA+ 2050", tipo: "ipca", vencimento: "2050-08-15", taxa: "IPCA + 7,19%" },
    { nome: "Renda+ 2065", tipo: "renda", vencimento: "2084-12-15", taxa: null },
  ],
  origem: { fonte: "Tesouro Nacional, via InfoMoney", atualizadoEm: "2026-11-27T21:15:00Z", exemplo: true, aviso: AVISO },
};

export const noticiasExemplo: Noticias = {
  itens: [
    {
      tema: "Bolsa",
      fonte: "InfoMoney",
      titulo: "Ibovespa anda de lado, mas tem melhor semana desde o primeiro turno; dólar recua 4%",
      resumo: "O índice fechou a sexta aos 176.573 pontos, em leve queda, e acumulou alta de 6,13% na semana.",
      link: "https://www.infomoney.com.br/mercados/ibovespa-hoje-bolsa-de-valores-ao-vivo-27112026/",
      data: "2026-11-27T20:30:00Z",
    },
    {
      tema: "Renda fixa",
      fonte: "InfoMoney",
      titulo: "Tesouro tem \"circuit breaker\" e taxas fecham em forte queda após \"sim\" de Trabuco",
      resumo: "O Prefixado 2032 fechou a 14,17% e o IPCA+ 2032 a IPCA + 7,35%, depois de uma pausa nas negociações pela manhã.",
      link: "https://www.infomoney.com.br/onde-investir/tesouro-direto-abertura-fechamento-27112026/",
      data: "2026-11-27T21:15:00Z",
    },
    {
      tema: "Câmbio",
      fonte: "Suno",
      titulo: "Dólar despenca 4%, Magalu (MGLU3) dispara e Ibovespa tem melhor semana desde o primeiro turno",
      resumo: "O dólar comercial fechou a R$ 5,515 no dia da confirmação de Trabuco.",
      link: "https://www.suno.com.br/noticias/ibovespa-hoje-27-novembro-trabuco-dolar-queda/",
      data: "2026-11-27T20:45:00Z",
    },
    {
      tema: "Renda fixa",
      fonte: "Seu Dinheiro",
      titulo: "Trabuco Day no Tesouro Direto: taxas dos títulos públicos voltam aos níveis anteriores às eleições",
      resumo: "Prefixados voltaram para perto de 14% e o IPCA+ longo ficou próximo de 7% de juro real.",
      link: "https://www.seudinheiro.com/2026/renda-fixa/trabuco-day-no-tesouro-direto-taxas-dos-titulos-publicos-voltam-aos-niveis-anteriores-as-eleicoes-mlim/",
      data: "2026-11-27T19:15:00Z",
    },
  ],
  origem: { fonte: "InfoMoney, Suno e Seu Dinheiro", atualizadoEm: "2026-11-27T21:15:00Z", exemplo: true, aviso: AVISO },
};
