"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { apagarAno, apagarItem, guardarMes, salvarAno, salvarItem } from "@/app/portfolio/acoes-wealth";
import { dataBR } from "@/lib/formatos";
import { CLASSES, lerNumero, porcentagem, reais } from "@/lib/portfolio";
import {
  anoAAno, BLOCOS, CAMPOS_TOTAIS, calcularTotais, classeDivida, CLASSES_DIVIDA, dividaHoje, emReais, financiamentosDoBem, formVazio, lerTotais, liquido, mesAMes,
  nomeItem, NOME_TIPO, oQueMudou, PAISES, paraForm, proximoNum, rotuloSub, SUBS, temBem, temCompra, totalBens, validarItem, valorHoje,
  type Bloco, type Fechamento, type FormItem, type Item, type LinhaAno, type TipoItem, type Totais,
} from "@/lib/wealth";
import { Aviso } from "./Aviso";
import { useAtivos } from "./ResumoAtivos";
import { BotaoLogin, useSessao } from "./Sessao";

const sinal = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${reais(Math.abs(v))}`;
const naMoeda = (v: number, m: "BRL" | "USD") => (m === "USD" ? `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : reais(v));
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const mesCurto = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`;
const mesBR = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const compacto = (v: number) => {
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  const n = (x: number, d: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: d });
  return a >= 1e6 ? `${s}R$ ${n(a / 1e6, 2)} mi` : a >= 1e3 ? `${s}R$ ${n(a / 1e3, 0)} mil` : `${s}R$ ${n(a, 0)}`;
};

const INCLUIR: Record<TipoItem, string> = {
  renda_fixa: "+ Incluir aplicação", conta: "+ Incluir conta", imovel: "+ Incluir imóvel", veiculo: "+ Incluir veículo",
  previdencia: "+ Incluir plano ou FGTS", empresa: "+ Incluir empresa ou valor a receber", divida: "+ Incluir dívida",
};

/** Itens de exemplo do login simulado (nada é gravado). */
function exemplo(hoje: string): { itens: Item[]; fechamentos: Fechamento[] } {
  const cria = (id: string, tipo: TipoItem, f: Partial<FormItem>): Item => {
    const r = validarItem({ ...formVazio(tipo, hoje), ...f }, hoje);
    if (!r.ok) throw new Error(r.erro);
    return { ...r.dados, id, num: 1, dolar: 5.5 };
  };
  const a = Number(hoje.slice(0, 4));
  const T = (investimentos: number, conta: number, imovel: number, veiculo: number, previdencia: number, empresa: number, dividas: number): Totais => ({ investimentos, conta, imovel, veiculo, previdencia, empresa, dividas });
  return {
    itens: [
      cria("w1", "renda_fixa", { valor: "45.000" }),
      cria("w2", "conta", { valor: "6.900" }), { ...cria("w3", "conta", { valor: "1.000", moeda: "USD", pais: "Estados Unidos" }), num: 2 },
      cria("w4", "imovel", { valor: "500.000", compra: "380.000", aquisicao: "2019-03-15" }), cria("w5", "veiculo", { valor: "78.000", compra: "95.000", aquisicao: "2023-05-10" }),
      cria("w6", "previdencia", { sub: "vgbl", valor: "38.000" }), { ...cria("w7", "previdencia", { sub: "fgts", valor: "26.000" }), num: 2 }, cria("w8", "empresa", { valor: "30.000", aquisicao: "2021-02-01" }),
      cria("w9", "divida", { sub: "fin_imovel", valor: "200.000", juros: "0,8", faltam: "240", sistema: "sac", bem: "w4" }),
      { ...cria("wa", "divida", { sub: "fin_veiculo", valor: "18.000", juros: "1,5", faltam: "20", bem: "w5" }), num: 2 },
      cria("wb", "divida", { sub: "emp_consignado", valor: "8.000", juros: "1,8", faltam: "24" }), cria("wc", "divida", { sub: "cartao", valor: "1.500", parcelados: [{ parcela: "300", faltam: "6" }] }),
    ],
    fechamentos: [
      { mes: `${a - 2}-12`, manual: true, totais: T(120000, 8500, 455000, 90000, 43000, 20000, 246000) },
      { mes: `${a - 1}-12`, manual: false, totais: T(150000, 9900, 480000, 84000, 52500, 22000, 238000) },
    ],
  };
}

export function Wealth({ modo, inicial, dolar, dolarEm, hoje }: {
  modo: "real" | "simulado"; inicial: { itens: Item[]; fechamentos: Fechamento[] } | null; dolar: number | null; dolarEm: string | null; hoje: string;
}) {
  const { membro } = useSessao();
  const { resumo } = useAtivos();
  const real = modo === "real";
  const [{ itens, fechamentos }, setDados] = useState(() => inicial ?? (real ? { itens: [], fechamentos: [] } : exemplo(hoje)));
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set());
  const [form, setForm] = useState<{ item: Item | null; inicio: FormItem } | null>(null);
  const [apagar, setApagar] = useState<Item | null>(null);
  const [anoForm, setAnoForm] = useState<LinhaAno | "novo" | null>(null);
  const [visao, setVisao] = useState<"ano" | "mes">("ano");

  const t = useMemo(() => calcularTotais(itens, resumo, hoje, dolar), [itens, resumo, hoje, dolar]);
  const temAlgo = itens.length > 0 || t.investimentos > 0;
  const anos = useMemo(() => anoAAno(fechamentos, temAlgo ? t : null, hoje), [fechamentos, t, temAlgo, hoje]);
  const meses = useMemo(() => mesAMes(fechamentos, temAlgo ? t : null, hoje), [fechamentos, t, temAlgo, hoje]);

  // Guarda o mês atual pouco depois de abrir ou mudar algo. Só com itens na Wealth e com os preços da carteira completos.
  const ultimo = useRef("");
  useEffect(() => {
    if (!real || !itens.length || !resumo?.completo) return;
    const chave = JSON.stringify(t);
    if (ultimo.current === chave) return;
    const id = setTimeout(() => { ultimo.current = chave; void guardarMes(t).catch(() => { ultimo.current = ""; }); }, 2500);
    return () => clearTimeout(id);
  }, [real, itens.length, resumo?.completo, t]);

  if (!real && !membro) return <div className="em-breve"><p>Entre para ver o seu patrimônio.</p><BotaoLogin className="btn">Entrar</BotaoLogin></div>;

  const bens = totalBens(t), liq = liquido(t);
  const alternar = (id: string) => setAbertos((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const novo = (tipo: TipoItem, extra: Partial<FormItem> = {}) => setForm({ item: null, inicio: { ...formVazio(tipo, hoje, extra.sub), ...extra } });
  const editar = (i: Item) => setForm({ item: i, inicio: paraForm(i) });
  const doTipo = (tipo: TipoItem) => itens.filter((i) => i.tipo === tipo).sort((a, b) => a.num - b.num);

  async function salvar(f: FormItem): Promise<string | null> {
    const v = validarItem(f, hoje);
    if (!v.ok) return v.erro;
    const antigo = form?.item ?? null;
    let item: Item;
    if (real) {
      const r = await salvarItem(antigo?.id ?? null, f);
      if (!r.ok) return r.erro;
      item = r.dados;
    } else {
      const mesmo = antigo && proximoNum([antigo], v.dados) > 1;
      item = { ...v.dados, dolar, num: mesmo ? antigo.num : proximoNum(itens, v.dados), id: antigo?.id ?? `s${Date.now()}` };
    }
    setDados((d) => ({ ...d, itens: antigo ? d.itens.map((i) => (i.id === antigo.id ? item : i)) : [...d.itens, item] }));
    setAbertos((a) => new Set(a).add(item.tipo === "renda_fixa" ? "investimentos" : item.tipo));
    setForm(null);
    return null;
  }
  async function confirmarApagar(i: Item): Promise<string | null> {
    if (real) { const r = await apagarItem(i.id); if (!r.ok) return r.erro; }
    setDados((d) => ({ ...d, itens: d.itens.filter((x) => x.id !== i.id) }));
    return null;
  }
  async function gravarAno(ano: number, totais: Totais): Promise<string | null> {
    if (real) { const r = await salvarAno(ano, totais); if (!r.ok) return r.erro; }
    setDados((d) => ({ ...d, fechamentos: [...d.fechamentos.filter((f) => f.mes !== `${ano}-12`), { mes: `${ano}-12`, manual: true, totais }] }));
    return null;
  }
  async function tirarAno(ano: number): Promise<string | null> {
    if (real) { const r = await apagarAno(ano); if (!r.ok) return r.erro; }
    setDados((d) => ({ ...d, fechamentos: d.fechamentos.filter((f) => !f.mes.startsWith(String(ano))) }));
    return null;
  }

  const velhos = hoje.slice(5, 7) === "12" ? itens.filter((i) => i.em < `${hoje.slice(0, 7)}-01`).length : 0;
  const atual = anos.at(-1);
  const anterior = atual?.atual && atual.variacao !== null ? anos[anos.length - 2] : null;
  const mudou = anterior ? oQueMudou(anterior.totais, t) : [];
  const maiorMudanca = Math.max(1, ...mudou.map((m) => Math.abs(m.valor)));

  /* ---- Tabelas ---- */
  const botoes = (i: Item) => (
    <span className="w-bt">
      <button type="button" onClick={() => editar(i)} aria-label={`Editar ${nomeItem(i)}`} title="Editar"><Icone d="M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3" /></button>
      <button type="button" onClick={() => setApagar(i)} aria-label={`Apagar ${nomeItem(i)}`} title="Apagar"><Icone d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></button>
    </span>
  );
  const nome = (i: Item) => <><b>{nomeItem(i)}</b><small>{rotuloSub(i)}</small></>;
  const emR = (i: Item) => <><b>{reais(valorHoje(i, hoje, dolar))}</b>{i.moeda === "USD" && <small>dólar a {reais(dolar ?? i.dolar ?? 0)}</small>}</>;
  const vazio = (txt: string) => <p className="w-vazio">{txt}</p>;

  function tabela(tipo: TipoItem): ReactNode {
    const l = doTipo(tipo);
    if (!l.length) return null;
    if (tipo === "imovel" || tipo === "veiculo") return (
      <Tabela cab={["Bem", "Aquisição", ">Valor de compra", ">Valor hoje", ">Falta pagar", ">Parte sua", ">"]} linhas={l.map((i) => {
        const falta = financiamentosDoBem(itens, i.id).reduce((a, d) => a + valorHoje(d, hoje, dolar), 0), v = valorHoje(i, hoje, dolar);
        const garantia = itens.some((d) => d.sub === "emp_garantia" && d.bem === i.id);
        return { id: i.id, c: [
          <>{nome(i)}{garantia && <small>dado em garantia</small>}</>, dataBR(i.aquisicao), i.compra === null ? "—" : naMoeda(i.compra, i.moeda), <><b>{naMoeda(i.valor, i.moeda)}</b><small>em {dataBR(i.em)}</small></>,
          falta > 0 ? reais(falta) : <button type="button" className="w-link" onClick={() => novo("divida", { sub: tipo === "imovel" ? "fin_imovel" : "fin_veiculo", bem: i.id })}>+ financiamento</button>, <b key="p">{reais(v - falta)}</b>, botoes(i)] };
      })} />
    );
    if (tipo === "conta") return <Tabela cab={["Conta", "País", "Data do saldo", ">Saldo", ">Em reais", ">"]} linhas={l.map((i) => ({ id: i.id, c: [nome(i), i.pais, dataBR(i.em), naMoeda(i.valor, i.moeda), emR(i), botoes(i)] }))} />;
    if (tipo === "divida") return (
      <Tabela cab={["Dívida", "Contratação", ">Falta pagar", ">Por mês", "Termina em", ">"]} linhas={l.sort((a, b) => CLASSES_DIVIDA.findIndex((c) => c.id === classeDivida(a.sub)) - CLASSES_DIVIDA.findIndex((c) => c.id === classeDivida(b.sub)) || a.num - b.num).map((i) => {
        const d = dividaHoje(i, hoje), bem = itens.find((x) => x.id === i.bem);
        return { id: i.id, c: [
          <>{nome(i)}{bem && <small>{i.sub === "emp_garantia" ? `${nomeItem(bem)} em garantia` : nomeItem(bem)}</small>}{i.rotativo && <small className="w-alerta">fatura não paga inteira: costuma ter os juros mais altos</small>}</>,
          i.aquisicao ? dataBR(i.aquisicao) : "—", <><b>{naMoeda(d.saldo, i.moeda)}</b><small>{d.estimado ? "estimado, a partir de " : "em "}{dataBR(i.em)}</small></>, d.porMes ? naMoeda(d.porMes, i.moeda) : "—", d.quitacao ? mesBR(d.quitacao) : "—", botoes(i)] };
      })} />
    );
    return <Tabela cab={["Item", "Aquisição", "Atualizado em", ">Valor", ">Em reais", ">"]} linhas={l.map((i) => ({ id: i.id, c: [nome(i), i.aquisicao ? dataBR(i.aquisicao) : "—", dataBR(i.em), naMoeda(i.valor, i.moeda), emR(i), botoes(i)] }))} />;
  }

  const classesInv = [
    ...(resumo?.classes ?? []).filter((c) => c.saldo > 0).map((c) => ({ nome: CLASSES.find((x) => x.id === c.classe)!.titulo, valor: c.saldo })),
    ...SUBS.renda_fixa.map((s) => ({ nome: s.rotulo, valor: itens.filter((i) => i.tipo === "renda_fixa" && i.sub === s.id).reduce((a, i) => a + valorHoje(i, hoje, dolar), 0) })).filter((c) => c.valor > 0),
  ];
  const dividas = itens.filter((i) => i.tipo === "divida");
  const classesDiv = CLASSES_DIVIDA.map((c) => ({ nome: c.rotulo, valor: dividas.filter((i) => classeDivida(i.sub) === c.id).reduce((a, i) => a + valorHoje(i, hoje, dolar), 0) })).filter((c) => c.valor > 0);
  const porMes = dividas.reduce((a, i) => a + emReais(dividaHoje(i, hoje).porMes, i, dolar), 0);

  const detalhe = (b: Bloco): string => {
    if (b === "investimentos") return `${classesInv.length} ${classesInv.length === 1 ? "classe" : "classes"}`;
    const n = doTipo(b).length;
    const falta = b === "imovel" || b === "veiculo" ? doTipo(b).reduce((a, i) => a + financiamentosDoBem(itens, i.id).reduce((x, d) => x + valorHoje(d, hoje, dolar), 0), 0) : 0;
    return `${n} ${n === 1 ? "item" : "itens"}${falta > 0 ? ` · falta pagar ${reais(falta)}` : b === "previdencia" && n ? " · não disponível na hora" : ""}`;
  };
  const VAZIOS: Record<Exclude<Bloco, "investimentos">, string> = {
    conta: "Conta corrente, conta digital ou dinheiro em espécie, no Brasil ou fora, em reais ou dólares.", imovel: "Casa, apartamento, terreno, sala, imóvel rural ou na planta.",
    veiculo: "Carro, moto, embarcação ou aeronave.", previdencia: "PGBL, VGBL, fundo de pensão e o saldo total do FGTS.", empresa: "Cotas de empresa e dinheiro que você emprestou a alguém.",
  };

  return (
    <div className="w">
      {!real && <p className="note">Login simulado: patrimônio de exemplo, nada é gravado.</p>}
      {velhos > 0 && <p className="w-lembrete" role="note">O ano está fechando: {velhos === 1 ? "1 item está" : `${velhos} itens estão`} com valor de meses anteriores. Atualize até 31/12 para o fechamento sair certo.</p>}
      <div className="w-k">
        <div className="p"><span>Patrimônio líquido</span><b>{reais(liq)}</b><small>o que você tem − o que você deve</small></div>
        <div><span>Total de bens</span><b>{reais(bens)}</b><small>{BLOCOS.filter((b) => t[b.id] > 0).length} de {BLOCOS.length} blocos</small></div>
        <div><span>Total de dívidas</span><b>{reais(t.dividas)}</b><small>{t.dividas > 0 && bens > 0 ? `${porcentagem(t.dividas / bens, false)} dos bens` : "nenhuma"}</small></div>
        <div><span>Dá para usar logo</span><b>{reais(t.investimentos + t.conta)}</b><small>investimentos e contas</small></div>
      </div>

      <div className="w-g">
        <div>
          <h3>Onde está o seu patrimônio</h3>
          {bens > 0 ? <>
            <div className="w-bar" aria-hidden="true">{BLOCOS.filter((b) => t[b.id] > 0).map((b) => <i key={b.id} style={{ background: b.cor, flex: t[b.id] }} title={`${b.titulo}: ${reais(t[b.id])}`} />)}</div>
            <div className="w-l">{BLOCOS.filter((b) => t[b.id] > 0).map((b) => <div key={b.id}><i style={{ background: b.cor }} /><span>{b.titulo}</span><b>{reais(t[b.id])}</b><em>{porcentagem(t[b.id] / bens, false)}</em></div>)}</div>
          </> : vazio("Inclua o primeiro bem nos blocos abaixo.")}
        </div>
        <div>
          <h3>Evolução do patrimônio líquido</h3>
          <div className="w-seg" role="group" aria-label="Visão do gráfico">
            <button type="button" aria-pressed={visao === "ano"} onClick={() => setVisao("ano")}>Ano a ano</button>
            <button type="button" aria-pressed={visao === "mes"} onClick={() => setVisao("mes")}>Mês a mês</button>
          </div>
          <Barras pontos={visao === "ano" ? anos.slice(-8).map((a) => ({ rotulo: String(a.ano), valor: liquido(a.totais) })) : meses.map((m) => ({ rotulo: mesCurto(m.mes), valor: m.valor }))} />
        </div>
      </div>

      <h2 className="w-sec">Sua progressão</h2>
      <div className="w-g w-g2">
        <div>
          <h3>O que mudou em {hoje.slice(0, 4)}</h3>
          {anterior && atual ? <>
            <p className={`w-big ${atual.variacao! >= 0 ? "up" : "down"}`}>{sinal(atual.variacao!)} <small>em relação ao fim de {anterior.ano}</small></p>
            <div className="w-m">{mudou.filter((m) => m.valor !== 0).map((m) => (
              <div key={m.id}><span>{m.rotulo}</span><div className="w-mb"><i className={m.valor > 0 ? "up" : "down"} style={{ width: `${(Math.abs(m.valor) / maiorMudanca) * 100}%` }} /></div><b className={m.valor > 0 ? "up" : "down"}>{sinal(m.valor)}</b></div>
            ))}</div>
            <p className="note">Soma dinheiro novo e valorização, sem separar um do outro.</p>
          </> : vazio(`Inclua o fim de ${Number(hoje.slice(0, 4)) - 1} em Ano a ano para ver quanto cada bloco cresceu.`)}
        </div>
        <div>
          <h3>Ano a ano</h3>
          {anos.length > 0 && <Tabela cab={["Ano", ">Bens", ">Dívidas", ">Líquido", ">No ano", ">"]} linhas={[...anos].reverse().map((a) => ({ id: String(a.ano), c: [
            <><b>{a.ano}</b><small>{a.atual ? "ano atual" : a.manual ? "informado por você" : `último registro: ${mesBR(a.mes)}`}</small></>, reais(totalBens(a.totais)), reais(a.totais.dividas), <b key="l">{reais(liquido(a.totais))}</b>,
            a.variacao === null ? "—" : <>{sinal(a.variacao)}{a.pct !== null && <small>{a.pct >= 0 ? "▲" : "▼"} {porcentagem(Math.abs(a.pct), false)}</small>}</>,
            a.atual ? "" : <span className="w-bt"><button type="button" onClick={() => setAnoForm(a)} aria-label={`Editar ${a.ano}`} title="Editar ano"><Icone d="M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3" /></button></span>] }))} />}
          <div className="w-f"><span>O portal guarda os valores quando você abre o Portfolio. O último registro do ano vira o fechamento.</span><button type="button" className="ghostbtn-claro" onClick={() => setAnoForm("novo")}>+ Incluir ano anterior</button></div>
        </div>
      </div>

      <h2 className="w-sec">O que você tem</h2>
      {BLOCOS.map((b) => (
        <BlocoCartao key={b.id} id={b.id} titulo={b.titulo} cor={b.cor} detalhe={detalhe(b.id)} valor={reais(t[b.id])} lado={bens > 0 ? `${porcentagem(t[b.id] / bens, false)} dos bens` : ""} aberto={abertos.has(b.id)} aoClicar={() => alternar(b.id)}>
          {b.id === "investimentos" ? <>
            {classesInv.length ? <Resumo linhas={classesInv} total={t.investimentos} /> : vazio("Nenhum investimento ainda.")}
            <div className="w-f"><span>Ações, ETFs, cripto e Tesouro vêm da aba Ativos. Inclua aqui os outros investimentos.</span><button type="button" className="pf-add" onClick={() => novo("renda_fixa")}>{INCLUIR.renda_fixa}</button></div>
            {doTipo("renda_fixa").length > 0 && <details className="w-det"><summary>Editar as aplicações incluídas aqui ({doTipo("renda_fixa").length})</summary>{tabela("renda_fixa")}</details>}
          </> : <>
            <button type="button" className="pf-add" onClick={() => novo(b.id as TipoItem)}>{INCLUIR[b.id as TipoItem]}</button>
            {tabela(b.id as TipoItem) ?? vazio(VAZIOS[b.id as Exclude<Bloco, "investimentos">])}
          </>}
        </BlocoCartao>
      ))}

      <h2 className="w-sec">O que você deve</h2>
      <BlocoCartao id="divida" titulo="Dívidas" cor="#0B1F3A" detalhe={dividas.length ? `${classesDiv.length} ${classesDiv.length === 1 ? "classe" : "classes"}` : "financiamentos, empréstimos e cartão"} valor={reais(t.dividas)} lado={bens > 0 ? `${porcentagem(t.dividas / bens, false)} dos bens` : ""} aberto={abertos.has("divida")} aoClicar={() => alternar("divida")}>
        {classesDiv.length ? <Resumo linhas={classesDiv} total={t.dividas} /> : vazio("Nenhuma dívida registrada.")}
        <div className="w-f"><span>{porMes > 0 ? <>Parcelas do mês: <b>{reais(porMes)}</b></> : "Use o saldo devedor que aparece no app do banco."}</span><button type="button" className="pf-add" onClick={() => novo("divida")}>{INCLUIR.divida}</button></div>
        {dividas.length > 0 && <details className="w-det"><summary>Ver e editar cada dívida ({dividas.length})</summary>{tabela("divida")}</details>}
      </BlocoCartao>

      <p className="note">Para o seu controle. Não substitui a declaração de imposto de renda nem é orientação financeira.{dolar ? ` Dólar: PTAX de venda do Banco Central${dolarEm ? ` de ${dataBR(dolarEm)}` : ""}, ${reais(dolar)}.` : ""}</p>

      {form && <Formulario item={form.item} inicio={form.inicio} itens={itens} hoje={hoje} aoFechar={() => setForm(null)} aoSalvar={salvar} />}
      {apagar && <Confirmar titulo={`Apagar ${nomeItem(apagar)}?`} texto={itens.some((d) => d.bem === apagar.id) ? "O bem sai do seu patrimônio, mas a dívida ligada a ele continua em Dívidas." : "Ele sai do seu patrimônio de hoje. Os fechamentos já guardados não mudam."} aoFechar={() => setApagar(null)} aoConfirmar={() => confirmarApagar(apagar)} />}
      {anoForm && <FormAno linha={anoForm === "novo" ? null : anoForm} existentes={anos.filter((a) => !a.atual).map((a) => a.ano)} hoje={hoje} aoFechar={() => setAnoForm(null)} aoSalvar={gravarAno} aoApagar={tirarAno} />}
    </div>
  );
}

/* ---------------- Peças ---------------- */

function Icone({ d }: { d: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Tabela no computador; no celular, cada linha vira um cartão. ">" no começo do título alinha à direita. */
function Tabela({ cab, linhas }: { cab: string[]; linhas: { id: string; c: ReactNode[] }[] }) {
  const t = (c: string) => c.replace(/^>/, "");
  return (
    <div className="w-tab"><table>
      <thead><tr>{cab.map((c, i) => <th key={i} className={c.startsWith(">") ? "n" : undefined}>{t(c) || <span className="sr-only">Editar</span>}</th>)}</tr></thead>
      <tbody>{linhas.map((l) => <tr key={l.id}>{l.c.map((v, i) => <td key={i} className={cab[i].startsWith(">") ? "n" : undefined} data-r={t(cab[i])}><div>{v}</div></td>)}</tr>)}</tbody>
    </table></div>
  );
}

function Resumo({ linhas, total }: { linhas: { nome: string; valor: number }[]; total: number }) {
  return <div className="w-r">{linhas.map((l) => <div key={l.nome}><span>{l.nome}</span><b>{reais(l.valor)}</b><em>{porcentagem(total > 0 ? l.valor / total : 0, false)}</em></div>)}</div>;
}

function BlocoCartao({ id, titulo, cor, detalhe, valor, lado, aberto, aoClicar, children }: { id: string; titulo: string; cor: string; detalhe: string; valor: string; lado: string; aberto: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <section className={`w-b${aberto ? " ab" : ""}`}>
      <button type="button" className="w-h" aria-expanded={aberto} aria-controls={`w-${id}`} onClick={aoClicar}>
        <i style={{ background: cor }} />
        <span className="w-t"><span className="display">{titulo}</span><small>{detalhe}</small></span>
        <span className="w-n"><b>{valor}</b><small>{lado}</small></span>
        <svg className="w-s" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {aberto && <div className="w-c" id={`w-${id}`}>{children}</div>}
    </section>
  );
}

function Barras({ pontos }: { pontos: { rotulo: string; valor: number }[] }) {
  if (!pontos.length) return <p className="w-vazio">O gráfico começa quando você incluir o primeiro bem.</p>;
  const max = Math.max(0, ...pontos.map((p) => p.valor)), min = Math.min(0, ...pontos.map((p) => p.valor)), faixa = max - min || 1;
  const L = 540, passo = L / Math.max(pontos.length, 4), larg = Math.min(90, passo * 0.68), Y = (v: number) => 28 + ((max - v) / faixa) * 150, zero = Y(0);
  const cheio = pontos.length <= 6;
  return (
    <svg className="w-graf" viewBox="0 0 540 215" role="img" aria-label={pontos.map((p) => `${p.rotulo}: ${reais(p.valor)}`).join("; ")}>
      <line x1="0" x2={L} y1={zero} y2={zero} stroke="#E3DCCB" />
      {pontos.map((p, i) => {
        const x = i * passo + (passo - larg) / 2, y = Y(p.valor), fim = i === pontos.length - 1;
        return (
          <g key={p.rotulo}>
            <rect x={x} y={Math.min(y, zero)} width={larg} height={Math.max(2, Math.abs(zero - y))} rx="4" fill={fim ? "#0B1F3A" : "#2E5A9C"}><title>{`${p.rotulo}: ${reais(p.valor)}`}</title></rect>
            {(cheio || fim || i === 0) && <text x={fim && !cheio ? L : i === 0 && !cheio ? 0 : x + larg / 2} y={Math.min(y, zero) - 8} textAnchor={cheio ? "middle" : fim ? "end" : "start"} fontSize="15" fontWeight="700" fill="#0B1F3A">{compacto(p.valor)}</text>}
            <text x={x + larg / 2} y="207" textAnchor="middle" fontSize={cheio ? 15 : 12} fill="#5A6478">{p.rotulo}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Formulario({ item, inicio, itens, hoje, aoFechar, aoSalvar }: { item: Item | null; inicio: FormItem; itens: Item[]; hoje: string; aoFechar: () => void; aoSalvar: (f: FormItem) => Promise<string | null> }) {
  const [f, setF] = useState(inicio);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const muda = (c: keyof FormItem) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [c]: e.target.value }));
  const divida = f.tipo === "divida", cartao = divida && f.sub === "cartao", emprestimo = divida && classeDivida(f.sub) === "emprestimo";
  const tipoBem: TipoItem[] = f.sub === "fin_imovel" ? ["imovel"] : f.sub === "fin_veiculo" ? ["veiculo"] : ["imovel", "veiculo"];
  const bens = itens.filter((i) => tipoBem.includes(i.tipo));
  const mudaParc = (n: number, c: "parcela" | "faltam", v: string) => setF((x) => ({ ...x, parcelados: x.parcelados.map((p, i) => (i === n ? { ...p, [c]: v } : p)) }));
  const parc = f.parcelados.reduce((a, p) => a + (lerNumero(p.parcela) * lerNumero(p.faltam) || 0), 0);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    const r = await aoSalvar(f).catch(() => "Não foi possível salvar agora. Tente de novo.");
    setSalvando(false);
    setErro(r);
  }
  const C = (id: keyof FormItem, rotulo: ReactNode, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field"><label htmlFor={`w-f-${id}`}>{rotulo}</label><input id={`w-f-${id}`} value={f[id] as string} onChange={muda(id)} {...(extra.type === "date" ? {} : { inputMode: "decimal" as const })} {...extra} /></div>
  );
  return (
    <Aviso titulo={item ? `Editar · ${nomeItem(item)}` : INCLUIR[f.tipo].replace("+ ", "")} aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        <div className="field"><label htmlFor="w-f-sub">Tipo</label>
          <select id="w-f-sub" value={f.sub} onChange={(e) => setF((x) => ({ ...x, sub: e.target.value, bem: "" }))} data-foco>{SUBS[f.tipo].map((s) => <option key={s.id} value={s.id}>{s.rotulo}</option>)}</select></div>
        {f.tipo === "conta" && <div className="field"><label htmlFor="w-f-pais">País</label><select id="w-f-pais" value={f.pais} onChange={muda("pais")}>{PAISES.map((p) => <option key={p}>{p}</option>)}</select></div>}
        {divida && temBem(f.sub) && <div className="field"><label htmlFor="w-f-bem">{f.sub === "emp_garantia" ? "Bem em garantia" : "Bem financiado"} <small>(opcional)</small></label>
          <select id="w-f-bem" value={f.bem} onChange={muda("bem")}><option value="">{bens.length ? "Nenhum" : "Nenhum bem cadastrado"}</option>{bens.map((b) => <option key={b.id} value={b.id}>{nomeItem(b)} · {rotuloSub(b)}</option>)}</select></div>}
        <div className="pf-linha">
          {C("valor", cartao ? "Fatura atual, ainda não paga" : divida ? "Saldo devedor hoje" : f.tipo === "conta" ? "Saldo" : "Valor hoje", { placeholder: "0,00" })}
          <div className="field"><label htmlFor="w-f-moeda">Moeda</label><select id="w-f-moeda" value={f.moeda} onChange={muda("moeda")}><option value="BRL">Reais (R$)</option><option value="USD">Dólares (US$)</option></select></div>
        </div>
        {divida && !cartao && <p className="pf-dica">Use o saldo devedor do app do banco. A soma das parcelas inclui juros futuros e daria um valor maior.</p>}
        <div className="pf-linha">
          {C("em", f.tipo === "conta" ? "Data do saldo" : "Data deste valor", { type: "date", max: hoje, min: "2000-01-01" })}
          {(f.tipo !== "conta" && !cartao) && C("aquisicao", <>{divida ? "Data da contratação" : "Data de aquisição"}{f.tipo !== "imovel" && f.tipo !== "veiculo" && <small> (opcional)</small>}</>, { type: "date", max: hoje, min: "1900-01-01" })}
        </div>
        {temCompra(f.tipo) && C("compra", <>Valor de compra <small>(opcional)</small></>, { placeholder: "0,00" })}
        {f.sub === "fgts" && <p className="pf-dica">Informe o saldo total. Se você antecipou o saque-aniversário, registre a antecipação em Dívidas.</p>}
        {divida && !cartao && f.sub !== "cheque_especial" && <>
          <div className="pf-linha">{C("faltam", <>Parcelas que faltam <small>(opcional)</small></>, { placeholder: "48", inputMode: "numeric" })}{C("juros", <>Juros ao mês, % <small>(opcional)</small></>, { placeholder: "1,50" })}</div>
          <div className="pf-linha">{C("parcela", <>Valor da parcela <small>(opcional)</small></>, { placeholder: "0,00" })}
            <div className="field"><label htmlFor="w-f-sistema">Parcelas</label><select id="w-f-sistema" value={f.sistema} onChange={muda("sistema")}><option value="price">Fixas (Price)</option><option value="sac">Caem todo mês (SAC)</option></select></div></div>
          <p className="pf-dica">Com as parcelas que faltam, o portal estima o saldo todo mês e a data de quitação. TR, IPCA e atrasos não entram na conta: atualize quando quiser.</p>
        </>}
        {cartao && <fieldset className="w-parc">
          <legend>Compras parceladas, só as parcelas das próximas faturas</legend>
          {f.parcelados.map((p, n) => (
            <div key={n}>
              <input aria-label={`Compra ${n + 1}: valor da parcela`} placeholder="Parcela (R$ 300)" inputMode="decimal" value={p.parcela} onChange={(e) => mudaParc(n, "parcela", e.target.value)} />
              <input aria-label={`Compra ${n + 1}: quantas parcelas faltam`} placeholder="Faltam (6)" inputMode="numeric" value={p.faltam} onChange={(e) => mudaParc(n, "faltam", e.target.value)} />
              <button type="button" aria-label={`Tirar compra ${n + 1}`} onClick={() => setF((x) => ({ ...x, parcelados: x.parcelados.filter((_, i) => i !== n) }))}><Icone d="M6 6l12 12M18 6L6 18" /></button>
            </div>
          ))}
          {f.parcelados.length < 20 && <button type="button" className="w-link" onClick={() => setF((x) => ({ ...x, parcelados: [...x.parcelados, { parcela: "", faltam: "" }] }))}>+ compra parcelada</button>}
          {parc > 0 && <p className="pf-dica" style={{ margin: 0 }}>A vencer: {naMoeda(parc, f.moeda === "USD" ? "USD" : "BRL")}. O portal baixa uma parcela por mês.</p>}
          <label className="w-check"><input type="checkbox" checked={f.rotativo} onChange={(e) => setF((x) => ({ ...x, rotativo: e.target.checked }))} /> Não paguei a última fatura inteira</label>
        </fieldset>}
        {emprestimo && !item && <p className="pf-dica">Se o dinheiro acabou de cair na conta, atualize também o saldo em Dinheiro em conta.</p>}
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes"><button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button><button type="submit" className="btn" style={{ height: 46 }} disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button></div>
      </form>
    </Aviso>
  );
}

function Confirmar({ titulo, texto, aoFechar, aoConfirmar }: { titulo: string; texto: string; aoFechar: () => void; aoConfirmar: () => Promise<string | null> }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  return (
    <Aviso titulo={titulo} perigoso aoFechar={aoFechar}>
      <p>{texto}</p>
      {erro && <p className="err" role="alert">{erro}</p>}
      <div className="botoes"><button type="button" className="ghostbtn-claro" onClick={aoFechar} data-foco>Cancelar</button>
        <button type="button" className="btn-perigo" disabled={ocupado} onClick={async () => { setOcupado(true); const e = await aoConfirmar().catch(() => "Não foi possível apagar agora."); setOcupado(false); if (e) setErro(e); else aoFechar(); }}>Apagar</button></div>
    </Aviso>
  );
}

function FormAno({ linha, existentes, hoje, aoFechar, aoSalvar, aoApagar }: { linha: LinhaAno | null; existentes: number[]; hoje: string; aoFechar: () => void; aoSalvar: (ano: number, t: Totais) => Promise<string | null>; aoApagar: (ano: number) => Promise<string | null> }) {
  const passado = Number(hoje.slice(0, 4)) - 1;
  const [ano, setAno] = useState(() => { if (linha) return linha.ano; let a = passado; while (existentes.includes(a)) a--; return a; });
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(CAMPOS_TOTAIS.map((k) => [k, linha ? linha.totais[k].toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false }) : ""])));
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const faz = async (f: () => Promise<string | null>) => { setOcupado(true); const e = await f().catch(() => "Não foi possível salvar agora. Tente de novo."); setOcupado(false); if (e) setErro(e); else aoFechar(); };
  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!linha && existentes.includes(ano)) return setErro(`${ano} já está na lista: use o lápis para corrigir.`);
    const t = lerTotais(Object.fromEntries(CAMPOS_TOTAIS.map((k) => [k, v[k].trim() ? lerNumero(v[k]) : 0])));
    if (!t || (totalBens(t) === 0 && t.dividas === 0)) return setErro("Informe pelo menos um valor, em reais, sem números negativos.");
    void faz(() => aoSalvar(ano, t));
  }
  return (
    <Aviso titulo={linha ? `Corrigir ${linha.ano}` : "Incluir ano anterior"} aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        <p style={{ margin: 0 }}>Totais em reais no dia 31/12. Deixe em branco o que você não tinha.</p>
        {!linha && <div className="field"><label htmlFor="w-ano">Ano</label><select id="w-ano" value={ano} onChange={(e) => setAno(Number(e.target.value))} data-foco>{Array.from({ length: 20 }, (_, i) => passado - i).map((a) => <option key={a}>{a}</option>)}</select></div>}
        <div className="pf-linha">{[...BLOCOS.map((b) => [b.id, b.titulo]), ["dividas", "Dívidas (total)"]].map(([k, r]) => <div className="field" key={k}><label htmlFor={`w-a-${k}`}>{r}</label><input id={`w-a-${k}`} inputMode="decimal" placeholder="0,00" value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} /></div>)}</div>
        <p className="pf-dica">A declaração de IR ajuda, mas nela os imóveis e veículos estão pelo valor de compra. Aqui, prefira o valor de mercado da época.</p>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes">{linha && <button type="button" className="ghostbtn-claro w-tirar" disabled={ocupado} onClick={() => void faz(() => aoApagar(linha.ano))}>Tirar {linha.ano}</button>}<button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button><button type="submit" className="btn" style={{ height: 46 }} disabled={ocupado}>Salvar</button></div>
      </form>
    </Aviso>
  );
}
