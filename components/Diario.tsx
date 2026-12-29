"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { apagarLancamento, editarLancamento, incluirLancamento, salvarOrcamento } from "@/app/ferramentas/diario-financeiro/acoes";
import {
  CATEGORIAS, FORMAS, LIMITE_LANCAMENTOS, TIPOS, porCategoria, lancamentosDeExemplo, maisRecentes, mesesComLancamento, nomeMes,
  rotuloForma, totais, validarLancamento, type FormLancamento, type Lancamento, type TipoLanc,
} from "@/lib/diario";
import { mesAnterior } from "@/lib/fechamento";
import { dataBR } from "@/lib/formatos";
import { hojeSP } from "@/lib/patrimonio";
import { compararOrcamento, ORCAMENTO_EXEMPLO, type Orcamento } from "@/lib/orcamento";
import { porcentagem, reais } from "@/lib/portfolio";
import { Aviso } from "./Aviso";
import { COR, DiarioDashboard } from "./DiarioDashboard";
import { ImportarDespesas } from "./ImportarDespesas";
import { OrcamentoDiario } from "./OrcamentoDiario";
import { BotaoLogin, useSessao } from "./Sessao";

/** Sem login: aviso com o botão Entrar (não abre o login sozinho: a página Ferramentas também tem abas abertas a todos). */
export function DiarioEntrar() {
  return (
    <div className="lock">
      <div>
        <strong>Entre para abrir o seu Diário financeiro</strong>
        <p>O Diário financeiro é exclusivo para membros. Depois de entrar, você volta direto para cá.</p>
      </div>
      <BotaoLogin className="pill">Entrar</BotaoLogin>
    </div>
  );
}

/** Formulário aberto: novo lançamento de um tipo, ou edição de um lançamento registrado. */
type Edicao = { tipo: TipoLanc; editar?: Lancamento; categoria?: string };

