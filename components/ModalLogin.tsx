"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { emailAtivo, provedoresAtivos, type Provedor } from "@/lib/supabase/config";
import { useSessao } from "./Sessao";

type Msg = { texto: string; tipo: "erro" | "aviso" } | null;

const ROTULOS: Record<Provedor, string> = { google: "Google", x: "X", facebook: "Facebook" };
const PROVEDORES = provedoresAtivos().map((id) => ({ id, rotulo: ROTULOS[id] }));
const COM_EMAIL = emailAtivo();
const LISTA_SOCIAL = PROVEDORES.map((p) => p.rotulo).join(", ").replace(/, ([^,]*)$/, " ou $1");

/** Popup Entrar / Criar conta. */
export function ModalLogin() {
  const { modal, abrirLogin, fecharLogin, entrarComEmail, criarConta, entrarCom, recuperarSenha } = useSessao();
  const caixa = useRef<HTMLDivElement>(null);
  const voltar = useRef<HTMLElement | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [ocupado, setOcupado] = useState(false);
  const aba = modal ?? "entrar";
  const aberto = modal !== null;

  useEffect(() => {
    if (!aberto) return;
    voltar.current = document.activeElement as HTMLElement;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      voltar.current?.focus?.();
    };
  }, [aberto]);

  useEffect(() => {
    if (!modal) return;
    setMsg(null);
    const t = setTimeout(() => caixa.current?.querySelector<HTMLInputElement>("form input")?.focus(), 0);
    return () => clearTimeout(t);
  }, [modal]);

  if (!modal) return null;

  async function executar(f: () => Promise<{ erro?: string; aviso?: string }>) {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await f();
      if (r.erro) setMsg({ texto: r.erro, tipo: "erro" });
      else if (r.aviso) setMsg({ texto: r.aviso, tipo: "aviso" });
    } finally {
      setOcupado(false);
    }
  }

  function teclado(e: React.KeyboardEvent) {
    if (e.key === "Escape") fecharLogin();
    if (e.key !== "Tab" || !caixa.current) return;
    const f = [...caixa.current.querySelectorAll<HTMLElement>("button,input,a[href]")].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) {
      e.preventDefault();
      f[f.length - 1].focus();
    } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
      e.preventDefault();
      f[0].focus();
    }
  }

  function enviarEntrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const email = String(d.get("email") ?? "").trim();
    const senha = String(d.get("senha") ?? "");
    if (!email.includes("@") || !senha) return setMsg({ texto: "Informe seu e-mail e sua senha.", tipo: "erro" });
    executar(() => entrarComEmail(email, senha));
  }

  function enviarCriar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const nome = String(d.get("nome") ?? "").trim();
    const email = String(d.get("email") ?? "").trim();
    const senha = String(d.get("senha") ?? "");
    if (!nome) return setMsg({ texto: "Informe seu nome.", tipo: "erro" });
    if (!email.includes("@")) return setMsg({ texto: "Informe um e-mail válido.", tipo: "erro" });
    if (senha.length < 8) return setMsg({ texto: "A senha precisa ter pelo menos 8 caracteres.", tipo: "erro" });
    if (!d.get("termos")) return setMsg({ texto: "Para criar a conta, aceite os Termos e a Política de privacidade.", tipo: "erro" });
    executar(() => criarConta(nome, email, senha));
  }

  function esqueci() {
    const email = caixa.current?.querySelector<HTMLInputElement>("#e-mail")?.value.trim() ?? "";
    executar(() => recuperarSenha(email));
  }

  const mensagem = msg && (
    <p className="err" role={msg.tipo === "erro" ? "alert" : "status"} style={msg.tipo === "aviso" ? { color: "var(--up)" } : undefined}>
      {msg.texto}
    </p>
  );

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && fecharLogin()} onKeyDown={teclado}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title" aria-busy={ocupado} ref={caixa}>
        <div className="side">
          <svg width="96" height="96" aria-hidden="true"><use href="#crest" /></svg>
          <div style={{ fontFamily: "var(--display)", fontSize: 28, letterSpacing: 2, lineHeight: 1, color: "var(--gold)" }}>Tio da Lancha</div>
          <h2 className="display" id="dlg-title">{aba === "entrar" ? "Bem-vindo a bordo" : "Suba a bordo, é grátis"}</h2>
          <p>A área dos membros do grupo, com o mesmo cuidado do relatório de sexta.</p>
          <ul>
            <li>Relatório semanal toda sexta</li>
            <li>Análises e estratégia do grupo</li>
            <li>Busca em todo o acervo</li>
            <li>Inscrição gratuita</li>
          </ul>
        </div>
        <div className={COM_EMAIL ? "form" : "form compacto"}>
          <button type="button" className="x" aria-label="Fechar" onClick={fecharLogin}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#5A6478" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
          <div className="tabs" role="tablist" aria-label="Entrar ou criar conta">
            <button type="button" role="tab" aria-selected={aba === "entrar"} onClick={() => abrirLogin("entrar")}>Entrar</button>
            <button type="button" role="tab" aria-selected={aba === "criar"} onClick={() => abrirLogin("criar")}>Criar conta</button>
          </div>
          {PROVEDORES.length > 0 && (
            <>
              <div className="social">
                {PROVEDORES.map((p) => (
                  <button key={p.id} type="button" disabled={ocupado} onClick={() => executar(() => entrarCom(p.id))}>
                    Continuar com {p.rotulo}
                  </button>
                ))}
              </div>
              <p className="note" style={{ marginTop: -6 }}>
                Ao continuar com {LISTA_SOCIAL}, você aceita os <a href="/termos">Termos de uso</a> e a <a href="/privacidade">Política de privacidade</a>.
              </p>
            </>
          )}
          {!COM_EMAIL && (
            <>
              {aba === "criar" && <p className="note">Para criar sua conta, use {LISTA_SOCIAL || "uma das opções acima"}: o cadastro já sai pronto, sem senha nova.</p>}
              {mensagem}
              <p className="note">Entrar com e-mail e senha: em breve.</p>
            </>
          )}
          {COM_EMAIL && PROVEDORES.length > 0 && <div className="or">ou com e-mail</div>}

          {!COM_EMAIL ? null : aba === "entrar" ? (
            <form onSubmit={enviarEntrar} noValidate style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="field"><label htmlFor="e-mail">E-mail</label><input id="e-mail" name="email" type="email" autoComplete="email" placeholder="voce@email.com" /></div>
              <div className="field">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <label htmlFor="e-senha">Senha</label>
                  <button type="button" className="link-btn" style={{ fontSize: 13, fontWeight: 500 }} onClick={esqueci} disabled={ocupado}>Esqueci minha senha</button>
                </div>
                <input id="e-senha" name="senha" type="password" autoComplete="current-password" />
              </div>
              {mensagem}
              <button type="submit" className="btn" style={{ height: 52 }} disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
              <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", textAlign: "center" }}>
                Ainda não tem conta? <button type="button" className="link-btn" onClick={() => abrirLogin("criar")}>Criar conta grátis</button>
              </p>
            </form>
          ) : (
            <form onSubmit={enviarCriar} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="field"><label htmlFor="c-nome">Nome</label><input id="c-nome" name="nome" type="text" autoComplete="name" /></div>
              <div className="field"><label htmlFor="c-mail">E-mail</label><input id="c-mail" name="email" type="email" autoComplete="email" placeholder="voce@email.com" /></div>
              <div className="field">
                <label htmlFor="c-senha">Senha <span style={{ fontWeight: 400, color: "var(--muted)" }}>(mínimo de 8 caracteres)</span></label>
                <input id="c-senha" name="senha" type="password" autoComplete="new-password" minLength={8} />
              </div>
              <div className="check">
                <input id="c-termos" name="termos" type="checkbox" />
                <label htmlFor="c-termos">Li e aceito os <a href="/termos">Termos de uso</a> e a <a href="/privacidade">Política de privacidade</a>.</label>
              </div>
              {mensagem}
              <button type="submit" className="btn" style={{ height: 52 }} disabled={ocupado}>{ocupado ? "Criando…" : "Criar conta grátis"}</button>
              <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", textAlign: "center" }}>
                Já tem conta? <button type="button" className="link-btn" onClick={() => abrirLogin("entrar")}>Entrar</button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
