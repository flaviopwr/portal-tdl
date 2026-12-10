"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIAS, PERIODOS_MENSAIS, TIPOS, TODAS_CATEGORIAS, chaveCategoria, consolidarDiario, consolidarMensal, filtrar,
  mesCurto, mesesDoPeriodo, nomeMes, porCategoria, totais, type FatiaCategoria, type Lancamento, type PeriodoMensal, type TipoLanc,
} from "@/lib/diario";
import { mesAnterior } from "@/lib/fechamento";
import { hojeSP, marcasEixo, reaisCurto } from "@/lib/patrimonio";
import { reais } from "@/lib/portfolio";
import { Suspenso } from "./Dashboard";

/** Cores validadas (dataviz) contra o branco: receitas em azul, despesas em laranja. Verde e vermelho ficam só para alta e baixa. */
export const COR: Record<TipoLanc, string> = { receita: "#2E5A9C", despesa: "#D2702A" };

type Visao = "mensal" | "diaria";
const VISOES: { id: Visao; rotulo: string }[] = [
  { id: "mensal", rotulo: "Mensal" },
  { id: "diaria", rotulo: "Diária" },
];

const pct = (f: number) => `${(f * 100).toLocaleString("pt-BR", { maximumFractionDigits: f < 0.1 ? 1 : 0 })}%`;
const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaSemana = (d: string) => SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];

