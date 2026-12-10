"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { apagarLancamento, editarLancamento, incluirLancamento } from "@/app/diario-de-bordo/acoes";
import {
  CATEGORIAS, FORMAS, LIMITE_LANCAMENTOS, TIPOS, categoriaDe, lancamentosDeExemplo, maisRecentes, mesesComLancamento, nomeMes,
  rotuloCategoria, rotuloForma, totais, validarLancamento, type FormLancamento, type Lancamento, type TipoLanc,
} from "@/lib/diario";
import { mesAnterior } from "@/lib/fechamento";
import { dataBR } from "@/lib/formatos";
import { hojeSP } from "@/lib/patrimonio";
import { reais } from "@/lib/portfolio";
import { Aviso } from "./Aviso";
import { COR, DiarioDashboard } from "./DiarioDashboard";
import { BotaoLogin, useSessao } from "./Sessao";

/** Sem login: mostra o aviso e já abre o login; depois de entrar, a pessoa volta para esta página. */
export function DiarioEntrar() {
  const { membro, abrirLogin } = useSessao();
  const abriu = useRef(false);
  useEffect(() => {
    if (!membro && !abriu.current) {
      abriu.current = true;
      abrirLogin("entrar");
    }
  }, [membro, abrirLogin]);
  return (
    <div className="lock">
      <div>
        <strong>Entre para abrir o seu Diário de bordo</strong>
        <p>O Diário de bordo é exclusivo para membros. Depois de entrar, você volta direto para cá.</p>
      </div>
      <BotaoLogin className="pill">Entrar</BotaoLogin>
    </div>
  );
}

/** Formulário aberto: novo lançamento de um tipo, ou edição de um lançamento registrado. */
type Edicao = { tipo: TipoLanc; editar?: Lancamento };

