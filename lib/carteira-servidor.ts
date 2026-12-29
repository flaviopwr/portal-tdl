/**
 * Carteira anônima: só roda no servidor do portal.
 *
 * Cada membro vira um código ("dono") = HMAC-SHA256(CARTEIRA_PSEUDONIMO, id do usuário).
 * A chave CARTEIRA_PSEUDONIMO fica só na Vercel, nunca no banco: quem abre o banco vê carteiras,
 * mas não sabe de quem são. As funções do banco exigem a chave do servidor (FOTOS_CHAVE),
 * e as chamadas saem sem o login do membro (sem o token dele), para o banco não ligar a chamada à pessoa.
 */
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { obterAtivosB3, obterCatalogoTesouro, obterCriptos } from "./dados";
import { CRIPTOS, type Classe } from "./portfolio";
import { SUPABASE_KEY, SUPABASE_URL, authConfigurada } from "./supabase/config";

const pseudonimo = () => (process.env.CARTEIRA_PSEUDONIMO ?? "").trim();
const chaveServidor = () => (process.env.FOTOS_CHAVE ?? "").trim();

/** O que falta configurar para a carteira funcionar (vazio = tudo certo). */
export function faltaConfigurar(): string[] {
  const f: string[] = [];
  if (!authConfigurada) f.push("Supabase");
  if (!chaveServidor()) f.push("FOTOS_CHAVE");
  if (pseudonimo().length < 32) f.push("CARTEIRA_PSEUDONIMO");
  return f;
}

/** Código anônimo do membro. Mesmo cálculo do banco: encode(hmac(id, chave, 'sha256'), 'hex'). */
export function donoDe(usuarioId: string, chave = pseudonimo()): string {
  if (chave.length < 32) throw new Error("CARTEIRA_PSEUDONIMO não configurada");
  return createHmac("sha256", chave).update(usuarioId).digest("hex");
}

/**
 * Código anônimo do Diário financeiro: outro código, com a mesma chave, para que receitas e despesas
 * não possam ser ligadas à carteira do Portfolio nem pelo código.
 */
export function donoDiarioDe(usuarioId: string, chave = pseudonimo()): string {
  if (chave.length < 32) throw new Error("CARTEIRA_PSEUDONIMO não configurada");
  return createHmac("sha256", chave).update(`diario|${usuarioId}`).digest("hex");
}

/** Código anônimo da Wealth: diferente do da carteira e do Diário, com a mesma chave. */
export function donoWealthDe(usuarioId: string, chave = pseudonimo()): string {
  if (chave.length < 32) throw new Error("CARTEIRA_PSEUDONIMO não configurada");
  return createHmac("sha256", chave).update(`wealth|${usuarioId}`).digest("hex");
}

let cliente: SupabaseClient | null = null;
/** Cliente sem sessão (não leva o token do membro). */
export function bancoAnonimo(): SupabaseClient {
  cliente ??= createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return cliente;
}

export async function rpc<T = unknown>(funcao: string, args: Record<string, unknown>): Promise<{ data: T | null; erro: string | null }> {
  const { data, error } = await bancoAnonimo().rpc(funcao, { p_chave: chaveServidor(), ...args });
  return { data: (data as T) ?? null, erro: error ? error.message : null };
}

let migrou = false;
/**
 * Move os dados das tabelas antigas (posicoes, patrimonio_diario, movimentos) para a carteira anônima, uma vez.
 * O banco trava a migração, então duas visitas ao mesmo tempo não duplicam nada.
 */
export async function migrarSeNecessario(): Promise<string> {
  if (migrou || faltaConfigurar().length) return migrou ? "ok" : "sem configuração";
  const { data, erro } = await rpc<{ migrado: boolean; operacoes?: number; fotos?: number }>("carteira_migrar", { p_chave_pseudonimo: pseudonimo() });
  if (erro) {
    console.error(`[carteira] migração: ${erro}`);
    return `erro: ${erro}`;
  }
  migrou = true;
  return data?.migrado ? `migrou ${data.operacoes ?? 0} operações e ${data.fotos ?? 0} fotos` : "nada a migrar";
}

/** Preço de mercado agora, para o fluxo de operações com data passada. Nulo se a fonte estiver fora. */
export async function precoMercado(classe: Classe, ativo: string): Promise<number | null> {
  try {
    if (classe === "cripto") {
      const id = CRIPTOS.find((c) => c.simbolo === ativo)?.id;
      return (id && (await obterCriptos()).precos.get(id)?.preco) || null;
    }
    if (classe === "tesouro") return (await obterCatalogoTesouro()).titulos.find((t) => t.id === ativo)?.pu ?? null;
    return (await obterAtivosB3()).ativos.find((a) => a.ticker === ativo)?.preco ?? null;
  } catch {
    return null;
  }
}

/** O ativo existe na lista da fonte? (mesma regra do formulário) */
export async function ativoExiste(classe: Classe, ativo: string): Promise<boolean> {
  if (classe === "cripto") return CRIPTOS.some((c) => c.simbolo === ativo);
  if (classe === "tesouro") {
    const cat = await obterCatalogoTesouro();
    return cat.titulos.length === 0 ? /^[^|]{3,60}\|\d{4}-\d{2}-\d{2}$/.test(ativo) : cat.titulos.some((t) => t.id === ativo);
  }
  const b3 = await obterAtivosB3();
  return b3.ativos.length === 0 ? /^[A-Z0-9]{4,7}$/.test(ativo) : b3.ativos.some((a) => a.ticker === ativo);
}
