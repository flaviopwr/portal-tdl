/** Embarque: três perguntas opcionais no primeiro acesso e a sugestão do primeiro passo. Sem rede (testável). */

export const OBJETIVOS = [
  { id: "orcamento", rotulo: "Organizar o orçamento da casa" },
  { id: "comecar", rotulo: "Começar a investir" },
  { id: "carteira", rotulo: "Organizar a carteira que já tenho" },
  { id: "aposentadoria", rotulo: "Planejar a aposentadoria ou a independência financeira" },
] as const;

export const HORIZONTES = [
  { id: "curto", rotulo: "Até 2 anos" },
  { id: "medio", rotulo: "De 2 a 10 anos" },
  { id: "longo", rotulo: "Mais de 10 anos" },
] as const;

export const EXPERIENCIAS = [
  { id: "iniciante", rotulo: "Estou começando (águas rasas)" },
  { id: "intermediario", rotulo: "Já invisto (mar aberto)" },
  { id: "avancado", rotulo: "Tenho bastante experiência (alto‑mar)" },
] as const;

export type Objetivo = (typeof OBJETIVOS)[number]["id"];
export type Horizonte = (typeof HORIZONTES)[number]["id"];
export type Experiencia = (typeof EXPERIENCIAS)[number]["id"];
export type Respostas = { objetivo: Objetivo | null; horizonte: Horizonte | null; experiencia: Experiencia | null };

/** Confere as respostas: o que não está na lista vira vazio (todas são opcionais). */
export function limparRespostas(r: { objetivo?: string | null; horizonte?: string | null; experiencia?: string | null }): Respostas {
  const da = <T extends string>(lista: readonly { id: T }[], v?: string | null): T | null => (lista.find((x) => x.id === v)?.id ?? null);
  return { objetivo: da(OBJETIVOS, r.objetivo), horizonte: da(HORIZONTES, r.horizonte), experiencia: da(EXPERIENCIAS, r.experiencia) };
}

export type Passo = { titulo: string; texto: string; href: string; botao: string };

/** O primeiro passo sugerido: sempre uma ferramenta do portal, nunca um produto ou ativo. */
export function primeiroPasso(r: Respostas): Passo {
  const reserva: Passo = {
    titulo: "Antes de sair pro mar, confere o bote",
    texto: "Comece pela reserva de emergência: veja quanto guardar para atravessar um imprevisto sem mexer nos investimentos.",
    href: "/ferramentas/calculadoras#reserva",
    botao: "Calcular a reserva",
  };
  switch (r.objetivo) {
    case "orcamento":
      return reserva;
    case "comecar":
      return r.experiencia === "iniciante" || r.horizonte === "curto"
        ? reserva
        : {
            titulo: "Deixe a maré trabalhar",
            texto: "Simule quanto um aporte mensal pode virar com o tempo. Antes de investir, confira se a reserva de emergência está completa.",
            href: "/ferramentas/calculadoras#juros",
            botao: "Simular os juros",
          };
    case "carteira":
      return {
        titulo: "Coloque tudo num barco só",
        texto: "Lance suas operações no Portfolio e veja ações, cripto, Tesouro e ETFs juntos, com a evolução do patrimônio mês a mês.",
        href: "/portfolio",
        botao: "Abrir o Portfolio",
      };
    case "aposentadoria":
      return {
        titulo: "Primeiro escolhe o porto, depois o barco",
        texto: "Defina quanto quer juntar e em quanto tempo, e veja quanto investir por mês para chegar lá.",
        href: "/ferramentas/calculadoras#aporte",
        botao: "Calcular o aporte",
      };
    default:
      return {
        titulo: "Bem-vindo a bordo",
        texto: "Toda sexta sai o relatório semanal na Estratégia. Enquanto isso, as calculadoras ajudam a traçar a sua rota.",
        href: "/ferramentas/calculadoras",
        botao: "Ver as calculadoras",
      };
  }
}