export function DiarioDashboard({ lancs, exemplo }: { lancs: Lancamento[]; exemplo: boolean }) {
  const hoje = hojeSP();
  const mesAtual = hoje.slice(0, 7);
  const [visao, setVisao] = useState<Visao>("mensal");
  const [periodo, setPeriodo] = useState<PeriodoMensal>("12m");
  const [mes, setMes] = useState(mesAtual);
  const [sel, setSel] = useState<Set<string>>(() => new Set(TODAS_CATEGORIAS));
  const todas = sel.size === TODAS_CATEGORIAS.length;

  const filtrados = useMemo(() => filtrar(lancs, todas ? null : sel), [lancs, sel, todas]);

  // Meses que dá para escolher na visão diária: do primeiro lançamento (ou 12 meses atrás) até o mês atual
  const mesesEscolha = useMemo(() => {
    const tudo = mesesDoPeriodo("tudo", hoje, lancs);
    const doze = mesesDoPeriodo("12m", hoje, lancs);
    return (tudo.length > doze.length ? tudo : doze).slice().reverse();
  }, [hoje, lancs]);

  const meses = useMemo(() => mesesDoPeriodo(periodo, hoje, lancs), [periodo, hoje, lancs]);
  const mensal = useMemo(() => consolidarMensal(filtrados, meses), [filtrados, meses]);
  const dias = useMemo(() => consolidarDiario(filtrados, mes, hoje), [filtrados, mes, hoje]);
  const doPeriodo = useMemo(
    () => (visao === "mensal" ? filtrados.filter((l) => l.data.slice(0, 7) >= meses[0] && l.data.slice(0, 7) <= meses[meses.length - 1]) : filtrados.filter((l) => l.data.slice(0, 7) === mes)),
    [visao, filtrados, meses, mes],
  );
  const t = useMemo(() => totais(doPeriodo), [doPeriodo]);
  const cats = useMemo(() => ({ receita: porCategoria(doPeriodo, "receita"), despesa: porCategoria(doPeriodo, "despesa") }), [doPeriodo]);

  const nomePeriodo = visao === "diaria" ? `em ${nomeMes(mes)}`
    : periodo === "12m" ? "nos últimos 12 meses"
    : periodo === "ano" ? `em ${mesAtual.slice(0, 4)}`
    : `desde ${mesCurto(meses[0])}`;

  const alternar = (k: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(k)) {
        if (n.size > 1) n.delete(k);
      } else n.add(k);
      return n;
    });
  const soTipo = (tipo: TipoLanc) => setSel(new Set(CATEGORIAS[tipo].map((c) => chaveCategoria(tipo, c.id))));

  const iMes = mesesEscolha.indexOf(mes);
  const grafico = visao === "mensal"
    ? {
        eixo: mensal.map((m) => mesCurto(m.mes)),
        dica: mensal.map((m) => nomeMes(m.mes)),
        receitas: mensal.map((m) => m.receitas),
        despesas: mensal.map((m) => m.despesas),
      }
    : {
        eixo: dias.map((d) => String(Number(d.data.slice(8, 10)))),
        dica: dias.map((d) => `${diaMes(d.data)}, ${diaSemana(d.data)}`),
        receitas: dias.map((d) => d.receitas),
        despesas: dias.map((d) => d.despesas),
      };

  return (
    <div className="db">
      <div className="db-filtros" role="group" aria-label="Filtros do Dashboard">
        <div className="db-periodos" role="radiogroup" aria-label="Visão">
          {VISOES.map((v) => (
            <button key={v.id} type="button" role="radio" aria-checked={visao === v.id} className={visao === v.id ? "ativo" : undefined} onClick={() => setVisao(v.id)}>
              {v.rotulo}
            </button>
          ))}
        </div>
        {visao === "mensal" ? (
          <div className="db-periodos dv-sub" role="radiogroup" aria-label="Período">
            {PERIODOS_MENSAIS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={periodo === p.id} className={periodo === p.id ? "ativo" : undefined} onClick={() => setPeriodo(p.id)}>
                {p.rotulo}
              </button>
            ))}
          </div>
        ) : (
          <div className="dv-mesnav" role="group" aria-label="Mês">
            <button type="button" className="db-botao" aria-label="Mês anterior" disabled={iMes >= mesesEscolha.length - 1} onClick={() => setMes(mesesEscolha[iMes + 1] ?? mesAnterior(mes))}>
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <select className="db-botao" aria-label="Escolha o mês" value={mes} onChange={(e) => setMes(e.target.value)}>
              {mesesEscolha.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
            <button type="button" className="db-botao" aria-label="Próximo mês" disabled={iMes <= 0} onClick={() => setMes(mesesEscolha[iMes - 1] ?? mes)}>
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        )}
        <div className="db-direita">
          <Suspenso
            rotulo={todas ? "Categorias: todas" : `Categorias: ${sel.size}`}
            icone={<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7v6l-4 2v-8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>}
            largura={290}
          >
            <div className="dv-painel-cats">
              <div className="dv-atalhos">
                <button type="button" className="db-todos" onClick={() => setSel(new Set(TODAS_CATEGORIAS))} disabled={todas}>Marcar todas</button>
                <button type="button" className="db-todos" onClick={() => soTipo("receita")}>Só receitas</button>
                <button type="button" className="db-todos" onClick={() => soTipo("despesa")}>Só despesas</button>
              </div>
              {TIPOS.map((tp) => (
                <fieldset key={tp.id} className="db-opcoes">
                  <legend>{tp.titulo}</legend>
                  {CATEGORIAS[tp.id].map((c) => {
                    const k = chaveCategoria(tp.id, c.id);
                    return (
                      <label key={k}>
                        <input type="checkbox" checked={sel.has(k)} onChange={() => alternar(k)} disabled={sel.size === 1 && sel.has(k)} />
                        {c.rotulo}
                      </label>
                    );
                  })}
                </fieldset>
              ))}
            </div>
          </Suspenso>
        </div>
      </div>

      <div className="dv-kpis">
        <div className="dv-kpi">
          <small><i className="dv-marca" style={{ background: COR.receita }} aria-hidden="true" />Receitas</small>
          <b>{reais(t.receitas)}</b>
          <span>{nomePeriodo}</span>
        </div>
        <div className="dv-kpi">
          <small><i className="dv-marca" style={{ background: COR.despesa }} aria-hidden="true" />Despesas</small>
          <b>{reais(t.despesas)}</b>
          <span>{nomePeriodo}</span>
        </div>
        <div className="dv-kpi">
          <small>Saldo</small>
          <b>{reais(t.saldo)}</b>
          <span>
            {t.receitas > 0 && t.saldo >= 0 ? `sobrou ${pct(t.saldo / t.receitas)} do que entrou`
              : t.saldo < 0 && t.receitas > 0 ? `gastou ${pct(-t.saldo / t.receitas)} a mais do que entrou`
              : t.saldo < 0 ? "só saídas no período"
              : nomePeriodo}
          </span>
        </div>
      </div>

      <div className="db-bloco">
        <div className="db-cab">
          <div>
            <h3>{visao === "mensal" ? "Receitas e despesas mês a mês" : `Dia a dia · ${nomeMes(mes)}`}{exemplo && <span className="gr-exemplo">Dados de exemplo</span>}</h3>
            <p>{todas ? "Todas as categorias" : `${sel.size} ${sel.size === 1 ? "categoria marcada" : "categorias marcadas"} no filtro`} · passe o mouse ou use as setas para ver os valores</p>
          </div>
          <ul className="db-legenda" aria-label="Legenda">
            <li><i className="dv-marca" style={{ background: COR.receita }} aria-hidden="true" />Receitas</li>
            <li><i className="dv-marca" style={{ background: COR.despesa }} aria-hidden="true" />Despesas</li>
          </ul>
        </div>
        {doPeriodo.length === 0 ? (
          <p className="note" style={{ margin: "6px 0 12px" }}>Nenhum lançamento {nomePeriodo}{todas ? "" : " nas categorias do filtro"}.</p>
        ) : (
          <BarrasDuplas
            {...grafico}
            altura={visao === "mensal" ? 260 : 220}
            rotulo={`Receitas e despesas ${nomePeriodo}: receitas ${reais(t.receitas)}, despesas ${reais(t.despesas)}, saldo ${reais(t.saldo)}. Use as setas para percorrer ${visao === "mensal" ? "os meses" : "os dias"}.`}
          />
        )}
      </div>

      <div className="dv-cats-grid">
        <BlocoCategorias titulo="Para onde foi o dinheiro" sub={`Despesas por categoria ${nomePeriodo}`} itens={cats.despesa} cor={COR.despesa} vazio="Sem despesas no período." exemplo={exemplo} />
        <BlocoCategorias titulo="De onde veio o dinheiro" sub={`Receitas por categoria ${nomePeriodo}`} itens={cats.receita} cor={COR.receita} vazio="Sem receitas no período." exemplo={exemplo} />
      </div>

      {visao === "mensal" ? <TabelaMensal linhas={mensal} /> : <TabelaDiaria dias={dias} />}
    </div>
  );
}

