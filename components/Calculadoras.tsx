"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  ESCALAS,
  PERFIS_RENDA,
  aporteParaMeta,
  fatorSerie,
  jurosCompostos,
  mesesPorExtenso,
  pontosResumo,
  posicaoNaEscala,
  reservaEmergencia,
  taxaMensal,
  tempoAteMeta,
  type Ponto,
  type PerfilRenda,
} from "@/lib/calculadoras";
import { Distribuicao, Grafico, Tabela, brl, brlCurto } from "./calc/Grafico";
import { useSessao } from "./Sessao";

/** Os valores ajustados ficam só no navegador: nada é enviado ao portal. */

const dec = (v: number, casas = 2) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas }).format(v);
const fixo = (v: number, casas: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v);
const taxaTexto = (v: number) => `${dec(v)}%`;
const anosTexto = (v: number) => (v === 1 ? "1 ano" : `${v} anos`);
const mensalTexto = (anual: number) => `${fixo(taxaMensal(anual) * 100, 3)}% ao mês`;

/** Barra de arrastar sobre uma escala de valores (passos maiores nos valores altos). Funciona com o teclado (setas, Home, End). */
function Barra({ id, rotulo, valores, valor, muda, formato, limite = formato, ajuda }: {
  id: string;
  rotulo: string;
  valores: number[];
  valor: number;
  muda: (v: number) => void;
  formato: (v: number) => string;
  limite?: (v: number) => string;
  ajuda?: string;
}) {
  const pos = posicaoNaEscala(valores, valor);
  const f = pos / (valores.length - 1);
  return (
    <div className="calc-slider">
      <div className="calc-slider-topo">
        <label htmlFor={id}>{rotulo}</label>
        <output htmlFor={id}>{formato(valor)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={valores.length - 1}
        step={1}
        value={pos}
        aria-valuetext={formato(valor)}
        onChange={(e) => muda(valores[Number(e.target.value)])}
        style={{ "--f": f } as CSSProperties}
      />
      <div className="calc-slider-lim" aria-hidden="true">
        <span>{limite(valores[0])}</span>
        <span>{limite(valores[valores.length - 1])}</span>
      </div>
      {ajuda && <p className="calc-slider-ajuda">{ajuda}</p>}
    </div>
  );
}

const dinheiro = { formato: (v: number) => brl(v), limite: brlCurto };
const taxa = { formato: (v: number) => `${taxaTexto(v)} ao ano`, limite: taxaTexto };

function Cartao({ id, titulo, texto, children }: { id: string; titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="card calc" aria-labelledby={`t-${id}`}>
      <div>
        <h2 className="display" id={`t-${id}`}>{titulo}</h2>
        <p className="calc-texto">{texto}</p>
        <div className="rule" />
      </div>
      {children}
    </section>
  );
}

function Resultado({ rotulo, valor, children }: { rotulo: string; valor: string; children?: ReactNode }) {
  return (
    <div className="calc-res" role="status" aria-live="polite">
      <span className="calc-rot">{rotulo}</span>
      <strong className="calc-valor">{valor}</strong>
      {children}
    </div>
  );
}

/** Parte comum a todas as calculadoras: gráfico de evolução + barra de distribuição, fórmula e tabela. */
function Evolucao({ serie, metaRotulo, metaCurto, descricao, formula }: { serie: Ponto[]; metaRotulo?: string; metaCurto?: string; descricao: string; formula: ReactNode }) {
  const { pontos } = useMemo(() => pontosResumo(serie), [serie]);
  const fim = serie[serie.length - 1];
  return (
    <>
      <div className="calc-visual">
        <Grafico pontos={pontos} metaRotulo={metaRotulo} metaCurto={metaCurto} descricao={descricao} />
        <Distribuicao aportes={fim.aportes} juros={fim.juros} />
      </div>
      <div className="calc-formula">
        <h3>Fórmula usada</h3>
        {formula}
      </div>
      <Tabela pontos={pontos} metaRotulo={metaRotulo} />
    </>
  );
}

/** Uma linha da fórmula: a conta em si e, opcionalmente, a explicação dos termos. */
const Eq = ({ children }: { children: ReactNode }) => <p className="calc-eq">{children}</p>;

function JurosCompostos() {
  const [v, set] = useState({ inicial: 1000, mensal: 500, taxa: 10, anos: 20 });
  const muda = (k: keyof typeof v) => (x: number) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(() => jurosCompostos({ inicial: v.inicial, mensal: v.mensal, taxaAnual: v.taxa, anos: v.anos }), [v]);
  const i = taxaMensal(v.taxa);
  const cresc = Math.pow(1 + i, r.meses);
  return (
    <Cartao id="juros" titulo="Juros compostos" texto="Quanto o seu dinheiro pode virar com um valor inicial, aportes todo mês e o tempo trabalhando a favor.">
      <div className="calc-topo">
        <div className="calc-campos">
          <Barra id="j-ini" rotulo="Valor inicial" valores={ESCALAS.patrimonio} valor={v.inicial} muda={muda("inicial")} {...dinheiro} />
          <Barra id="j-men" rotulo="Aporte por mês" valores={ESCALAS.aporte} valor={v.mensal} muda={muda("mensal")} {...dinheiro} />
          <Barra id="j-tax" rotulo="Rentabilidade" valores={ESCALAS.taxa} valor={v.taxa} muda={muda("taxa")} {...taxa} />
          <Barra id="j-ano" rotulo="Prazo" valores={ESCALAS.anos} valor={v.anos} muda={muda("anos")} formato={anosTexto} />
        </div>
        <Resultado rotulo={`Em ${mesesPorExtenso(r.meses)}, você teria`} valor={brl(r.final)}>
          <p className="calc-det">Você investiu {brl(r.investido)}. Os juros somam {brl(r.juros)}.</p>
        </Resultado>
      </div>
      <Evolucao
        serie={r.serie}
        descricao={`Evolução em ${mesesPorExtenso(r.meses)}: total de ${brl(r.final)}, sendo ${brl(r.investido)} de aportes e ${brl(r.juros)} de juros.`}
        formula={
          <>
            <Eq>Total = Inicial × (1 + i)<sup>n</sup> + Aporte × [(1 + i)<sup>n</sup> − 1] ÷ i</Eq>
            <Eq>Aportes acumulados = Inicial + Aporte × n &nbsp;·&nbsp; Juros = Total − Aportes acumulados</Eq>
            <Eq>i = (1 + rentabilidade ao ano)<sup>1/12</sup> − 1 &nbsp;·&nbsp; n = número de meses</Eq>
            <p className="calc-com">
              Com os seus números: i = {mensalTexto(v.taxa)}, n = {r.meses} meses, (1 + i)<sup>n</sup> = {fixo(cresc, 4)}.
              Total = {brl(v.inicial)} × {fixo(cresc, 4)} + {brl(v.mensal)} × {fixo(fatorSerie(i, r.meses), 2)} = <b>{brl(r.final)}</b>.
            </p>
          </>
        }
      />
    </Cartao>
  );
}

function Reserva() {
  const [v, set] = useState({ gasto: 4000, guardado: 0, aporte: 500, taxa: 10 });
  const [perfil, setPerfil] = useState<PerfilRenda>("clt");
  const muda = (k: keyof typeof v) => (x: number) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(
    () => reservaEmergencia({ gastoMensal: v.gasto, perfil, guardado: v.guardado, aporteMensal: v.aporte, taxaAnual: v.taxa }),
    [v, perfil],
  );
  return (
    <Cartao id="reserva" titulo="Reserva de emergência" texto="O bote salva-vidas: quanto guardar para atravessar um imprevisto sem vender investimento nem pegar empréstimo.">
      <div className="calc-topo">
        <div className="calc-campos">
          <Barra id="r-gas" rotulo="Gasto essencial por mês" valores={ESCALAS.gasto} valor={v.gasto} muda={muda("gasto")} {...dinheiro} />
          <fieldset className="calc-opcoes">
            <legend>Sua renda</legend>
            <div>
              {PERFIS_RENDA.map((p) => (
                <label key={p.id} className={perfil === p.id ? "on" : undefined}>
                  <input type="radio" name="r-perfil" value={p.id} checked={perfil === p.id} onChange={() => setPerfil(p.id)} />
                  <span>{p.curto}</span>
                  <small>{p.meses} meses</small>
                </label>
              ))}
            </div>
          </fieldset>
          <Barra id="r-gua" rotulo="Já tenho guardado" valores={ESCALAS.patrimonio} valor={v.guardado} muda={muda("guardado")} {...dinheiro} />
          <Barra id="r-apo" rotulo="Consigo guardar por mês" valores={ESCALAS.aporte} valor={v.aporte} muda={muda("aporte")} {...dinheiro} />
          <Barra id="r-tax" rotulo="Rendimento da reserva" valores={ESCALAS.taxa} valor={v.taxa} muda={muda("taxa")} {...taxa} />
        </div>
        <Resultado rotulo={`Reserva ideal: ${r.meses} meses de gasto essencial`} valor={brl(r.ideal)}>
          <p className="calc-det">
            {r.falta === 0
              ? "Sua reserva já está completa. Mantenha o valor atualizado quando os gastos mudarem."
              : r.mesesParaCompletar === null
                ? `Faltam ${brl(r.falta)}. Informe quanto consegue guardar por mês para ver o prazo.`
                : `Faltam ${brl(r.falta)}. Guardando ${brl(v.aporte)} por mês, ela fica completa em ${mesesPorExtenso(r.mesesParaCompletar)}.`}
          </p>
          <p className="calc-det">Deixe a reserva onde dá para sacar no mesmo dia e com baixo risco.</p>
        </Resultado>
      </div>
      <Evolucao
        serie={r.serie}
        metaRotulo="Reserva ideal"
        metaCurto="Ideal"
        descricao={`Evolução da reserva mês a mês até ${brl(r.ideal)}.`}
        formula={
          <>
            <Eq>Reserva ideal = Gasto essencial × meses de proteção (3, 6 ou 12, conforme a renda)</Eq>
            <Eq>Saldo do mês = Saldo do mês anterior × (1 + i) + Valor guardado no mês</Eq>
            <Eq>i = (1 + rendimento ao ano)<sup>1/12</sup> − 1 &nbsp;·&nbsp; Prazo = primeiro mês em que o saldo alcança a reserva ideal</Eq>
            <p className="calc-com">
              Com os seus números: Reserva ideal = {brl(v.gasto)} × {r.meses} = <b>{brl(r.ideal)}</b>; i = {mensalTexto(v.taxa)}
              {r.mesesParaCompletar ? <>; prazo = <b>{r.mesesParaCompletar} {r.mesesParaCompletar === 1 ? "mês" : "meses"}</b></> : null}.
            </p>
          </>
        }
      />
    </Cartao>
  );
}

function AporteMeta() {
  const [v, set] = useState({ meta: 500000, anos: 20, inicial: 10000, taxa: 10, inflacao: 4 });
  const muda = (k: keyof typeof v) => (x: number) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(() => aporteParaMeta({ meta: v.meta, anos: v.anos, inicial: v.inicial, taxaAnual: v.taxa, inflacaoAnual: v.inflacao }), [v]);
  const i = taxaMensal(v.taxa);
  const n = v.anos * 12;
  const cresc = Math.pow(1 + i, n);
  return (
    <Cartao id="aporte" titulo="Aporte para uma meta" texto="Escolha o porto de destino e o prazo: veja quanto investir por mês para chegar lá com o mesmo poder de compra de hoje.">
      <div className="calc-topo">
        <div className="calc-campos">
          <Barra id="a-met" rotulo="Meta (em dinheiro de hoje)" valores={ESCALAS.patrimonio} valor={v.meta} muda={muda("meta")} {...dinheiro} />
          <Barra id="a-ano" rotulo="Prazo" valores={ESCALAS.anos} valor={v.anos} muda={muda("anos")} formato={anosTexto} />
          <Barra id="a-ini" rotulo="Já tenho investido" valores={ESCALAS.patrimonio} valor={v.inicial} muda={muda("inicial")} {...dinheiro} />
          <Barra id="a-tax" rotulo="Rentabilidade" valores={ESCALAS.taxa} valor={v.taxa} muda={muda("taxa")} {...taxa} />
          <Barra id="a-inf" rotulo="Inflação" valores={ESCALAS.inflacao} valor={v.inflacao} muda={muda("inflacao")} {...taxa} ajuda="Corrige a meta para preservar o poder de compra." />
        </div>
        {r.jaChega ? (
          <Resultado rotulo="Boa notícia" valor="Você já chega lá">
            <p className="calc-det">Só com o que já está investido, a esta rentabilidade, a meta corrigida pela inflação ({brl(r.metaCorrigida)}) é alcançada no prazo, sem novos aportes.</p>
          </Resultado>
        ) : (
          <Resultado rotulo="Invista por mês" valor={brl(r.aporte, true)}>
            <p className="calc-det">
              {v.inflacao > 0
                ? `Com inflação de ${taxaTexto(v.inflacao)} ao ano, os ${brl(v.meta)} de hoje equivalem a ${brl(r.metaCorrigida)} daqui a ${anosTexto(v.anos)}. Essa é a meta corrigida.`
                : "Sem inflação, a meta não é corrigida: o valor final tem o poder de compra menor que o de hoje."}
            </p>
          </Resultado>
        )}
      </div>
      <Evolucao
        serie={r.serie}
        metaRotulo="Meta corrigida"
        descricao={`Evolução até a meta corrigida de ${brl(r.metaCorrigida)} em ${anosTexto(v.anos)}.`}
        formula={
          <>
            <Eq>Meta corrigida = Meta × (1 + inflação ao ano)<sup>anos</sup></Eq>
            <Eq>Aporte = [Meta corrigida − Inicial × (1 + i)<sup>n</sup>] × i ÷ [(1 + i)<sup>n</sup> − 1]</Eq>
            <Eq>i = (1 + rentabilidade ao ano)<sup>1/12</sup> − 1 &nbsp;·&nbsp; n = número de meses</Eq>
            <p className="calc-com">
              Com os seus números: Meta corrigida = {brl(v.meta)} × {fixo(1 + v.inflacao / 100, 4)}<sup>{v.anos}</sup> = <b>{brl(r.metaCorrigida)}</b>;
              i = {mensalTexto(v.taxa)}, n = {n} meses, (1 + i)<sup>n</sup> = {fixo(cresc, 4)}; Aporte = <b>{brl(r.aporte, true)}</b> por mês.
            </p>
          </>
        }
      />
    </Cartao>
  );
}

function TempoMeta() {
  const [v, set] = useState({ meta: 1000000, inicial: 50000, mensal: 2000, taxa: 10, inflacao: 4 });
  const muda = (k: keyof typeof v) => (x: number) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(() => tempoAteMeta({ meta: v.meta, inicial: v.inicial, mensal: v.mensal, taxaAnual: v.taxa, inflacaoAnual: v.inflacao }), [v]);
  return (
    <Cartao id="tempo" titulo="Tempo até a meta" texto="Com o que você já tem e o que investe por mês, em quanto tempo o barco chega ao porto, sem perder poder de compra pelo caminho.">
      <div className="calc-topo">
        <div className="calc-campos">
          <Barra id="t-met" rotulo="Meta (em dinheiro de hoje)" valores={ESCALAS.patrimonio} valor={v.meta} muda={muda("meta")} {...dinheiro} />
          <Barra id="t-ini" rotulo="Já tenho investido" valores={ESCALAS.patrimonio} valor={v.inicial} muda={muda("inicial")} {...dinheiro} />
          <Barra id="t-men" rotulo="Aporte por mês" valores={ESCALAS.aporte} valor={v.mensal} muda={muda("mensal")} {...dinheiro} />
          <Barra id="t-tax" rotulo="Rentabilidade" valores={ESCALAS.taxa} valor={v.taxa} muda={muda("taxa")} {...taxa} />
          <Barra id="t-inf" rotulo="Inflação" valores={ESCALAS.inflacao} valor={v.inflacao} muda={muda("inflacao")} {...taxa} ajuda="A meta cresce com a inflação para manter o poder de compra." />
        </div>
        {r.meses === null ? (
          <Resultado rotulo="Assim não chega" valor="Ajuste a rota">
            <p className="calc-det">
              {v.inicial === 0 && v.mensal === 0
                ? "Sem dinheiro guardado nem aporte mensal, a meta não é alcançada. Coloque um valor em um dos dois."
                : "Leva mais de 100 anos, ou a meta corrigida cresce mais rápido que o patrimônio. Aumente o aporte, a rentabilidade ou revise a meta."}
            </p>
          </Resultado>
        ) : (
          <Resultado rotulo="Você chega lá em" valor={r.meses === 0 ? "Já chegou" : mesesPorExtenso(r.meses)}>
            {r.meses > 0 && (
              <p className="calc-det">
                {v.inflacao > 0 ? `Nessa data, a meta corrigida pela inflação será ${brl(r.metaCorrigida ?? 0)}. ` : ""}
                Supondo rentabilidade, inflação e aporte iguais durante todo o período.
              </p>
            )}
          </Resultado>
        )}
      </div>
      <Evolucao
        serie={r.serie}
        metaRotulo="Meta corrigida"
        descricao={r.meses === null ? "Evolução do patrimônio e da meta corrigida: a meta não é alcançada em 100 anos." : `Evolução até alcançar a meta corrigida, em ${mesesPorExtenso(r.meses)}.`}
        formula={
          <>
            <Eq>Saldo do mês = Saldo do mês anterior × (1 + i) + Aporte</Eq>
            <Eq>Meta do mês m = Meta × (1 + π)<sup>m</sup></Eq>
            <Eq>i = (1 + rentabilidade ao ano)<sup>1/12</sup> − 1 &nbsp;·&nbsp; π = (1 + inflação ao ano)<sup>1/12</sup> − 1</Eq>
            <Eq>Prazo = primeiro mês m em que o saldo alcança a meta do mês m</Eq>
            <p className="calc-com">
              Com os seus números: i = {mensalTexto(v.taxa)}, π = {mensalTexto(v.inflacao)}
              {r.meses ? <>; prazo = <b>{r.meses} meses</b>, meta nessa data = <b>{brl(r.metaCorrigida ?? 0)}</b></> : null}.
            </p>
          </>
        }
      />
    </Cartao>
  );
}

const ABAS = [
  { id: "juros", rotulo: "Juros compostos", C: JurosCompostos },
  { id: "reserva", rotulo: "Reserva de emergência", C: Reserva },
  { id: "aporte", rotulo: "Aporte para uma meta", C: AporteMeta },
  { id: "tempo", rotulo: "Tempo até a meta", C: TempoMeta },
] as const;
type Aba = (typeof ABAS)[number]["id"];

/** Uma aba por calculadora. /ferramentas/calculadoras#reserva (e os outros nomes) abre direto na aba; as outras ficam montadas e guardam os valores. */
export function Calculadoras() {
  const [aba, setAba] = useState<Aba>("juros");
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const ler = () => {
      const h = window.location.hash.slice(1);
      if (ABAS.some((a) => a.id === h)) setAba(h as Aba);
    };
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  function escolher(id: Aba, foco = false) {
    setAba(id);
    history.replaceState(null, "", `#${id}`);
    if (foco) botoes.current[ABAS.findIndex((a) => a.id === id)]?.focus();
  }

  function teclado(e: KeyboardEvent) {
    const i = ABAS.findIndex((a) => a.id === aba);
    const proxima = e.key === "ArrowRight" ? (i + 1) % ABAS.length : e.key === "ArrowLeft" ? (i - 1 + ABAS.length) % ABAS.length : e.key === "Home" ? 0 : e.key === "End" ? ABAS.length - 1 : -1;
    if (proxima < 0) return;
    e.preventDefault();
    escolher(ABAS[proxima].id, true);
  }

  return (
    <>
      <div className="abas calc-abas" role="tablist" aria-label="Calculadoras" onKeyDown={teclado}>
        {ABAS.map((a, i) => (
          <button
            key={a.id}
            ref={(el) => { botoes.current[i] = el; }}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            tabIndex={aba === a.id ? 0 : -1}
            className={aba === a.id ? "ativa" : undefined}
            onClick={() => escolher(a.id)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
      {ABAS.map(({ id, C }) => (
        <div key={id} role="tabpanel" id={`painel-${id}`} aria-labelledby={`aba-${id}`} hidden={aba !== id}>
          <C />
        </div>
      ))}
    </>
  );
}

/** Convite no fim da página: cadastro para visitantes, Portfolio para quem já é membro. */
export function ChamadaConta() {
  const { membro, abrirLogin } = useSessao();
  return (
    <div className="calc-cta">
      <div>
        <strong>{membro ? "Acompanhe a sua carteira de verdade" : "Quer acompanhar a sua carteira de verdade?"}</strong>
        <p>{membro ? "No Portfolio, você lança suas operações e vê a evolução do patrimônio mês a mês." : "Crie sua conta grátis: carteira consolidada, relatório semanal e notícias selecionadas."}</p>
      </div>
      {membro ? <a className="pill" href="/portfolio">Ir para o Portfolio</a> : <button type="button" className="pill" onClick={() => abrirLogin("criar")}>Criar conta grátis</button>}
    </div>
  );
}
