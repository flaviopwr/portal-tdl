/**
 * Relatórios semanais guardados no Google Drive (pasta Finance/Report/reports e as subpastas de cada ano).
 *
 * O portal entra no Drive com uma conta de serviço do Google que só tem permissão de LEITURA nessa pasta.
 * O PDF nunca fica público: o portal busca o arquivo e entrega só para quem está logado.
 * Quando a tarefa semanal salva um PDF novo na pasta, ele aparece aqui sozinho (a lista é consultada a cada 10 minutos).
 *
 * Variáveis na Vercel: GOOGLE_SA_EMAIL, GOOGLE_SA_KEY (chave privada da conta de serviço) e RELATORIOS_PASTA_ID.
 */
import { createSign } from "node:crypto";
import { unstable_cache } from "next/cache";
import { modo } from "./fontes/rede";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type Relatorio = { id: string; nome: string; data: string; tamanho: number | null };

const email = () => (process.env.GOOGLE_SA_EMAIL ?? "").trim();
/** Aceita a chave colada com quebras de linha reais ou com "\n" (como vem no JSON do Google). */
const chavePrivada = () => (process.env.GOOGLE_SA_KEY ?? "").trim().replace(/^"|"$/g, "").replace(/\\n/g, "\n");
const pasta = () => (process.env.RELATORIOS_PASTA_ID ?? "").trim();

export function relatoriosConfigurados(): boolean {
  return modo === "fixtures" || Boolean(email() && chavePrivada().includes("PRIVATE KEY") && /^[\w-]{10,}$/.test(pasta()));
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/** JWT assinado (RS256) que a conta de serviço troca por um token de acesso, só leitura do Drive. */
export function montarJwt(conta: string, chave: string, agora = Math.floor(Date.now() / 1000)): string {
  const cab = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = b64url(
    JSON.stringify({ iss: conta, scope: "https://www.googleapis.com/auth/drive.readonly", aud: "https://oauth2.googleapis.com/token", iat: agora, exp: agora + 3600 }),
  );
  const assinatura = createSign("RSA-SHA256").update(`${cab}.${corpo}`).sign(chave);
  return `${cab}.${corpo}.${b64url(assinatura)}`;
}

let token: { valor: string; expira: number } | null = null;
async function tokenDrive(): Promise<string> {
  if (token && token.expira > Date.now() + 60_000) return token.valor;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: montarJwt(email(), chavePrivada()) }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Google recusou a conta de serviço (${r.status})`);
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error("Google não devolveu o token");
  token = { valor: j.access_token, expira: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.valor;
}

/** Lê a resposta do Drive (files.list): só PDFs "Relatorio_Semanal_AAAA-MM-DD.pdf", do mais novo para o mais velho. */
export function lerListaDrive(json: unknown): Relatorio[] {
  const arquivos = (json as { files?: unknown })?.files;
  if (!Array.isArray(arquivos)) throw new Error("Drive: resposta inesperada");
  const lista: Relatorio[] = [];
  for (const f of arquivos as Record<string, unknown>[]) {
    const nome = String(f?.name ?? "");
    const m = /^Relat[oó]rio_Semanal_(\d{4}-\d{2}-\d{2})\.pdf$/i.exec(nome);
    if (!m || typeof f.id !== "string" || (f.mimeType && f.mimeType !== "application/pdf") || f.trashed === true) continue;
    const tamanho = Number(f.size);
    lista.push({ id: f.id, nome, data: m[1], tamanho: Number.isFinite(tamanho) && tamanho > 0 ? tamanho : null });
  }
  return lista.sort((a, b) => b.data.localeCompare(a.data));
}

async function driveLista(q: string, campos: string, tamanho: number): Promise<unknown> {
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", q);
  url.searchParams.set("fields", `files(${campos})`);
  url.searchParams.set("pageSize", String(tamanho));
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await tokenDrive()}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Drive respondeu ${r.status}`);
  return r.json();
}

/**
 * A pasta "reports" guarda os PDFs em subpastas por ano (reports/2026, reports/2027...).
 * Lê a pasta e as subpastas, para o link continuar certo na virada do ano.
 */
async function listarAgora(): Promise<Relatorio[]> {
  if (modo === "fixtures") return lerListaDrive(JSON.parse(await readFile(path.join(process.cwd(), "fixtures", "drive-relatorios.json"), "utf8")));
  const raiz = pasta();
  const subpastas = (((await driveLista(`'${raiz}' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'`, "id,name", 100)) as { files?: { id?: string }[] }).files ?? [])
    .map((f) => String(f.id ?? ""))
    .filter((id) => /^[\w-]{10,}$/.test(id));
  const pais = [raiz, ...subpastas].map((id) => `'${id}' in parents`).join(" or ");
  return lerListaDrive(await driveLista(`(${pais}) and trashed = false and mimeType = 'application/pdf' and name contains 'Relatorio_Semanal_'`, "id,name,mimeType,size,trashed", 300));
}

const listarComCache = unstable_cache(listarAgora, ["relatorios-semanais-v2"], { revalidate: 600, tags: ["relatorios"] });

/** Relatórios da pasta, do mais novo para o mais velho. Vazio se não estiver configurado ou o Drive estiver fora. */
export async function listarRelatorios(): Promise<{ itens: Relatorio[]; configurado: boolean; erro: boolean }> {
  if (!relatoriosConfigurados()) return { itens: [], configurado: false, erro: false };
  try {
    return { itens: await listarComCache(), configurado: true, erro: false };
  } catch (e) {
    console.error(`[relatorios] ${e instanceof Error ? e.message : String(e)}`);
    return { itens: [], configurado: true, erro: true };
  }
}

/** Baixa o PDF do Drive (só ids que estão na lista da pasta). */
export async function baixarRelatorio(id: string): Promise<{ relatorio: Relatorio; corpo: ReadableStream<Uint8Array> } | null> {
  if (!/^[\w-]{10,100}$/.test(id) || !relatoriosConfigurados() || modo === "fixtures") return null;
  const { itens } = await listarRelatorios();
  const relatorio = itens.find((r) => r.id === id);
  if (!relatorio) return null;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${await tokenDrive()}` },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok || !r.body) return null;
  return { relatorio, corpo: r.body };
}
