/**
 * Wealth: patrimônio inteiro do membro (o que tem − o que deve). Sem rede e sem banco (testável).
 * Os investimentos da aba Ativos entram pelo resumo por classe; o resto é informado aqui.
 */
import { lerData } from "./importacao";
import { lerNumero, type Classe } from "./portfolio";

export type Moeda = "BRL" | "USD";
export type TipoItem = "renda_fixa" | "conta" | "imovel" | "veiculo" | "previdencia" | "empresa" | "divida";
export type Bloco = "investimentos" | "conta" | "imovel" | "veiculo" | "previdencia" | "empresa";
export type ClasseDivida = "fin_imovel" | "fin_veiculo" | "emprestimo" | "cartao";

/** Compra parcelada no cartão: valor de cada parcela e quantas ainda vão cair nas próximas faturas. */
export type Parcelado = { parcela: number; faltam: number };

export type DadosItem = {
  tipo: TipoItem;
  sub: string;
  /** Número do nome automático ("Imóvel 1"), para ninguém precisar anotar endereço, placa ou banco. */
  num: number;
  /** Valor de hoje, saldo da conta, saldo devedor ou fatura atual, na moeda do item. */
  valor: number;
  moeda: Moeda;
  /** Dólar usado ao salvar: reserva para quando a cotação estiver fora. */
  dolar: number | null;
  /** Data do valor informado. */
  em: string;
  /** Data de aquisição do bem ou de contratação da dívida. */
  aquisicao: string | null;
  compra: number | null;
  pais: string | null;
  /** Dívida: id do bem financiado ou dado em garantia. */
  bem: string | null;
  parcela: number | null;
  juros: number | null;
  faltam: number | null;
  sistema: "price" | "sac" | null;
  parcelados: Parcelado[];
  /** Cartão: a fatura não foi paga inteira (rotativo ou fatura parcelada). */
  rotativo: boolean;
};
export type Item = DadosItem & { id: string };

export const BLOCOS: { id: Bloco; titulo: string; cor: string }[] = [
  { id: "investimentos", titulo: "Investimentos", cor: "#6A4CC9" },
  { id: "conta", titulo: "Dinheiro em conta", cor: "#D2702A" },
  { id: "imovel", titulo: "Imóveis", cor: "#3E8FD6" },
  { id: "veiculo", titulo: "Veículos", cor: "#0A8068" },
  { id: "previdencia", titulo: "Previdência e FGTS", cor: "#A8780F" },
  { id: "empresa", titulo: "Empresas e valores a receber", cor: "#B8508A" },
];

export const NOME_TIPO: Record<TipoItem, string> = {
  renda_fixa: "Aplicação", conta: "Conta", imovel: "Imóvel", veiculo: "Veículo", previdencia: "Plano", empresa: "Item", divida: "Dívida",
};

