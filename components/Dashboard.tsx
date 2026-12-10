"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fechamentos, serieMensal, type HistoricoMensal } from "@/lib/fechamento";
import type { Operacao } from "@/lib/operacoes";
import { CLASSES_IDS, PERIODOS, hojeSP, inicioPeriodo, reaisCurto, rotulosMensais, type Foto, type Periodo } from "@/lib/patrimonio";
import { CLASSES, porcentagem, reais, type Classe } from "@/lib/portfolio";
import { Grafico, type TipoGrafico } from "./Grafico";

const COR_PATRIMONIO = "#2E5A9C";
const COR_INVESTIDO = "#B08A2E";
const COR_QUEDA = "#B8322A";
/** Alocação: cores validadas (dataviz) contra o fundo #FFFDF8; texto dentro do bloco em branco ou quase preto, pelo contraste. */
const ALOCACAO: { classe: Classe; nome: string; cor: string; texto: string }[] = [
  { classe: "acoes", nome: "Ações", cor: "#6A4CC9", texto: "#FFFFFF" },
  { classe: "cripto", nome: "Cripto", cor: "#D2702A", texto: "#14181F" },
  { classe: "etfs", nome: "ETFs", cor: "#0A8068", texto: "#FFFFFF" },
  { classe: "tesouro", nome: "Tesouro", cor: "#3E8FD6", texto: "#14181F" },
];

