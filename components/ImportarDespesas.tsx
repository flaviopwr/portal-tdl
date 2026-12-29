"use client";

import { useMemo, useRef, useState } from "react";
import { importarDespesas } from "@/app/ferramentas/diario-financeiro/acoes";
import { CATEGORIAS, LIMITE_LANCAMENTOS, rotuloCategoria, rotuloForma, type DadosLancamento, type Lancamento } from "@/lib/diario";
import { dataBR } from "@/lib/formatos";
import { decodificar, TAMANHO_MAXIMO, type Situacao } from "@/lib/importacao";
import { conferirComDiario, lerPlanilhaDespesas, type LinhaDespesa } from "@/lib/importacao-despesas";
import { hojeSP } from "@/lib/patrimonio";
import { reais } from "@/lib/portfolio";
import { Aviso } from "./Aviso";

type Etapa =
  | { e: "escolher"; erro?: string }
  | { e: "previa"; arquivo: string; linhas: LinhaDespesa[]; erro?: string; perguntar?: boolean }
  | { e: "importando" }
  | { e: "fim"; gravadas: number; repetidas: number; ajustadas: number; erros: number };

const nl = (n: number) => n.toLocaleString("pt-BR");
const despesas = (n: number) => `${nl(n)} ${n === 1 ? "despesa" : "despesas"}`;

