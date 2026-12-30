"use client";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { apagarAtivo as apagarAtivoNoServidor, apagarOperacao as apagarOperacaoNoServidor, dolarDoDia, editarOperacao, gravarFotoHoje, historicoDoAtivo, incluirOperacao } from "@/app/portfolio/acoes";
import { dataBR, dataHoraBR } from "@/lib/formatos";
import { chaveAtivo, listaMeses, mesAnterior, type HistoricoMensal, type PrecosMensais } from "@/lib/fechamento";
import {
  CAMPOS, LIMITE_OPERACOES, ordenar, posicoesDeOperacoes, precoCripto, totalOperacao, validarOperacao,
  type FormOperacao, type Operacao, type Tipo,
} from "@/lib/operacoes";
import {
  CLASSES, CRIPTOS, LIMITE_POSICOES, calcularCarteira, lerNumero, porcentagem, quantidade, reais,
  type Classe, type LinhaCalculada,
} from "@/lib/portfolio";
import { hojeSP, type Foto, type Movimento } from "@/lib/patrimonio";
import { Aviso } from "./Aviso";
import { Dashboard } from "./Dashboard";
import { ImportarPlanilha } from "./ImportarPlanilha";
import { useAtivos } from "./ResumoAtivos";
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
  /** Hora do preço do fim do dia; nula quando o preço é o da manhã (fonte reserva) */
  tesouroHora: string | null;
};

/** Operações de exemplo do login simulado (nada é gravado). */
function opCripto(id: string, ativo: string, data: string, q: number, usd: number, dolar: number): Operacao {
  return { id, classe: "cripto", ativo, tipo: "compra", data, quantidade: q, taxas: 0, dolar, ...precoCripto(usd, q, dolar) };
}
const EXEMPLO: Operacao[] = [
  { id: "e01", classe: "acoes", ativo: "PETR4", tipo: "compra", data: "2024-03-12", quantidade: 200, preco: 31.8, taxas: 4.9 },
  { id: "e02", classe: "acoes", ativo: "PETR4", tipo: "compra", data: "2025-02-10", quantidade: 100, preco: 32.6, taxas: 4.9 },
  { id: "e03", classe: "acoes", ativo: "VALE3", tipo: "compra", data: "2024-05-06", quantidade: 150, preco: 61.4, taxas: 4.9 },
  { id: "e04", classe: "acoes", ativo: "ITUB4", tipo: "compra", data: "2023-08-21", quantidade: 250, preco: 29.9, taxas: 4.9 },
  { id: "e05", classe: "acoes", ativo: "ITUB4", tipo: "venda", data: "2025-10-14", quantidade: 50, preco: 38.2, taxas: 4.9 },
  opCripto("e06", "BTC", "2024-11-18", 0.03, 2745, 5.78),
  opCripto("e07", "BTC", "2025-06-02", 0.0225, 2362.5, 5.66),
  opCripto("e08", "ETH", "2025-01-13", 0.8, 2560, 6.1),
  { id: "e09", classe: "tesouro", ativo: "Tesouro Selic|2029-03-01", tipo: "compra", data: "2025-03-10", quantidade: 1.5, preco: 16480, taxas: 0 },
  { id: "e10", classe: "tesouro", ativo: "Tesouro IPCA+|2040-08-15", tipo: "compra", data: "2024-07-01", quantidade: 6.2, preco: 1410, taxas: 0 },
  { id: "e11", classe: "etfs", ativo: "BOVA11", tipo: "compra", data: "2024-02-05", quantidade: 160, preco: 158.3, taxas: 0 },
  { id: "e12", classe: "etfs", ativo: "BOVA11", tipo: "venda", data: "2025-08-11", quantidade: 40, preco: 168.9, taxas: 0 },
  { id: "e13", classe: "etfs", ativo: "IVVB11", tipo: "compra", data: "2025-04-22", quantidade: 40, preco: 365, taxas: 0 },
];

/**
 * Só no login simulado: fechamentos mensais inventados para mostrar o gráfico (o gráfico diz "Dados de exemplo").
 * Cada ativo sai do preço da primeira compra e chega à cotação de hoje por um caminho aleatório, sempre o mesmo.
 */
