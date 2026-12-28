"use client";

import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { dolarDoDia, importarOperacoes } from "@/app/portfolio/acoes";
import { dataBR } from "@/lib/formatos";
import { decodificar, LOTE, ordemDeGravacao, previa, TAMANHO_MAXIMO, valoresCripto, type LinhaImportada, type Situacao } from "@/lib/importacao";
import type { Operacao } from "@/lib/operacoes";
import { hojeSP } from "@/lib/patrimonio";
import { CLASSES, quantidade, reais, type Classe } from "@/lib/portfolio";
import { Aviso } from "./Aviso";

const MODELO = "/modelos/modelo-importacao-portfolio.csv";
const TITULO_CLASSE = Object.fromEntries(CLASSES.map((c) => [c.id, c.titulo])) as Record<Classe, string>;

type Etapa =
  | { e: "escolher"; erro?: string }
  | { e: "previa"; arquivo: string; linhas: LinhaImportada[]; erro?: string }
  | { e: "importando"; feito: number; total: number }
  | { e: "fim"; gravadas: number; repetidas: number; erros: number; falha?: string };

/**
 * Importar planilha: escolher o arquivo, ver a prévia (cada linha com a situação) e importar.
 * O arquivo é lido no navegador só para a prévia e não fica guardado; o servidor confere de novo ao gravar.
 */
