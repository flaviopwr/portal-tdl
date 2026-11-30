const nf = (dec: number) =>
  new Intl.NumberFormat("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export const numero = (v: number, dec = 2) => nf(dec).format(v);

/** 6.13 → "6,13%"; o sinal vira seta na tela. */
export const pct = (v: number) => `${nf(2).format(Math.abs(v))}%`;

export const seta = (v: number) => (v >= 0 ? "▲" : "▼");

export const sentido = (v: number) => (v >= 0 ? "up" : "down");

/** "2026-11-27" ou ISO completo → "27/11/2026". */
export function dataBR(iso: string | null): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** ISO → "27/11/2026 às 17:42" no fuso de Brasília. */
export function dataHoraBR(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const f = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(d);
  const p = (t: string) => f.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}/${p("month")}/${p("year")} às ${p("hour")}:${p("minute")}`;
}

/** "27/11/2026" → "2026-11-27". Devolve nulo se não for uma data válida. */
export function isoDeBR(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** "13,80" ou "13.80" → 13.8 */
export function numeroBR(s: string): number {
  const t = s.trim();
  if (!t) return NaN;
  return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
}

/** Remove acentos e passa para minúsculas, para buscas e comparações. */
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** "ITAUUNIBANCO" / "AMBEV S/A" → "Itauunibanco" / "Ambev S/A" */
export function capitalizar(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length <= 2 && w !== "s/a" ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
    .replace(/\bS\/a\b/g, "S/A");
}
