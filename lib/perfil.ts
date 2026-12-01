/** Perfil do membro (página Configurações): listas e validação, sem rede (testável). */

export const FAIXAS_INVESTIDAS = [
  { id: "ate-10k", rotulo: "Até R$ 10 mil" },
  { id: "10k-50k", rotulo: "De R$ 10 mil a R$ 50 mil" },
  { id: "50k-200k", rotulo: "De R$ 50 mil a R$ 200 mil" },
  { id: "200k-500k", rotulo: "De R$ 200 mil a R$ 500 mil" },
  { id: "500k-1m", rotulo: "De R$ 500 mil a R$ 1 milhão" },
  { id: "1m-5m", rotulo: "De R$ 1 milhão a R$ 5 milhões" },
  { id: "acima-5m", rotulo: "Acima de R$ 5 milhões" },
  { id: "prefiro-nao-dizer", rotulo: "Prefiro não informar" },
] as const;

export const CORRETORAS = [
  "XP Investimentos", "BTG Pactual", "Rico", "Clear", "Itaú / íon", "Ágora (Bradesco)", "Banco do Brasil",
  "Santander", "Caixa", "Inter", "Nubank (NuInvest)", "Genial", "Toro", "C6 Bank", "Órama", "Warren",
  "Safra", "Mercado Pago", "PicPay", "Avenue", "Nomad", "Outra",
];

export const ESTADOS: [string, string][] = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"],
  ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"],
  ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"], ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"],
  ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"],
  ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
];

/** Idade mínima dos Termos de uso. */
export const IDADE_MINIMA = 18;

/** Anos de nascimento aceitos: de quem tem 18 anos neste ano até 1920, do mais novo ao mais velho. */
export function anosNascimento(anoAtual = new Date().getFullYear()): number[] {
  const anos: number[] = [];
  for (let a = anoAtual - IDADE_MINIMA; a >= 1920; a--) anos.push(a);
  return anos;
}

/** Só os dígitos do telefone, sem o +55. */
export function normalizarTelefone(valor: string): string {
  let d = valor.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  return d;
}

/** (41) 99999-9999 ou (41) 3333-3333, enquanto a pessoa digita. */
export function formatarTelefone(valor: string): string {
  const d = normalizarTelefone(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  const corte = d.length === 11 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** Iniciais para o círculo do perfil: a primeira letra do nome (ou do e-mail). */
export function inicial(nome: string | null | undefined, email?: string | null): string {
  const base = (nome ?? "").trim() || (email ?? "").trim() || "M";
  return base.charAt(0).toLocaleUpperCase("pt-BR");
}

export type PerfilForm = {
  nome: string;
  telefone: string;
  ano_nascimento: string;
  corretora: string;
  faixa_investida: string;
  estado: string;
  cidade: string;
};

export type PerfilBanco = {
  nome: string | null;
  telefone: string | null;
  ano_nascimento: number | null;
  corretora: string | null;
  faixa_investida: string | null;
  estado: string | null;
  cidade: string | null;
};

/** Confere o formulário e devolve o que vai para o banco, ou os erros por campo. */
export function validarPerfil(f: PerfilForm, anoAtual = new Date().getFullYear()):
  { ok: true; dados: PerfilBanco } | { ok: false; erros: Partial<Record<keyof PerfilForm, string>> } {
  const erros: Partial<Record<keyof PerfilForm, string>> = {};
  const nome = f.nome.trim().replace(/\s+/g, " ");
  if (!nome) erros.nome = "Informe seu nome.";
  else if (nome.length > 80) erros.nome = "Use no máximo 80 caracteres.";

  const tel = normalizarTelefone(f.telefone);
  if (tel && (tel.length < 10 || tel.length > 11)) erros.telefone = "Informe o DDD e o número, como (41) 99999-9999.";

  let ano: number | null = null;
  if (f.ano_nascimento) {
    ano = Number(f.ano_nascimento);
    if (!Number.isInteger(ano) || ano < 1920 || ano > anoAtual - IDADE_MINIMA) erros.ano_nascimento = `O portal é para maiores de ${IDADE_MINIMA} anos.`;
  }

  const corretora = f.corretora.trim();
  if (corretora && !CORRETORAS.includes(corretora)) erros.corretora = "Escolha uma corretora da lista.";

  const faixa = f.faixa_investida;
  if (faixa && !FAIXAS_INVESTIDAS.some((x) => x.id === faixa)) erros.faixa_investida = "Escolha uma faixa da lista.";

  const estado = f.estado.toUpperCase();
  if (estado && !ESTADOS.some(([uf]) => uf === estado)) erros.estado = "Escolha um estado da lista.";
  const cidade = f.cidade.trim();
  if (cidade && !estado) erros.cidade = "Escolha o estado antes da cidade.";
  if (cidade.length > 80) erros.cidade = "Cidade inválida.";

  if (Object.keys(erros).length) return { ok: false, erros };
  return {
    ok: true,
    dados: {
      nome,
      telefone: tel || null,
      ano_nascimento: ano,
      corretora: corretora || null,
      faixa_investida: faixa || null,
      estado: estado || null,
      cidade: cidade || null,
    },
  };
}