/** Barra de 100% com a fatia de cada classe no valor atual da carteira inteira. */
export function Alocacao({ foto }: { foto: Foto }) {
  const ref = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(600);
  const [foco, setFoco] = useState<Classe | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const total = ALOCACAO.reduce((a, c) => a + Math.max(0, foto[c.classe]?.[1] ?? 0), 0);
  const partes = ALOCACAO.map((c) => {
    const valor = Math.max(0, foto[c.classe]?.[1] ?? 0);
    return { ...c, valor, fatia: total > 0 ? valor / total : 0 };
  });
  const visiveis = partes.filter((p) => p.fatia > 0);
  const espaco = largura - 2 * Math.max(0, visiveis.length - 1);
  const cabe = (f: number) => f * espaco >= 46;
  const pct = (f: number) => `${(f * 100).toLocaleString("pt-BR", { maximumFractionDigits: f < 0.1 ? 1 : 0 })}%`;
  const ativa = partes.find((p) => p.classe === foco);
  const descricao = visiveis.map((p) => `${p.nome} ${pct(p.fatia)}`).join(", ");

  return (
    <div className="db-bloco">
      <div className="db-cab">
        <div>
          <h3>Alocação por classe</h3>
          <p>Carteira inteira, pelo valor atual{total > 0 ? ` · ${reais(total)}` : ""}</p>
        </div>
      </div>
      {total <= 0 ? (
        <p className="note" style={{ margin: 0 }}>Sem ativos ainda: registre uma compra para ver a alocação.</p>
      ) : (
        <>
          <div className="al-area">
            {ativa && ativa.fatia > 0 && (
              <div className="al-dica" role="status">
                <i style={{ background: ativa.cor }} aria-hidden="true" />
                <b>{ativa.nome}</b> {reais(ativa.valor)} · {pct(ativa.fatia)}
              </div>
            )}
            <div className="al-barra" ref={ref} role="group" aria-label={`Alocação por classe: ${descricao}`} onPointerLeave={() => setFoco(null)}>
              {visiveis.map((p) => (
                <div
                  key={p.classe}
                  className="al-parte"
                  tabIndex={0}
                  aria-label={`${p.nome}: ${reais(p.valor)}, ${pct(p.fatia)} da carteira`}
                  style={{ flexGrow: p.fatia, background: p.cor, color: p.texto }}
                  onPointerEnter={() => setFoco(p.classe)}
                  onFocus={() => setFoco(p.classe)}
                  onBlur={() => setFoco(null)}
                >
                  {cabe(p.fatia) && <span>{pct(p.fatia)}</span>}
                </div>
              ))}
            </div>
          </div>
          <ul className="al-legenda">
            {partes.map((p) => (
              <li key={p.classe} className={p.fatia === 0 ? "zero" : undefined}>
                <i style={{ background: p.cor }} aria-hidden="true" />
                <span>{p.nome}</span>
                <b>{reais(p.valor)}</b>
                {(p.fatia === 0 || !cabe(p.fatia)) && <small>{pct(p.fatia)}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const TIPOS: { id: TipoGrafico; rotulo: string }[] = [
  { id: "linha", rotulo: "Linha" },
  { id: "barra", rotulo: "Barra" },
  { id: "montanha", rotulo: "Montanha" },
];

/** Menu suspenso simples (fecha ao clicar fora ou com Esc). */
export function Suspenso({ rotulo, icone, children, largura = 220 }: { rotulo: ReactNode; icone?: ReactNode; children: ReactNode; largura?: number }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return (
    <div className="db-susp" ref={ref}>
      <button type="button" className="db-botao" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        {icone}
        {rotulo}
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
      </button>
      {aberto && <div className="db-painel" style={{ width: largura }}>{children}</div>}
    </div>
  );
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesCurto = (mes: string) => `${MESES_CURTOS[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`;
const lista = (itens: string[]) => (itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`);

export function Dashboard({ ops, historico, atual, fotoHoje, exemplo }: {
  /** Compras e vendas, com as datas. */
  ops: Operacao[];
  /** Fechamento de cada ativo no último dia útil de cada mês. */
  historico: HistoricoMensal;
  /** Cotação mais recente de cada ativo (nulo sem cotação). */
  atual: (classe: Classe, ativo: string) => number | null;
  fotoHoje: Foto;
  exemplo: boolean;
}) {
  const [periodo, setPeriodo] = useState<Periodo>("ano");
  const [tipo, setTipo] = useState<TipoGrafico>("montanha");
  const [classes, setClasses] = useState<Classe[]>(CLASSES_IDS);
  const [tabela, setTabela] = useState(false);
  const hoje = hojeSP();

  // Um ponto por mês: posição no último dia útil (pelas datas das operações) × fechamento do dia; o mês atual usa a cotação mais recente
  const meses = useMemo(() => fechamentos(ops, historico, atual, hoje), [ops, historico, atual, hoje]);
  const { pontos: serie, rentabilidade } = useMemo(() => serieMensal(meses, classes, periodo, hoje), [meses, classes, periodo, hoje]);
  const exibida = serie;
  const rotulos = useMemo(() => rotulosMensais(serie, hoje), [serie, hoje]);
  const piorQueda = serie.length ? Math.min(0, ...serie.map((p) => p.drawdown)) : 0;
  const ultimo = serie.at(-1);
  const todas = classes.length === CLASSES_IDS.length;
  const nomeSelecao = todas ? "carteira toda" : classes.map((c) => CLASSES.find((x) => x.id === c)!.titulo).join(" + ");

  // Ativos que, em algum mês do período, entraram pelo preço de compra (sem fechamento grátis disponível)
  const semFechamento = useMemo(() => {
    const inicio = inicioPeriodo(periodo, hoje) ?? "";
    const porAtivo = new Map<string, { de: string; ate: string }>();
    for (const f of meses) {
      if (f.atual || f.data < inicio) continue;
      for (const k of f.semPreco) {
        if (!classes.includes(k.split("|")[0] as Classe)) continue;
        const r = porAtivo.get(k);
        porAtivo.set(k, { de: r?.de ?? f.mes, ate: f.mes });
      }
    }
    return [...porAtivo.entries()].map(([k, r]) => ({ nome: k.split("|").slice(1).join(" "), ...r }));
  }, [meses, classes, periodo, hoje]);

  const alternarClasse = (c: Classe) =>
    setClasses((cs) => {
      if (cs.includes(c)) return cs.length > 1 ? cs.filter((x) => x !== c) : cs;
      return CLASSES_IDS.filter((x) => x === c || cs.includes(x));
    });

  const datas = exibida.map((p) => p.data);
  return (
    <div className="db">
      <div className="db-filtros" role="group" aria-label="Filtros do Dashboard">
        <div className="db-periodos" role="radiogroup" aria-label="Período">
          {PERIODOS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={periodo === p.id} className={periodo === p.id ? "ativo" : undefined} onClick={() => setPeriodo(p.id)}>
              {p.rotulo}
            </button>
          ))}
        </div>
        {rentabilidade !== null && (
          <span className="db-rent" title="Rentabilidade no período, descontando aportes e retiradas">
            <span className={`chg ${rentabilidade >= 0 ? "up" : "down"}`}>{rentabilidade >= 0 ? "▲" : "▼"} {porcentagem(Math.abs(rentabilidade), false)}</span>
            <small>no período</small>
          </span>
        )}
        <div className="db-direita">
          <Suspenso rotulo={todas ? "Ativos: todos" : `Ativos: ${classes.length}`} largura={230}>
            <fieldset className="db-opcoes">
              <legend>Classes no gráfico</legend>
              {CLASSES.map((c) => (
                <label key={c.id}>
                  <input type="checkbox" checked={classes.includes(c.id)} onChange={() => alternarClasse(c.id)} disabled={classes.length === 1 && classes.includes(c.id)} />
                  {c.titulo}
                </label>
              ))}
              <button type="button" className="db-todos" onClick={() => setClasses(CLASSES_IDS)} disabled={todas}>Marcar todas</button>
            </fieldset>
          </Suspenso>
          <Suspenso
            rotulo={TIPOS.find((t) => t.id === tipo)!.rotulo}
            icone={<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>}
            largura={190}
          >
            <fieldset className="db-opcoes">
              <legend>Tipo de gráfico</legend>
              {TIPOS.map((t) => (
                <label key={t.id}>
                  <input type="radio" name="tipo-grafico" checked={tipo === t.id} onChange={() => setTipo(t.id)} />
                  {t.rotulo}
                </label>
              ))}
            </fieldset>
          </Suspenso>
        </div>
      </div>


      {serie.length === 0 ? (
        <p className="note">Registre uma compra para ver a evolução da carteira mês a mês.</p>
      ) : (<>
      <div className="db-bloco">
        <div className="db-cab">
          <div>
            <h3>Evolução patrimonial{exemplo && <span className="gr-exemplo">Dados de exemplo</span>}</h3>
            <p>{todas ? "Carteira toda" : nomeSelecao} · valor atual {ultimo ? reais(ultimo.saldo) : "—"} · investido {ultimo ? reais(ultimo.investido) : "—"}</p>
            <p>Fechamento mensal: a carteira de cada mês, pelas datas das suas compras e vendas, vale o preço do último dia útil; o mês atual usa a cotação mais recente.</p>
          </div>
          {tipo !== "barra" && (
            <ul className="db-legenda" aria-label="Legenda">
              <li><svg width="18" height="4" aria-hidden="true"><line x1="0" x2="18" y1="2" y2="2" stroke={COR_PATRIMONIO} strokeWidth="2" /></svg>Patrimônio</li>
              <li><svg width="18" height="4" aria-hidden="true"><line x1="0" x2="18" y1="2" y2="2" stroke={COR_INVESTIDO} strokeWidth="2" strokeDasharray="5 4" /></svg>Total investido</li>
            </ul>
          )}
        </div>
        <Grafico
          datas={datas}
          tipo={tipo}
          altura={300}
          mensal
          rotulosDica={rotulos}
          exemplo={exemplo}
          rotulo={`Evolução patrimonial da ${nomeSelecao}, ${PERIODOS.find((p) => p.id === periodo)!.rotulo.toLowerCase()}. Valor atual ${ultimo ? reais(ultimo.saldo) : "sem dados"}. Use as setas para percorrer os meses.`}
          formatoEixo={reaisCurto}
          formatoValor={reais}
          series={[
            { id: "saldo", nome: "Patrimônio", cor: COR_PATRIMONIO, valores: exibida.map((p) => p.saldo), principal: true },
            { id: "investido", nome: "Total investido", cor: COR_INVESTIDO, valores: exibida.map((p) => p.investido), tracejado: true },
          ]}
        />
      </div>

      <div className="db-bloco">
        <div className="db-cab">
          <div>
            <h3>Drawdown{exemplo && <span className="gr-exemplo">Dados de exemplo</span>}</h3>
            <p>Queda em relação ao pico anterior, mês a mês, descontando aportes e retiradas · pior queda no período: {porcentagem(piorQueda, false)}</p>
          </div>
        </div>
        <Grafico
          datas={datas}
          tipo={tipo}
          altura={180}
          mensal
          rotulosDica={rotulos}
          topo={0}
          exemplo={exemplo}
          rotulo={`Drawdown da ${nomeSelecao} no período. Pior queda ${porcentagem(piorQueda, false)}.`}
          formatoEixo={(v) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
          formatoValor={(v) => porcentagem(v, false)}
          rotuloMinimo={(v) => `Pior: ${porcentagem(v, false)}`}
          series={[{ id: "queda", nome: "Drawdown", cor: COR_QUEDA, valores: exibida.map((p) => p.drawdown), principal: true }]}
        />
      </div>
      </>)}

      <Alocacao foto={fotoHoje} />

      {semFechamento.length > 0 && (
        <p className="note" role="status">
          Sem fechamento histórico para {lista(semFechamento.map((a) => `${a.nome} (${a.de === a.ate ? mesCurto(a.de) : `${mesCurto(a.de)} a ${mesCurto(a.ate)}`})`))}: nesses meses o ativo entra pelo preço médio de compra, e a valorização acumulada aparece no primeiro mês com fechamento.
        </p>
      )}
      <p className="note">
        Fechamentos grátis: ações e ETFs pela série histórica da B3 (a B3 publica os últimos 12 meses), Tesouro Direto pelo Tesouro Transparente e cripto pela Binance, em reais.
      </p>

      <button type="button" className="db-link" aria-expanded={tabela} onClick={() => setTabela((t) => !t)}>
        {tabela ? "Esconder tabela" : "Ver em tabela"}
      </button>
      {tabela && (
        <div className="pf-tabela db-tabela">
          <table>
            <thead>
              <tr><th><span className="db-th">Mês</span></th><th className="num"><span className="db-th">Patrimônio</span></th><th className="num"><span className="db-th">Total investido</span></th><th className="num"><span className="db-th">Rentabilidade acumulada</span></th><th className="num"><span className="db-th">Drawdown</span></th></tr>
            </thead>
            <tbody>
              {serie.map((p, i) => ({ p, rotulo: rotulos[i] })).reverse().slice(0, 60).map(({ p, rotulo }) => (
                <tr key={p.data}>
                  <td>{rotulo}</td>
                  <td className="num">{reais(p.saldo)}</td>
                  <td className="num">{reais(p.investido)}</td>
                  <td className="num">{porcentagem(p.indice - 1)}</td>
                  <td className="num">{porcentagem(p.drawdown, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {serie.length > 60 && <p className="note" style={{ padding: "8px 12px", margin: 0 }}>Mostrando os 60 meses mais recentes do período.</p>}
        </div>
      )}
    </div>
  );
}
