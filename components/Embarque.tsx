"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { EXPERIENCIAS, HORIZONTES, OBJETIVOS, limparRespostas, primeiroPasso, type Passo, type Respostas } from "@/lib/embarque";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import { Aviso } from "./Aviso";
import { useSessao } from "./Sessao";

const VAZIO: Respostas = { objetivo: null, horizonte: null, experiencia: null };
const PERGUNTAS = [
  { campo: "objetivo", legenda: "O que você quer agora?", opcoes: OBJETIVOS },
  { campo: "horizonte", legenda: "Para quando é esse objetivo?", opcoes: HORIZONTES },
  { campo: "experiencia", legenda: "Como você se vê com investimentos?", opcoes: EXPERIENCIAS },
] as const;

function paraBanco(r: Respostas) {
  return { embarque_objetivo: r.objetivo, embarque_horizonte: r.horizonte, embarque_experiencia: r.experiencia };
}

function Perguntas({ valor, muda }: { valor: Respostas; muda: (r: Respostas) => void }) {
  return (
    <>
      {PERGUNTAS.map((p) => (
        <fieldset key={p.campo} className="emb-pergunta">
          <legend>{p.legenda}</legend>
          <div className="emb-opcoes">
            {p.opcoes.map((o) => (
              <label key={o.id} className="emb-op">
                <input type="radio" name={`emb-${p.campo}`} value={o.id} checked={valor[p.campo] === o.id} onChange={() => muda({ ...valor, [p.campo]: o.id })} />
                {o.rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}

/**
 * Janela do Embarque: aparece uma vez, no primeiro acesso depois do login.
 * As respostas são opcionais; "Agora não" só registra que a janela foi vista.
 * Se o banco ainda não tiver as colunas do Embarque (SQL 0006), a janela não aparece.
 */
export function Embarque() {
  const { modo, membro, modal } = useSessao();
  const caminho = usePathname();
  const real = modo === "real";
  const supabase = useMemo(() => (real ? criarClienteNavegador() : null), [real]);
  const [aberto, setAberto] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [resp, setResp] = useState<Respostas>(VAZIO);
  const [passo, setPasso] = useState<Passo | null>(null);
  const [salvando, setSalvando] = useState(false);
  const conferido = useRef(false);

  useEffect(() => {
    if (!membro || conferido.current || caminho.startsWith("/auth") || caminho.startsWith("/conta")) return;
    conferido.current = true;
    if (!supabase) {
      // Login simulado: mostra uma vez por sessão do navegador, sem gravar nada.
      try {
        if (sessionStorage.getItem("tdl-embarque")) return;
      } catch {}
      setAberto(true);
      return;
    }
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const id = s.session?.user.id;
      if (!id) return;
      const { data, error } = await supabase.from("perfis").select("embarque_em").eq("id", id).maybeSingle();
      if (error || !data || data.embarque_em) return;
      setUid(id);
      setAberto(true);
    })();
  }, [membro, supabase, caminho]);

  async function gravar(r: Respostas | null) {
    const agora = new Date().toISOString();
    if (supabase && uid) {
      setSalvando(true);
      await supabase.from("perfis").update({ ...(r ? paraBanco(r) : {}), embarque_em: agora, atualizado_em: agora }).eq("id", uid);
      setSalvando(false);
    } else {
      try {
        sessionStorage.setItem("tdl-embarque", "1");
      } catch {}
    }
  }

  async function agoraNao() {
    await gravar(null);
    setAberto(false);
  }

  async function verPasso(e: FormEvent) {
    e.preventDefault();
    const r = limparRespostas(resp);
    await gravar(r);
    setPasso(primeiroPasso(r));
  }

  if (!aberto || modal) return null;

  if (passo) {
    return (
      <Aviso titulo={passo.titulo} aoFechar={() => setAberto(false)}>
        <div className="emb-passo">
          <p>{passo.texto}</p>
          <p className="note">Você pode mudar ou apagar as respostas quando quiser, em Configurações.</p>
          <div className="botoes">
            <button type="button" className="ghostbtn-claro" onClick={() => setAberto(false)}>Fechar</button>
            <Link className="pill" href={passo.href} onClick={() => setAberto(false)} data-foco>{passo.botao}</Link>
          </div>
        </div>
      </Aviso>
    );
  }

  return (
    <Aviso titulo="Bem-vindo a bordo" aoFechar={agoraNao}>
      <form className="emb" onSubmit={verPasso}>
        <p>Três perguntas rápidas para o Tio sugerir por onde começar. São opcionais, e você pode mudar as respostas depois.</p>
        <Perguntas valor={resp} muda={setResp} />
        <div className="botoes">
          <button type="button" className="ghostbtn-claro" onClick={agoraNao} disabled={salvando}>Agora não</button>
          <button type="submit" className="pill" disabled={salvando} data-foco>{salvando ? "Salvando…" : "Ver meu primeiro passo"}</button>
        </div>
      </form>
    </Aviso>
  );
}

/** Em Configurações: as respostas do Embarque, para mudar ou apagar. */
export function EmbarqueConfig({ modo, id, inicial }: { modo: "real" | "simulado"; id: string; inicial: Respostas }) {
  const router = useRouter();
  const supabase = useMemo(() => (modo === "real" ? criarClienteNavegador() : null), [modo]);
  const [resp, setResp] = useState<Respostas>(inicial);
  const [status, setStatus] = useState<{ texto: string; ok: boolean } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(r: Respostas, aviso: string) {
    setStatus(null);
    if (!supabase) {
      setResp(r);
      return setStatus({ texto: "Login simulado: nada foi gravado.", ok: true });
    }
    setSalvando(true);
    const agora = new Date().toISOString();
    const { error } = await supabase.from("perfis").update({ ...paraBanco(r), embarque_em: agora, atualizado_em: agora }).eq("id", id);
    setSalvando(false);
    if (error) return setStatus({ texto: "Não foi possível salvar agora. Tente de novo em instantes.", ok: false });
    setResp(r);
    setStatus({ texto: aviso, ok: true });
    router.refresh();
  }

  const algum = resp.objetivo || resp.horizonte || resp.experiencia;
  return (
    <section className="emb-config" aria-labelledby="t-embarque">
      <div className="config-titulo" id="t-embarque">Seu embarque (opcional)</div>
      <form
        className="emb"
        onSubmit={(e) => {
          e.preventDefault();
          salvar(limparRespostas(resp), "Respostas salvas.");
        }}
      >
        <p className="note">Usadas só para sugerir por onde começar e, somadas às de todos, para planejar os conteúdos do portal.</p>
        <Perguntas valor={resp} muda={(r) => { setResp(r); setStatus(null); }} />
        <div className="config-acoes">
          <button type="submit" className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar respostas"}</button>
          {algum && <button type="button" className="ghostbtn-claro" disabled={salvando} onClick={() => salvar(VAZIO, "Respostas apagadas.")}>Apagar respostas</button>}
          {status && <p className={status.ok ? "ok" : "err"} role="status">{status.texto}</p>}
        </div>
      </form>
    </section>
  );
}