export function Diario({ modo, inicial }: {
  modo: "real" | "simulado";
  /** Lançamentos gravados; nulo no login simulado (usa o exemplo). */
  inicial: Lancamento[] | null;
}) {
  const { membro } = useSessao();
  const real = modo === "real";
  const hoje = hojeSP();
  const [lancs, setLancs] = useState<Lancamento[]>(() => inicial ?? lancamentosDeExemplo(hoje));
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(["dashboard"]));
  const [edicao, setEdicao] = useState<Edicao | null>(null);

  const mesAtual = hoje.slice(0, 7);
  const mesPassado = mesAnterior(mesAtual);
  const resumo = useMemo(() => {
    let de12 = mesAtual;
    for (let i = 0; i < 11; i++) de12 = mesAnterior(de12);
    const doMes = (m: string) => lancs.filter((l) => l.data.slice(0, 7) === m);
    return {
      atual: totais(doMes(mesAtual)),
      passado: totais(doMes(mesPassado)),
      doze: totais(lancs.filter((l) => l.data.slice(0, 7) >= de12)),
      n: { receita: lancs.filter((l) => l.tipo === "receita").length, despesa: lancs.filter((l) => l.tipo === "despesa").length },
    };
  }, [lancs, mesAtual, mesPassado]);

  if (!real && !membro) return <DiarioEntrar />;

  const alternar = (id: string) =>
    setAbertas((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function salvar(ed: Edicao, form: FormLancamento): Promise<string | null> {
    const f = { ...form, tipo: ed.tipo };
    const v = validarLancamento(f, hojeSP());
    if (!v.ok) return Object.values(v.erros)[0] ?? "Confira os campos.";
    if (!ed.editar && lancs.length >= LIMITE_LANCAMENTOS) return `Limite de ${LIMITE_LANCAMENTOS.toLocaleString("pt-BR")} lançamentos no Diário de bordo.`;
    let novo: Lancamento;
    if (real) {
      const r = ed.editar ? await editarLancamento(ed.editar.id, f) : await incluirLancamento(f);
      if (!r.ok) return r.erro;
      novo = r.dados;
    } else {
      novo = { id: ed.editar?.id ?? `s${Date.now()}`, ...v.dados };
    }
    setLancs((ls) => (ed.editar ? ls.map((l) => (l.id === ed.editar!.id ? novo : l)) : [...ls, novo]));
    return null;
  }

  async function apagar(l: Lancamento): Promise<string | null> {
    if (real) {
      const r = await apagarLancamento(l.id, l.tipo);
      if (!r.ok) return r.erro;
    }
    setLancs((ls) => ls.filter((x) => x.id !== l.id));
    return null;
  }

  const ra = resumo.atual;
  return (
    <div className="pf">
      {!real && <p className="note" style={{ margin: "0 0 14px" }}>Login simulado: lançamentos de exemplo, nada é gravado.</p>}

      <section className={`pf-sessao${abertas.has("dashboard") ? " aberta" : ""}`}>
        <Barra
          id="dashboard" titulo="Dashboard" detalhe={`${lancs.length.toLocaleString("pt-BR")} ${lancs.length === 1 ? "lançamento" : "lançamentos"}`}
          itens={[["Receitas no mês", ra.receitas], ["Despesas no mês", ra.despesas], ["Saldo do mês", ra.saldo]]}
          aberta={abertas.has("dashboard")} aoClicar={() => alternar("dashboard")}
        />
        {abertas.has("dashboard") && (
          <div className="pf-corpo" id="pf-dashboard">
            {lancs.length === 0 ? (
              <p className="pf-vazio">Seu Diário ainda está em branco. Abra <strong>Receitas</strong> ou <strong>Despesas</strong> e registre o primeiro lançamento: o Dashboard junta tudo aqui, mês a mês e dia a dia.</p>
            ) : (
              <DiarioDashboard lancs={lancs} exemplo={!real} />
            )}
          </div>
        )}
      </section>

      {TIPOS.map((tp) => {
        const aberta = abertas.has(tp.id);
        const v = (t: ReturnType<typeof totais>) => (tp.id === "receita" ? t.receitas : t.despesas);
        return (
          <section key={tp.id} className={`pf-sessao${aberta ? " aberta" : ""}`}>
            <Barra
              id={tp.id} titulo={tp.titulo} marca={COR[tp.id]}
              detalhe={`${resumo.n[tp.id].toLocaleString("pt-BR")} ${resumo.n[tp.id] === 1 ? "lançamento" : "lançamentos"}`}
              itens={[["Este mês", v(resumo.atual)], ["Mês passado", v(resumo.passado)], ["Últimos 12 meses", v(resumo.doze)]]}
              aberta={aberta} aoClicar={() => alternar(tp.id)}
            />
            {aberta && (
              <div className="pf-corpo" id={`pf-${tp.id}`}>
                <SecaoLancamentos
                  tipo={tp.id}
                  lancs={lancs.filter((l) => l.tipo === tp.id)}
                  aoNovo={() => setEdicao({ tipo: tp.id })}
                  aoEditar={(l) => setEdicao({ tipo: l.tipo, editar: l })}
                  aoApagar={apagar}
                />
              </div>
            )}
          </section>
        );
      })}

      <p className="note" style={{ marginTop: 18 }}>
        Os valores são os que você anota: o portal não se conecta ao seu banco. O Diário de bordo é uma ferramenta de organização, não é recomendação financeira.
      </p>

      {edicao && (
        <FormLancamentoModal
          edicao={edicao}
          aoFechar={() => setEdicao(null)}
          aoSalvar={async (f) => {
            const erro = await salvar(edicao, f);
            if (!erro) setEdicao(null);
            return erro;
          }}
        />
      )}
    </div>
  );
}

function Barra({ id, titulo, detalhe, itens, marca, aberta, aoClicar }: {
  id: string; titulo: string; detalhe: string; itens: [string, number][]; marca?: string; aberta: boolean; aoClicar: () => void;
}) {
  return (
    <button type="button" className="pf-barra" aria-expanded={aberta} aria-controls={`pf-${id}`} onClick={aoClicar}>
      <span className="pf-titulo">
        <span className="display">{marca && <i className="dv-marca dv-marca-titulo" style={{ background: marca }} aria-hidden="true" />}{titulo}</span>
        <small>{detalhe}</small>
      </span>
      <span className="pf-resumo">
        {itens.map(([rotulo, valor]) => <span key={rotulo}><small>{rotulo}</small><b>{reais(valor)}</b></span>)}
      </span>
      <svg className="pf-seta" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

const ICONE = {
  lixo: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  lapis: "M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3",
};
function Icone({ d }: { d: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const POR_PAGINA = 60;

/** Lista de receitas ou de despesas, agrupada por mês, com filtro de categoria e de mês na barra de cima. */
function SecaoLancamentos({ tipo, lancs, aoNovo, aoEditar, aoApagar }: {
  tipo: TipoLanc; lancs: Lancamento[]; aoNovo: () => void; aoEditar: (l: Lancamento) => void; aoApagar: (l: Lancamento) => Promise<string | null>;
}) {
  const [cat, setCat] = useState("");
  const [mes, setMes] = useState("");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const singular = tipo === "receita" ? "receita" : "despesa";

  const meses = useMemo(() => mesesComLancamento(lancs), [lancs]);
  const lista = useMemo(() => maisRecentes(lancs.filter((l) => (!cat || l.categoria === cat) && (!mes || l.data.slice(0, 7) === mes))), [lancs, cat, mes]);
  const total = useMemo(() => totais(lista), [lista]);
  const visiveis = lista.slice(0, limite);

  // Subtotal de cada mês (de toda a lista filtrada, não só das linhas visíveis)
  const porMes = useMemo(() => {
    const m = new Map<string, { c: number; n: number }>();
    for (const l of lista) {
      const k = l.data.slice(0, 7);
      const s = m.get(k) ?? { c: 0, n: 0 };
      s.c += Math.round(l.valor * 100);
      s.n += 1;
      m.set(k, s);
    }
    return m;
  }, [lista]);

  const linhas: { mes: string; itens: Lancamento[] }[] = [];
  for (const l of visiveis) {
    const k = l.data.slice(0, 7);
    if (linhas.at(-1)?.mes !== k) linhas.push({ mes: k, itens: [] });
    linhas.at(-1)!.itens.push(l);
  }

  return (
    <>
      <div className="pf-barra-acoes">
        <button type="button" className="pf-add" onClick={aoNovo}>+ Nova {singular}</button>
        <div className="dv-filtros-secao" role="group" aria-label={`Filtros das ${tipo === "receita" ? "receitas" : "despesas"}`}>
          <label>
            Categoria
            <select value={cat} onChange={(e) => { setCat(e.target.value); setLimite(POR_PAGINA); }}>
              <option value="">Todas</option>
              {CATEGORIAS[tipo].map((c) => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
            </select>
          </label>
          <label>
            Mês
            <select value={mes} onChange={(e) => { setMes(e.target.value); setLimite(POR_PAGINA); }}>
              <option value="">Todos</option>
              {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
          </label>
        </div>
      </div>

      {lancs.length === 0 ? (
        <p className="pf-vazio">Nenhuma {singular} ainda. Clique em <strong>+ Nova {singular}</strong> e registre a primeira.</p>
      ) : lista.length === 0 ? (
        <p className="pf-vazio">Nenhuma {singular} com esse filtro.</p>
      ) : (
        <div className="pf-tabela dv-lista">
          <table>
            <thead>
              <tr>
                <th><span className="pf-th">Data</span></th>
                <th><span className="pf-th">Categoria</span></th>
                <th><span className="pf-th">Forma</span></th>
                <th className="num"><span className="pf-th">Valor</span></th>
                <th><span className="sr-only">Editar ou apagar</span></th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((g) => {
                const s = porMes.get(g.mes)!;
                return (
                  <Fragment key={g.mes}>
                    <tr className="dv-mes-linha">
                      <td colSpan={3}>{nomeMes(g.mes)} <small>· {s.n} {s.n === 1 ? "lançamento" : "lançamentos"}</small></td>
                      <td className="num">{reais(s.c / 100)}</td>
                      <td />
                    </tr>
                    {g.itens.map((l) => {
                      const c = categoriaDe(l.tipo, l.categoria);
                      return (
                        <tr key={l.id}>
                          <td className="pf-lanc-data">{dataBR(l.data)}</td>
                          <td>{c?.rotulo ?? l.categoria}</td>
                          <td><span className={`dv-forma ${l.forma}`}>{rotuloForma(l.forma)}</span></td>
                          <td className="num"><b>{reais(l.valor)}</b></td>
                          <td className="pf-botoes">
                            {confirmar === l.id ? (
                              <span className="pf-confirma">
                                Apagar?
                                <button type="button" className="sim" disabled={ocupado} onClick={async () => { setOcupado(true); const e = await aoApagar(l); setErro(e); setOcupado(false); if (!e) setConfirmar(null); }}>Sim</button>
                                <button type="button" onClick={() => { setConfirmar(null); setErro(null); }}>Não</button>
                              </span>
                            ) : (
                              <>
                                <button type="button" onClick={() => aoEditar(l)} aria-label={`Editar ${singular} de ${dataBR(l.data)}, ${rotuloCategoria(l.tipo, l.categoria)}, ${reais(l.valor)}`} title="Editar lançamento"><Icone d={ICONE.lapis} /></button>
                                <button type="button" onClick={() => { setConfirmar(l.id); setErro(null); }} aria-label={`Apagar ${singular} de ${dataBR(l.data)}, ${rotuloCategoria(l.tipo, l.categoria)}, ${reais(l.valor)}`} title="Apagar lançamento"><Icone d={ICONE.lixo} /></button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total {cat || mes ? "do filtro" : ""} <small>· {total.n.toLocaleString("pt-BR")} {total.n === 1 ? "lançamento" : "lançamentos"}</small></td>
                <td className="num"><b>{reais(tipo === "receita" ? total.receitas : total.despesas)}</b></td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {erro && <p className="err" role="alert" style={{ marginTop: 12 }}>{erro}</p>}
      {lista.length > limite && (
        <button type="button" className="db-link" style={{ marginTop: 10 }} onClick={() => setLimite((x) => x + POR_PAGINA)}>
          Mostrar mais ({(lista.length - limite).toLocaleString("pt-BR")} restantes)
        </button>
      )}
    </>
  );
}

/** Número para o campo do formulário: vírgula decimal e sem ponto de milhar ("1234,50"). */
const numeroCampo = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

function FormLancamentoModal({ edicao, aoFechar, aoSalvar }: { edicao: Edicao; aoFechar: () => void; aoSalvar: (f: FormLancamento) => Promise<string | null> }) {
  const { tipo, editar: ed } = edicao;
  const hoje = hojeSP();
  const singular = tipo === "receita" ? "receita" : "despesa";
  const [form, setForm] = useState<FormLancamento>(() =>
    ed
      ? { tipo, categoria: ed.categoria, forma: ed.forma, data: ed.data, valor: numeroCampo(ed.valor) }
      : { tipo, categoria: "", forma: "banco", data: hoje, valor: "" },
  );
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const muda = (k: keyof FormLancamento) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(await aoSalvar(form));
    setSalvando(false);
  }

  const forma = FORMAS.find((f) => f.id === form.forma);
  return (
    <Aviso titulo={ed ? `Editar ${singular}` : `Nova ${singular}`} aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        <div className="field">
          <label htmlFor="dv-categoria">Categoria</label>
          <select id="dv-categoria" value={form.categoria} onChange={muda("categoria")} data-foco>
            <option value="">Selecione…</option>
            {CATEGORIAS[tipo].map((c) => <option key={c.id} value={c.id}>{c.dica ? `${c.rotulo} · ${c.dica}` : c.rotulo}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="dv-rotulo" id="dv-forma-rotulo">Forma</span>
          <div className="pf-tipo" role="radiogroup" aria-labelledby="dv-forma-rotulo">
            {FORMAS.map((f) => (
              <label key={f.id} className={form.forma === f.id ? "ativo" : undefined}>
                <input type="radio" name="dv-forma" value={f.id} checked={form.forma === f.id} onChange={() => setForm((x) => ({ ...x, forma: f.id }))} />
                {f.rotulo}
              </label>
            ))}
          </div>
          {forma && <p className="pf-dica" style={{ marginTop: 6 }}>{forma.rotulo}: {forma.dica}.</p>}
        </div>
        <div className="pf-linha">
          <div className="field">
            <label htmlFor="dv-data">Data</label>
            <input id="dv-data" type="date" value={form.data} max={hoje} min="2000-01-01" onChange={muda("data")} />
          </div>
          <div className="field">
            <label htmlFor="dv-valor">Valor (R$)</label>
            <input id="dv-valor" value={form.valor} onChange={muda("valor")} inputMode="decimal" placeholder="150,00" autoComplete="off" />
          </div>
        </div>
        {ed && <p className="pf-dica">Na edição, o lançamento continua sendo uma {singular}. Para trocar, apague e registre de novo na outra seção.</p>}
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes">
          <button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn" style={{ height: 46 }} disabled={salvando}>{salvando ? "Salvando…" : ed ? "Salvar alterações" : `Registrar ${singular}`}</button>
        </div>
      </form>
    </Aviso>
  );
}