export function ImportarPlanilha({ real, ops, existe, titulosTesouro, nomeDe, aoImportarSimulado, aoFechar }: {
  real: boolean;
  ops: Operacao[];
  existe: (classe: Classe, ativo: string) => boolean;
  titulosTesouro: string[];
  nomeDe: (classe: Classe, ativo: string) => string;
  /** Login simulado: as linhas entram só na tela. */
  aoImportarSimulado: (novas: Operacao[]) => void;
  aoFechar: () => void;
}) {
  const [etapa, setEtapa] = useState<Etapa>({ e: "escolher" });
  const [filtro, setFiltro] = useState<Situacao | "todas">("todas");
  const [arrastando, setArrastando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    if (/\.(xlsx?|ods|numbers)$/i.test(arquivo.name)) return setEtapa({ e: "escolher", erro: "Este arquivo é uma planilha do Excel. Salve como CSV (Arquivo › Salvar como › CSV UTF-8) e envie de novo." });
    if (arquivo.size > TAMANHO_MAXIMO) return setEtapa({ e: "escolher", erro: "Arquivo grande demais (máximo de 1 MB). Divida em mais de um arquivo." });
    const texto = decodificar(await arquivo.arrayBuffer());
    const r = previa(texto, { existe, titulosTesouro, hoje: hojeSP() }, ops);
    if (!r.linhas.length) return setEtapa({ e: "escolher", erro: r.erro });
    setFiltro("todas");
    setEtapa({ e: "previa", arquivo: arquivo.name, linhas: r.linhas, erro: r.erro });
  }

  function soltar(ev: DragEvent<HTMLLabelElement>) {
    ev.preventDefault();
    setArrastando(false);
    void ler(ev.dataTransfer.files?.[0]);
  }

  async function importar(linhas: LinhaImportada[]) {
    const prontas = ordemDeGravacao(linhas.filter((l) => l.situacao === "pronta").map((l) => ({ ...l, op: l.op! })));
    const erros = linhas.filter((l) => l.situacao === "erro").length;
    const repetidasNaPrevia = linhas.filter((l) => l.situacao === "repetida").length;
    setEtapa({ e: "importando", feito: 0, total: prontas.length });

    if (!real) {
      const novas: Operacao[] = [];
      for (const [i, { op }] of prontas.entries()) {
        let extra: Partial<Operacao> = {};
        if (op.classe === "cripto") {
          const ptax = await dolarDoDia(op.data);
          if (!ptax) return setEtapa({ e: "fim", gravadas: 0, repetidas: repetidasNaPrevia, erros, falha: "Não consegui a cotação do dólar (PTAX) agora. Tente de novo em alguns minutos." });
          extra = { dolar: ptax.dolar, ...valoresCripto(op, ptax.dolar) };
        }
        novas.push({ id: `imp${Date.now()}${i}`, classe: op.classe, ativo: op.ativo, tipo: op.tipo, data: op.data, quantidade: op.quantidade, preco: op.preco, taxas: op.taxas, ...extra });
      }
      aoImportarSimulado(novas);
      return setEtapa({ e: "fim", gravadas: novas.length, repetidas: repetidasNaPrevia, erros });
    }

    let gravadas = 0;
    let repetidas = repetidasNaPrevia;
    for (let i = 0; i < prontas.length; i += LOTE) {
      const lote = prontas.slice(i, i + LOTE).map((l) => l.op);
      const r = await importarOperacoes(lote);
      gravadas += r.gravadas;
      if (!r.ok) return setEtapa({ e: "fim", gravadas, repetidas, erros, falha: r.erro });
      repetidas += r.repetidas;
      setEtapa({ e: "importando", feito: Math.min(i + LOTE, prontas.length), total: prontas.length });
    }
    setEtapa({ e: "fim", gravadas, repetidas, erros });
  }

  const contagem = useMemo(() => {
    const c = { pronta: 0, repetida: 0, erro: 0 };
    if (etapa.e === "previa") for (const l of etapa.linhas) c[l.situacao]++;
    return c;
  }, [etapa]);

  const ativoDe = (l: LinhaImportada) => (l.op ? (l.op.classe === "tesouro" ? nomeDe(l.op.classe, l.op.ativo) : l.op.ativo) : l.texto.ativo || "—");

  const fecharOuRecarregar = () => (real && etapa.e === "fim" && etapa.gravadas > 0 ? window.location.reload() : aoFechar());

  return (
    <Aviso titulo="Importar planilha" largo aoFechar={etapa.e === "importando" ? () => {} : fecharOuRecarregar}>
      {etapa.e === "escolher" && (
        <div className="imp">
          <p>Uma planilha só para <b>ações, ETFs, cripto e Tesouro Direto</b>, uma linha por compra ou venda. Baixe o modelo, preencha (ou cole os seus lançamentos), salve em CSV e envie aqui. Antes de gravar, você vê tudo o que vai entrar.</p>
          <a className="imp-modelo" href={MODELO} download>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Baixar modelo (CSV)
          </a>
          <label className={`imp-area${arrastando ? " arrastando" : ""}`} onDragOver={(ev) => { ev.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={soltar}>
            <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(ev: ChangeEvent<HTMLInputElement>) => { void ler(ev.target.files?.[0]); ev.target.value = ""; }} data-foco />
            <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span><b>Escolha o arquivo CSV</b> ou arraste para cá</span>
            <small>Até 1 MB e 2.000 lançamentos</small>
          </label>
          {etapa.erro && <p className="err" role="alert">{etapa.erro}</p>}
          <details className="imp-colunas">
            <summary>Como preencher cada coluna</summary>
            <dl>
              <dt>Data</dt><dd>dd/mm/aaaa, a data da compra ou venda.</dd>
              <dt>Tipo de investimento</dt><dd>Ações, ETFs, Cripto ou Tesouro Direto.</dd>
              <dt>Ativo</dt><dd>Código da B3 (PETR4, BOVA11), a moeda (BTC, ETH) ou o nome do título (Tesouro IPCA+ 2032).</dd>
              <dt>Vencimento</dt><dd>Só no Tesouro, dd/mm/aaaa (ex.: 15/08/2032).</dd>
              <dt>Tipo de ordem</dt><dd>Compra ou Venda.</dd>
              <dt>Quantidade</dt><dd>Aceita vírgula (3,20 títulos; 0,005 BTC).</dd>
              <dt>Preço unitário</dt><dd>Preço de cada ação, título ou moeda.</dd>
              <dt>Moeda</dt><dd>Vazia ou R$. Em cripto, pode ser US$ (o portal converte pelo dólar PTAX do dia).</dd>
              <dt>Taxas</dt><dd>Opcional, só em ações e ETFs (corretagem e emolumentos da nota).</dd>
            </dl>
          </details>
          <p className="note">O arquivo é lido só para importar e não fica guardado. Vendas precisam das compras anteriores (no arquivo ou já na carteira).</p>
          <div className="botoes"><button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button></div>
        </div>
      )}

      {etapa.e === "previa" && (
        <div className="imp">
          <p className="imp-arquivo">Arquivo: <b>{etapa.arquivo}</b> · {etapa.linhas.length.toLocaleString("pt-BR")} {etapa.linhas.length === 1 ? "lançamento" : "lançamentos"}</p>
          <div className="chips imp-filtros" role="group" aria-label="Filtrar a prévia">
            <button type="button" className="chip" aria-pressed={filtro === "todas"} onClick={() => setFiltro("todas")}>Todas ({etapa.linhas.length})</button>
            <button type="button" className="chip imp-ok" aria-pressed={filtro === "pronta"} onClick={() => setFiltro("pronta")}>✓ Prontas ({contagem.pronta})</button>
            {contagem.repetida > 0 && <button type="button" className="chip" aria-pressed={filtro === "repetida"} onClick={() => setFiltro("repetida")}>↺ Já na carteira ({contagem.repetida})</button>}
            {contagem.erro > 0 && <button type="button" className="chip imp-erro" aria-pressed={filtro === "erro"} onClick={() => setFiltro("erro")}>✕ Com erro ({contagem.erro})</button>}
          </div>
          <ul className="imp-lista">
            {etapa.linhas.filter((l) => filtro === "todas" || l.situacao === filtro).map((l) => (
              <li key={l.linha} className={`imp-${l.situacao}`}>
                <div className="imp-lista-topo"><b>{ativoDe(l)}</b><span>{l.op ? TITULO_CLASSE[l.op.classe] : l.texto.classe}</span></div>
                <div className="imp-lista-meio">Linha {l.linha} · {l.op ? dataBR(l.op.data) : l.texto.data || "—"} · {l.op ? (l.op.tipo === "compra" ? "Compra" : "Venda") : l.texto.tipo || "—"} · {qtdDe(l)} × {precoDe(l)}</div>
                <Situ l={l} />
              </li>
            ))}
          </ul>
          <div className="pf-tabela imp-tabela">
            <table>
              <thead><tr>
                <th><span>Linha</span></th><th><span>Data</span></th><th><span>Ativo</span></th><th><span>Ordem</span></th>
                <th className="num"><span>Quantidade</span></th><th className="num"><span>Preço</span></th><th><span>Situação</span></th>
              </tr></thead>
              <tbody>
                {etapa.linhas.filter((l) => filtro === "todas" || l.situacao === filtro).map((l) => (
                  <tr key={l.linha} className={`imp-${l.situacao}`}>
                    <td className="imp-n">{l.linha}</td>
                    <td>{l.op ? dataBR(l.op.data) : l.texto.data || "—"}</td>
                    <td className="imp-ativo">
                      {ativoDe(l)}
                      <small>{l.op ? TITULO_CLASSE[l.op.classe] : l.texto.classe}</small>
                    </td>
                    <td>{l.op ? (l.op.tipo === "compra" ? "Compra" : "Venda") : l.texto.tipo || "—"}</td>
                    <td className="num">{qtdDe(l)}</td>
                    <td className="num">{precoDe(l)}</td>
                    <td className="imp-sit"><Situ l={l} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {etapa.erro && <p className="err" role="alert">{etapa.erro}</p>}
          <p className="note">{contagem.erro > 0 ? "As linhas com erro ficam de fora. Corrija no arquivo e envie de novo quando quiser: o que já entrou não se repete." : "Linhas que já estão na carteira são puladas, então dá para enviar o mesmo arquivo de novo sem duplicar."}</p>
          <div className="botoes">
            <button type="button" className="ghostbtn-claro" onClick={() => { setEtapa({ e: "escolher" }); setTimeout(() => input.current?.click(), 0); }}>Escolher outro arquivo</button>
            <button type="button" className="btn" style={{ height: 46 }} disabled={contagem.pronta === 0 || !!etapa.erro} onClick={() => void importar(etapa.linhas)} data-foco>
              {contagem.pronta === 0 ? "Nada para importar" : `Importar ${contagem.pronta.toLocaleString("pt-BR")} ${contagem.pronta === 1 ? "lançamento" : "lançamentos"}`}
            </button>
          </div>
        </div>
      )}

      {etapa.e === "importando" && (
        <div className="imp" aria-live="polite">
          <p>Importando {etapa.feito.toLocaleString("pt-BR")} de {etapa.total.toLocaleString("pt-BR")}… Não feche esta janela.</p>
          <div className="imp-barra" role="progressbar" aria-valuemin={0} aria-valuemax={etapa.total} aria-valuenow={etapa.feito}><span style={{ width: `${etapa.total ? (etapa.feito / etapa.total) * 100 : 0}%` }} /></div>
        </div>
      )}

      {etapa.e === "fim" && (
        <div className="imp" aria-live="polite">
          {etapa.gravadas > 0 && <p className="ok imp-fim">✓ {etapa.gravadas.toLocaleString("pt-BR")} {etapa.gravadas === 1 ? "lançamento importado" : "lançamentos importados"}.</p>}
          <ul>
            {etapa.repetidas > 0 && <li>{etapa.repetidas.toLocaleString("pt-BR")} já {etapa.repetidas === 1 ? "estava" : "estavam"} na carteira e {etapa.repetidas === 1 ? "foi pulado" : "foram pulados"}.</li>}
            {etapa.erros > 0 && <li>{etapa.erros.toLocaleString("pt-BR")} {etapa.erros === 1 ? "linha com erro ficou" : "linhas com erro ficaram"} de fora.</li>}
          </ul>
          {etapa.falha && <p className="err" role="alert">A importação parou: {etapa.falha}</p>}
          <div className="botoes"><button type="button" className="btn" style={{ height: 46 }} onClick={fecharOuRecarregar} data-foco>{real && etapa.gravadas > 0 ? "Ver carteira atualizada" : "Fechar"}</button></div>
        </div>
      )}
    </Aviso>
  );
}

const qtdDe = (l: LinhaImportada) => (l.op ? quantidade(l.op.quantidade, l.op.classe) : l.texto.quantidade || "—");
const precoDe = (l: LinhaImportada) =>
  l.op ? (l.op.moeda === "USD" ? `US$ ${l.op.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : reais(l.op.preco)) : l.texto.preco || "—";

function Situ({ l }: { l: LinhaImportada }) {
  return (
    <>
      {l.situacao === "pronta" ? <span className="imp-tag ok">✓ Pronta</span> : l.situacao === "repetida" ? <span className="imp-tag rep">↺ Já na carteira</span> : <span className="imp-tag erro">✕ {l.motivo}</span>}
      {l.aviso && <small className="imp-aviso">{l.aviso}</small>}
    </>
  );
}
