/** Portfolio do membro: classes, lista de criptos, cálculos e validação (sem rede; testável). */

export type Classe = "acoes" | "cripto" | "tesouro" | "etfs";

export const CLASSES: { id: Classe; titulo: string; rotuloAtivo: string; fonte: string }[] = [
  { id: "acoes", titulo: "Ações", rotuloAtivo: "Código (ex.: PETR4)", fonte: "brapi (B3), cerca de 30 min de atraso" },
  { id: "cripto", titulo: "Cripto", rotuloAtivo: "Moeda", fonte: "CoinGecko, preço em reais" },
  { id: "tesouro", titulo: "Tesouro Direto", rotuloAtivo: "Título", fonte: "Tesouro Direto, preço de resgate (venda), atualizado às 18h30" },
  { id: "etfs", titulo: "ETFs", rotuloAtivo: "Código (ex.: BOVA11)", fonte: "brapi (B3), cerca de 30 min de atraso" },
];

/** Criptos aceitas: símbolo → id do CoinGecko. */
export const CRIPTOS: { simbolo: string; nome: string; id: string }[] = [
  { simbolo: "BTC", nome: "Bitcoin", id: "bitcoin" },
  { simbolo: "ETH", nome: "Ethereum", id: "ethereum" },
  { simbolo: "SOL", nome: "Solana", id: "solana" },
  { simbolo: "XRP", nome: "XRP", id: "ripple" },
  { simbolo: "BNB", nome: "BNB", id: "binancecoin" },
  { simbolo: "USDT", nome: "Tether", id: "tether" },
  { simbolo: "USDC", nome: "USD Coin", id: "usd-coin" },
  { simbolo: "ADA", nome: "Cardano", id: "cardano" },
  { simbolo: "DOGE", nome: "Dogecoin", id: "dogecoin" },
  { simbolo: "TRX", nome: "TRON", id: "tron" },
  { simbolo: "AVAX", nome: "Avalanche", id: "avalanche-2" },
  { simbolo: "DOT", nome: "Polkadot", id: "polkadot" },
  { simbolo: "LINK", nome: "Chainlink", id: "chainlink" },
  { simbolo: "POL", nome: "Polygon", id: "polygon-ecosystem-token" },
  { simbolo: "LTC", nome: "Litecoin", id: "litecoin" },
  { simbolo: "BCH", nome: "Bitcoin Cash", id: "bitcoin-cash" },
  { simbolo: "XLM", nome: "Stellar", id: "stellar" },
  { simbolo: "TON", nome: "Toncoin", id: "the-open-network" },
  { simbolo: "SHIB", nome: "Shiba Inu", id: "shiba-inu" },
  { simbolo: "UNI", nome: "Uniswap", id: "uniswap" },
  { simbolo: "ATOM", nome: "Cosmos", id: "cosmos" },
  { simbolo: "NEAR", nome: "NEAR Protocol", id: "near" },
  { simbolo: "AAVE", nome: "Aave", id: "aave" },
  { simbolo: "SUI", nome: "Sui", id: "sui" },
  { simbolo: "PEPE", nome: "Pepe", id: "pepe" },
];

/** Quantos ativos cada membro pode cadastrar (o banco também limita). */
export const LIMITE_POSICOES = 300;

export type Posicao = { id: string; classe: Classe; ativo: string; quantidade: number; preco_medio: number };

export type Cotacao = { preco: number; nome?: string };

export type LinhaCalculada = Posicao & {
  nome: string;
  precoAtual: number | null;
  investido: number;
  saldo: number;
  variacao: number | null;
  pctCarteira: number;
};

export type Sessao = { classe: Classe; linhas: LinhaCalculada[]; investido: number; saldo: number; variacao: number | null; semCotacao: number };

/**
 * Calcula saldo, variação e % da carteira inteira.
 * Sem cotação, o saldo usa o preço médio (o ativo não some do total) e a linha fica marcada.
 */
