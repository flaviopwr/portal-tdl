"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fotoDoProvedor, nomeCompleto, primeiroNome, traduzirErro } from "@/lib/auth-util";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteNavegador } from "@/lib/supabase/cliente";

/**
 * Estado de login no navegador.
 * - "real": Supabase configurado (variáveis NEXT_PUBLIC_SUPABASE_*). Contas de verdade.
 * - "simulado": sem Supabase. Qualquer e-mail e senha "entram" e nada é gravado (igual à prévia).
 */
export type Aba = "entrar" | "criar";
import type { Provedor } from "@/lib/supabase/config";
export type { Provedor };
type Usuario = { nome: string; nomeCompleto: string; email: string | null; foto: string | null } | null;
type Resultado = { erro?: string; aviso?: string };
export type AvisoGlobal = { titulo: string; texto: string; nota?: string; irPara?: string };

type Sessao = {
  modo: "real" | "simulado";
  usuario: Usuario;
  membro: boolean;
  modal: Aba | null;
  abrirLogin: (aba?: Aba) => void;
  fecharLogin: () => void;
  entrarComEmail: (email: string, senha: string) => Promise<Resultado>;
  criarConta: (nome: string, email: string, senha: string) => Promise<Resultado>;
  entrarCom: (p: Provedor) => Promise<Resultado>;
  recuperarSenha: (email: string) => Promise<Resultado>;
  sair: () => Promise<void>;
  aviso: AvisoGlobal | null;
  mostrarAviso: (a: AvisoGlobal) => void;
  fecharAviso: () => void;
};

const Ctx = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const supabase = useMemo(() => (authConfigurada ? criarClienteNavegador() : null), []);
  const [usuario, setUsuario] = useState<Usuario>(null);
  const [modal, setModal] = useState<Aba | null>(null);
  const [aviso, setAviso] = useState<AvisoGlobal | null>(null);
  const mostrarAviso = useCallback((a: AvisoGlobal) => setAviso(a), []);
  const fecharAviso = useCallback(() => setAviso(null), []);

  useEffect(() => {
    if (!supabase) return;
    const ler = (u: { email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined) =>
      setUsuario(
        u
          ? {
              nome: primeiroNome(u.user_metadata, u.email),
              nomeCompleto: nomeCompleto(u.user_metadata, u.email),
              email: u.email ?? null,
              foto: u.user_metadata?.foto_removida === true ? null : fotoDoProvedor(u.user_metadata),
            }
          : null,
      );
    supabase.auth.getSession().then(({ data }) => ler(data.session?.user));
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      ler(sessao?.user);
      if (evento === "SIGNED_IN" || evento === "SIGNED_OUT") router.refresh();
    });
    return () => data.subscription.unsubscribe();
  }, [supabase, router]);

  const abrirLogin = useCallback((aba: Aba = "entrar") => setModal(aba), []);
  const fecharLogin = useCallback(() => setModal(null), []);
  const origem = () => window.location.origin;

  const simular = useCallback((nome = "membro"): Resultado => {
    setUsuario({ nome, nomeCompleto: nome, email: null, foto: null });
    setModal(null);
    return {};
  }, []);

  const entrarComEmail = useCallback(
    async (email: string, senha: string): Promise<Resultado> => {
      if (!supabase) return simular(email.split("@")[0]);
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) return { erro: traduzirErro(error.message) };
      setModal(null);
      return {};
    },
    [supabase, simular],
  );

  const criarConta = useCallback(
    async (nome: string, email: string, senha: string): Promise<Resultado> => {
      if (!supabase) return simular(nome.split(" ")[0]);
      const { data, error } = await supabase.auth.signUp({
        email,
        password: senha,
        options: {
          emailRedirectTo: `${origem()}/auth/callback?next=/`,
          data: { nome, aceite_termos_em: new Date().toISOString() },
        },
      });
      if (error) return { erro: traduzirErro(error.message) };
      if (!data.session) return { aviso: `Enviamos um link de confirmação para ${email}. Abra o e-mail para ativar sua conta.` };
      setModal(null);
      return {};
    },
    [supabase, simular],
  );

  const entrarCom = useCallback(
    async (p: Provedor): Promise<Resultado> => {
      if (!supabase) return simular();
      // Volta para a mesma página, com o endereço completo (ex.: /estrategia?abrir=… leva ao relatório depois do login)
      const volta = `${origem()}/auth/callback?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      const { error } = await supabase.auth.signInWithOAuth({ provider: p, options: { redirectTo: volta } });
      return error ? { erro: traduzirErro(error.message) } : {};
    },
    [supabase, simular],
  );

  const recuperarSenha = useCallback(
    async (email: string): Promise<Resultado> => {
      if (!supabase) return { aviso: "Na versão final, enviamos um link para redefinir a senha no seu e-mail." };
      if (!email.includes("@")) return { erro: "Escreva seu e-mail no campo acima e clique de novo." };
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origem()}/auth/callback?next=/conta/nova-senha` });
      if (error) return { erro: traduzirErro(error.message) };
      return { aviso: `Se existir uma conta com ${email}, enviamos um link para criar uma nova senha.` };
    },
    [supabase],
  );

  const sair = useCallback(async () => {
    if (supabase) await supabase.auth.signOut({ scope: "local" });
    setUsuario(null);
    router.refresh();
  }, [supabase, router]);

  const v = useMemo<Sessao>(
    () => ({
      modo: supabase ? "real" : "simulado",
      usuario,
      membro: usuario !== null,
      modal,
      abrirLogin,
      fecharLogin,
      entrarComEmail,
      criarConta,
      entrarCom,
      recuperarSenha,
      sair,
      aviso,
      mostrarAviso,
      fecharAviso,
    }),
    [supabase, usuario, modal, abrirLogin, fecharLogin, entrarComEmail, criarConta, entrarCom, recuperarSenha, sair, aviso, mostrarAviso, fecharAviso],
  );
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useSessao(): Sessao {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return s;
}

export function BotaoLogin({ aba = "entrar", className, children }: { aba?: Aba; className?: string; children: ReactNode }) {
  const { abrirLogin } = useSessao();
  return (
    <button type="button" className={className} onClick={() => abrirLogin(aba)}>
      {children}
    </button>
  );
}

/** Abre o login sozinho uma vez, ao carregar a página (ex.: link do relatório aberto sem login). */
export function AbrirLoginAuto() {
  const { membro, abrirLogin } = useSessao();
  const abriu = useRef(false);
  useEffect(() => {
    if (!membro && !abriu.current) {
      abriu.current = true;
      abrirLogin("entrar");
    }
  }, [membro, abrirLogin]);
  return null;
}

export function Bloqueio() {
  return (
    <div className="lock">
      <div>
        <strong>Conteúdo para membros</strong>
        <p>Entre ou crie sua conta grátis para ler.</p>
      </div>
      <BotaoLogin className="pill">Entrar</BotaoLogin>
    </div>
  );
}

/** Só no modo simulado: desfoca o conteúdo no navegador. No modo real, quem protege é o servidor. */
export function AreaMembrosSimulada({ children }: { children: ReactNode }) {
  const { membro } = useSessao();
  return (
    <div className="gate">
      {!membro && <Bloqueio />}
      <div className={membro ? undefined : "blur"} aria-hidden={membro ? undefined : true} inert={membro ? undefined : true}>
        {children}
      </div>
    </div>
  );
}

export function FaixaPrevia() {
  const { membro, modo } = useSessao();
  if (!membro || modo === "real") return null;
  return <div className="preview-bar">Login simulado, sem conta real. Configure o Supabase para ativar as contas de verdade.</div>;
}
