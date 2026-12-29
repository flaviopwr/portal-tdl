/**
 * Aviso da edição da semana: textos de cada canal e a faixa do portal. Sem rede (testável).
 * Os dados vêm do Resumo_Semanal que a rotina de sexta salva no Drive (lib/relatorios.ts).
 */
import { pct, seta } from "./formatos";
import type { ResumoSemanal } from "./relatorios";

export type Edicao = { edicao: number | null; data: string };

/** "2026-12-25" → "Semana de 21 a 25 de dezembro" (de segunda a sexta). */
export function semanaDe(sexta: string): string {
  const fim = new Date(`${sexta}T12:00:00Z`);
  const ini = new Date(fim.getTime() - 4 * 864e5);
  const mes = (d: Date) => d.toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return mes(ini) === mes(fim)
    ? `Semana de ${ini.getUTCDate()} a ${fim.getUTCDate()} de ${mes(fim)}`
    : `Semana de ${ini.getUTCDate()} de ${mes(ini)} a ${fim.getUTCDate()} de ${mes(fim)}`;
}

/** A edição é notícia da sexta até a quinta seguinte. */
export function edicaoRecente(data: string, hoje: string): boolean {
  const dias = (Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${data}T12:00:00Z`)) / 864e5;
  return dias >= 0 && dias < 7;
}

/** O resumo começa com as variações ("… na semana."), que o aviso já mostra; aqui fica só a frase que vem depois. */
export function fraseDaSemana(resumo: string): string {
  const m = /^.*? na semana\.\s+(.+)$/s.exec(resumo.trim());
  return m ? m[1].trim() : /[+−-]\d+,\d+%/.test(resumo) ? "" : resumo.trim();
}

/** Tamanho no X: endereço vale 23; letras comuns valem 1; emojis e símbolos (▲, ⚓) valem 2. Limite de 280. */
export function tamanhoNoX(texto: string): number {
  let n = 0;
  const resto = texto.replace(/(https?:\/\/)?([\w-]+\.)+(com|br)(\/[\w/#?=&-]*)?/g, () => { n += 23; return ""; });
  for (const c of resto) {
    const p = c.codePointAt(0)!;
    n += p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2;
  }
  return n;
}

export const LIMITE_X = 280;
const SITE = "tiodalanchaclub.com.br";
const EDUCATIVO = "Conteúdo educacional. Não é recomendação de investimento.";

export type Textos = { whatsapp: string; instagram: string; x: string };

export function textosDoAviso(r: ResumoSemanal): Textos {
  const v = r.destaques.map((d) => `${d.nome} ${seta(d.variacao)} ${pct(d.variacao)}`);
  const frase = fraseDaSemana(r.resumo);
  const edicao = r.edicao ? `Edição #${r.edicao}` : "Edição nova";
  const semana = semanaDe(r.data);
  const junta = (...p: (string | false)[]) => p.filter(Boolean).join("\n\n");

  const whatsapp = junta(`⚓ *Saiu o relatório da semana!*\n${edicao} · ${semana}`, v.join("\n"), frase, `👉 Leia completo, de graça: https://${SITE}/estrategia`, `_${EDUCATIVO}_`);
  const instagram = junta(
    `⚓ Saiu o relatório da semana! ${edicao}`, `${semana}:\n${v.join("\n")}`, frase,
    "O relatório completo está no portal, de graça. Link na bio 👆", EDUCATIVO, "#investimentos #educacaofinanceira #ibovespa #dolar #longoprazo",
  );
  // No X, o que não couber sai por inteiro: nada de frase cortada no meio
  const fim = `Completo e de graça: ${SITE}/estrategia`;
  const opcoes = [
    junta(`⚓ Saiu o relatório da semana! ${edicao}`, v.join("\n"), frase, fim, "Não é recomendação."),
    junta(`⚓ Saiu o relatório da semana! ${edicao}`, v.join("\n"), fim, EDUCATIVO),
    junta(`⚓ Saiu o relatório da semana! ${edicao}`, fim, EDUCATIVO),
  ];
  return { whatsapp, instagram, x: opcoes.find((t) => tamanhoNoX(t) <= LIMITE_X) ?? opcoes[2] };
}
