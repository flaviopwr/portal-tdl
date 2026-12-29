import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bloqueio } from "@/components/Sessao";
import { ehCapitao } from "@/lib/admin";
import { obterMembro } from "@/lib/auth";
import { faltaConfigurar, rpc } from "@/lib/carteira-servidor";
import { EXPERIENCIAS, HORIZONTES, OBJETIVOS } from "@/lib/embarque";
import { dataHoraBR } from "@/lib/formatos";
import { authConfigurada } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Painel do capitão", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

type Contagens = {
  cadastros: number;
  cadastros_7d: number;
  cadastros_30d: number;
  por_provedor: Record<string, number>;
  carteiras: number;
  carteiras_ativas_30d: number;
  embarque: number;
  embarque_respondido: number;
  objetivo: Record<string, number>;
  horizonte: Record<string, number>;
  experiencia: Record<string, number>;
};

// Só para a prévia sem banco (login simulado): números inventados, avisados na tela.
const EXEMPLO: Contagens = {
  cadastros: 8, cadastros_7d: 2, cadastros_30d: 8, por_provedor: { google: 8 },
  carteiras: 6, carteiras_ativas_30d: 5, embarque: 7, embarque_respondido: 5,
  objetivo: { carteira: 3, aposentadoria: 2 }, horizonte: { longo: 4, medio: 1 }, experiencia: { intermediario: 4, avancado: 1 },
};

const PROVEDORES: Record<string, string> = { google: "Google", email: "E-mail", facebook: "Facebook", x: "X", outro: "Outro" };
const n = (v: number) => v.toLocaleString("pt-BR");

function Cabeca() {
  return (
    <section className="page-head"><div className="wrap">
      <div className="eyebrow">Administração</div>
      <h1 className="display">Painel do capitão</h1>
      <p>Só contagens somadas: nenhum nome, e-mail, valor ou ativo de ninguém aparece aqui.</p>
    </div></section>
  );
}

function Distribuicao({ titulo, lista, dados }: { titulo: string; lista: readonly { id: string; rotulo: string }[]; dados: Record<string, number> }) {
  const max = Math.max(1, ...lista.map((o) => dados[o.id] ?? 0));
  return (
    <div className="painel-dist">
      <h3>{titulo}</h3>
      <ul>
        {lista.map((o) => {
          const v = dados[o.id] ?? 0;
          return (
            <li key={o.id}>
              <span className="painel-rot">{o.rotulo}</span>
              <span className="painel-trilho" aria-hidden="true"><span style={{ width: `${(v / max) * 100}%` }} /></span>
              <b>{n(v)}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Painel({ c, exemplo }: { c: Contagens; exemplo: boolean }) {
  return (
    <>
      {exemplo && <p className="preview-bar" style={{ borderRadius: 10, marginBottom: 20 }}>Prévia sem banco de dados: os números abaixo são de exemplo.</p>}
      <p className="av-chamada"><Link className="pill av-link" href="/conta/capitao/avisar">Avisar membros da edição da semana</Link></p>
      <div className="painel-grid">
        <article className="card painel-card">
          <div className="eyebrow">Cadastros</div>
          <strong className="painel-num">{n(c.cadastros)}</strong>
          <p className="painel-sub">{n(c.cadastros_7d)} nos últimos 7 dias · {n(c.cadastros_30d)} nos últimos 30</p>
          <p className="note">{Object.entries(c.por_provedor).map(([k, v]) => `${PROVEDORES[k] ?? k}: ${n(v)}`).join(" · ") || "Nenhum cadastro ainda"}</p>
        </article>
        <article className="card painel-card">
          <div className="eyebrow">Carteiras</div>
          <strong className="painel-num">{n(c.carteiras_ativas_30d)}</strong>
          <p className="painel-sub">abertas nos últimos 30 dias</p>
          <p className="note">{n(c.carteiras)} {c.carteiras === 1 ? "carteira" : "carteiras"} com pelo menos uma operação. A contagem de acessos começou com o SQL 0006.</p>
        </article>
        <article className="card painel-card">
          <div className="eyebrow">Embarque</div>
          <strong className="painel-num">{n(c.embarque_respondido)}</strong>
          <p className="painel-sub">responderam, de {n(c.embarque)} que viram a janela</p>
          <p className="note">Respostas são opcionais e ficam no perfil de cada um.</p>
        </article>
        <article className="card painel-card painel-breve">
          <div className="eyebrow">Curso básico</div>
          <strong className="painel-num">—</strong>
          <p className="painel-sub">alunos: chega com a área de cursos</p>
        </article>
        <article className="card painel-card painel-breve">
          <div className="eyebrow">Tio Master</div>
          <strong className="painel-num">—</strong>
          <p className="painel-sub">assinantes e receita: chegam com a cobrança</p>
        </article>
      </div>
      <article className="card painel-embarque">
        <div><div className="eyebrow">Respostas do Embarque</div><div className="rule" /></div>
        <div className="painel-dists">
          <Distribuicao titulo="Objetivo" lista={OBJETIVOS} dados={c.objetivo} />
          <Distribuicao titulo="Horizonte" lista={HORIZONTES} dados={c.horizonte} />
          <Distribuicao titulo="Experiência" lista={EXPERIENCIAS} dados={c.experiencia} />
        </div>
      </article>
      <p className="note" style={{ marginTop: 16 }}>Números de {dataHoraBR(new Date().toISOString())}. Membros no grupo do WhatsApp e seguidores nas redes ficam fora daqui, por enquanto.</p>
    </>
  );
}

export default async function Pagina() {
  let conteudo: React.ReactNode;
  if (!authConfigurada) {
    conteudo = <Painel c={EXEMPLO} exemplo />;
  } else {
    const membro = await obterMembro();
    if (!membro) {
      conteudo = <Bloqueio />;
    } else {
      if (!ehCapitao(membro.email)) notFound();
      const falta = faltaConfigurar();
      const { data, erro } = falta.length ? { data: null, erro: falta.join(", ") } : await rpc<Contagens>("painel_contagens", {});
      if (erro || !data) console.error(`[capitao] ${erro}`);
      conteudo =
        erro || !data ? (
          <p className="err" role="alert">Não foi possível ler os números. Confira se o SQL <code>supabase/migracoes/0006_embarque_painel.sql</code> já rodou no Supabase.</p>
        ) : (
          <Painel c={data} exemplo={false} />
        );
    }
  }
  return (
    <>
      <Cabeca />
      <section className="band" style={{ paddingTop: 24 }}><div className="wrap">{conteudo}</div></section>
    </>
  );
}
