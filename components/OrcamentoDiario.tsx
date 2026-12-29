"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CATEGORIAS, mesesComLancamento, nomeMes, type Lancamento } from "@/lib/diario";
import { compararOrcamento, lerFormOrcamento, type Orcamento } from "@/lib/orcamento";
import { reais } from "@/lib/portfolio";
import { Aviso } from "./Aviso";

const campo = (v: number | undefined) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false }) : "");
const Icone = ({ d }: { d: string }) => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const LAPIS = "M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3zM14.5 7.5l3 3";
const LIXO = "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3";

/** Uma linha por categoria de despesa: o valor mensal planejado e o que já foi gasto no mês escolhido. */
export function OrcamentoDiario({ orcamento, lancs, mesAtual, aoSalvar }: { orcamento: Orcamento; lancs: Lancamento[]; mesAtual: string; aoSalvar: (o: Orcamento) => Promise<string | null> }) {
  const [mes, setMes] = useState(mesAtual);
  const [editar, setEditar] = useState<string | null>(null); // categoria em foco; "" = a primeira
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const meses = useMemo(() => [...new Set([mesAtual, ...mesesComLancamento(lancs.filter((l) => l.tipo === "despesa"))])].sort().reverse(), [lancs, mesAtual]);
  const r = useMemo(() => compararOrcamento(orcamento, lancs, mes), [orcamento, lancs, mes]);
  const vazio = Object.keys(orcamento).length === 0;

  async function tirar(c: string) {
    const o = { ...orcamento };
    delete o[c];
    setOcupado(true);
    setErro(await aoSalvar(o));
    setOcupado(false);
    setConfirmar(null);
  }

  return (
    <>
      <div className="pf-barra-acoes">
        <button type="button" className="pf-add" onClick={() => setEditar("")}>{vazio ? "Definir orçamento" : "Editar orçamento"}</button>
        <div className="dv-filtros-secao">
          <label>Comparar com<select value={mes} onChange={(e) => setMes(e.target.value)}>{meses.map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}</select></label>
        </div>
      </div>
      {vazio && <p className="pf-vazio">Defina quanto pretende gastar por mês em cada categoria. O portal compara com as despesas que você registrar.</p>}
      <div className="pf-tabela orc-tabela">
        <table>
          <thead><tr>
            <th><span className="pf-th">Categoria</span></th><th className="num"><span className="pf-th">Orçado por mês</span></th><th className="num"><span className="pf-th">Gasto em {nomeMes(mes)}</span></th>
            <th className="num"><span className="pf-th">Disponível</span></th><th><span className="pf-th">Uso</span></th><th><span className="sr-only">Editar ou apagar</span></th>
          </tr></thead>
          <tbody>
            {r.linhas.map((l) => (
              <tr key={l.categoria} className={l.orcado === null ? "orc-sem" : undefined}>
                <td>{l.rotulo}</td>
                <td className="num" data-r="Orçado por mês">{l.orcado === null ? "—" : <b>{reais(l.orcado)}</b>}</td>
                <td className="num" data-r="Gasto no mês">{reais(l.gasto)}</td>
                <td className="num" data-r="Disponível">{l.disponivel === null ? "—" : l.disponivel < 0 ? <span className="orc-passou">passou {reais(-l.disponivel)}</span> : reais(l.disponivel)}</td>
                <td data-r="Uso">{l.uso === null ? "—" : <div className={`orc-uso${l.uso > 1 ? " passou" : ""}`}><span aria-hidden="true"><i style={{ width: `${Math.min(100, l.uso * 100)}%` }} /></span><small>{Math.round(l.uso * 100).toLocaleString("pt-BR")}%</small></div>}</td>
                <td className="pf-botoes">
                  {confirmar === l.categoria ? (
                    <span className="pf-confirma">Apagar?<button type="button" className="sim" disabled={ocupado} onClick={() => void tirar(l.categoria)}>Sim</button><button type="button" onClick={() => setConfirmar(null)}>Não</button></span>
                  ) : (
                    <>
                      <button type="button" onClick={() => setEditar(l.categoria)} aria-label={`${l.orcado === null ? "Definir" : "Editar"} orçamento de ${l.rotulo}`} title={l.orcado === null ? "Definir orçamento" : "Editar orçamento"}><Icone d={LAPIS} /></button>
                      {l.orcado !== null && <button type="button" onClick={() => { setConfirmar(l.categoria); setErro(null); }} aria-label={`Apagar orçamento de ${l.rotulo}`} title="Apagar orçamento"><Icone d={LIXO} /></button>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr>
            <td>Total</td><td className="num" data-r="Orçado por mês"><b>{reais(r.orcado)}</b></td><td className="num" data-r="Gasto no mês"><b>{reais(r.gasto)}</b></td>
            <td className="num" data-r="Disponível">{r.disponivel < 0 && !vazio ? <span className="orc-passou">passou {reais(-r.disponivel)}</span> : vazio ? "—" : <b>{reais(r.disponivel)}</b>}</td><td /><td />
          </tr></tfoot>
        </table>
      </div>
      {erro && <p className="err" role="alert" style={{ marginTop: 12 }}>{erro}</p>}
      <p className="note" style={{ marginTop: 12 }}>O valor orçado vale para todos os meses, até você trocar.{!vazio && r.foraDoOrcamento > 0 ? ` O total gasto inclui ${reais(r.foraDoOrcamento)} em categorias sem orçamento.` : ""}</p>
      {editar !== null && <FormOrcamento orcamento={orcamento} foco={editar || CATEGORIAS.despesa[0].id} aoFechar={() => setEditar(null)} aoSalvar={async (o) => { const e = await aoSalvar(o); if (!e) setEditar(null); return e; }} />}
    </>
  );
}

function FormOrcamento({ orcamento, foco, aoFechar, aoSalvar }: { orcamento: Orcamento; foco: string; aoFechar: () => void; aoSalvar: (o: Orcamento) => Promise<string | null> }) {
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(CATEGORIAS.despesa.map((c) => [c.id, campo(orcamento[c.id])])));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const lido = lerFormOrcamento(form);
  const total = lido.ok ? Object.values(lido.orcamento).reduce((a, v) => a + Math.round(v * 100), 0) / 100 : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!lido.ok) { setErro(lido.erro); document.getElementById(`orc-${lido.categoria}`)?.focus(); return; }
    setSalvando(true);
    setErro(await aoSalvar(lido.orcamento).catch(() => "Não foi possível salvar agora. Tente de novo."));
    setSalvando(false);
  }
  return (
    <Aviso titulo="Orçamento por mês" largo aoFechar={aoFechar}>
      <form className="pf-form" onSubmit={enviar} noValidate>
        <p style={{ margin: 0 }}>Quanto você pretende gastar por mês em cada categoria, em reais. Deixe em branco o que não quiser acompanhar.</p>
        <div className="orc-form">
          {CATEGORIAS.despesa.map((c) => (
            <div className="field" key={c.id}>
              <label htmlFor={`orc-${c.id}`}>{c.rotulo}</label>
              <input id={`orc-${c.id}`} value={form[c.id]} onChange={(e) => setForm((f) => ({ ...f, [c.id]: e.target.value }))} inputMode="decimal" placeholder="0,00" autoComplete="off" {...(c.id === foco ? { "data-foco": true } : {})} />
            </div>
          ))}
        </div>
        <p className="orc-total" aria-live="polite">Total por mês: <b>{total === null ? "—" : reais(total)}</b></p>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="botoes"><button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button><button type="submit" className="btn" style={{ height: 46 }} disabled={salvando}>{salvando ? "Salvando…" : "Salvar orçamento"}</button></div>
      </form>
    </Aviso>
  );
}