export const SUBS: Record<TipoItem, { id: string; rotulo: string }[]> = {
  renda_fixa: [
    { id: "cdb", rotulo: "CDB e outros títulos de banco" }, { id: "lci_lca", rotulo: "LCI, LCA, CRI e CRA" }, { id: "poupanca", rotulo: "Poupança" },
    { id: "fundos", rotulo: "Fundos de investimento" }, { id: "debentures", rotulo: "Debêntures" }, { id: "exterior", rotulo: "Investimentos no exterior" }, { id: "outros", rotulo: "Outros investimentos" },
  ],
  conta: [{ id: "corrente", rotulo: "Conta corrente" }, { id: "digital", rotulo: "Conta digital ou de pagamento" }, { id: "corretora", rotulo: "Saldo em corretora" }, { id: "especie", rotulo: "Dinheiro em espécie" }],
  imovel: [
    { id: "apartamento", rotulo: "Apartamento" }, { id: "casa", rotulo: "Casa" }, { id: "terreno", rotulo: "Terreno" }, { id: "comercial", rotulo: "Sala, loja ou galpão" },
    { id: "rural", rotulo: "Imóvel rural" }, { id: "planta", rotulo: "Imóvel na planta" }, { id: "outro", rotulo: "Outro imóvel" },
  ],
  veiculo: [{ id: "carro", rotulo: "Carro" }, { id: "moto", rotulo: "Moto" }, { id: "embarcacao", rotulo: "Embarcação" }, { id: "aeronave", rotulo: "Aeronave" }, { id: "outro", rotulo: "Outro veículo" }],
  previdencia: [{ id: "pgbl", rotulo: "PGBL" }, { id: "vgbl", rotulo: "VGBL" }, { id: "fundo_pensao", rotulo: "Fundo de pensão" }, { id: "fgts", rotulo: "FGTS (saldo total)" }],
  empresa: [{ id: "cotas", rotulo: "Cotas de empresa" }, { id: "a_receber", rotulo: "Dinheiro emprestado a alguém" }, { id: "outro", rotulo: "Outro valor a receber" }],
  divida: [
    { id: "fin_imovel", rotulo: "Financiamento de imóvel" }, { id: "fin_veiculo", rotulo: "Financiamento de veículo" },
    { id: "emp_pessoal", rotulo: "Empréstimo pessoal" }, { id: "emp_consignado", rotulo: "Empréstimo consignado" }, { id: "emp_garantia", rotulo: "Empréstimo com garantia" },
    { id: "emp_antecipacao", rotulo: "Antecipação (FGTS, 13º, IR)" }, { id: "cheque_especial", rotulo: "Cheque especial" }, { id: "emp_pessoas", rotulo: "Empréstimo com pessoas" },
    { id: "emp_outros", rotulo: "Outro empréstimo" }, { id: "cartao", rotulo: "Cartão de crédito" },
  ],
};

export const PAISES = ["Brasil", "Estados Unidos", "Portugal", "Alemanha", "Argentina", "Canadá", "Espanha", "França", "Irlanda", "Itália", "Japão", "Paraguai", "Reino Unido", "Suíça", "Uruguai", "Outro país"];

export const CLASSES_DIVIDA: { id: ClasseDivida; rotulo: string }[] = [
  { id: "fin_imovel", rotulo: "Financiamento de imóveis" }, { id: "fin_veiculo", rotulo: "Financiamento de veículos" },
  { id: "emprestimo", rotulo: "Empréstimos" }, { id: "cartao", rotulo: "Cartão de crédito" },
];
export const classeDivida = (sub: string): ClasseDivida => (sub === "fin_imovel" || sub === "fin_veiculo" || sub === "cartao" ? sub : "emprestimo");

export const rotuloSub = (i: Pick<DadosItem, "tipo" | "sub">) => SUBS[i.tipo].find((s) => s.id === i.sub)?.rotulo ?? "";
export function nomeItem(i: Pick<DadosItem, "tipo" | "sub" | "num">): string {
  if (i.tipo !== "divida") return `${NOME_TIPO[i.tipo]} ${i.num}`;
  const c = classeDivida(i.sub);
  return `${c === "cartao" ? "Cartão" : c === "emprestimo" ? "Empréstimo" : "Financiamento"} ${i.num}`;
}
/** Grupo que divide a numeração: dívidas contam por classe de nome; os outros, por tipo. */
const grupoNome = (i: Pick<DadosItem, "tipo" | "sub">) => nomeItem({ ...i, num: 0 });
export const proximoNum = (itens: Item[], novo: Pick<DadosItem, "tipo" | "sub">) => Math.max(0, ...itens.filter((i) => grupoNome(i) === grupoNome(novo)).map((i) => i.num)) + 1;

/* ---------------- Formulário e validação ---------------- */

