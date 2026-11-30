import { readFileSync } from "node:fs";
import path from "node:path";
import { marked } from "marked";

/**
 * Textos de Termos de uso e Política de privacidade.
 * Para mudar o texto, edite content/legal/termos.md ou content/legal/privacidade.md
 * (e a data de "Última atualização" no topo do arquivo).
 * O arquivo é lido na hora do build; as páginas são estáticas.
 */
export function textoLegal(nome: "termos" | "privacidade"): string {
  const md = readFileSync(path.join(process.cwd(), "content", "legal", `${nome}.md`), "utf8");
  return marked.parse(md, { async: false, gfm: true }) as string;
}
