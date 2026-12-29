/**
 * Diário financeiro: receitas e despesas do membro.
 * Funções puras (rodam no navegador e no servidor): categorias, validação do formulário e consolidação
 * por mês, por dia e por categoria. As somas são feitas em centavos, para não acumular erro de arredondamento.
 */
import { listaMeses, mesAnterior } from "./fechamento";
import { lerNumero } from "./portfolio";

export type TipoLanc = "receita" | "despesa";
export type Forma = "dinheiro" | "banco";
export type Lancamento = { id: string; tipo: TipoLanc; categoria: string; forma: Forma; data: string; valor: number };
export type Categoria = { id: string; rotulo: string; dica?: string };

export const TIPOS: { id: TipoLanc; titulo: string; singular: string }[] = [
  { id: "receita", titulo: "Receitas", singular: "receita" },
  { id: "despesa", titulo: "Despesas", singular: "despesa" },
];

/** Lista única: Despesas, Orçamento, importação e Dashboard leem daqui. Categoria nova entra só nesta lista e aparece em todos. */
export const CATEGORIAS: Record<TipoLanc, Categoria[]> = {
  receita: [
    { id: "salario", rotulo: "Salário" },
    { id: "vendas", rotulo: "Vendas" },
    { id: "aluguel", rotulo: "Aluguel", dica: "aluguel que você recebe" },
    { id: "outros", rotulo: "Outros" },
  ],
  // As 15 despesas mais pesadas ou mais frequentes do orçamento de uma família, e "Outras" para o resto
  despesa: [
    { id: "moradia", rotulo: "Moradia", dica: "aluguel, prestação e condomínio" },
    { id: "energia", rotulo: "Energia elétrica" },
    { id: "agua_gas", rotulo: "Água e gás" },
    { id: "internet_celular", rotulo: "Internet, TV e celular" },
    { id: "supermercado", rotulo: "Supermercado" },
    { id: "restaurantes", rotulo: "Restaurantes e delivery" },
    { id: "combustivel", rotulo: "Combustível" },
    { id: "transporte", rotulo: "Transporte", dica: "ônibus, metrô e aplicativo" },
    { id: "plano_saude", rotulo: "Plano de saúde" },
    { id: "farmacia", rotulo: "Farmácia" },
    { id: "educacao", rotulo: "Educação", dica: "escola, faculdade e cursos" },
    { id: "lazer", rotulo: "Lazer e viagens" },
    { id: "assinaturas", rotulo: "Assinaturas", dica: "streaming, apps e clubes" },
    { id: "impostos", rotulo: "Impostos e taxas", dica: "IPTU, IPVA e licenciamento" },
    { id: "dividas", rotulo: "Dívidas e empréstimos", dica: "parcelas e juros" },
    { id: "outras", rotulo: "Outras" },
  ],
};

export const FORMAS: { id: Forma; rotulo: string; dica: string }[] = [
  { id: "dinheiro", rotulo: "Dinheiro", dica: "em espécie" },
  { id: "banco", rotulo: "Banco", dica: "Pix, cartão, transferência ou boleto" },
];

export const LIMITE_LANCAMENTOS = 20000;
export const DATA_MINIMA = "2000-01-01";

/** Chave única de uma categoria ("despesa|moradia"), usada nos filtros. */
export const chaveCategoria = (tipo: TipoLanc, categoria: string) => `${tipo}|${categoria}`;
export const TODAS_CATEGORIAS: string[] = TIPOS.flatMap((t) => CATEGORIAS[t.id].map((c) => chaveCategoria(t.id, c.id)));

export function categoriaDe(tipo: TipoLanc, id: string): Categoria | undefined {
  return CATEGORIAS[tipo]?.find((c) => c.id === id);
}
export const rotuloCategoria = (tipo: TipoLanc, id: string) => categoriaDe(tipo, id)?.rotulo ?? id;
export const rotuloForma = (f: Forma) => FORMAS.find((x) => x.id === f)?.rotulo ?? f;

// ---------- formulário ----------

export type FormLancamento = { tipo: TipoLanc; categoria: string; forma: string; data: string; valor: string };
export type DadosLancamento = Omit<Lancamento, "id">;