export type FormItem = {
  tipo: TipoItem; sub: string; valor: string; moeda: string; em: string; aquisicao: string; compra: string; pais: string;
  bem: string; parcela: string; juros: string; faltam: string; sistema: string; parcelados: { parcela: string; faltam: string }[]; rotativo: boolean;
};
export const formVazio = (tipo: TipoItem, hoje: string, sub = SUBS[tipo][0].id): FormItem => ({
  tipo, sub, valor: "", moeda: "BRL", em: hoje, aquisicao: "", compra: "", pais: "Brasil", bem: "", parcela: "", juros: "", faltam: "", sistema: "price", parcelados: [], rotativo: false,
});

const cent = (v: number) => Math.round(v * 100) / 100;
const MAX = 1e12;
export const temCompra = (t: TipoItem) => t === "imovel" || t === "veiculo" || t === "empresa";
export const temBem = (sub: string) => sub === "fin_imovel" || sub === "fin_veiculo" || sub === "emp_garantia";

/** Confere o formulário (no navegador e de novo no servidor). O número e o dólar são postos por quem salva. */
export function validarItem(f: FormItem, hoje: string): { ok: true; dados: Omit<DadosItem, "num" | "dolar"> } | { ok: false; erro: string } {
  const nao = (erro: string) => ({ ok: false as const, erro });
  if (!f || typeof f !== "object" || !Object.hasOwn(SUBS, f.tipo)) return nao("Tipo inválido.");
  const s = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 60) : "");
  if (!SUBS[f.tipo].some((x) => x.id === f.sub)) return nao("Escolha o tipo.");
  const divida = f.tipo === "divida";
  const cartao = divida && f.sub === "cartao";
  const num = (v: unknown) => lerNumero(s(v).replace(/US\$|U\$|R\$|%|\$/gi, ""));

  const valor = s(f.valor) === "" && cartao ? 0 : num(f.valor);
  if (!Number.isFinite(valor)) return nao(divida ? "Informe quanto falta pagar." : "Informe o valor.");
  if (valor < 0) return nao(f.tipo === "conta" ? "Saldo negativo é uma dívida: registre em Dívidas, como cheque especial, e deixe a conta com zero." : "O valor não pode ser negativo.");
  if (valor > MAX) return nao("Valor grande demais.");
  if (valor === 0 && f.tipo !== "conta" && !cartao) return nao("Informe um valor maior que zero.");
  if (f.moeda !== "BRL" && f.moeda !== "USD") return nao("Escolha reais ou dólares.");
  const em = lerData(s(f.em));
  if (!em) return nao("Informe a data do valor.");
  if (em > hoje) return nao("A data do valor não pode ser no futuro.");
  if (em < "2000-01-01") return nao("Data do valor muito antiga.");
  let aquisicao: string | null = null;
  if (s(f.aquisicao)) {
    aquisicao = lerData(s(f.aquisicao));
    if (!aquisicao || aquisicao < "1900-01-01") return nao(divida ? "Data da contratação inválida." : "Data de aquisição inválida.");
    if (aquisicao > hoje) return nao(divida ? "A contratação não pode ser no futuro." : "A aquisição não pode ser no futuro.");
  } else if (f.tipo === "imovel" || f.tipo === "veiculo") return nao("Informe a data de aquisição.");

  const opcional = (v: unknown, nome: string, max = MAX): number | null | string => {
    if (!s(v)) return null;
    const n = num(v);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : `${nome}: valor inválido.`;
  };
  let compra: number | null = null;
  if (temCompra(f.tipo)) {
    const c = opcional(f.compra, "Valor de compra");
    if (typeof c === "string") return nao(c);
    compra = c === null ? null : cent(c);
  }
  let parcela: number | null = null, juros: number | null = null, faltam: number | null = null;
  const parcelados: Parcelado[] = [];
  if (cartao) {
    if (!Array.isArray(f.parcelados) || f.parcelados.length > 20) return nao("No máximo 20 compras parceladas por cartão.");
    for (const p of f.parcelados) {
      if (!s(p?.parcela) && !s(p?.faltam)) continue;
      const v = num(p?.parcela), n = num(p?.faltam);
      if (!(v > 0 && v <= MAX) || !Number.isInteger(n) || n < 1 || n > 99) return nao("Compra parcelada: informe o valor da parcela e quantas faltam (1 a 99).");
      parcelados.push({ parcela: cent(v), faltam: n });
    }
    if (valor === 0 && !parcelados.length) return nao("Informe a fatura atual ou uma compra parcelada.");
  } else if (divida) {
    const p = opcional(f.parcela, "Parcela"), j = opcional(f.juros, "Juros ao mês", 30), n = opcional(f.faltam, "Parcelas que faltam", 600);
    for (const x of [p, j, n]) if (typeof x === "string") return nao(x);
    parcela = p ? cent(p as number) : null;
    juros = j === null ? null : Math.round((j as number) * 1e4) / 1e4;
    faltam = n ? (n as number) : null;
    if (faltam !== null && !Number.isInteger(faltam)) return nao("Parcelas que faltam: use um número inteiro.");
  }
  const bem = divida && temBem(f.sub) && /^[0-9a-z-]{1,40}$/i.test(s(f.bem)) ? s(f.bem) : null;
  return { ok: true, dados: {
    tipo: f.tipo, sub: f.sub, valor: cent(valor), moeda: f.moeda, em, aquisicao, compra,
    pais: f.tipo === "conta" ? (PAISES.includes(f.pais) ? f.pais : "Outro país") : null,
    bem, parcela, juros, faltam, sistema: divida && !cartao && faltam ? (f.sistema === "sac" ? "sac" : "price") : null,
    parcelados, rotativo: cartao && f.rotativo === true,
  } };
}