function historicoDeExemplo(ops: Operacao[], preco: (c: Classe, a: string) => number | null, hoje: string): HistoricoMensal {
  const precos: PrecosMensais = {};
  const ultimoFechado = mesAnterior(hoje.slice(0, 7));
  const vol: Record<Classe, number> = { acoes: 0.07, cripto: 0.16, tesouro: 0.012, etfs: 0.05 };
  for (const o of ordenar(ops)) {
    const k = chaveAtivo(o.classe, o.ativo);
    if (precos[k] || o.tipo !== "compra") continue;
    const meses = listaMeses(o.data.slice(0, 7), ultimoFechado);
    const p0 = o.preco;
    const p1 = preco(o.classe, o.ativo) ?? p0;
    let semente = [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
    const aleatorio = () => ((semente = (semente * 48271) % 2147483647) / 2147483647);
    const passos = meses.map(() => (aleatorio() - 0.5) * 2 * vol[o.classe]);
    let acum = 0;
    const caminho = passos.map((x) => (acum += x));
    const n = Math.max(1, meses.length);
    precos[k] = Object.fromEntries(meses.map((m, i) => {
      const t = (i + 1) / (n + 1);
      return [m, p0 * (p1 / p0) ** t * Math.exp(caminho[i] - t * acum)];
    }));
  }
  return { precos, fimDeMes: {} };
}

const juntar = (h: HistoricoMensal, novo: HistoricoMensal): HistoricoMensal => {
  const precos = { ...h.precos };
  for (const [k, serie] of Object.entries(novo.precos)) precos[k] = { ...precos[k], ...serie };
  return { precos, fimDeMes: { ...h.fimDeMes, ...novo.fimDeMes } };
};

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
/** Formulário de operação: nova (pode vir com ativo e tipo) ou edição de uma operação registrada. */
type NovaOp = { classe: Classe; ativo?: string; tipo?: Tipo; editar?: Operacao };
type AtivoSel = { classe: Classe; ativo: string };

export function Portfolio({ modo, inicial, precos, historico, mensal }: {
  modo: "real" | "simulado";
  /** Operações gravadas; nulo no login simulado (usa o exemplo). */
  inicial: Operacao[] | null;
  precos: Precos;
  /** Fotos diárias e fluxos (aportes e retiradas); nulo quando o banco ainda não tem a carteira. */
  historico: { fotos: Foto[]; movimentos: Movimento[] } | null;
  /** Fechamentos mensais dos ativos da carteira (fontes grátis); nulo no login simulado. */
  mensal?: HistoricoMensal | null;
}) {
  const { membro } = useSessao();
  const real = modo === "real";
  const [ops, setOps] = useState<Operacao[]>(() => inicial ?? EXEMPLO);
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(["dashboard"]));
  const [hist, setHist] = useState<HistoricoMensal>(() => mensal ?? { precos: {}, fimDeMes: {} });
  const [semHistorico, setSemHistorico] = useState(false);
  const [nova, setNova] = useState<NovaOp | null>(null);
  const [verOps, setVerOps] = useState<AtivoSel | null>(null);
  const [remover, setRemover] = useState<LinhaCalculada | null>(null);
  const [importar, setImportar] = useState(false);

  // Tabelas de preço
  const b3 = useMemo(() => new Map(precos.b3.map(([t, n, p, etf]) => [t, { nome: n, preco: p, etf: etf === 1 }])), [precos.b3]);
  const tesouro = useMemo(() => new Map(precos.tesouro.map(([id, n, pu]) => [id, { nome: n, preco: pu }])), [precos.tesouro]);
  const cripto = useMemo(() => new Map(CRIPTOS.map((c) => [c.simbolo, { nome: c.nome, preco: precos.cripto[c.id]?.preco ?? NaN }])), [precos.cripto]);

  const posicoes = useMemo(() => {
    const r = posicoesDeOperacoes(ops);
    return r.ok ? r.posicoes : [];
  }, [ops]);

  const nomeDe = (classe: Classe, ativo: string) =>
    classe === "tesouro" ? tesouro.get(ativo)?.nome ?? ativo.replace("|", " ") : classe === "cripto" ? cripto.get(ativo)?.nome ?? ativo : b3.get(ativo)?.nome ?? ativo;

  const calculo = useMemo(
    () =>
      calcularCarteira(posicoes, (p) => {
        if (p.classe === "acoes" || p.classe === "etfs") return b3.get(p.ativo) ?? null;
        if (p.classe === "cripto") return cripto.get(p.ativo) ?? { preco: NaN, nome: p.ativo };
        return tesouro.get(p.ativo) ?? { preco: NaN, nome: p.ativo.replace("|", " ") };
      }),
    [posicoes, b3, cripto, tesouro],
  );

  const precoDe = useCallback((classe: Classe, ativo: string): number | null => {
    const p = classe === "cripto" ? cripto.get(ativo)?.preco : classe === "tesouro" ? tesouro.get(ativo)?.preco : b3.get(ativo)?.preco;
    return p !== undefined && Number.isFinite(p) && p > 0 ? p : null;
  }, [b3, cripto, tesouro]);

  // Foto de agora, por classe: [investido, saldo]
  const hoje = hojeSP();
  const fotoHoje = useMemo<Foto>(() => {
    const f = { data: hoje } as Foto;
    for (const s of calculo.sessoes) f[s.classe] = [s.investido, s.saldo];
    return f;
  }, [calculo, hoje]);

  // Login simulado: fechamentos de exemplo para o gráfico
  const histExemplo = useMemo(() => (real ? null : historicoDeExemplo(ops, precoDe, hoje)), [real, ops, precoDe, hoje]);

  // Grava a foto de hoje (a tarefa das 19h sobrescreve com os preços de fechamento)
  useEffect(() => {
    if (!real || !historico || semHistorico) return;
    const t = setTimeout(async () => {
      const r = await gravarFotoHoje(fotoHoje);
      if (!r.ok) setSemHistorico(true);
    }, 1500);
    return () => clearTimeout(t);
  }, [real, historico, semHistorico, fotoHoje]);

  // Compra ou venda com data passada: busca os fechamentos do ativo para o gráfico (o resto da tela não espera)
  const completarHistorico = (op: Operacao) => {
    if (!real || op.data.slice(0, 7) >= hojeSP().slice(0, 7)) return;
    const k = chaveAtivo(op.classe, op.ativo);
    if (hist.precos[k]?.[op.data.slice(0, 7)] !== undefined) return;
    historicoDoAtivo(op.classe, op.ativo, op.data.slice(0, 7)).then((r) => r && setHist((h) => juntar(h, r))).catch(() => undefined);
  };

  // Total por classe para a aba Wealth. Incompleto se alguma classe com ativos estiver toda sem cotação (fonte fora)
  const { informar } = useAtivos();
  useEffect(() => {
    informar({ classes: calculo.sessoes.map((s) => ({ classe: s.classe, saldo: s.saldo })), completo: calculo.sessoes.every((s) => !s.linhas.length || s.semCotacao < s.linhas.length) });
  }, [calculo, informar]);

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

  async function salvar(form: FormOperacao): Promise<string | null> {
    const v = validarOperacao(form, existe, hojeSP());
    if (!v.ok) return Object.values(v.erros)[0] ?? "Confira os campos.";
    const d = v.dados;
    if (ops.length >= LIMITE_OPERACOES) return `Limite de ${LIMITE_OPERACOES.toLocaleString("pt-BR")} operações na carteira.`;
    const novoAtivo = !posicoes.some((p) => p.classe === d.classe && p.ativo === d.ativo);
    if (d.tipo === "compra" && novoAtivo && posicoes.length >= LIMITE_POSICOES) return `Limite de ${LIMITE_POSICOES} ativos na carteira.`;
    // Confere a venda antes de mandar (o banco confere de novo)
    const teste = posicoesDeOperacoes([...ops, { id: "teste", ...d, preco: d.preco || 1 }]);
    if (!teste.ok) return teste.erro;

    let op: Operacao;
    if (real) {
      const r = await incluirOperacao(form);
      if (!r.ok) return r.erro;
      op = r.dados;
    } else {
      let extra: Partial<Operacao> = {};
      if (d.classe === "cripto") {
        const ptax = await dolarDoDia(d.data);
        if (!ptax) return "Não consegui a cotação do dólar (PTAX) agora. Tente de novo em alguns minutos.";
        extra = { dolar: ptax.dolar, ...precoCripto(d.valor_usd!, d.quantidade, ptax.dolar) };
      }
      op = { id: `s${Date.now()}`, classe: d.classe, ativo: d.ativo, tipo: d.tipo, data: d.data, quantidade: d.quantidade, preco: d.preco, taxas: d.taxas, ...extra };
    }
    setOps((os) => [...os, op]);
    completarHistorico(op);
    return null;
  }

  /** Edita data, quantidade, preço (ou US$) e taxas; o ativo e o tipo ficam como estão. */
  async function salvarEdicao(antiga: Operacao, form: FormOperacao): Promise<string | null> {
    const f: FormOperacao = { ...form, classe: antiga.classe, ativo: antiga.ativo, tipo: antiga.tipo };
    const v = validarOperacao(f, () => true, hojeSP());
    if (!v.ok) return Object.values(v.erros)[0] ?? "Confira os campos.";
    const d = v.dados;
    // Confere a carteira com a mudança antes de mandar (o servidor confere de novo)
    const teste = posicoesDeOperacoes(ops.map((o) => (o.id === antiga.id ? { ...antiga, data: d.data, quantidade: d.quantidade, preco: d.preco || antiga.preco, taxas: d.taxas } : o)));
    if (!teste.ok) return antiga.tipo === "compra" ? "Com essa mudança, uma venda depois desta compra fica maior que a quantidade em carteira. Confira as operações." : teste.erro;

    let nova: Operacao;
    if (real) {
      const r = await editarOperacao(antiga.id, f);
      if (!r.ok) {
        const volta = r.restaurada;
        if (volta) setOps((os) => os.map((o) => (o.id === antiga.id ? volta : o)));
        return r.erro;
      }
      nova = r.dados;
    } else {
      let extra: Partial<Operacao> = {};
      if (antiga.classe === "cripto") {
        const ptax = await dolarDoDia(d.data);
        if (!ptax) return "Não consegui a cotação do dólar (PTAX) agora. Tente de novo em alguns minutos.";
        extra = { dolar: ptax.dolar, ...precoCripto(d.valor_usd!, d.quantidade, ptax.dolar) };
      }
      nova = { ...antiga, data: d.data, quantidade: d.quantidade, preco: d.preco, taxas: d.taxas, ...extra };
    }
    setOps((os) => os.map((o) => (o.id === antiga.id ? nova : o)));
    completarHistorico(nova);
    return null;
  }

  async function apagarOp(op: Operacao): Promise<string | null> {
    const resto = ops.filter((o) => o.id !== op.id);
    if (!posicoesDeOperacoes(resto).ok) return "Não dá para apagar esta compra: as vendas depois dela ficariam maiores que a quantidade em carteira. Apague a venda primeiro.";
    if (real) {
      const r = await apagarOperacaoNoServidor(op.id, op.classe, op.ativo);
      if (!r.ok) return r.erro;
    }
    setOps(resto);
    return null;
  }

  async function apagarAtivo(l: LinhaCalculada): Promise<string | null> {
    if (real) {
      const r = await apagarAtivoNoServidor(l.classe, l.ativo);
      if (!r.ok) return r.erro;
    }
    setOps((os) => os.filter((o) => !(o.classe === l.classe && o.ativo === l.ativo)));
    return null;
  }

  const t = calculo.total;
  const opsDoAtivo = verOps ? ordenar(ops.filter((o) => o.classe === verOps.classe && o.ativo === verOps.ativo)).reverse() : [];
  const posDoAtivo = verOps ? calculo.sessoes.flatMap((s) => s.linhas).find((l) => l.classe === verOps.classe && l.ativo === verOps.ativo) : undefined;
  return (
    <div className="pf">
      {!real && <p className="note" style={{ margin: "0 0 14px" }}>Login simulado: carteira de exemplo, nada é gravado.</p>}
      <div className="pf-topo">
        <button type="button" className="ghostbtn-claro pf-importar" onClick={() => setImportar(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Importar planilha
        </button>
      </div>

      <section className={`pf-sessao${abertas.has("dashboard") ? " aberta" : ""}`}>
        <Barra id="dashboard" titulo="Dashboard" detalhe={`${posicoes.length} ${posicoes.length === 1 ? "ativo" : "ativos"}`} investido={t.investido} saldo={t.saldo} variacao={t.variacao} aberta={abertas.has("dashboard")} aoClicar={() => alternar("dashboard")} />
        {abertas.has("dashboard") && (
          <div className="pf-corpo" id="pf-dashboard">
            {real && !historico ? (
              <p className="err" role="alert">O histórico ainda não está disponível. (Administrador: rode o SQL <code>supabase/migracoes/0005_carteira_anonima.sql</code> no Supabase.)</p>
            ) : (
              <Dashboard
                ops={ops}
                historico={histExemplo ?? hist}
                atual={precoDe}
                fotoHoje={fotoHoje}
                exemplo={!real}
              />
            )}
          </div>
        )}
      </section>

      {calculo.sessoes.map((s) => {
        const c = CLASSES.find((x) => x.id === s.classe)!;
        const aberta = abertas.has(s.classe);
        const atualizado =
          s.classe === "tesouro" ? (precos.tesouroData ? (precos.tesouroHora ? `${dataBR(precos.tesouroData)}, ${precos.tesouroHora.replace(":", "h")}` : `manhã de ${dataBR(precos.tesouroData)} (o do fim do dia não estava disponível)`) : null)
          : s.classe === "cripto" ? (precos.criptoEm ? `consultado em ${dataHoraBR(precos.criptoEm)}` : null)
          : precos.b3Em ? `consultado em ${dataHoraBR(precos.b3Em)}` : null;
        return (
          <section key={s.classe} className={`pf-sessao${aberta ? " aberta" : ""}`}>
            <Barra id={s.classe} titulo={c.titulo} detalhe={`${s.linhas.length} ${s.linhas.length === 1 ? "ativo" : "ativos"}`} investido={s.investido} saldo={s.saldo} variacao={s.variacao} aberta={aberta} aoClicar={() => alternar(s.classe)} />
            {aberta && (
              <div className="pf-corpo" id={`pf-${s.classe}`}>
                <div className="pf-barra-acoes">
                  <button type="button" className="pf-add" onClick={() => setNova({ classe: s.classe })}>+ Nova operação</button>
                  <p className="pf-fonte">
                    Preço atual: {s.classe === "cripto" ? <>dados de <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">CoinGecko</a>, em reais</> : c.fonte}
                    {atualizado ? ` · ${atualizado}` : " · fonte indisponível no momento"}
                  </p>
                </div>
                {s.linhas.length ? (
                  <Tabela linhas={s.linhas} classe={s.classe} investido={s.investido} saldo={s.saldo} variacao={s.variacao} totalCarteira={t.saldo}
                    contar={(l) => ops.filter((o) => o.classe === l.classe && o.ativo === l.ativo).length}
                    lancamentos={(l) => ordenar(ops.filter((o) => o.classe === l.classe && o.ativo === l.ativo))}
                    aoNovaOp={(l) => setNova({ classe: l.classe, ativo: l.ativo })}
                    aoEditar={(o) => setNova({ classe: o.classe, ativo: o.ativo, tipo: o.tipo, editar: o })}
                    aoApagar={apagarOp}
                    aoVerOps={(l) => setVerOps({ classe: l.classe, ativo: l.ativo })} aoRemover={setRemover} />
                ) : (
                  <p className="pf-vazio">Nenhum ativo de {c.titulo} ainda. Clique em <strong>+ Nova operação</strong> e registre sua primeira compra.</p>
                )}
                {s.semCotacao > 0 && <p className="note">Sem cotação agora para {s.semCotacao === 1 ? "1 ativo" : `${s.semCotacao} ativos`}: o saldo usa o preço médio até a fonte voltar.</p>}
              </div>
            )}
          </section>
        );
      })}

      <p className="note" style={{ marginTop: 18 }}>
        Conteúdo informativo, não é recomendação de investimento. O preço médio segue a regra das corretoras e da Receita (compras com taxas entram no custo; vendas não mudam o preço médio). Os preços têm atraso e o valor real de venda pode ser diferente.
      </p>

      {verOps && (
        <ListaOperacoes
          classe={verOps.classe}
          nome={verOps.classe === "tesouro" ? nomeDe(verOps.classe, verOps.ativo) : verOps.ativo}
          ops={opsDoAtivo}
          posicao={posDoAtivo}
          aoFechar={() => setVerOps(null)}
          aoNova={() => { setNova({ classe: verOps.classe, ativo: verOps.ativo }); setVerOps(null); }}
          aoEditar={(o) => { setNova({ classe: o.classe, ativo: o.ativo, tipo: o.tipo, editar: o }); setVerOps(null); }}
          aoApagar={apagarOp}
        />
      )}
      {nova && (
        <FormOp
          nova={nova}
          b3={precos.b3}
          tesouro={precos.tesouro}
          nomeAtivo={nova.ativo ? (nova.classe === "tesouro" ? nomeDe(nova.classe, nova.ativo) : nova.ativo) : null}
          temNaCarteira={(classe, ativo) => {
            // Na edição, a quantidade em carteira não conta a própria operação
            const sem = nova.editar ? posicoesDeOperacoes(ops.filter((o) => o.id !== nova.editar!.id)) : null;
            return ((sem && sem.ok ? sem.posicoes : posicoes).find((p) => p.classe === classe && p.ativo === ativo)?.quantidade) ?? 0;
          }}
          aoFechar={() => setNova(null)}
          aoSalvar={async (form) => {
            const erro = nova.editar ? await salvarEdicao(nova.editar, form) : await salvar(form);
            if (!erro) setNova(null);
            return erro;
          }}
        />
      )}
      {importar && (
        <ImportarPlanilha
          real={real}
          ops={ops}
          existe={existe}
          titulosTesouro={precos.tesouro.map(([id]) => id)}
          nomeDe={nomeDe}
          aoImportarSimulado={(novas) => setOps((os) => [...os, ...novas])}
          aoFechar={() => setImportar(false)}
        />
      )}
      {remover && <ConfirmarRemocao linha={remover} operacoes={ops.filter((o) => o.classe === remover.classe && o.ativo === remover.ativo).length} aoFechar={() => setRemover(null)} aoConfirmar={async () => { const e = await apagarAtivo(remover); if (!e) setRemover(null); return e; }} />}
    </div>
  );
}

function Chg({ v }: { v: number | null }) {
  if (v === null) return <span className="pf-sem">—</span>;
  return <span className={`chg ${v >= 0 ? "up" : "down"}`}>{v >= 0 ? "▲" : "▼"} {porcentagem(Math.abs(v), false)}</span>;
}

/**
 * Variação em % com o valor em reais (valor atual − valor pago) num balão ao passar o cursor
 * ou ao tocar (no celular). Dentro de um botão (barra da sessão), não recebe foco próprio.
 */
function ChgValor({ v, valor, focavel = true }: { v: number | null; valor: number | null; focavel?: boolean }) {
  if (v === null) return <span className="pf-sem">—</span>;
  if (valor === null || !Number.isFinite(valor)) return <Chg v={v} />;
  const texto = `${valor > 0.004 ? "+" : valor < -0.004 ? "−" : ""}${reais(Math.abs(valor))}`;
  return (
    <span className="pf-var" tabIndex={focavel ? 0 : undefined}>
      <Chg v={v} />
      <span className={`pf-var-dica ${valor >= 0 ? "up" : "down"}`}>
        <b>{texto}</b>
        <small>valor atual − valor pago</small>
      </span>
    </span>
  );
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
        <span><small>Variação</small><ChgValor v={variacao} valor={variacao === null ? null : saldo - investido} focavel={false} /></span>
      </span>
      <svg className="pf-seta" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

const COLUNAS: { id: Ordem["coluna"] | "data"; rotulo: string; num: boolean }[] = [
  { id: "ativo", rotulo: "Ativo", num: false },
  { id: "data", rotulo: "Data", num: false },
  { id: "quantidade", rotulo: "Quant.", num: true },
  { id: "preco_medio", rotulo: "Preço médio", num: true },
  { id: "precoAtual", rotulo: "Preço atual", num: true },
  { id: "variacao", rotulo: "Variação", num: true },
  { id: "saldo", rotulo: "Saldo atual", num: true },
  { id: "pct", rotulo: "% da carteira", num: true },
];

const ICONE = {
  mais: "M12 5v14M5 12h14",
  lista: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  lixo: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  lapis: "M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3",
};
function Icone({ d }: { d: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Tabela({ linhas, classe, investido, saldo, variacao, totalCarteira, contar, lancamentos, aoNovaOp, aoEditar, aoApagar, aoVerOps, aoRemover }: {
  linhas: LinhaCalculada[]; classe: Classe; investido: number; saldo: number; variacao: number | null; totalCarteira: number;
  contar: (l: LinhaCalculada) => number;
  /** Compras e vendas do ativo, da mais antiga para a mais recente: uma linha cada, embaixo do ativo. */
  lancamentos: (l: LinhaCalculada) => Operacao[];
  aoNovaOp: (l: LinhaCalculada) => void; aoEditar: (o: Operacao) => void; aoApagar: (o: Operacao) => Promise<string | null>;
  aoVerOps: (l: LinhaCalculada) => void; aoRemover: (l: LinhaCalculada) => void;
}) {
  const [ordem, setOrdem] = useState<Ordem>({ coluna: "saldo", desc: true });
  // Lançamentos de cada ativo começam recolhidos; um clique no ativo mostra
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const alternar = (id: string) => setAbertos((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erroLanc, setErroLanc] = useState<{ id: string; msg: string } | null>(null);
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
            {COLUNAS.map((c) => {
              const id = c.id;
              if (id === "data") return <th key={id}><span className="pf-th">{c.rotulo}</span></th>;
              return (
                <th key={id} className={c.num ? "num" : undefined} aria-sort={ordem.coluna === id ? (ordem.desc ? "descending" : "ascending") : undefined}>
                  <button type="button" onClick={() => setOrdem((o) => ({ coluna: id, desc: o.coluna === id ? !o.desc : c.num }))}>
                    {c.rotulo}
                    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </th>
              );
            })}
            <th><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((l) => {
            const aberto = abertos.has(l.id);
            const nomeAtivo = classe === "tesouro" ? l.nome : l.ativo;
            return (
            <Fragment key={l.id}>
            <tr className={`pf-linha-ativo${aberto ? " aberto" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a, .pf-var")) alternar(l.id); }}>
              <td className="pf-ativo">
                <button type="button" className="pf-abrir" aria-expanded={aberto} onClick={() => alternar(l.id)} title={aberto ? "Ocultar lançamentos" : "Ver lançamentos"}>
                  <svg className="pf-abrir-seta" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <span>
                    {classe === "tesouro" ? <b>{l.nome}</b> : <><b>{l.ativo}</b><small>{l.nome !== l.ativo ? l.nome : ""}</small></>}
                    <span className="sr-only">{aberto ? ", ocultar lançamentos" : `, ver ${contar(l)} ${contar(l) === 1 ? "lançamento" : "lançamentos"}`}</span>
                  </span>
                </button>
              </td>
              <td />
              <td className="num">{quantidade(l.quantidade, classe)}</td>
              <td className="num">{reais(l.preco_medio)}</td>
              <td className="num">{l.precoAtual === null ? <span className="pf-sem" title="Sem cotação agora">—</span> : reais(l.precoAtual)}</td>
              <td className="num"><ChgValor v={l.variacao} valor={l.precoAtual === null ? null : l.saldo - l.investido} /></td>
              <td className="num"><b>{reais(l.saldo)}</b></td>
              <td className="num">{porcentagem(l.pctCarteira, false)}</td>
              <td className="pf-botoes">
                <button type="button" onClick={() => aoNovaOp(l)} aria-label={`Nova operação de ${classe === "tesouro" ? l.nome : l.ativo}`} title="Nova operação"><Icone d={ICONE.mais} /></button>
                <button type="button" className="pf-ops" onClick={() => aoVerOps(l)} aria-label={`Operações de ${classe === "tesouro" ? l.nome : l.ativo} (${contar(l)})`} title="Operações">
                  <Icone d={ICONE.lista} /><span aria-hidden="true">{contar(l)}</span>
                </button>
                <button type="button" onClick={() => aoRemover(l)} aria-label={`Remover ${classe === "tesouro" ? l.nome : l.ativo}`} title="Remover"><Icone d={ICONE.lixo} /></button>
              </td>
            </tr>
            {aberto && lancamentos(l).map((o) => (
              <Fragment key={o.id}>
              <tr className={`pf-lanc ${o.tipo}`}>
                <td className="pf-lanc-tipo">
                  <span className="sr-only">{classe === "tesouro" ? l.nome : l.ativo}: </span>
                  <span className={`pf-tag ${o.tipo}`}>{o.tipo === "compra" ? "Compra" : "Venda"}</span>
                </td>
                <td className="pf-lanc-data">{dataBR(o.data)}</td>
                <td className="num">{o.tipo === "venda" ? "−" : ""}{quantidade(o.quantidade, classe)}</td>
                <td className="num" title={o.tipo === "compra" ? "Preço pago na compra" : "Preço recebido na venda"}>{reais(o.preco)}</td>
                <td />
                <td className="num">{o.tipo === "compra" && l.precoAtual !== null && o.preco > 0 ? <ChgValor v={l.precoAtual / o.preco - 1} valor={o.quantidade * (l.precoAtual - o.preco)} /> : null}</td>
                <td /><td />
                <td className="pf-botoes">
                  {confirmar === o.id ? (
                    <span className="pf-confirma">
                      Apagar?
                      <button type="button" className="sim" disabled={apagando} onClick={async () => {
                        setApagando(true);
                        const e = await aoApagar(o);
                        setApagando(false);
                        setConfirmar(null);
                        setErroLanc(e ? { id: o.id, msg: e } : null);
                      }}>Sim</button>
                      <button type="button" onClick={() => setConfirmar(null)}>Não</button>
                    </span>
                  ) : (
                    <>
                      <button type="button" onClick={() => aoEditar(o)} aria-label={`Editar ${o.tipo} de ${dataBR(o.data)} de ${nomeAtivo}`} title="Editar lançamento"><Icone d={ICONE.lapis} /></button>
                      <button type="button" onClick={() => { setConfirmar(o.id); setErroLanc(null); }} aria-label={`Apagar ${o.tipo} de ${dataBR(o.data)} de ${nomeAtivo}`} title="Apagar lançamento"><Icone d={ICONE.lixo} /></button>
                    </>
                  )}
                </td>
              </tr>
              {erroLanc?.id === o.id && (
                <tr className="pf-lanc-erro"><td colSpan={9}><p className="err" role="alert">{erroLanc.msg}</p></td></tr>
              )}
              </Fragment>
            ))}
            </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            <td />
            <td colSpan={2} className="num"><small>investido</small> {reais(investido)}</td>
            <td />
            <td className="num"><ChgValor v={variacao} valor={variacao === null ? null : saldo - investido} /></td>
            <td className="num"><b>{reais(saldo)}</b></td>
            <td className="num">{porcentagem(totalCarteira > 0 ? saldo / totalCarteira : 0, false)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Número para o campo do formulário: vírgula decimal e sem ponto de milhar ("1234,5"). */
const numeroCampo = (v: number, min: number, max: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: false });

function FormOp({ nova, b3, tesouro, nomeAtivo, temNaCarteira, aoFechar, aoSalvar }: {
  nova: NovaOp; b3: Precos["b3"]; tesouro: Precos["tesouro"]; nomeAtivo: string | null;
  temNaCarteira: (classe: Classe, ativo: string) => number;
  aoFechar: () => void; aoSalvar: (f: FormOperacao) => Promise<string | null>;
}) {
  const { classe } = nova;
  const c = CLASSES.find((x) => x.id === classe)!;
  const campos = CAMPOS[classe];
  const idLista = useId();
  const hoje = hojeSP();
  const ed = nova.editar;
  const [form, setForm] = useState<FormOperacao>(() =>
    ed
      ? {
          classe, ativo: ed.ativo, tipo: ed.tipo, data: ed.data,
          quantidade: numeroCampo(ed.quantidade, 0, 8),
          preco: classe === "cripto" ? "" : numeroCampo(ed.preco, 2, 8),
          taxas: ed.taxas ? numeroCampo(ed.taxas, 2, 2) : "",
          valor_usd: classe === "cripto" && ed.preco_usd ? numeroCampo(Math.round(ed.preco_usd * ed.quantidade * 100) / 100, 2, 2) : "",
        }
      : { classe, ativo: nova.ativo ?? "", tipo: nova.tipo ?? "compra", data: hoje, quantidade: "", preco: "", taxas: "", valor_usd: "" },
  );
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [ptax, setPtax] = useState<{ data: string; dolar: number } | null | "carregando">(null);
  const sugestoes = useMemo(() => (classe === "etfs" ? b3.filter((x) => x[3] === 1) : classe === "acoes" ? b3.filter((x) => x[3] === 0) : []), [b3, classe]);

  // Cripto: busca o dólar PTAX do dia escolhido para mostrar o valor em reais antes de salvar
  useEffect(() => {
    if (!campos.dolar || !/^\d{4}-\d{2}-\d{2}$/.test(form.data) || form.data > hoje) return;
    let vivo = true;
    setPtax("carregando");
    const t = setTimeout(async () => {
      const r = await dolarDoDia(form.data).catch(() => null);
      if (vivo) setPtax(r);
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [campos.dolar, form.data, hoje]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(await aoSalvar(form));
    setSalvando(false);
  }
  const muda = (k: keyof FormOperacao) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const q = lerNumero(form.quantidade);
  const p = lerNumero(form.preco);
  const tx = form.taxas.trim() ? lerNumero(form.taxas) : 0;
  const usd = lerNumero(form.valor_usd);
  const ativoNorm = classe === "tesouro" ? form.ativo : form.ativo.toUpperCase();
  const tem = ativoNorm ? temNaCarteira(classe, ativoNorm) : 0;
  const venda = form.tipo === "venda";

  let resumo: React.ReactNode = null;
  if (campos.dolar) {
    if (ptax === "carregando") resumo = "Buscando o dólar PTAX do dia…";
    else if (ptax === null) resumo = form.data ? "Dólar PTAX indisponível agora; o valor em reais é calculado ao salvar." : null;
    else {
      const emReais = Number.isFinite(usd) && usd > 0 ? usd * ptax.dolar : null;
      resumo = (
        <>
          Dólar PTAX de {dataBR(ptax.data)}: <b>{ptax.dolar.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}</b>
          {emReais !== null && <> · Em reais: <b>{reais(emReais)}</b></>}
          {emReais !== null && q > 0 && <> · Preço por moeda: <b>{reais(emReais / q)}</b></>}
        </>
      );
    }
  } else if (Number.isFinite(q) && q > 0 && Number.isFinite(p) && p > 0) {
    resumo = <>Total da operação: <b>{reais(totalOperacao({ tipo: form.tipo, quantidade: q, preco: p, taxas: Number.isFinite(tx) ? tx : 0 }))}</b>{campos.taxas && Number.isFinite(tx) && tx > 0 ? (venda ? " (valor líquido, já sem as taxas)" : " (com as taxas)") : ""}</>;
  }

  return (
    <Aviso titulo={ed ? `Editar ${ed.tipo} · ${nomeAtivo ?? ed.ativo}` : nomeAtivo ? `Nova operação · ${nomeAtivo}` : `Nova operação em ${c.titulo}`} aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        <fieldset className="pf-tipo">
          <legend className="sr-only">Tipo de operação</legend>
          {(["compra", "venda"] as Tipo[]).map((t) => (
            <label key={t} className={form.tipo === t ? "ativo" : undefined}>
              <input type="radio" name="pf-tipo" value={t} checked={form.tipo === t} disabled={Boolean(ed) && form.tipo !== t} onChange={() => setForm((f) => ({ ...f, tipo: t }))} {...(t === "compra" && nomeAtivo && !ed ? { "data-foco": true } : {})} />
              {t === "compra" ? "Compra" : "Venda"}
            </label>
          ))}
        </fieldset>
        {!nomeAtivo && (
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
                {tesouro.map(([id, nome]) => <option key={id} value={id}>{/vence em/.test(nome) ? nome : `${nome} · vence em ${dataBR(id.split("|")[1])}`}</option>)}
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
        <div className="pf-linha">
          <div className="field">
            <label htmlFor="pf-data">Data</label>
            <input id="pf-data" type="date" value={form.data} max={hoje} min="1990-01-01" onChange={muda("data")} {...(ed ? { "data-foco": true } : {})} />
          </div>
          <div className="field">
            <label htmlFor="pf-qtd">Quantidade</label>
            <input id="pf-qtd" value={form.quantidade} onChange={muda("quantidade")} inputMode="decimal" placeholder={classe === "cripto" ? "0,0525" : classe === "tesouro" ? "1,50" : "100"} />
          </div>
        </div>
        {venda && ativoNorm && <p className="pf-dica">Você tem {quantidade(tem, classe)} em carteira hoje.</p>}
        {campos.dolar ? (
          <div className="field">
            <label htmlFor="pf-usd">{venda ? "Valor total recebido (US$)" : "Valor total pago (US$)"}</label>
            <input id="pf-usd" value={form.valor_usd} onChange={muda("valor_usd")} inputMode="decimal" placeholder="2.745,00" />
          </div>
        ) : (
          <div className={campos.taxas ? "pf-linha" : undefined}>
            <div className="field">
              <label htmlFor="pf-preco">Preço unitário (R$)</label>
              <input id="pf-preco" value={form.preco} onChange={muda("preco")} inputMode="decimal" placeholder={classe === "tesouro" ? "16.480,00" : "32,10"} />
            </div>
            {campos.taxas && (
              <div className="field">
                <label htmlFor="pf-taxas">Taxas (R$) <small>opcional</small></label>
                <input id="pf-taxas" value={form.taxas} onChange={muda("taxas")} inputMode="decimal" placeholder="0,00" />
              </div>
            )}
          </div>
        )}
        {campos.taxas && <p className="pf-dica">Corretagem, emolumentos e outras taxas da nota. {venda ? "Na venda, são descontadas do valor recebido." : "Na compra, entram no preço médio."}</p>}
        {resumo && <p className="pf-total" aria-live="polite">{resumo}</p>}
        {campos.dolar && <p className="pf-dica">Convertido para reais pelo dólar PTAX de venda do Banco Central na data da operação (fim de semana e feriado usam o último dia útil).</p>}
        {ed && <p className="pf-dica">Na edição, o ativo e o tipo da operação não mudam. Para trocar, apague e registre de novo.</p>}
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes">
          <button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn" style={{ height: 46 }} disabled={salvando}>{salvando ? "Salvando…" : ed ? "Salvar alterações" : venda ? "Registrar venda" : "Registrar compra"}</button>
        </div>
      </form>
    </Aviso>
  );
}

function ListaOperacoes({ classe, nome, ops, posicao, aoFechar, aoNova, aoEditar, aoApagar }: {
  classe: Classe; nome: string; ops: Operacao[]; posicao: LinhaCalculada | undefined;
  aoFechar: () => void; aoNova: () => void; aoEditar: (o: Operacao) => void; aoApagar: (o: Operacao) => Promise<string | null>;
}) {
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campos = CAMPOS[classe];
  return (
    <Aviso largo titulo={`Operações · ${nome}`} aoFechar={aoFechar}>
      <p className="pf-pos">
        {posicao ? <>Posição: <b>{quantidade(posicao.quantidade, classe)}</b> · Preço médio <b>{reais(posicao.preco_medio)}</b> · Investido <b>{reais(posicao.investido)}</b></> : "Sem posição em carteira."}
      </p>
      <div className="pf-tabela pf-ops-tabela">
        <table>
          <thead>
            <tr>
              <th><span>Data</span></th><th><span>Tipo</span></th><th className="num"><span>Quant.</span></th>
              {campos.dolar ? <><th className="num"><span>Preço (US$)</span></th><th className="num"><span>Dólar</span></th></> : null}
              <th className="num"><span>Preço (R$)</span></th>
              {campos.taxas && <th className="num"><span>Taxas</span></th>}
              <th className="num"><span>Total (R$)</span></th>
              <th><span className="sr-only">Editar ou apagar</span></th>
            </tr>
          </thead>
          <tbody>
            {ops.map((o) => (
              <tr key={o.id}>
                <td>{dataBR(o.data)}</td>
                <td><span className={`pf-tag ${o.tipo}`}>{o.tipo === "compra" ? "Compra" : "Venda"}</span></td>
                <td className="num">{quantidade(o.quantidade, classe)}</td>
                {campos.dolar ? <>
                  <td className="num">{o.preco_usd ? `US$ ${o.preco_usd.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}</td>
                  <td className="num">{o.dolar ? o.dolar.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : "—"}</td>
                </> : null}
                <td className="num">{reais(o.preco)}</td>
                {campos.taxas && <td className="num">{reais(o.taxas)}</td>}
                <td className="num"><b>{reais(totalOperacao(o))}</b></td>
                <td className="pf-botoes">
                  {confirmar === o.id ? (
                    <span className="pf-confirma">
                      Apagar?
                      <button type="button" className="sim" disabled={ocupado} onClick={async () => { setOcupado(true); const e = await aoApagar(o); setErro(e); setOcupado(false); if (!e) setConfirmar(null); }}>Sim</button>
                      <button type="button" onClick={() => { setConfirmar(null); setErro(null); }}>Não</button>
                    </span>
                  ) : (
                    <>
                      <button type="button" onClick={() => aoEditar(o)} aria-label={`Editar ${o.tipo} de ${dataBR(o.data)}`} title="Editar operação"><Icone d={ICONE.lapis} /></button>
                      <button type="button" onClick={() => { setConfirmar(o.id); setErro(null); }} aria-label={`Apagar ${o.tipo} de ${dataBR(o.data)}`} title="Apagar operação"><Icone d={ICONE.lixo} /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {erro && <p className="err" role="alert" style={{ marginTop: 12 }}>{erro}</p>}
      <div className="botoes">
        <button type="button" className="ghostbtn-claro" onClick={aoFechar}>Fechar</button>
        <button type="button" className="btn" style={{ height: 46 }} onClick={aoNova} data-foco>+ Nova operação</button>
      </div>
    </Aviso>
  );
}

function ConfirmarRemocao({ linha, operacoes, aoFechar, aoConfirmar }: { linha: LinhaCalculada; operacoes: number; aoFechar: () => void; aoConfirmar: () => Promise<string | null> }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const nome = linha.classe === "tesouro" ? linha.nome : linha.ativo;
  return (
    <Aviso perigoso titulo={`Remover ${nome}?`} aoFechar={aoFechar}>
      <p>O ativo sai da sua carteira no portal, com {operacoes === 1 ? "a operação registrada" : `as ${operacoes} operações registradas`}. Isso não mexe em nada na sua corretora.</p>
      <p className="note" style={{ margin: "0 0 4px" }}>Se você vendeu, prefira registrar uma <b>venda</b>: assim o histórico fica certo.</p>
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
