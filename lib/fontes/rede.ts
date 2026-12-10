import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * "exemplo": não chama nenhuma fonte; usa lib/exemplo.ts.
 * "fixtures": lê as respostas gravadas em fixtures/ (para testar sem internet).
 * vazio: chama as fontes de verdade.
 */
export const modo = (process.env.DADOS_MODO ?? "").trim().toLowerCase() as "" | "exemplo" | "fixtures";

type Opcoes = { revalidar?: number | false; tags?: string[]; timeoutMs?: number; headers?: Record<string, string>; fixture: string };

async function lerFixture(nome: string): Promise<string> {
  return readFile(path.join(process.cwd(), "fixtures", nome), "utf8");
}

async function buscar(url: string, o: Opcoes): Promise<Response> {
  const init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {
    headers: { "User-Agent": "PortalTDL/0.3 (+https://tiodalanchaclub.com.br)", ...o.headers },
    signal: AbortSignal.timeout(o.timeoutMs ?? 8000),
  };
  if (o.revalidar === false) init.cache = "no-store";
  else init.next = { revalidate: o.revalidar ?? 900, tags: o.tags };
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${new URL(url).host} respondeu ${r.status}`);
  return r;
}

export async function buscarJson(url: string, o: Opcoes): Promise<unknown> {
  if (modo === "fixtures") return JSON.parse(await lerFixture(o.fixture));
  return (await buscar(url, o)).json();
}

export async function buscarTexto(url: string, o: Opcoes & { charset?: string }): Promise<string> {
  if (modo === "fixtures") return lerFixture(o.fixture);
  const r = await buscar(url, o);
  if (o.charset) return new TextDecoder(o.charset).decode(await r.arrayBuffer());
  return r.text();
}

/** Arquivo binário (ex.: .zip da B3). Sem cache de fetch: arquivos grandes passam do limite de 2 MB. */
export async function buscarBytes(url: string, o: Omit<Opcoes, "fixture"> & { fixture?: string }): Promise<Uint8Array> {
  if (modo === "fixtures") {
    if (!o.fixture) throw new Error("sem fixture");
    return new Uint8Array(await readFile(path.join(process.cwd(), "fixtures", o.fixture)));
  }
  const r = await buscar(url, { ...o, revalidar: false, fixture: o.fixture ?? "" });
  return new Uint8Array(await r.arrayBuffer());
}