function BlocoCategorias({ titulo, sub, itens, cor, vazio, exemplo }: { titulo: string; sub: string; itens: FatiaCategoria[]; cor: string; vazio: string; exemplo: boolean }) {
  const maior = itens[0]?.valor ?? 0;
  return (
    <div className="db-bloco">
      <div className="db-cab">
        <div>
          <h3>{titulo}{exemplo && <span className="gr-exemplo">Dados de exemplo</span>}</h3>
          <p>{sub}</p>
        </div>
      </div>
      {itens.length === 0 ? (
        <p className="note" style={{ margin: "6px 0 12px" }}>{vazio}</p>
      ) : (
        <ul className="dv-cats">
          {itens.map((c) => (
            <li key={c.chave}>
              <span className="dv-cat-nome">{c.rotulo}</span>
              <span className="dv-trilho" aria-hidden="true"><i style={{ width: `${maior > 0 ? Math.max(1.5, (c.valor / maior) * 100) : 0}%`, background: cor }} /></span>
              <b>{reais(c.valor)}</b>
              <small>{pct(c.fatia)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Tabela categoria × mês: a consolidação de cada categoria mês a mês, com total e média. */
function TabelaMensal({ linhas }: { linhas: ReturnType<typeof consolidarMensal> }) {
  const caixa = useRef<HTMLDivElement>(null);
  // Começa fechada: a tabela só aparece com um clique no título
  const [aberta, setAberta] = useState(false);
  // Ao abrir, mostra primeiro os meses mais recentes (à direita)
  useEffect(() => {
    if (aberta && caixa.current) caixa.current.scrollLeft = caixa.current.scrollWidth;
  }, [aberta, linhas.length]);
  const n = linhas.length || 1;
  const soma = (f: (m: (typeof linhas)[number]) => number) => linhas.reduce((a, m) => a + Math.round(f(m) * 100), 0) / 100;
  const celula = (v: number) => (v === 0 ? <span className="dv-zero">—</span> : reais(v));
  const grupos = TIPOS.map((tp) => ({
    tp,
    total: (m: (typeof linhas)[number]) => (tp.id === "receita" ? m.receitas : m.despesas),
    cats: CATEGORIAS[tp.id].map((c) => chaveCategoria(tp.id, c.id)).filter((k) => linhas.some((m) => (m.porCategoria[k] ?? 0) !== 0)),
  }));
  return (
    <div className={`db-bloco dv-recolhe${aberta ? " aberta" : ""}`}>
      <h3 className="dv-recolhe-titulo">
        <button type="button" aria-expanded={aberta} aria-controls="dv-categorias-mes" onClick={() => setAberta((a) => !a)}>
          <span>Categorias mês a mês</span>
          <small>{aberta ? "Esconder" : "Ver tabela"}</small>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </h3>
      {aberta && (<div id="dv-categorias-mes">
      <div className="pf-tabela dv-matriz" ref={caixa} tabIndex={0} aria-label="Tabela de categorias mês a mês (role para os lados)">
        <table>
          <thead>
            <tr>
              <th><span className="db-th">Categoria</span></th>
              {linhas.map((m) => <th key={m.mes} className="num"><span className="db-th">{mesCurto(m.mes)}</span></th>)}
              <th className="num"><span className="db-th">Total</span></th>
              <th className="num"><span className="db-th">Média/mês</span></th>
            </tr>
          </thead>
          <tbody>
            {grupos.map(({ tp, total, cats }) => (
              <Fragment key={tp.id}>
                <tr className="dv-grupo">
                  <td><i className="dv-marca" style={{ background: COR[tp.id] }} aria-hidden="true" /> {tp.titulo}</td>
                  {linhas.map((m) => <td key={m.mes} className="num">{celula(total(m))}</td>)}
                  <td className="num">{reais(soma(total))}</td>
                  <td className="num">{reais(soma(total) / n)}</td>
                </tr>
                {cats.map((k) => {
                  const [tipo, cat] = k.split("|") as [TipoLanc, string];
                  const v = (m: (typeof linhas)[number]) => m.porCategoria[k] ?? 0;
                  return (
                    <tr key={k} className="dv-cat-linha">
                      <td>{CATEGORIAS[tipo].find((c) => c.id === cat)?.rotulo ?? cat}</td>
                      {linhas.map((m) => <td key={m.mes} className="num">{celula(v(m))}</td>)}
                      <td className="num">{reais(soma(v))}</td>
                      <td className="num">{reais(soma(v) / n)}</td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Saldo</td>
              {linhas.map((m) => <td key={m.mes} className="num">{celula(m.saldo)}</td>)}
              <td className="num">{reais(soma((m) => m.saldo))}</td>
              <td className="num">{reais(soma((m) => m.saldo) / n)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="note" style={{ margin: "8px 0 10px" }}>A média divide o total pelos {linhas.length} meses do período, contando os meses sem lançamento.</p>
      </div>)}
    </div>
  );
}

function TabelaDiaria({ dias }: { dias: ReturnType<typeof consolidarDiario> }) {
  const comMovimento = dias.filter((d) => d.n > 0).reverse();
  const t = dias.reduce((a, d) => ({ r: a.r + Math.round(d.receitas * 100), d: a.d + Math.round(d.despesas * 100) }), { r: 0, d: 0 });
  return (
    <div className="db-bloco">
      <div className="db-cab">
        <div>
          <h3>Dias com lançamento</h3>
          <p>Saldo de cada dia e o acumulado no mês até aquele dia</p>
        </div>
      </div>
      {comMovimento.length === 0 ? (
        <p className="note" style={{ margin: "6px 0 12px" }}>Nenhum lançamento neste mês.</p>
      ) : (
        <div className="pf-tabela dv-matriz">
          <table>
            <thead>
              <tr>
                <th><span className="db-th">Dia</span></th>
                <th className="num"><span className="db-th">Receitas</span></th>
                <th className="num"><span className="db-th">Despesas</span></th>
                <th className="num"><span className="db-th">Saldo do dia</span></th>
                <th className="num"><span className="db-th">Acumulado no mês</span></th>
              </tr>
            </thead>
            <tbody>
              {comMovimento.map((d) => (
                <tr key={d.data}>
                  <td><b>{diaMes(d.data)}</b> <small className="dv-semana">{diaSemana(d.data)}</small></td>
                  <td className="num">{d.receitas ? reais(d.receitas) : <span className="dv-zero">—</span>}</td>
                  <td className="num">{d.despesas ? reais(d.despesas) : <span className="dv-zero">—</span>}</td>
                  <td className="num">{reais(d.saldo)}</td>
                  <td className="num">{reais(d.acumulado)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total do mês</td>
                <td className="num">{reais(t.r / 100)}</td>
                <td className="num">{reais(t.d / 100)}</td>
                <td className="num">{reais((t.r - t.d) / 100)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

/** Barras lado a lado (receitas e despesas) por mês ou por dia, com dica ao passar o mouse ou usar as setas. */
function BarrasDuplas({ eixo, dica, receitas, despesas, altura, rotulo }: {
  eixo: string[]; dica: string[]; receitas: number[]; despesas: number[]; altura: number; rotulo: string;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(800);
  const [ativo, setAtivo] = useState<number | null>(null);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = eixo.length;
  const estreito = largura < 520;
  const mg = { esq: estreito ? 54 : 70, dir: 10, cima: 12, baixo: 28 };
  const w = Math.max(10, largura - mg.esq - mg.dir);
  const h = altura - mg.cima - mg.baixo;
  const max = Math.max(0, ...receitas, ...despesas);
  const marcas = marcasEixo(0, max || 1, 4).filter((v) => v >= 0);
  const topo = Math.max(marcas[marcas.length - 1] ?? 1, max) || 1;
  const y = (v: number) => mg.cima + h - (v / topo) * h;
  const banda = n ? w / n : w;
  const folga = Math.max(2, banda * (n > 16 ? 0.22 : 0.34));
  const bw = Math.max(1.5, Math.min(26, (banda - folga - 2) / 2));
  const cx = (i: number) => mg.esq + banda * (i + 0.5);
  const base = y(0);

  // Rótulos do eixo X: todos, se couberem; senão, a cada `passo`, contando a partir do último (o mais recente sempre aparece)
  const cabe = Math.max(1, Math.floor(w / 48));
  const passo = Math.ceil(n / cabe);
  const mostrar = (i: number) => n <= cabe || (n - 1 - i) % passo === 0;

  const barra = (x: number, v: number) => {
    const yv = y(v);
    const alt = base - yv;
    if (alt <= 0.5) return "";
    const r = Math.min(4, bw / 2, alt);
    return `M${x},${base}V${yv + r}Q${x},${yv} ${x + r},${yv}H${x + bw - r}Q${x + bw},${yv} ${x + bw},${yv + r}V${base}Z`;
  };

  const i = ativo;
  const xDica = i !== null ? cx(i) : 0;
  return (
    <div className="gr" ref={caixa}>
      <div
        className="gr-area"
        tabIndex={0}
        role="img"
        aria-label={rotulo}
        onKeyDown={(e) => {
          if (!n) return;
          if (e.key === "ArrowRight") setAtivo((a) => Math.min(n - 1, (a ?? n - 1) + 1));
          else if (e.key === "ArrowLeft") setAtivo((a) => Math.max(0, (a ?? n - 1) - 1));
          else if (e.key === "Home") setAtivo(0);
          else if (e.key === "End") setAtivo(n - 1);
          else if (e.key === "Escape") setAtivo(null);
          else return;
          e.preventDefault();
        }}
        onBlur={() => setAtivo(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const k = Math.floor((e.clientX - r.left - mg.esq) / banda);
          setAtivo(k >= 0 && k < n ? k : null);
        }}
        onPointerLeave={() => setAtivo(null)}
      >
        <svg width={largura} height={altura} aria-hidden="true">
          {marcas.map((v) => (
            <g key={v}>
              <line x1={mg.esq} x2={mg.esq + w} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#CFC6B0" : "#E8E2D3"} strokeWidth={1} />
              <text x={mg.esq - 8} y={y(v)} dy="0.32em" textAnchor="end" className="gr-eixo">{reaisCurto(v)}</text>
            </g>
          ))}
          {i !== null && <rect x={mg.esq + banda * i} y={mg.cima} width={banda} height={h} fill="#F3EEE2" />}
          {eixo.map((r, k) => (
            <g key={k} opacity={i === null || i === k ? 1 : 0.55}>
              <path d={barra(cx(k) - 1 - bw, receitas[k])} fill={COR.receita} />
              <path d={barra(cx(k) + 1, despesas[k])} fill={COR.despesa} />
              {mostrar(k) && <text x={cx(k)} y={altura - 8} textAnchor="middle" className="gr-eixo">{r}</text>}
            </g>
          ))}
        </svg>
        {i !== null && (
          <div className="gr-dica dv-dica" style={{ top: 6, left: Math.min(Math.max(xDica + 14, 0), largura - 200), ...(xDica > largura - 220 ? { left: Math.max(0, xDica - 214) } : {}) }} role="status">
            <div className="gr-dica-data">{dica[i]}</div>
            <div className="gr-dica-linha"><i className="dv-marca" style={{ background: COR.receita }} /><span>Receitas</span><b>{reais(receitas[i])}</b></div>
            <div className="gr-dica-linha"><i className="dv-marca" style={{ background: COR.despesa }} /><span>Despesas</span><b>{reais(despesas[i])}</b></div>
            <div className="gr-dica-linha dv-dica-saldo"><span>Saldo</span><b>{reais(Math.round((receitas[i] - despesas[i]) * 100) / 100)}</b></div>
          </div>
        )}
      </div>
    </div>
  );
}
