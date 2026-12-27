/**
 * Relatórios semanais guardados no Google Drive da conta tiodalanchaclub@gmail.com (desde 27/12/2026):
 * pasta Reports_TDL › Reports › subpasta de cada ano (2026, 2027...). Antes ficavam em Finance/Report/reports, na flaviopwr.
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

export type Pasta = { id: string; nome: string };
type ListarSubpastas = (pais: string[]) => Promise<Pasta[]>;

const ID_PASTA = /^[\w-]{10,}$/;
const PASTA_ANO = /^\d{4}$/;
const PASTA_REPORTS = /^reports?$/i;

/**
 * Pastas onde procurar os PDFs. RELATORIOS_PASTA_ID pode ser:
 * - a raiz do sistema (Reports_TDL): PDFs em Reports/<ano>;
 * - a própria pasta Reports (ou a reports antiga): PDFs nela e nas subpastas de cada ano.
 * Lê também a pasta do ano novo sozinho, para o link continuar certo na virada do ano.
 */
export async function pastasDosRelatorios(raiz: string, subpastas: ListarSubpastas): Promise<string[]> {
  const nivel1 = await subpastas([raiz]);
  const reports = nivel1.filter((p) => PASTA_REPORTS.test(p.nome.trim()));
  const anosNaRaiz = nivel1.filter((p) => PASTA_ANO.test(p.nome.trim()));
  const anosEmReports = reports.length ? (await subpastas(reports.map((p) => p.id))).filter((p) => PASTA_ANO.test(p.nome.trim())) : [];
  const ids = [raiz, ...[...anosNaRaiz, ...reports, ...anosEmReports].map((p) => p.id)];
  return [...new Set(ids)].filter((id) => ID_PASTA.test(id));
}

async function subpastasDrive(pais: string[]): Promise<Pasta[]> {
  const ids = pais.filter((id) => ID_PASTA.test(id));
  if (!ids.length) return [];
  const q = `(${ids.map((id) => `'${id}' in parents`).join(" or ")}) and trashed = false and mimeType = 'application/vnd.google-apps.folder'`;
  return (((await driveLista(q, "id,name", 200)) as { files?: { id?: string; name?: string }[] }).files ?? []).map((f) => ({ id: String(f.id ?? ""), nome: String(f.name ?? "") }));
}

async function listarAgora(): Promise<Relatorio[]> {
  if (modo === "fixtures") return lerListaDrive(JSON.parse(await readFile(path.join(process.cwd(), "fixtures", "drive-relatorios.json"), "utf8")));
  const pais = (await pastasDosRelatorios(pasta(), subpastasDrive)).map((id) => `'${id}' in parents`).join(" or ");
  return lerListaDrive(await driveLista(`(${pais}) and trashed = false and mimeType = 'application/pdf' and name contains 'Relatorio_Semanal_'`, "id,name,mimeType,size,trashed", 300));
}

const listarComCache = unstable_cache(listarAgora, ["relatorios-semanais-v3"], { revalidate: 600, tags: ["relatorios"] });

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

/**
 * Links antigos: os PDFs da flaviopwr, antes da cópia para a Reports_TDL (27/12/2026), tinham outros ids.
 * Quem abrir um link desses vai para a cópia da mesma edição.
 */
export const IDS_ANTIGOS: Readonly<Record<string, string>> = {
  "1zypq9GHH5vfh56u6D07fsvbyKZ3K0EjJ": "2026-11-27",
  "1m-H92dSt-oc2EC8ILs-GVNlS9InStTLo": "2026-12-04",
  "19ILeqDACasOZNPuyMH1V0SaqEBjNvci4": "2026-12-11",
  "1ejteQF68LYfg5hTXGxi_xBlrglqD_z7j": "2026-12-18",
  "1w9RBrhgUIflzdXNKsN5mDzyHelOcoGFS": "2026-12-25",
};

/** Id atual da edição de um link antigo, se ela estiver na pasta. */
export function idAtualDoAntigo(id: string, itens: Relatorio[]): string | null {
  const data = IDS_ANTIGOS[id];
  return data ? itens.find((r) => r.data === data)?.id ?? null : null;
}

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
