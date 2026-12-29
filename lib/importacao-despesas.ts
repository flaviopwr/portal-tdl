/**
 * Importação de despesas por planilha (CSV), nas mesmas regras do lançamento manual. Sem rede (testável).
 * O navegador usa para a prévia; o servidor confere tudo de novo antes de gravar.
 */
import { CATEGORIAS, validarLancamento, type DadosLancamento, type Forma, type Lancamento } from "./diario";
import { lerCsv, lerData, LIMITE_LINHAS, normalizar, type Situacao } from "./importacao";
import { lerNumero } from "./portfolio";

export type LinhaDespesa = {
  linha: number;
  texto: { data: string; categoria: string; forma: string; valor: string };
  dados: DadosLancamento | null;
  situacao: Situacao;
  motivo?: string;
  /** Linha com erro que ainda pode entrar, se a pessoa mandar carregar mesmo assim: como ela entra. Sem data ou valor válido, não há ajuste. */
  ajuste?: { dados: DadosLancamento; como: string };
};

type Campo = keyof LinhaDespesa["texto"];
const NOMES: Record<Campo, string[]> = {
  data: ["data", "data do lancamento", "data da despesa", "data da compra", "data do pagamento", "dia"],
  categoria: ["categoria", "classe", "tipo", "tipo de despesa", "despesa"],
  forma: ["forma", "forma de pagamento", "pagamento", "meio de pagamento"],
  valor: ["valor", "valor r$", "valor (r$)", "total", "preco"],
};

/** Outros nomes aceitos para cada categoria (sem acento, minúsculas). */
const SINONIMOS: Record<string, string[]> = {
  moradia: ["aluguel", "condominio", "casa", "prestacao da casa", "financiamento da casa"],
  energia: ["energia", "luz", "conta de luz"],
  agua_gas: ["agua", "gas", "agua gas", "conta de agua"],
  internet_celular: ["internet", "celular", "telefone", "tv", "internet e celular"],
  supermercado: ["mercado", "supermercados", "feira", "acougue", "padaria"],
  restaurantes: ["restaurante", "restaurantes", "delivery", "lanche", "alimentacao fora"],
  combustivel: ["gasolina", "etanol", "alcool", "diesel", "posto"],
  transporte: ["onibus", "metro", "uber", "taxi", "aplicativo"],
  plano_saude: ["saude", "convenio", "convenio medico"],
  farmacia: ["remedio", "remedios", "medicamentos", "drogaria"],
  educacao: ["escola", "faculdade", "curso", "cursos"],
  lazer: ["viagem", "viagens", "lazer", "cinema"],
  assinaturas: ["assinatura", "streaming"],
  impostos: ["imposto", "impostos", "taxas", "iptu", "ipva"],
  dividas: ["divida", "dividas", "emprestimo", "emprestimos", "juros"],
  outras: ["outra", "outros", "outro", "diversos"],
};

export function lerCategoria(s: string): string | null {
  const n = normalizar(s);
  if (!n) return null;
  return CATEGORIAS.despesa.find((c) => normalizar(c.rotulo) === n || normalizar(c.id) === n || SINONIMOS[c.id]?.includes(n))?.id ?? null;
}

/** Vazia = Banco, que é o caso mais comum (Pix, cartão, boleto). */
export function lerForma(s: string): Forma | null {
  const n = normalizar(s);
  if (!n || /^(banco|pix|cartao|cartao de (credito|debito)|credito|debito|debito automatico|transferencia|ted|doc|boleto)$/.test(n)) return "banco";
  return /^(dinheiro|especie|em especie)$/.test(n) ? "dinheiro" : null;
}

const semMoeda = (s: string) => s.replace(/R\$/gi, "").replace(/−/g, "-").trim();

