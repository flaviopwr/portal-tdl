"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import { dataBR, dataHoraBR } from "@/lib/formatos";
import {
  CLASSES, CRIPTOS, LIMITE_POSICOES, calcularCarteira, porcentagem, quantidade, reais, validarPosicao,
  type Classe, type LinhaCalculada, type NovaPosicao, type Posicao,
} from "@/lib/portfolio";
import { CLASSES_IDS, hojeSP, type Foto, type Movimento } from "@/lib/patrimonio";
import { Aviso } from "./Aviso";
import { Dashboard } from "./Dashboard";
import { BotaoLogin, useSessao } from "./Sessao";

/** Preços enviados pelo servidor (compactos). */
export type Precos = {
  /** [código, nome, preço, 1 se for ETF] */
  b3: [string, string, number, 0 | 1][];
  b3Em: string | null;
  cripto: Record<string, { preco: number; variacaoDia: number | null }>;
  criptoEm: string | null;
  /** [id "Tipo|AAAA-MM-DD", nome, PU de venda] */
  tesouro: [string, string, number][];
  tesouroData: string | null;
};

/** Carteira de exemplo do login simulado (nada é gravado). */
const EXEMPLO: Posicao[] = [
  { id: "e1", classe: "acoes", ativo: "PETR4", quantidade: 300, preco_medio: 32.1 },
  { id: "e2", classe: "acoes", ativo: "VALE3", quantidade: 150, preco_medio: 61.4 },
  { id: "e3", classe: "acoes", ativo: "ITUB4", quantidade: 200, preco_medio: 30.25 },
  { id: "e4", classe: "cripto", ativo: "BTC", quantidade: 0.0525, preco_medio: 290000 },
  { id: "e5", classe: "cripto", ativo: "ETH", quantidade: 0.8, preco_medio: 13500 },
  { id: "e6", classe: "tesouro", ativo: "Tesouro Selic|2029-03-01", quantidade: 1.5, preco_medio: 16480 },
  { id: "e7", classe: "tesouro", ativo: "Tesouro IPCA+|2040-08-15", quantidade: 6.2, preco_medio: 1410 },
  { id: "e8", classe: "etfs", ativo: "BOVA11", quantidade: 120, preco_medio: 158.3 },
  { id: "e9", classe: "etfs", ativo: "IVVB11", quantidade: 40, preco_medio: 365 },
];

/** Só no login simulado: histórico inventado para mostrar os gráficos (o gráfico diz "Dados de exemplo"). */
function historicoExemplo(hoje: Foto): { fotos: Foto[]; movimentos: Movimento[] } {
  let semente = 20231;
  const aleatorio = () => ((semente = (semente * 48271) % 2147483647) / 2147483647);
  const normal = () => Math.sqrt(-2 * Math.log(aleatorio() || 1e-9)) * Math.cos(2 * Math.PI * aleatorio());
  const vol: Record<Classe, number> = { acoes: 0.012, cripto: 0.02, tesouro: 0.0012, etfs: 0.01 };
  const ini = Date.UTC(2023, 0, 2);
  const fim = Date.parse(`${hoje.data}T00:00:00Z`);
  const dias: string[] = [];
  for (let t = ini; t < fim; t += 864e5) dias.push(new Date(t).toISOString().slice(0, 10));
  const fotos: Foto[] = dias.map((d) => ({ data: d, acoes: [0, 0], cripto: [0, 0], tesouro: [0, 0], etfs: [0, 0] }));
  const movimentos: Movimento[] = [];
  for (const c of CLASSES_IDS) {
    const [invFim, saldoFim] = hoje[c];
    if (invFim <= 0) continue;
    const g: number[] = [1];
    for (let i = 1; i < dias.length; i++) g.push(g[i - 1] * Math.exp(normal() * vol[c] + 0.0002));
    const ajuste = saldoFim / invFim / (g[g.length - 1] || 1);
    let inv = invFim * 0.35;
    const passo = (invFim - inv) / Math.max(1, Math.round(dias.length / 30));
    dias.forEach((d, i) => {
      if (i > 0 && d.endsWith("-05") && inv + passo <= invFim + 1e-6) {
        inv += passo;
        movimentos.push({ data: d, classe: c, valor: passo * g[i] * ajuste });
      }
      fotos[i][c] = [inv, inv * g[i] * ajuste];
    });
  }
  return { fotos, movimentos };
}