const campo = (v: number | null, dec = 2) => (v === null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: 4, useGrouping: false }));
export const paraForm = (i: Item): FormItem => ({
  tipo: i.tipo, sub: i.sub, valor: campo(i.valor), moeda: i.moeda, em: i.em, aquisicao: i.aquisicao ?? "", compra: campo(i.compra), pais: i.pais ?? "Brasil",
  bem: i.bem ?? "", parcela: campo(i.parcela), juros: campo(i.juros), faltam: i.faltam ? String(i.faltam) : "", sistema: i.sistema ?? "price",
  parcelados: i.parcelados.map((p) => ({ parcela: campo(p.parcela), faltam: String(p.faltam) })), rotativo: i.rotativo,
});

/** Lê um item do banco; fora do formato, nulo (não derruba a página). */
export function lerItem(id: unknown, dados: unknown): Item | null {
  const d = dados as Partial<DadosItem> | null;
  if (!d || typeof id !== "string" || !Object.hasOwn(SUBS, String(d.tipo)) || !SUBS[d.tipo!].some((x) => x.id === d.sub) || typeof d.valor !== "number" || !Number.isFinite(d.valor) || !lerData(String(d.em))) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    id, tipo: d.tipo!, sub: d.sub!, num: n(d.num) ?? 1, valor: d.valor, moeda: d.moeda === "USD" ? "USD" : "BRL", dolar: n(d.dolar), em: d.em!, aquisicao: d.aquisicao ?? null, compra: n(d.compra),
    pais: d.pais ?? null, bem: d.bem ?? null, parcela: n(d.parcela), juros: n(d.juros), faltam: n(d.faltam), sistema: d.sistema ?? null,
    parcelados: Array.isArray(d.parcelados) ? d.parcelados.filter((p) => n(p?.parcela) !== null && n(p?.faltam) !== null) : [], rotativo: d.rotativo === true,
  };
}

/* ---------------- Dívidas ao longo do tempo ---------------- */