export function Diario({ modo, inicial, orcamentoInicial }: {
  modo: "real" | "simulado";
  /** Lançamentos gravados; nulo no login simulado (usa o exemplo). */
  inicial: Lancamento[] | null;
  /** Orçamento gravado; nulo no login simulado ou se faltar o SQL 0009. */
  orcamentoInicial: Orcamento | null;
}) {
  const { membro } = useSessao();
  const real = modo === "real";
  const hoje = hojeSP();
  const [lancs, setLancs] = useState<Lancamento[]>(() => inicial ?? lancamentosDeExemplo(hoje));
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(["dashboard"]));
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [importar, setImportar] = useState(false);
  const [orcamento, setOrcamento] = useState<Orcamento | null>(() => orcamentoInicial ?? (real ? null : ORCAMENTO_EXEMPLO));

  const mesAtual = hoje.slice(0, 7);
  const mesPassado = mesAnterior(mesAtual);
  const [periodos, setPeriodos] = useState<Record<TipoLanc, string>>({ receita: mesAtual, despesa: mesAtual });
  const orc = useMemo(() => compararOrcamento(orcamento ?? {}, lancs, mesAtual), [orcamento, lancs, mesAtual]);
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
    if (!ed.editar && lancs.length >= LIMITE_LANCAMENTOS) return `Limite de ${LIMITE_LANCAMENTOS.toLocaleString("pt-BR")} lançamentos no Diário financeiro.`;
    let novo: Lancamento;
    if (real) {
      const r = ed.editar ? await editarLancamento(ed.editar.id, f) : await incluirLancamento(f);
      if (!r.ok) return r.erro;
      novo = r.dados;
    } else {
      novo = { id: ed.editar?.id ?? `s${Date.now()}`, ...v.dados };
    }
    setLancs((ls) => (ed.editar ? ls.map((l) => (l.id === ed.editar!.id ? novo : l)) : [...ls, novo]));
    // Lançamento de outro mês: a lista vai para o mês dele, para a pessoa ver onde entrou
    setPeriodos((p) => (/^\d{4}-/.test(p[novo.tipo]) && p[novo.tipo] !== novo.data.slice(0, 7) ? { ...p, [novo.tipo]: novo.data.slice(0, 7) } : p));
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
                  mesAtual={mesAtual} periodo={periodos[tp.id]} aoPeriodo={(p) => setPeriodos((x) => ({ ...x, [tp.id]: p }))}
                  aoNovo={(categoria) => setEdicao({ tipo: tp.id, categoria })}
                  aoImportar={tp.id === "despesa" ? () => setImportar(true) : undefined}
                  aoEditar={(l) => setEdicao({ tipo: l.tipo, editar: l })}
                  aoApagar={apagar}
                />
              </div>
            )}
          </section>
        );
      })}

      <section className={`pf-sessao${abertas.has("orcamento") ? " aberta" : ""}`}>
        <Barra
          id="orcamento" titulo="Orçamento" detalhe={orcamento ? `${Object.keys(orcamento).length} de ${CATEGORIAS.despesa.length} categorias` : "por categoria de despesa"}
          itens={[["Orçado por mês", orc.orcado], ["Gasto no mês", orc.gasto], ["Disponível", orc.disponivel]]}
          aberta={abertas.has("orcamento")} aoClicar={() => alternar("orcamento")}
        />
        {abertas.has("orcamento") && (
          <div className="pf-corpo" id="pf-orcamento">
            {orcamento ? (
              <OrcamentoDiario
                orcamento={orcamento} lancs={lancs} mesAtual={mesAtual}
                aoSalvar={async (o) => {
                  if (real) { const r = await salvarOrcamento(o); if (!r.ok) return r.erro; }
                  setOrcamento(o);
                  return null;
                }}
              />
            ) : (
              <p className="pf-vazio">O Orçamento ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0009_orcamento_importacao.sql</code> no Supabase.)</p>
            )}
          </div>
        )}
      </section>

      <p className="note" style={{ marginTop: 18 }}>
        Os valores são os que você anota: o portal não se conecta ao seu banco. O Diário financeiro é uma ferramenta de organização, não é recomendação financeira.
      </p>

      {importar && (
        <ImportarDespesas
          real={real} lancs={lancs} aoFechar={() => setImportar(false)}
          aoImportarSimulado={(novas) => setLancs((ls) => [...ls, ...novas.map((d, i) => ({ id: `imp${Date.now()}${i}`, ...d }))])}
        />
      )}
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
  mais: "M12 5v14M5 12h14",
  lapis: "M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3",
};
function Icone({ d }: { d: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const POR_PAGINA = 60;
/** Período da lista: um mês ("2026-12"), os últimos 12 meses ou tudo. */
const noPeriodo = (l: Lancamento, p: string, de12: string) => (p === "tudo" ? true : p === "12m" ? l.data.slice(0, 7) >= de12 : l.data.slice(0, 7) === p);

/** Receitas ou despesas: uma linha por categoria com o total do período; clicar abre os lançamentos (como na lista de ativos). */
function SecaoLancamentos({ tipo, lancs, mesAtual, periodo, aoPeriodo, aoNovo, aoEditar, aoApagar, aoImportar }: {
  tipo: TipoLanc; lancs: Lancamento[]; mesAtual: string; periodo: string; aoPeriodo: (p: string) => void;
  aoNovo: (categoria?: string) => void; aoEditar: (l: Lancamento) => void; aoApagar: (l: Lancamento) => Promise<string | null>; aoImportar?: () => void;
}) {
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const [ordem, setOrdem] = useState<{ col: "nome" | "valor"; desc: boolean }>({ col: "valor", desc: true });
  const [limites, setLimites] = useState<Record<string, number>>({});
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<{ id: string; msg: string } | null>(null);
  const singular = tipo === "receita" ? "receita" : "despesa";

  const meses = useMemo(() => [...new Set([mesAtual, ...mesesComLancamento(lancs)])].sort().reverse(), [lancs, mesAtual]);
  const lista = useMemo(() => {
    let de12 = mesAtual;
    for (let i = 0; i < 11; i++) de12 = mesAnterior(de12);
    return maisRecentes(lancs.filter((l) => noPeriodo(l, periodo, de12)));
  }, [lancs, periodo, mesAtual]);
  const total = useMemo(() => totais(lista), [lista]);
  const grupos = useMemo(() => {
    const g = porCategoria(lista, tipo);
    const s = ordem.desc ? -1 : 1;
    return ordem.col === "valor" ? (ordem.desc ? g : [...g].reverse()) : [...g].sort((x, y) => s * x.rotulo.localeCompare(y.rotulo, "pt-BR"));
  }, [lista, tipo, ordem]);

  const alternar = (c: string) => setAbertos((a) => { const n = new Set(a); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  const Th = ({ col, children, num }: { col: "nome" | "valor"; children: string; num?: boolean }) => (
    <th className={num ? "num" : undefined} aria-sort={ordem.col === col ? (ordem.desc ? "descending" : "ascending") : undefined}>
      <button type="button" onClick={() => setOrdem((o) => ({ col, desc: o.col === col ? !o.desc : col === "valor" }))}>
        {children}
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </th>
  );

  return (
    <>
      <div className="pf-barra-acoes">
        <div className="dv-acoes">
          <button type="button" className="pf-add" onClick={() => aoNovo()}>+ Nova {singular}</button>
          {aoImportar && (
            <button type="button" className="ghostbtn-claro pf-importar" onClick={aoImportar}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Importar planilha
            </button>
          )}
        </div>
        <div className="dv-filtros-secao">
          <label>
            Período
            <select value={periodo} onChange={(e) => { aoPeriodo(e.target.value); setLimites({}); }}>
              {meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
              <option value="12m">Últimos 12 meses</option>
              <option value="tudo">Todos os lançamentos</option>
            </select>
          </label>
        </div>
      </div>

      {lancs.length === 0 ? (
        <p className="pf-vazio">Nenhuma {singular} ainda. Clique em <strong>+ Nova {singular}</strong> e registre a primeira.</p>
      ) : grupos.length === 0 ? (
        <p className="pf-vazio">Nenhuma {singular} {/^\d/.test(periodo) && periodo !== "12m" ? `em ${nomeMes(periodo)}` : "neste período"}. Escolha outro período para ver as anteriores.</p>
      ) : (
        <div className="pf-tabela dv-lista">
          <table>
            <thead>
              <tr>
                <Th col="nome">Categoria</Th>
                <th><span className="pf-th">Data</span></th>
                <Th col="valor" num>Valor</Th>
                <th className="num"><span className="pf-th">% do total</span></th>
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const aberto = abertos.has(g.categoria);
                const itens = aberto ? lista.filter((l) => l.categoria === g.categoria) : [];
                const limite = limites[g.categoria] ?? POR_PAGINA;
                return (
                  <Fragment key={g.categoria}>
                    <tr className={`pf-linha-ativo${aberto ? " aberto" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) alternar(g.categoria); }}>
                      <td className="pf-ativo">
                        <button type="button" className="pf-abrir" aria-expanded={aberto} onClick={() => alternar(g.categoria)} title={aberto ? "Ocultar lançamentos" : "Ver lançamentos"}>
                          <svg className="pf-abrir-seta" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          <span><b>{g.rotulo}</b><small>{g.n.toLocaleString("pt-BR")} {g.n === 1 ? "lançamento" : "lançamentos"}</small></span>
                        </button>
                      </td>
                      <td />
                      <td className="num"><b>{reais(g.valor)}</b></td>
                      <td className="num">{porcentagem(g.fatia, false)}</td>
                      <td className="pf-botoes">
                        <button type="button" onClick={() => aoNovo(g.categoria)} aria-label={`Nova ${singular} em ${g.rotulo}`} title={`Nova ${singular} nesta categoria`}><Icone d={ICONE.mais} /></button>
                      </td>
                    </tr>
                    {itens.slice(0, limite).map((l) => (
                      <Fragment key={l.id}>
                        <tr className="pf-lanc">
                          <td><span className="sr-only">{g.rotulo}: </span><span className={`dv-forma ${l.forma}`}>{rotuloForma(l.forma)}</span><span className="dv-so-cel" aria-hidden="true">{dataBR(l.data)}</span></td>
                          <td className="pf-lanc-data">{dataBR(l.data)}</td>
                          <td className="num">{reais(l.valor)}</td>
                          <td />
                          <td className="pf-botoes">
                            {confirmar === l.id ? (
                              <span className="pf-confirma">
                                Apagar?
                                <button type="button" className="sim" disabled={ocupado} onClick={async () => { setOcupado(true); const e = await aoApagar(l); setOcupado(false); setConfirmar(null); setErro(e ? { id: l.id, msg: e } : null); }}>Sim</button>
                                <button type="button" onClick={() => setConfirmar(null)}>Não</button>
                              </span>
                            ) : (
                              <>
                                <button type="button" onClick={() => aoEditar(l)} aria-label={`Editar ${singular} de ${dataBR(l.data)}, ${g.rotulo}, ${reais(l.valor)}`} title="Editar lançamento"><Icone d={ICONE.lapis} /></button>
                                <button type="button" onClick={() => { setConfirmar(l.id); setErro(null); }} aria-label={`Apagar ${singular} de ${dataBR(l.data)}, ${g.rotulo}, ${reais(l.valor)}`} title="Apagar lançamento"><Icone d={ICONE.lixo} /></button>
                              </>
                            )}
                          </td>
                        </tr>
                        {erro?.id === l.id && <tr className="pf-lanc pf-lanc-erro"><td colSpan={5}><span className="err" role="alert">{erro.msg}</span></td></tr>}
                      </Fragment>
                    ))}
                    {itens.length > limite && (
                      <tr className="pf-lanc"><td colSpan={5}><button type="button" className="db-link" onClick={() => setLimites((x) => ({ ...x, [g.categoria]: limite + POR_PAGINA }))}>Mostrar mais ({(itens.length - limite).toLocaleString("pt-BR")} restantes)</button></td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total <small>· {total.n.toLocaleString("pt-BR")} {total.n === 1 ? "lançamento" : "lançamentos"}</small></td>
                <td />
                <td className="num"><b>{reais(tipo === "receita" ? total.receitas : total.despesas)}</b></td>
                <td /><td />
              </tr>
            </tfoot>
          </table>
        </div>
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
      : { tipo, categoria: edicao.categoria ?? "", forma: "banco", data: hoje, valor: "" },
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