/** Sem login: mostra o aviso e já abre o login; depois de entrar, a pessoa volta para esta página. */
export function PortfolioEntrar() {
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
        <strong>Entre para ver sua carteira</strong>
        <p>O Portfolio é exclusivo para membros. Depois de entrar, você volta direto para cá.</p>
      </div>
      <BotaoLogin className="pill">Entrar</BotaoLogin>
    </div>
  );
}

type Ordem = { coluna: keyof LinhaCalculada | "pct"; desc: boolean };
type Edicao = { classe: Classe; posicao?: LinhaCalculada } | null;

export function Portfolio({ modo, inicial, precos, historico }: {
  modo: "real" | "simulado";
  inicial: Posicao[] | null;
  precos: Precos;
  /** Fotos diárias e movimentos; nulo quando as tabelas ainda não existem no banco (SQL 0004). */
  historico: { fotos: Foto[]; movimentos: Movimento[] } | null;
}) {
  const { membro } = useSessao();
  const real = modo === "real";
  const supabase = useMemo(() => (real ? criarClienteNavegador() : null), [real]);
  const [posicoes, setPosicoes] = useState<Posicao[]>(() => inicial ?? EXEMPLO);
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(["dashboard"]));
  const [movimentos, setMovimentos] = useState<Movimento[]>(() => historico?.movimentos ?? []);
  const [semHistorico, setSemHistorico] = useState(false);
  const [edicao, setEdicao] = useState<Edicao>(null);
  const [remover, setRemover] = useState<LinhaCalculada | null>(null);

  // Tabelas de preço
  const b3 = useMemo(() => new Map(precos.b3.map(([t, n, p, etf]) => [t, { nome: n, preco: p, etf: etf === 1 }])), [precos.b3]);
  const tesouro = useMemo(() => new Map(precos.tesouro.map(([id, n, pu]) => [id, { nome: n, preco: pu }])), [precos.tesouro]);
  const cripto = useMemo(() => new Map(CRIPTOS.map((c) => [c.simbolo, { nome: c.nome, preco: precos.cripto[c.id]?.preco ?? NaN }])), [precos.cripto]);

  const calculo = useMemo(
    () =>
      calcularCarteira(posicoes, (p) => {
        if (p.classe === "acoes" || p.classe === "etfs") return b3.get(p.ativo) ?? null;
        if (p.classe === "cripto") return cripto.get(p.ativo) ?? { preco: NaN, nome: p.ativo };
        return tesouro.get(p.ativo) ?? { preco: NaN, nome: p.ativo.replace("|", " ") };
      }),
    [posicoes, b3, cripto, tesouro],
  );

  const precoDe = (classe: Classe, ativo: string): number | null => {
    const p = classe === "cripto" ? cripto.get(ativo)?.preco : classe === "tesouro" ? tesouro.get(ativo)?.preco : b3.get(ativo)?.preco;
    return p !== undefined && Number.isFinite(p) && p > 0 ? p : null;
  };

  // Foto de agora, por classe: [investido, saldo]
  const hoje = hojeSP();
  const fotoHoje = useMemo<Foto>(() => {
    const f = { data: hoje } as Foto;
    for (const s of calculo.sessoes) f[s.classe] = [s.investido, s.saldo];
    return f;
  }, [calculo, hoje]);

  // Login simulado: histórico de exemplo (?historico=hoje mostra como fica no primeiro dia)
  const [exemploHist, setExemploHist] = useState<{ fotos: Foto[]; movimentos: Movimento[] } | null>(null);
  useEffect(() => {
    if (real) return;
    setExemploHist(new URLSearchParams(window.location.search).get("historico") === "hoje" ? { fotos: [], movimentos: [] } : historicoExemplo(fotoHoje));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real]);

  // Grava a foto de hoje (a tarefa das 19h sobrescreve com os preços de fechamento)
  useEffect(() => {
    if (!supabase || !historico || semHistorico) return;
    const t = setTimeout(async () => {
      const { error } = await supabase.from("patrimonio_diario").upsert({
        data: fotoHoje.data,
        acoes_investido: round2(fotoHoje.acoes[0]), acoes_saldo: round2(fotoHoje.acoes[1]),
        cripto_investido: round2(fotoHoje.cripto[0]), cripto_saldo: round2(fotoHoje.cripto[1]),
        tesouro_investido: round2(fotoHoje.tesouro[0]), tesouro_saldo: round2(fotoHoje.tesouro[1]),
        etfs_investido: round2(fotoHoje.etfs[0]), etfs_saldo: round2(fotoHoje.etfs[1]),
        atualizado_em: new Date().toISOString(),
      }, { onConflict: "usuario_id,data" });
      if (error) setSemHistorico(true);
    }, 1500);
    return () => clearTimeout(t);
  }, [supabase, historico, semHistorico, fotoHoje]);

  async function registrarMovimento(classe: Classe, valor: number) {
    if (!Number.isFinite(valor) || Math.abs(valor) < 0.005) return;
    setMovimentos((ms) => [...ms, { data: hojeSP(), classe, valor }]);
    if (supabase && historico) await supabase.from("movimentos").insert({ classe, valor: round2(valor) });
  }

  if (!real && !membro) return <PortfolioEntrar />;

  const alternar = (id: string) =>
    setAbertas((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const existe = (classe: Classe, ativo: string) =>
    classe === "cripto" ? cripto.has(ativo) : classe === "tesouro" ? tesouro.has(ativo) : b3.has(ativo);

  async function salvar(classe: Classe, form: NovaPosicao, id?: string): Promise<string | null> {
    const v = validarPosicao(form, existe);
    if (!v.ok) return Object.values(v.erros)[0] ?? "Confira os campos.";
    if (!id && posicoes.some((p) => p.classe === classe && p.ativo === v.dados.ativo)) return "Esse ativo já está na carteira. Use Editar na linha dele.";
    if (!id && posicoes.length >= LIMITE_POSICOES) return `Limite de ${LIMITE_POSICOES} ativos na carteira.`;
    const preco = precoDe(classe, v.dados.ativo) ?? v.dados.preco_medio;
    const anterior = id ? posicoes.find((p) => p.id === id) : undefined;
    const fluxo = (v.dados.quantidade - (anterior?.quantidade ?? 0)) * preco;
    if (!supabase) {
      setPosicoes((ps) => (id ? ps.map((p) => (p.id === id ? { ...p, ...v.dados } : p)) : [...ps, { id: `s${Date.now()}`, ...v.dados }]));
      await registrarMovimento(classe, fluxo);
      return null;
    }
    if (id) {
      const { error } = await supabase
        .from("posicoes")
        .update({ quantidade: v.dados.quantidade, preco_medio: v.dados.preco_medio, atualizado_em: new Date().toISOString() })
        .eq("id", id);
      if (error) return "Não foi possível salvar agora. Tente de novo.";
      setPosicoes((ps) => ps.map((p) => (p.id === id ? { ...p, quantidade: v.dados.quantidade, preco_medio: v.dados.preco_medio } : p)));
      await registrarMovimento(classe, fluxo);
      return null;
    }
    const { data, error } = await supabase.from("posicoes").insert(v.dados).select("id").single();
    if (error) return error.code === "23505" ? "Esse ativo já está na carteira. Use Editar na linha dele." : error.message.includes("Limite") ? error.message : "Não foi possível salvar agora. Tente de novo.";
    setPosicoes((ps) => [...ps, { id: String(data.id), ...v.dados }]);
    await registrarMovimento(classe, fluxo);
    return null;
  }

  async function apagar(l: LinhaCalculada): Promise<string | null> {
    if (supabase) {
      const { error } = await supabase.from("posicoes").delete().eq("id", l.id);
      if (error) return "Não foi possível remover agora. Tente de novo.";
    }
    setPosicoes((ps) => ps.filter((p) => p.id !== l.id));
    await registrarMovimento(l.classe, -l.quantidade * (l.precoAtual ?? l.preco_medio));
    return null;
  }

  const t = calculo.total;
  return (
    <div className="pf">
      {!real && <p className="note" style={{ margin: "0 0 14px" }}>Login simulado: carteira de exemplo, nada é gravado.</p>}

      <section className={`pf-sessao${abertas.has("dashboard") ? " aberta" : ""}`}>
        <Barra id="dashboard" titulo="Dashboard" detalhe={`${posicoes.length} ${posicoes.length === 1 ? "ativo" : "ativos"}`} investido={t.investido} saldo={t.saldo} variacao={t.variacao} aberta={abertas.has("dashboard")} aoClicar={() => alternar("dashboard")} />
        {abertas.has("dashboard") && (
          <div className="pf-corpo" id="pf-dashboard">
            {real && !historico ? (
              <p className="err" role="alert">O histórico ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0004_patrimonio.sql</code> no Supabase.)</p>
            ) : (
              <Dashboard
                fotos={real ? historico!.fotos : exemploHist?.fotos ?? []}
                movimentos={real ? movimentos : [...(exemploHist?.movimentos ?? []), ...movimentos]}
                fotoHoje={fotoHoje}
                exemplo={!real && (exemploHist?.fotos.length ?? 0) > 0}
                aviso={semHistorico ? "Não foi possível gravar a foto de hoje agora; o gráfico usa os valores da tela." : null}
              />
            )}
          </div>
        )}
      </section>

      {calculo.sessoes.map((s) => {
        const c = CLASSES.find((x) => x.id === s.classe)!;
        const aberta = abertas.has(s.classe);
        const atualizado =
          s.classe === "tesouro" ? (precos.tesouroData ? `preços de ${dataBR(precos.tesouroData)}` : null)
          : s.classe === "cripto" ? (precos.criptoEm ? `consultado em ${dataHoraBR(precos.criptoEm)}` : null)
          : precos.b3Em ? `consultado em ${dataHoraBR(precos.b3Em)}` : null;
        return (
          <section key={s.classe} className={`pf-sessao${aberta ? " aberta" : ""}`}>
            <Barra id={s.classe} titulo={c.titulo} detalhe={`${s.linhas.length} ${s.linhas.length === 1 ? "ativo" : "ativos"}`} investido={s.investido} saldo={s.saldo} variacao={s.variacao} aberta={aberta} aoClicar={() => alternar(s.classe)} />
            {aberta && (
              <div className="pf-corpo" id={`pf-${s.classe}`}>
                <div className="pf-barra-acoes">
                  <button type="button" className="pf-add" onClick={() => setEdicao({ classe: s.classe })}>+ Adicionar ativo</button>
                  <p className="pf-fonte">
                    Preço atual: {s.classe === "cripto" ? <>dados de <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">CoinGecko</a>, em reais</> : c.fonte}
                    {atualizado ? ` · ${atualizado}` : " · fonte indisponível no momento"}
                  </p>
                </div>
                {s.linhas.length ? (
                  <Tabela linhas={s.linhas} classe={s.classe} investido={s.investido} saldo={s.saldo} variacao={s.variacao} totalCarteira={t.saldo}
                    aoEditar={(l) => setEdicao({ classe: s.classe, posicao: l })} aoRemover={setRemover} />
                ) : (
                  <p className="pf-vazio">Nenhum ativo de {c.titulo} ainda. Clique em <strong>+ Adicionar ativo</strong> para começar.</p>
                )}
                {s.semCotacao > 0 && <p className="note">Sem cotação agora para {s.semCotacao === 1 ? "1 ativo" : `${s.semCotacao} ativos`}: o saldo usa o preço médio até a fonte voltar.</p>}
              </div>
            )}
          </section>
        );
      })}

      <p className="note" style={{ marginTop: 18 }}>
        Conteúdo informativo, não é recomendação de investimento. Os preços têm atraso e o valor real de venda pode ser diferente (custos, impostos e preço de mercado no momento da venda).
      </p>

      {edicao && (
        <FormAtivo
          edicao={edicao}
          b3={precos.b3}
          tesouro={precos.tesouro}
          aoFechar={() => setEdicao(null)}
          aoSalvar={async (form) => {
            const erro = await salvar(edicao.classe, form, edicao.posicao?.id);
            if (!erro) setEdicao(null);
            return erro;
          }}
        />
      )}
      {remover && <ConfirmarRemocao linha={remover} aoFechar={() => setRemover(null)} aoConfirmar={async () => { const e = await apagar(remover); if (!e) setRemover(null); return e; }} />}
    </div>
  );
}

function Chg({ v }: { v: number | null }) {
  if (v === null) return <span className="pf-sem">—</span>;
  return <span className={`chg ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "▲" : "▼"} {porcentagem(Math.abs(v), false)}</span>;
}

function Barra({ id, titulo, detalhe, investido, saldo, variacao, aberta, aoClicar }: {
  id: string; titulo: string; detalhe: string; investido: number; saldo: number; variacao: number | null; aberta: boolean; aoClicar: () => void;
}) {
  return (
    <button type="button" className="pf-barra" aria-expanded={aberta} aria-controls={`pf-${id}`} onClick={aoClicar}>
      <span className="pf-titulo"><span className="display">{titulo}</span><small>{detalhe}</small></span>
      <span className="pf-resumo">
        <span><small>Total investido</small><b>{reais(investido)}</b></span>
        <span><small>Valor atual</small><b>{reais(saldo)}</b></span>
        <span><small>Variação</small><Chg v={variacao} /></span>
      </span>
      <svg className="pf-seta" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

const COLUNAS: { id: Ordem["coluna"]; rotulo: string; num: boolean }[] = [
  { id: "ativo", rotulo: "Ativo", num: false },
  { id: "quantidade", rotulo: "Quant.", num: true },
  { id: "preco_medio", rotulo: "Preço médio", num: true },
  { id: "precoAtual", rotulo: "Preço atual", num: true },
  { id: "variacao", rotulo: "Variação", num: true },
  { id: "saldo", rotulo: "Saldo atual", num: true },
  { id: "pct", rotulo: "% da carteira", num: true },
];

function Tabela({ linhas, classe, investido, saldo, variacao, totalCarteira, aoEditar, aoRemover }: {
  linhas: LinhaCalculada[]; classe: Classe; investido: number; saldo: number; variacao: number | null; totalCarteira: number;
  aoEditar: (l: LinhaCalculada) => void; aoRemover: (l: LinhaCalculada) => void;
}) {
  const [ordem, setOrdem] = useState<Ordem>({ coluna: "saldo", desc: true });
  const ordenadas = useMemo(() => {
    const chave = (l: LinhaCalculada): number | string => (ordem.coluna === "pct" ? l.pctCarteira : ordem.coluna === "ativo" ? (classe === "tesouro" ? l.nome : l.ativo) : (l[ordem.coluna] as number | null) ?? -Infinity);
    return [...linhas].sort((a, b) => {
      const x = chave(a), y = chave(b);
      const r = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : (x as number) - (y as number);
      return ordem.desc ? -r : r;
    });
  }, [linhas, ordem, classe]);

  return (
    <div className="pf-tabela">
      <table>
        <thead>
          <tr>
            {COLUNAS.map((c) => (
              <th key={c.id} className={c.num ? "num" : undefined} aria-sort={ordem.coluna === c.id ? (ordem.desc ? "descending" : "ascending") : undefined}>
                <button type="button" onClick={() => setOrdem((o) => ({ coluna: c.id, desc: o.coluna === c.id ? !o.desc : c.num }))}>
                  {c.rotulo}
                  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </th>
            ))}
            <th><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((l) => (
            <tr key={l.id}>
              <td className="pf-ativo">
                {classe === "tesouro" ? <b>{l.nome}</b> : <><b>{l.ativo}</b><small>{l.nome !== l.ativo ? l.nome : ""}</small></>}
              </td>
              <td className="num">{quantidade(l.quantidade, classe)}</td>
              <td className="num">{reais(l.preco_medio)}</td>
              <td className="num">{l.precoAtual === null ? <span className="pf-sem" title="Sem cotação agora">—</span> : reais(l.precoAtual)}</td>
              <td className="num"><Chg v={l.variacao} /></td>
              <td className="num"><b>{reais(l.saldo)}</b></td>
              <td className="num">{porcentagem(l.pctCarteira, false)}</td>
              <td className="pf-botoes">
                <button type="button" onClick={() => aoEditar(l)} aria-label={`Editar ${l.nome}`} title="Editar">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button type="button" onClick={() => aoRemover(l)} aria-label={`Remover ${l.nome}`} title="Remover">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td colSpan={2} className="num"><small>investido</small> {reais(investido)}</td>
            <td />
            <td className="num"><Chg v={variacao} /></td>
            <td className="num"><b>{reais(saldo)}</b></td>
            <td className="num">{porcentagem(totalCarteira > 0 ? saldo / totalCarteira : 0, false)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function FormAtivo({ edicao, b3, tesouro, aoFechar, aoSalvar }: {
  edicao: NonNullable<Edicao>; b3: Precos["b3"]; tesouro: Precos["tesouro"]; aoFechar: () => void; aoSalvar: (f: NovaPosicao) => Promise<string | null>;
}) {
  const { classe, posicao } = edicao;
  const c = CLASSES.find((x) => x.id === classe)!;
  const idLista = useId();
  const [form, setForm] = useState<NovaPosicao>({
    classe,
    ativo: posicao?.ativo ?? "",
    quantidade: posicao ? String(posicao.quantidade).replace(".", ",") : "",
    preco_medio: posicao ? String(posicao.preco_medio).replace(".", ",") : "",
  });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const sugestoes = useMemo(() => (classe === "etfs" ? b3.filter((x) => x[3] === 1) : classe === "acoes" ? b3.filter((x) => x[3] === 0) : []), [b3, classe]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(await aoSalvar(form));
    setSalvando(false);
  }
  const muda = (k: keyof NovaPosicao) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Aviso titulo={posicao ? `Editar ${posicao.classe === "tesouro" ? posicao.nome : posicao.ativo}` : `Adicionar em ${c.titulo}`} aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        {!posicao && (
          <div className="field">
            <label htmlFor="pf-ativo">{c.rotuloAtivo}</label>
            {classe === "cripto" ? (
              <select id="pf-ativo" value={form.ativo} onChange={muda("ativo")} data-foco>
                <option value="">Selecione…</option>
                {CRIPTOS.map((m) => <option key={m.simbolo} value={m.simbolo}>{m.simbolo} · {m.nome}</option>)}
              </select>
            ) : classe === "tesouro" ? (
              <select id="pf-ativo" value={form.ativo} onChange={muda("ativo")} data-foco>
                <option value="">Selecione…</option>
                {tesouro.map(([id, nome]) => <option key={id} value={id}>{nome} · vence em {dataBR(id.split("|")[1])}</option>)}
              </select>
            ) : (
              <>
                <input id="pf-ativo" value={form.ativo} onChange={(e) => setForm((f) => ({ ...f, ativo: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") }))}
                  list={idLista} maxLength={7} autoComplete="off" autoCapitalize="characters" placeholder={classe === "etfs" ? "BOVA11" : "PETR4"} data-foco />
                <datalist id={idLista}>{sugestoes.map(([tk, nome]) => <option key={tk} value={tk}>{nome}</option>)}</datalist>
              </>
            )}
          </div>
        )}
        <div className="field">
          <label htmlFor="pf-qtd">Quantidade</label>
          <input id="pf-qtd" value={form.quantidade} onChange={muda("quantidade")} inputMode="decimal" placeholder={classe === "cripto" ? "0,0525" : classe === "tesouro" ? "4,50" : "100"} {...(posicao ? { "data-foco": true } : {})} />
        </div>
        <div className="field">
          <label htmlFor="pf-pm">Preço médio (R$)</label>
          <input id="pf-pm" value={form.preco_medio} onChange={muda("preco_medio")} inputMode="decimal" placeholder={classe === "tesouro" ? "Preço unitário pago, ex.: 15.200,00" : "32,10"} />
        </div>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes">
          <button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn" style={{ height: 46 }} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Aviso>
  );
}

function ConfirmarRemocao({ linha, aoFechar, aoConfirmar }: { linha: LinhaCalculada; aoFechar: () => void; aoConfirmar: () => Promise<string | null> }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const nome = linha.classe === "tesouro" ? linha.nome : linha.ativo;
  return (
    <Aviso perigoso titulo={`Remover ${nome}?`} aoFechar={aoFechar}>
      <p>O ativo sai da sua carteira no portal. Isso não mexe em nada na sua corretora.</p>
      {erro && <p className="err" role="alert">{erro}</p>}
      <div className="botoes">
        <button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button>
        <button type="button" className="btn-perigo" data-foco disabled={ocupado} onClick={async () => { setOcupado(true); setErro(await aoConfirmar()); setOcupado(false); }}>
          {ocupado ? "Removendo…" : "Remover"}
        </button>
      </div>
    </Aviso>
  );
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