/** Importar despesas: escolher o arquivo, ver a prévia de cada linha e importar. Mesmo fluxo da importação do Portfolio. */
export function ImportarDespesas({ real, lancs, aoImportarSimulado, aoFechar }: { real: boolean; lancs: Lancamento[]; aoImportarSimulado: (d: DadosLancamento[]) => void; aoFechar: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>({ e: "escolher" });
  const [filtro, setFiltro] = useState<Situacao | "todas">("todas");
  const [arrastando, setArrastando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    if (/\.(xlsx?|ods|numbers)$/i.test(arquivo.name)) return setEtapa({ e: "escolher", erro: "Este arquivo é uma planilha do Excel. Salve como CSV (Arquivo › Salvar como › CSV UTF-8) e envie de novo." });
    if (/\.(pdf|ofx)$/i.test(arquivo.name)) return setEtapa({ e: "escolher", erro: "O portal lê só arquivos CSV. Baixe o modelo, copie as despesas para ele e envie." });
    if (arquivo.size > TAMANHO_MAXIMO) return setEtapa({ e: "escolher", erro: "Arquivo grande demais (máximo de 1 MB). Divida em mais de um arquivo." });
    const r = lerPlanilhaDespesas(decodificar(await arquivo.arrayBuffer()), hojeSP());
    if ("erro" in r) return setEtapa({ e: "escolher", erro: r.erro });
    const linhas = conferirComDiario(r.linhas, lancs);
    setFiltro("todas");
    setEtapa({ e: "previa", arquivo: arquivo.name, linhas, erro: lancs.length + linhas.filter((l) => l.situacao === "pronta").length > LIMITE_LANCAMENTOS ? `O Diário aceita até ${nl(LIMITE_LANCAMENTOS)} lançamentos.` : undefined });
  }

  /** `comErros`: a pessoa viu os erros e mandou carregar mesmo assim (as linhas que têm ajuste entram ajustadas). */
  async function importar(p: Extract<Etapa, { e: "previa" }>, comErros = false) {
    // Vão as prontas e as já conhecidas: o servidor confere as repetidas com o que está gravado agora
    const ajustadas = comErros ? p.linhas.filter((l) => l.situacao === "erro" && l.ajuste) : [];
    const validas = [...p.linhas.filter((l) => l.dados).map((l) => l.dados!), ...ajustadas.map((l) => l.ajuste!.dados)];
    const prontas = [...p.linhas.filter((l) => l.situacao === "pronta").map((l) => l.dados!), ...ajustadas.map((l) => l.ajuste!.dados)];
    const erros = p.linhas.length - validas.length;
    setEtapa({ e: "importando" });
    if (!real) {
      aoImportarSimulado(prontas);
      return setEtapa({ e: "fim", gravadas: prontas.length, repetidas: validas.length - prontas.length, ajustadas: ajustadas.length, erros });
    }
    const r = await importarDespesas(validas).catch(() => ({ ok: false as const, erro: "Não foi possível importar agora. Tente de novo." }));
    if (!r.ok) return setEtapa({ ...p, perguntar: false, erro: r.erro });
    setEtapa({ e: "fim", gravadas: r.gravadas, repetidas: r.repetidas, ajustadas: ajustadas.length, erros });
  }

  const n = useMemo(() => {
    const c = { pronta: 0, repetida: 0, erro: 0, ajuste: 0, total: 0 };
    if (etapa.e === "previa") for (const l of etapa.linhas) { c[l.situacao]++; if (l.situacao === "erro" && l.ajuste) c.ajuste++; if (l.situacao === "pronta") c.total += Math.round(l.dados!.valor * 100); }
    return c;
  }, [etapa]);
  const visiveis = etapa.e === "previa" ? etapa.linhas.filter((l) => filtro === "todas" || l.situacao === filtro) : [];
  const cat = (l: LinhaDespesa) => (l.dados ? rotuloCategoria("despesa", l.dados.categoria) : l.texto.categoria || "—");
  const data = (l: LinhaDespesa) => (l.dados ? dataBR(l.dados.data) : l.texto.data || "—");
  const forma = (l: LinhaDespesa) => (l.dados ? rotuloForma(l.dados.forma) : l.texto.forma || "—");
  const valor = (l: LinhaDespesa) => (l.dados ? reais(l.dados.valor) : l.texto.valor || "—");
  const Situ = ({ l }: { l: LinhaDespesa }) => l.situacao === "pronta" ? <span className="imp-tag ok">✓ Pronta</span> : l.situacao === "repetida" ? <span className="imp-tag rep">↺ Já no Diário</span> : <span className="imp-tag erro">✕ {l.motivo}{l.ajuste ? "" : " Não dá para carregar."}</span>;
  const fechar = () => (real && etapa.e === "fim" && etapa.gravadas > 0 ? window.location.reload() : aoFechar());

  return (
    <Aviso titulo="Importar despesas" largo aoFechar={etapa.e === "importando" ? () => {} : fechar}>
      {etapa.e === "escolher" && (
        <div className="imp">
          <p>Uma planilha com uma linha por despesa. Baixe o modelo, preencha (ou cole as suas despesas), salve em CSV e envie aqui. Antes de gravar, você vê tudo o que vai entrar.</p>
          <a className="imp-modelo" href="/modelos/modelo-importacao-despesas.csv" download>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Baixar modelo (CSV)
          </a>
          <label className={`imp-area${arrastando ? " arrastando" : ""}`} onDragOver={(ev) => { ev.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={(ev) => { ev.preventDefault(); setArrastando(false); void ler(ev.dataTransfer.files?.[0]); }}>
            <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(ev) => { void ler(ev.target.files?.[0]); ev.target.value = ""; }} data-foco />
            <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5l5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span><b>Escolha o arquivo CSV</b> ou arraste para cá</span>
            <small>Até 1 MB e 2.000 despesas</small>
          </label>
          {etapa.erro && <p className="err" role="alert">{etapa.erro}</p>}
          <details className="imp-colunas">
            <summary>Como preencher cada coluna</summary>
            <dl>
              <dt>Data</dt><dd>dd/mm/aaaa, até hoje.</dd>
              <dt>Categoria</dt><dd>{CATEGORIAS.despesa.map((c) => c.rotulo).join("; ")}.</dd>
              <dt>Forma</dt><dd>Dinheiro ou Banco (Pix, cartão, transferência ou boleto). Vazia conta como Banco.</dd>
              <dt>Valor</dt><dd>Em reais, com vírgula (386,40).</dd>
            </dl>
          </details>
          <p className="note">Apague os exemplos do modelo antes de enviar. O arquivo é lido no seu navegador e não fica guardado.</p>
          <div className="botoes"><button type="button" className="ghostbtn-claro" onClick={aoFechar}>Cancelar</button></div>
        </div>
      )}
      {etapa.e === "previa" && etapa.perguntar && (
        <div className="imp" role="group" aria-label="Linhas com erro">
          <p className="imp-pergunta"><b>{n.erro === 1 ? "1 linha tem erro." : `${nl(n.erro)} linhas têm erro.`} Deseja carregar mesmo assim?</b></p>
          <ul className="imp-erros">
            {etapa.linhas.filter((l) => l.situacao === "erro").map((l) => (
              <li key={l.linha}>
                <div className="imp-lista-topo"><b>Linha {l.linha} · {l.texto.categoria || "sem categoria"}</b><b>{l.ajuste ? reais(l.ajuste.dados.valor) : l.texto.valor || "—"}</b></div>
                <span className="imp-tag erro">✕ {l.motivo}</span>
                <span className="imp-destino">{l.ajuste ? `Se carregar, ${l.ajuste.como}.` : "Fica de fora: sem data e valor válidos, não há como registrar."}</span>
              </li>
            ))}
          </ul>
          {n.ajuste > 0 && <p className="note">Depois de carregar, dá para corrigir a categoria com o lápis, na lista de Despesas.</p>}
          <div className="botoes">
            <button type="button" className="ghostbtn-claro" onClick={() => setEtapa({ ...etapa, perguntar: false })}>Voltar</button>
            {n.ajuste > 0 && n.pronta > 0 && <button type="button" className="ghostbtn-claro" onClick={() => void importar(etapa)}>Só {n.pronta === 1 ? "a 1" : `as ${nl(n.pronta)}`} sem erro</button>}
            {n.ajuste > 0
              ? <button type="button" className="btn" style={{ height: 46 }} onClick={() => void importar(etapa, true)}>Carregar com os erros ({nl(n.pronta + n.ajuste)})</button>
              : <button type="button" className="btn" style={{ height: 46 }} onClick={() => void importar(etapa)}>Carregar as outras ({nl(n.pronta)})</button>}
          </div>
        </div>
      )}
      {etapa.e === "previa" && !etapa.perguntar && (
        <div className="imp">
          <p className="imp-arquivo">Arquivo: <b>{etapa.arquivo}</b> · {despesas(etapa.linhas.length)} · prontas somam <b>{reais(n.total / 100)}</b></p>
          <div className="chips imp-filtros" role="group" aria-label="Filtrar a prévia">
            <button type="button" className="chip" aria-pressed={filtro === "todas"} onClick={() => setFiltro("todas")}>Todas ({etapa.linhas.length})</button>
            <button type="button" className="chip imp-ok" aria-pressed={filtro === "pronta"} onClick={() => setFiltro("pronta")}>✓ Prontas ({n.pronta})</button>
            {n.repetida > 0 && <button type="button" className="chip" aria-pressed={filtro === "repetida"} onClick={() => setFiltro("repetida")}>↺ Já no Diário ({n.repetida})</button>}
            {n.erro > 0 && <button type="button" className="chip imp-erro" aria-pressed={filtro === "erro"} onClick={() => setFiltro("erro")}>✕ Com erro ({n.erro})</button>}
          </div>
          <ul className="imp-lista">
            {visiveis.map((l) => <li key={l.linha} className={`imp-${l.situacao}`}><div className="imp-lista-topo"><b>{cat(l)}</b><b>{valor(l)}</b></div><div className="imp-lista-meio">Linha {l.linha} · {data(l)} · {forma(l)}</div><Situ l={l} /></li>)}
          </ul>
          <div className="pf-tabela imp-tabela"><table>
            <thead><tr><th><span>Linha</span></th><th><span>Data</span></th><th><span>Categoria</span></th><th><span>Forma</span></th><th className="num"><span>Valor</span></th><th><span>Situação</span></th></tr></thead>
            <tbody>{visiveis.map((l) => <tr key={l.linha} className={`imp-${l.situacao}`}><td className="imp-n">{l.linha}</td><td>{data(l)}</td><td className="imp-ativo">{cat(l)}</td><td>{forma(l)}</td><td className="num">{valor(l)}</td><td className="imp-sit"><Situ l={l} /></td></tr>)}</tbody>
          </table></div>
          {etapa.erro && <p className="err" role="alert">{etapa.erro}</p>}
          <p className="note">{n.pronta + n.ajuste === 0 ? "Nada novo para importar neste arquivo. " : ""}{n.erro > 0 ? "Há linhas com erro. Você pode corrigir no arquivo e enviar de novo, ou continuar e escolher se carrega mesmo assim." : "Despesas que já estão no Diário são puladas, então dá para enviar o mesmo arquivo de novo sem duplicar."}</p>
          <div className="botoes">
            <button type="button" className="ghostbtn-claro" onClick={() => { setEtapa({ e: "escolher" }); setTimeout(() => input.current?.click(), 0); }}>Escolher outro arquivo</button>
            <button type="button" className="btn" style={{ height: 46 }} onClick={() => (n.pronta + n.ajuste === 0 ? aoFechar() : n.erro > 0 ? setEtapa({ ...etapa, perguntar: true, erro: undefined }) : void importar(etapa))} data-foco>{n.pronta + n.ajuste === 0 ? "Fechar" : n.erro > 0 ? "Continuar" : `Importar ${despesas(n.pronta)}`}</button>
          </div>
        </div>
      )}
      {etapa.e === "importando" && <div className="imp" aria-live="polite"><p>Importando… Não feche esta janela.</p></div>}
      {etapa.e === "fim" && (
        <div className="imp" aria-live="polite">
          {etapa.gravadas > 0 ? <p className="ok imp-fim">✓ {despesas(etapa.gravadas)} {etapa.gravadas === 1 ? "importada" : "importadas"}.</p> : <p>Nenhuma despesa nova: todas já estavam no Diário.</p>}
          <ul>
            {etapa.repetidas > 0 && etapa.gravadas > 0 && <li>{nl(etapa.repetidas)} já {etapa.repetidas === 1 ? "estava no Diário e foi pulada" : "estavam no Diário e foram puladas"}.</li>}
            {etapa.ajustadas > 0 && <li>{nl(etapa.ajustadas)} com erro {etapa.ajustadas === 1 ? "foi carregada com ajuste" : "foram carregadas com ajuste"} (categoria Outras ou forma Banco).</li>}
            {etapa.erros > 0 && <li>{nl(etapa.erros)} {etapa.erros === 1 ? "linha com erro ficou" : "linhas com erro ficaram"} de fora.</li>}
          </ul>
          <div className="botoes"><button type="button" className="btn" style={{ height: 46 }} onClick={fechar} data-foco>{real && etapa.gravadas > 0 ? "Ver o Diário atualizado" : "Fechar"}</button></div>
        </div>
      )}
    </Aviso>
  );
}