/** Meses completos entre duas datas AAAA-MM-DD (31/01 → 28/02 conta um mês). */
export function mesesEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.split("-").map(Number), [a2, m2, d2] = ate.split("-").map(Number);
  const fim = new Date(Date.UTC(a2, m2, 0)).getUTCDate();
  return Math.max(0, (a2 - a1) * 12 + (m2 - m1) - (d2 < Math.min(d1, fim) ? 1 : 0));
}
/** Mês (AAAA-MM) `n` meses depois da data. */
export function somarMeses(data: string, n: number): string {
  const t = Number(data.slice(0, 4)) * 12 + Number(data.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export type DividaHoje = { saldo: number; estimado: boolean; porMes: number; quitacao: string | null };

/**
 * Saldo de hoje da dívida, na moeda dela. Com o número de parcelas, baixa uma por mês desde a data informada:
 * SAC amortiza saldo ÷ parcelas; Price usa os juros; sem juros, divide o saldo por igual.
 * Cartão: a fatura fica como informada e cada compra parcelada perde uma parcela por mês.
 */
export function dividaHoje(i: DadosItem, hoje: string): DividaHoje {
  const m = mesesEntre(i.em, hoje);
  if (i.sub === "cartao") {
    const vivas = i.parcelados.map((p) => ({ ...p, faltam: Math.max(0, p.faltam - m) })).filter((p) => p.faltam > 0);
    const maior = Math.max(0, ...i.parcelados.map((p) => p.faltam));
    return {
      saldo: cent(i.valor + vivas.reduce((a, p) => a + p.parcela * p.faltam, 0)), estimado: m > 0 && i.parcelados.length > 0,
      porMes: cent(vivas.reduce((a, p) => a + p.parcela, 0)), quitacao: vivas.length ? somarMeses(i.em, maior) : null,
    };
  }
  if (!i.faltam) return { saldo: i.valor, estimado: false, porMes: i.valor > 0 ? i.parcela ?? 0 : 0, quitacao: null };
  const n = i.faltam, j = (i.juros ?? 0) / 100, k = Math.min(m, n);
  const quitacao = somarMeses(i.em, n);
  if (k >= n) return { saldo: 0, estimado: true, porMes: 0, quitacao };
  let saldo: number, porMes: number;
  if (i.sistema === "sac" || j === 0) {
    const amort = i.valor / n;
    saldo = i.valor - amort * k;
    porMes = i.sistema === "sac" ? amort + saldo * j : i.parcela ?? amort;
  } else {
    // Price: o saldo é o valor presente das parcelas que faltam
    const parcela = (i.valor * j) / (1 - (1 + j) ** -n);
    saldo = (parcela * (1 - (1 + j) ** -(n - k))) / j;
    porMes = i.parcela ?? parcela;
  }
  return { saldo: cent(Math.max(0, saldo)), estimado: m > 0, porMes: cent(porMes), quitacao };
}

/* ---------------- Totais ---------------- */

export type ResumoAtivos = { classes: { classe: Classe; saldo: number }[]; completo: boolean };
/** Totais por bloco em reais: o que vai para os fechamentos. */
export type Totais = Record<Bloco, number> & { dividas: number };
export const CAMPOS_TOTAIS = [...BLOCOS.map((b) => b.id), "dividas"] as (keyof Totais)[];

export const emReais = (v: number, i: Pick<DadosItem, "moeda" | "dolar">, dolar: number | null) => (i.moeda === "USD" ? v * (dolar ?? i.dolar ?? 0) : v);
export const valorHoje = (i: Item, hoje: string, dolar: number | null) => cent(emReais(i.tipo === "divida" ? dividaHoje(i, hoje).saldo : i.valor, i, dolar));

export function calcularTotais(itens: Item[], ativos: ResumoAtivos | null, hoje: string, dolar: number | null): Totais {
  const t: Totais = { investimentos: (ativos?.classes ?? []).reduce((a, c) => a + c.saldo, 0), conta: 0, imovel: 0, veiculo: 0, previdencia: 0, empresa: 0, dividas: 0 };
  for (const i of itens) t[i.tipo === "renda_fixa" ? "investimentos" : i.tipo === "divida" ? "dividas" : i.tipo] += valorHoje(i, hoje, dolar);
  for (const k of CAMPOS_TOTAIS) t[k] = cent(t[k]);
  return t;
}
export const totalBens = (t: Totais) => cent(BLOCOS.reduce((a, b) => a + t[b.id], 0));
export const liquido = (t: Totais) => cent(totalBens(t) - t.dividas);

/** Financiamentos ligados ao bem. O empréstimo com garantia não entra: o dinheiro não comprou o bem. */
export const financiamentosDoBem = (itens: Item[], id: string) => itens.filter((i) => i.tipo === "divida" && i.bem === id && (i.sub === "fin_imovel" || i.sub === "fin_veiculo"));

/* ---------------- Fechamentos (mês a mês e ano a ano) ---------------- */

export type Fechamento = { mes: string; manual: boolean; totais: Totais };

export function lerTotais(d: unknown): Totais | null {
  if (!d || typeof d !== "object") return null;
  const t = {} as Totais;
  for (const k of CAMPOS_TOTAIS) {
    const v = (d as Record<string, unknown>)[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e14) return null;
    t[k] = cent(v);
  }
  return t;
}

export type LinhaAno = { ano: number; totais: Totais; atual: boolean; manual: boolean; mes: string; variacao: number | null; pct: number | null };

/** Uma linha por ano, do mais antigo ao mais novo: o último fechamento de cada ano; no ano atual, os valores de agora. */
export function anoAAno(fech: Fechamento[], agora: Totais | null, hoje: string): LinhaAno[] {
  const anoAtual = Number(hoje.slice(0, 4));
  const porAno = new Map<number, Fechamento>();
  for (const f of fech) {
    const a = Number(f.mes.slice(0, 4));
    if (a < anoAtual && f.mes >= (porAno.get(a)?.mes ?? "")) porAno.set(a, f);
  }
  const base: Omit<LinhaAno, "variacao" | "pct">[] = [...porAno].sort((x, y) => x[0] - y[0]).map(([ano, f]) => ({ ano, totais: f.totais, atual: false, manual: f.manual, mes: f.mes }));
  if (agora) base.push({ ano: anoAtual, totais: agora, atual: true, manual: false, mes: hoje.slice(0, 7) });
  return base.map((l, i) => {
    // Só compara com o ano imediatamente anterior
    const ant = i > 0 && base[i - 1].ano === l.ano - 1 ? liquido(base[i - 1].totais) : null;
    const variacao = ant === null ? null : cent(liquido(l.totais) - ant);
    return { ...l, variacao, pct: variacao !== null && ant! > 0 ? variacao / ant! : null };
  });
}

/** Últimos 12 meses com fechamento; o mês atual usa os valores de agora. */
export function mesAMes(fech: Fechamento[], agora: Totais | null, hoje: string): { mes: string; valor: number }[] {
  const atual = hoje.slice(0, 7), desde = somarMeses(hoje, -11);
  const l = fech.filter((f) => f.mes >= desde && f.mes < atual).sort((a, b) => a.mes.localeCompare(b.mes)).map((f) => ({ mes: f.mes, valor: liquido(f.totais) }));
  return agora ? [...l, { mes: atual, valor: liquido(agora) }] : l;
}

/** Quanto cada bloco somou ao patrimônio (dívida que diminui soma). */
export function oQueMudou(antes: Totais, agora: Totais): { id: keyof Totais; rotulo: string; valor: number }[] {
  const dif = cent(antes.dividas - agora.dividas);
  return [...BLOCOS.map((b) => ({ id: b.id as keyof Totais, rotulo: b.titulo, valor: cent(agora[b.id] - antes[b.id]) })), { id: "dividas" as const, rotulo: dif < 0 ? "Aumento das dívidas" : "Redução das dívidas", valor: dif }];
}
