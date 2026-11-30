/** De onde veio um bloco de dados e quando. Aparece em letra pequena embaixo de cada bloco. */
export type Origem = {
  fonte: string;
  /** ISO 8601. Nulo quando a fonte não informa o horário. */
  atualizadoEm: string | null;
  /** Verdadeiro quando a fonte falhou e o site está mostrando os dados de exemplo. */
  exemplo: boolean;
  aviso?: string;
};

export type ItemTicker = {
  nome: string;
  valor: string;
  /** Variação em %, ex.: -0,13 → -0.13. */
  variacao: number | null;
  periodo: "dia" | "semana";
};
export type Ticker = { itens: ItemTicker[]; origem: Origem };

export type AcaoRanking = { ticker: string; nome: string; preco: number | null; variacao: number };
export type Rankings = { altas: AcaoRanking[]; baixas: AcaoRanking[]; origem: Origem };

export type TituloTesouro = {
  nome: string;
  tipo: "selic" | "prefixado" | "ipca" | "renda";
  /** AAAA-MM-DD */
  vencimento: string;
  /** Texto pronto, ex.: "IPCA + 7,35%". Nulo quando não há taxa de compra. */
  taxa: string | null;
};
export type Tesouro = { titulos: TituloTesouro[]; dataBase: string | null; origem: Origem };

export type Tema = "Bolsa" | "Renda fixa" | "Câmbio" | "Cripto" | "Economia";
export type Noticia = {
  titulo: string;
  link: string;
  fonte: string;
  /** ISO 8601 */
  data: string | null;
  resumo: string;
  tema: Tema;
};
export type Noticias = { itens: Noticia[]; origem: Origem };

export type Documento = {
  id: string;
  tipo: "Relatório semanal" | "Análise";
  data: string;
  titulo: string;
  resumo: string;
};