export function calcularCarteira(posicoes: Posicao[], cotacao: (p: Posicao) => Cotacao | null): { sessoes: Sessao[]; total: { investido: number; saldo: number; variacao: number | null } } {
  const pre = posicoes.map((p) => {
    const c = cotacao(p);
    const precoAtual = c && Number.isFinite(c.preco) && c.preco > 0 ? c.preco : null;
    const investido = p.quantidade * p.preco_medio;
    const saldo = p.quantidade * (precoAtual ?? p.preco_medio);
    return { ...p, nome: c?.nome ?? p.ativo, precoAtual, investido, saldo, variacao: precoAtual !== null && p.preco_medio > 0 ? precoAtual / p.preco_medio - 1 : null };
  });
  const totalSaldo = pre.reduce((a, l) => a + l.saldo, 0);
  const totalInvestido = pre.reduce((a, l) => a + l.investido, 0);
  const linhas: LinhaCalculada[] = pre.map((l) => ({ ...l, pctCarteira: totalSaldo > 0 ? l.saldo / totalSaldo : 0 }));
  const sessoes = CLASSES.map(({ id }) => {
    const ls = linhas.filter((l) => l.classe === id).sort((a, b) => b.saldo - a.saldo);
    const investido = ls.reduce((a, l) => a + l.investido, 0);
    const saldo = ls.reduce((a, l) => a + l.saldo, 0);
    return { classe: id, linhas: ls, investido, saldo, variacao: investido > 0 ? saldo / investido - 1 : null, semCotacao: ls.filter((l) => l.precoAtual === null).length };
  });
  return { sessoes, total: { investido: totalInvestido, saldo: totalSaldo, variacao: totalInvestido > 0 ? totalSaldo / totalInvestido - 1 : null } };
}

/** "1.234,56" ou "1234.56" → 1234.56. Vazio ou inválido → NaN. */
export function lerNumero(valor: string): number {
  let t = valor.trim().replace(/\s|R\$/g, "");
  if (!t) return NaN;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export type NovaPosicao = { classe: Classe; ativo: string; quantidade: string; preco_medio: string };

/** Confere o formulário de ativo. `existe` diz se o código/título/moeda está na lista da fonte. */
export function validarPosicao(f: NovaPosicao, existe: (classe: Classe, ativo: string) => boolean):
  { ok: true; dados: Omit<Posicao, "id"> } | { ok: false; erros: Partial<Record<"ativo" | "quantidade" | "preco_medio", string>> } {
  const erros: Partial<Record<"ativo" | "quantidade" | "preco_medio", string>> = {};
  const ativo = f.classe === "tesouro" ? f.ativo.trim() : f.ativo.trim().toUpperCase();
  if (!ativo) erros.ativo = "Escolha o ativo.";
  else if (!existe(f.classe, ativo)) erros.ativo = f.classe === "acoes" || f.classe === "etfs" ? "Código não encontrado na B3." : "Escolha um item da lista.";
  const q = lerNumero(f.quantidade);
  const casas = f.classe === "cripto" ? 8 : f.classe === "tesouro" ? 2 : 6;
  if (!Number.isFinite(q) || q <= 0) erros.quantidade = "Informe uma quantidade maior que zero.";
  else if (q > 1e12) erros.quantidade = "Quantidade grande demais.";
  else if (Math.abs(Number(q.toFixed(casas)) - q) > 1e-12) erros.quantidade = `Use no máximo ${casas} casas decimais.`;
  const pm = lerNumero(f.preco_medio);
  if (!Number.isFinite(pm) || pm <= 0) erros.preco_medio = "Informe o preço médio em reais.";
  else if (pm > 1e12) erros.preco_medio = "Preço grande demais.";
  if (Object.keys(erros).length) return { ok: false, erros };
  return { ok: true, dados: { classe: f.classe, ativo, quantidade: q, preco_medio: pm } };
}

/* Formatos */
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function reais(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (v !== 0 && Math.abs(v) < 0.01) return `R$ ${v.toLocaleString("pt-BR", { maximumSignificantDigits: 4 })}`;
  return brl.format(v);
}
export function porcentagem(v: number | null, sinal = true): string {
  if (v === null || !Number.isFinite(v)) return "—";
  const t = (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sinal && v > 0 ? "+" : ""}${t}%`;
}
export function quantidade(v: number, classe: Classe): string {
  return v.toLocaleString("pt-BR", { maximumFractionDigits: classe === "cripto" ? 8 : classe === "tesouro" ? 2 : 6 });
}