export function lerPlanilhaDespesas(texto: string, hoje: string): { linhas: LinhaDespesa[] } | { erro: string } {
  const tabela = lerCsv(texto);
  const ini = tabela.findIndex((l) => l.some((c) => c.trim()));
  if (ini < 0) return { erro: "O arquivo está vazio." };
  const mapa: Partial<Record<Campo, number>> = {};
  tabela[ini].forEach((nome, i) => {
    const n = normalizar(nome);
    for (const [campo, nomes] of Object.entries(NOMES) as [Campo, string[]][]) if (mapa[campo] === undefined && nomes.includes(n)) { mapa[campo] = i; break; }
  });
  const faltam = ([["data", "Data"], ["categoria", "Categoria"], ["valor", "Valor"]] as const).filter(([c]) => mapa[c] === undefined);
  if (faltam.length) return { erro: `Não encontrei ${faltam.length === 1 ? "a coluna" : "as colunas"}: ${faltam.map(([, r]) => r).join(", ")}. Use o modelo (a primeira linha precisa ter os nomes das colunas).` };
  const dados = tabela.slice(ini + 1).map((celulas, i) => ({ celulas, linha: ini + i + 2 })).filter((l) => l.celulas.some((c) => c.trim()));
  if (!dados.length) return { erro: "A planilha não tem despesas (só o cabeçalho)." };
  if (dados.length > LIMITE_LINHAS) return { erro: `A planilha tem ${dados.length.toLocaleString("pt-BR")} despesas; o máximo por arquivo é ${LIMITE_LINHAS.toLocaleString("pt-BR")}. Divida em mais de um arquivo.` };

  const c = (celulas: string[], campo: Campo) => (mapa[campo] === undefined ? "" : (celulas[mapa[campo]!] ?? "").trim());
  // Extratos trazem gastos negativos. Se todos forem negativos, o sinal é só o jeito do banco; misturado, pode ser estorno.
  const todosNegativos = dados.every((d) => { const v = semMoeda(c(d.celulas, "valor")); return !v || v.startsWith("-"); });

  const linhas = dados.map(({ celulas, linha }): LinhaDespesa => {
    const t = { data: c(celulas, "data"), categoria: c(celulas, "categoria"), forma: c(celulas, "forma"), valor: c(celulas, "valor") };
    const erro = (motivo: string): LinhaDespesa => ({ linha, texto: t, dados: null, situacao: "erro", motivo });
    const data = lerData(t.data);
    if (!data) return erro("Data inválida: use dd/mm/aaaa.");
    const categoria = lerCategoria(t.categoria);
    const forma = lerForma(t.forma);
    const problemas = [
      !categoria && { motivo: t.categoria ? "Categoria fora da lista." : "Sem categoria.", como: "em Outras" },
      !forma && { motivo: "Forma não reconhecida.", como: "como Banco" },
    ].filter((p) => p !== false);
    let valor = semMoeda(t.valor);
    if (valor.startsWith("-")) {
      if (!todosNegativos) return erro("Valor negativo no meio dos positivos: se for estorno, deixe de fora.");
      valor = valor.slice(1).trim();
    }
    if (!Number.isFinite(lerNumero(valor))) return erro("Valor inválido: use, por exemplo, 150,00.");
    const v = validarLancamento({ tipo: "despesa", categoria: categoria ?? "outras", forma: forma ?? "banco", data, valor }, hoje);
    if (!v.ok) return erro(Object.values(v.erros)[0] ?? "Confira a linha.");
    if (problemas.length) return { ...erro(problemas.map((p) => p.motivo).join(" ")), ajuste: { dados: v.dados, como: `entra ${problemas.map((p) => p.como).join(" e ")}` } };
    return { linha, texto: t, dados: v.dados, situacao: "pronta" };
  });
  return { linhas };
}

const chave = (d: Omit<Lancamento, "id">) => `${d.data}|${d.categoria}|${d.forma}|${Math.round(d.valor * 100)}`;

/**
 * Marca o que já está no Diário. Conta quantas iguais existem: duas passagens de mesmo valor no mesmo dia são duas despesas,
 * e reenviar o arquivo não duplica nenhuma.
 */
export function marcarRepetidas<T extends { dados: DadosLancamento | null; situacao: Situacao }>(linhas: T[], existentes: Lancamento[]): T[] {
  const n = new Map<string, number>();
  for (const l of existentes) if (l.tipo === "despesa") n.set(chave(l), (n.get(chave(l)) ?? 0) + 1);
  return linhas.map((l) => {
    if (!l.dados) return l;
    const k = chave(l.dados), q = n.get(k) ?? 0;
    if (!q) return { ...l, situacao: "pronta" as const };
    n.set(k, q - 1);
    return { ...l, situacao: "repetida" as const };
  });
}

/** Situação de cada linha diante do Diário. Linha com ajuste que já entrou antes (arquivo reenviado) também conta como repetida. */
export function conferirComDiario(linhas: LinhaDespesa[], existentes: Lancamento[]): LinhaDespesa[] {
  const marcadas = marcarRepetidas(linhas.map((l) => ({ dados: l.dados ?? l.ajuste?.dados ?? null, situacao: l.situacao })), existentes);
  return linhas.map((l, i) => (l.dados || marcadas[i].situacao === "repetida" ? { ...l, dados: l.dados ?? l.ajuste!.dados, situacao: marcadas[i].situacao } : l));
}