/** Data AAAA-MM-DD que existe no calendário (31/02 não passa). */
export function dataValida(d: string): boolean {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

export function validarLancamento(f: FormLancamento, hoje: string):
  { ok: true; dados: DadosLancamento } | { ok: false; erros: Partial<Record<keyof FormLancamento, string>> } {
  const erros: Partial<Record<keyof FormLancamento, string>> = {};
  const tipo = f?.tipo;
  if (tipo !== "receita" && tipo !== "despesa") return { ok: false, erros: { tipo: "Tipo de lançamento inválido." } };
  const categoria = String(f.categoria ?? "").trim();
  if (!categoriaDe(tipo, categoria)) erros.categoria = "Escolha a categoria.";
  const forma = String(f.forma ?? "");
  if (forma !== "dinheiro" && forma !== "banco") erros.forma = "Escolha se foi em dinheiro ou pelo banco.";
  const data = String(f.data ?? "").trim();
  if (!dataValida(data)) erros.data = "Informe a data.";
  else if (data > hoje) erros.data = "A data não pode ser no futuro.";
  else if (data < DATA_MINIMA) erros.data = "Use uma data a partir de 2000.";
  const v = lerNumero(String(f.valor ?? ""));
  if (!Number.isFinite(v) || v <= 0) erros.valor = "Informe o valor, maior que zero.";
  else if (v > 1e9) erros.valor = "Valor alto demais.";
  else if (Math.round(v * 100) < 1) erros.valor = "O valor mínimo é R$ 0,01.";
  if (Object.keys(erros).length) return { ok: false, erros };
  return { ok: true, dados: { tipo, categoria, forma: forma as Forma, data, valor: Math.round(v * 100) / 100 } };
}

// ---------- consolidação ----------

const cent = (v: number) => Math.round(v * 100);
const real = (c: number) => c / 100;

export type Totais = { receitas: number; despesas: number; saldo: number; n: number };

export function totais(lancs: Lancamento[]): Totais {
  let r = 0, d = 0;
  for (const l of lancs) {
    if (l.tipo === "receita") r += cent(l.valor);
    else d += cent(l.valor);
  }
  return { receitas: real(r), despesas: real(d), saldo: real(r - d), n: lancs.length };
}

/** Só os lançamentos das categorias marcadas (todas, se `sel` for nulo). */
export function filtrar(lancs: Lancamento[], sel: ReadonlySet<string> | null): Lancamento[] {
  return sel ? lancs.filter((l) => sel.has(chaveCategoria(l.tipo, l.categoria))) : lancs;
}

export type LinhaMes = { mes: string; receitas: number; despesas: number; saldo: number; porCategoria: Record<string, number> };

/** Um item por mês da lista (mesmo sem lançamento), com o total de cada categoria. */
export function consolidarMensal(lancs: Lancamento[], meses: string[]): LinhaMes[] {
  const idx = new Map(meses.map((m, i) => [m, i]));
  const acc = meses.map(() => ({ r: 0, d: 0, cat: new Map<string, number>() }));
  for (const l of lancs) {
    const i = idx.get(l.data.slice(0, 7));
    if (i === undefined) continue;
    const c = cent(l.valor);
    if (l.tipo === "receita") acc[i].r += c;
    else acc[i].d += c;
    const k = chaveCategoria(l.tipo, l.categoria);
    acc[i].cat.set(k, (acc[i].cat.get(k) ?? 0) + c);
  }
  return meses.map((mes, i) => ({
    mes,
    receitas: real(acc[i].r),
    despesas: real(acc[i].d),
    saldo: real(acc[i].r - acc[i].d),
    porCategoria: Object.fromEntries([...acc[i].cat].map(([k, c]) => [k, real(c)])),
  }));
}

export type LinhaDia = { data: string; receitas: number; despesas: number; saldo: number; acumulado: number; n: number };

/** Todos os dias do mês (até hoje, se for o mês atual), com o saldo do dia e o acumulado no mês. */
export function consolidarDiario(lancs: Lancamento[], mes: string, hoje: string): LinhaDia[] {
  const [a, m] = mes.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const fim = mes === hoje.slice(0, 7) ? Number(hoje.slice(8, 10)) : mes > hoje.slice(0, 7) ? 0 : ultimoDia;
  const dias = Array.from({ length: fim }, (_, i) => ({ r: 0, d: 0, n: 0 }));
  for (const l of lancs) {
    if (l.data.slice(0, 7) !== mes) continue;
    const i = Number(l.data.slice(8, 10)) - 1;
    if (i < 0 || i >= fim) continue;
    if (l.tipo === "receita") dias[i].r += cent(l.valor);
    else dias[i].d += cent(l.valor);
    dias[i].n += 1;
  }
  let acum = 0;
  return dias.map((x, i) => {
    acum += x.r - x.d;
    return { data: `${mes}-${String(i + 1).padStart(2, "0")}`, receitas: real(x.r), despesas: real(x.d), saldo: real(x.r - x.d), acumulado: real(acum), n: x.n };
  });
}

export type FatiaCategoria = { chave: string; tipo: TipoLanc; categoria: string; rotulo: string; valor: number; fatia: number; n: number };

/** Total de cada categoria de um tipo, da maior para a menor, com a fatia no total do tipo. */
export function porCategoria(lancs: Lancamento[], tipo: TipoLanc): FatiaCategoria[] {
  const soma = new Map<string, { c: number; n: number }>();
  let total = 0;
  for (const l of lancs) {
    if (l.tipo !== tipo) continue;
    const c = cent(l.valor);
    const s = soma.get(l.categoria) ?? { c: 0, n: 0 };
    s.c += c;
    s.n += 1;
    soma.set(l.categoria, s);
    total += c;
  }
  return [...soma]
    .map(([categoria, s]) => ({ chave: chaveCategoria(tipo, categoria), tipo, categoria, rotulo: rotuloCategoria(tipo, categoria), valor: real(s.c), fatia: total ? s.c / total : 0, n: s.n }))
    .sort((x, y) => y.valor - x.valor || x.rotulo.localeCompare(y.rotulo, "pt-BR"));
}

export type PeriodoMensal = "12m" | "ano" | "tudo";
export const PERIODOS_MENSAIS: { id: PeriodoMensal; rotulo: string }[] = [
  { id: "12m", rotulo: "12 meses" },
  { id: "ano", rotulo: "Este ano" },
  { id: "tudo", rotulo: "Tudo" },
];

/** Meses do período, do mais antigo ao atual. "Tudo" vai do primeiro lançamento até hoje (no máximo 10 anos). */
export function mesesDoPeriodo(p: PeriodoMensal, hoje: string, lancs: Lancamento[]): string[] {
  const atual = hoje.slice(0, 7);
  if (p === "ano") return listaMeses(`${atual.slice(0, 4)}-01`, atual);
  if (p === "12m") {
    let de = atual;
    for (let i = 0; i < 11; i++) de = mesAnterior(de);
    return listaMeses(de, atual);
  }
  let primeiro = atual;
  for (const l of lancs) if (l.data.slice(0, 7) < primeiro) primeiro = l.data.slice(0, 7);
  const limite = `${Number(atual.slice(0, 4)) - 10}${atual.slice(4)}`;
  return listaMeses(primeiro < limite ? limite : primeiro, atual);
}

/** Meses que têm lançamento, do mais recente ao mais antigo (para os filtros de mês). */
export function mesesComLancamento(lancs: Lancamento[]): string[] {
  return [...new Set(lancs.map((l) => l.data.slice(0, 7)))].sort().reverse();
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "2026-12" → "dezembro de 2026" */
export const nomeMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
/** "2026-12" → "dez/26" */
export const mesCurto = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3)}/${mes.slice(2, 4)}`;

/** Ordena do mais recente ao mais antigo (empate: receita antes de despesa, depois maior valor). */
export function maisRecentes(lancs: Lancamento[]): Lancamento[] {
  return [...lancs].sort((a, b) => (a.data === b.data ? (a.tipo === b.tipo ? b.valor - a.valor : a.tipo === "receita" ? -1 : 1) : a.data < b.data ? 1 : -1));
}

// ---------- exemplo (login simulado) ----------

/** Seis meses de receitas e despesas inventadas, sempre as mesmas, para mostrar a tela no login simulado. */
export function lancamentosDeExemplo(hoje: string): Lancamento[] {
  let semente = 20261210;
  const aleatorio = () => ((semente = (semente * 48271) % 2147483647) / 2147483647);
  const entre = (a: number, b: number) => Math.round((a + (b - a) * aleatorio()) * 100) / 100;
  const out: Lancamento[] = [];
  let mes = hoje.slice(0, 7);
  const meses: string[] = [];
  for (let i = 0; i < 6; i++) {
    meses.unshift(mes);
    mes = mesAnterior(mes);
  }
  let n = 0;
  const add = (tipo: TipoLanc, categoria: string, forma: Forma, m: string, dia: number, valor: number) => {
    const data = `${m}-${String(dia).padStart(2, "0")}`;
    if (data <= hoje) out.push({ id: `x${++n}`, tipo, categoria, forma, data, valor });
  };
  meses.forEach((m, i) => {
    add("receita", "salario", "banco", m, 5, 6200);
    add("receita", "aluguel", "banco", m, 10, 1300);
    if (i % 2 === 0) add("receita", "vendas", "dinheiro", m, 18, entre(380, 920));
    if (i === 3) add("receita", "outros", "banco", m, 22, 640);
    add("despesa", "moradia", "banco", m, 8, 2150);
    add("despesa", "energia", "banco", m, 15, entre(170, 260));
    add("despesa", "agua_gas", "banco", m, 16, entre(95, 145));
    add("despesa", "internet_celular", "banco", m, 12, 159.9);
    for (const d of [3, 11, 19, 26]) add("despesa", "supermercado", "banco", m, d, entre(260, 540));
    add("despesa", "restaurantes", "dinheiro", m, 7, entre(55, 140));
    add("despesa", "restaurantes", "banco", m, 21, entre(70, 180));
    for (const d of [6, 20]) add("despesa", "combustivel", "banco", m, d, entre(210, 290));
    add("despesa", "transporte", "dinheiro", m, 14, entre(30, 70));
    add("despesa", "plano_saude", "banco", m, 10, 689.5);
    add("despesa", "farmacia", "dinheiro", m, 23, entre(45, 150));
    add("despesa", "educacao", "banco", m, 10, 480);
    add("despesa", "lazer", "banco", m, 27, entre(120, 450));
    add("despesa", "assinaturas", "banco", m, 2, 55.9);
    add("despesa", "dividas", "banco", m, 15, 320);
    if (i === 1) add("despesa", "impostos", "banco", m, 9, 412.36);
    if (i === 4) add("despesa", "outras", "dinheiro", m, 13, 230);
  });
  return out;
}
