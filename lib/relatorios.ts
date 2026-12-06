/**
 * Relatórios semanais guardados no Google Drive (pasta Finance/Report/reports e as subpastas de cada ano).
 *
 * O portal lê o Drive como a conta de serviço "portal-relatorios", que só tem permissão de LEITURA nessa pasta,
 * e entrega o PDF só para quem está logado. O PDF nunca fica público.
 *
 * Sem chave guardada: a Vercel dá a cada execução do portal um token OIDC de curta duração; o Google confere
 * esse token (Workload Identity Federation) e devolve um acesso temporário, só leitura do Drive, em nome da conta.
 * Quando a tarefa semanal salva um PDF novo na pasta, ele aparece aqui sozinho (a lista é consultada a cada 10 minutos).
 *
 * Variáveis na Vercel (nenhuma é segredo): GCP_PROJECT_NUMBER, GCP_SERVICE_ACCOUNT_EMAIL,
 * GCP_WORKLOAD_IDENTITY_POOL_ID, GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID e RELATORIOS_PASTA_ID.
 */
import { unstable_cache } from "next/cache";
import { modo } from "./fontes/rede";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type Relatorio = { id: string; nome: string; data: string; tamanho: number | null };

export type ConfigGoogle = { projeto: string; conta: string; pool: string; provedor: string };

const ler = (n: string) => (process.env[n] ?? "").trim();
const pasta = () => ler("RELATORIOS_PASTA_ID");
const configGoogle = (): ConfigGoogle => ({
  projeto: ler("GCP_PROJECT_NUMBER"),
  conta: ler("GCP_SERVICE_ACCOUNT_EMAIL"),
  pool: ler("GCP_WORKLOAD_IDENTITY_POOL_ID"),
  provedor: ler("GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID"),
});

export function relatoriosConfigurados(): boolean {
  if (modo === "fixtures") return true;
  const c = configGoogle();
  return /^\d{6,20}$/.test(c.projeto) && /@[\w.-]+\.iam\.gserviceaccount\.com$/.test(c.conta) && Boolean(c.pool && c.provedor) && /^[\w-]{10,}$/.test(pasta());
}

/** Token OIDC que a Vercel entrega a cada execução (cabeçalho da requisição; variável de ambiente no build). */
function tokenVercel(): string {
  const contexto = (globalThis as Record<symbol, { get?: () => { headers?: Record<string, string> } } | undefined>)[Symbol.for("@vercel/request-context")];
  const t = contexto?.get?.()?.headers?.["x-vercel-oidc-token"] ?? process.env.VERCEL_OIDC_TOKEN;
  if (!t) throw new Error("token OIDC da Vercel ausente (ligue Settings › Security › OIDC federation)");
  return t;
}

type Buscar = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Troca o token da Vercel por um acesso do Google, só leitura do Drive, em nome da conta de serviço:
 * 1) STS do Google confere o token (pool e provedor) e devolve um token federado;
 * 2) IAM Credentials gera o token da conta de serviço com o escopo drive.readonly.
 */
export async function trocarTokenVercel(oidc: string, c: ConfigGoogle, buscar: Buscar = fetch): Promise<{ valor: string; expira: number }> {
  const sts = await buscar("https://sts.googleapis.com/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      audience: `//iam.googleapis.com/projects/${c.projeto}/locations/global/workloadIdentityPools/${c.pool}/providers/${c.provedor}`,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
      subject_token: oidc,
    }).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!sts.ok) throw new Error(`Google STS recusou o token da Vercel (${sts.status}): ${(await sts.text()).slice(0, 200)}`);
  const federado = ((await sts.json()) as { access_token?: string }).access_token;
  if (!federado) throw new Error("Google STS não devolveu o token");

  const r = await buscar(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${c.conta}:generateAccessToken`, {
    method: "POST",
    headers: { Authorization: `Bearer ${federado}`, "Content-Type": "application/json" },
    body: JSON.stringify({ scope: ["https://www.googleapis.com/auth/drive.readonly"], lifetime: "3600s" }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Google não deixou agir como a conta de serviço (${r.status}): ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { accessToken?: string; expireTime?: string };
  if (!j.accessToken) throw new Error("Google não devolveu o acesso da conta de serviço");
  const expira = Date.parse(j.expireTime ?? "") || Date.now() + 3_000_000;
  return { valor: j.accessToken, expira };
}

let token: { valor: string; expira: number } | null = null;
async function tokenDrive(): Promise<string> {
  if (token && token.expira > Date.now() + 120_000) return token.valor;
  token = await trocarTokenVercel(tokenVercel(), configGoogle());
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

/** Formato de um id de arquivo do Google Drive. */
export const ID_RELATORIO = /^[\w-]{10,100}$/;

/** Baixa o PDF do Drive (só ids que estão na lista da pasta). */
export async function baixarRelatorio(id: string): Promise<{ relatorio: Relatorio; corpo: ReadableStream<Uint8Array> } | null> {
  if (!ID_RELATORIO.test(id) || !relatoriosConfigurados() || modo === "fixtures") return null;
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
