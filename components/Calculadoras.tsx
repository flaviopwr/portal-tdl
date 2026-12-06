"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  PERFIS_RENDA,
  aporteParaMeta,
  jurosCompostos,
  lerValor,
  mesesPorExtenso,
  reservaEmergencia,
  tempoAteMeta,
  type PerfilRenda,
} from "@/lib/calculadoras";
import { numero } from "@/lib/formatos";
import { useSessao } from "./Sessao";

/** Os valores digitados ficam só no navegador: nada é enviado ao portal. */

const brl = (v: number, centavos = false) =>
  `R$ ${numero(v, centavos ? 2 : 0)}`;

/** Campo numérico que aceita "1.500,50"; ao sair do campo, mostra o número formatado. */
function Numero({ id, rotulo, valor, muda, casas = 0, sufixo }: { id: string; rotulo: string; valor: string; muda: (v: string) => void; casas?: number; sufixo?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{rotulo}</label>
      <div className="calc-entrada">
        {!sufixo && <span aria-hidden="true">R$</span>}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={valor}
          onChange={(e) => muda(e.target.value)}
          onBlur={() => muda(valor.trim() ? numero(lerValor(valor), casas) : "")}
        />
        {sufixo && <span aria-hidden="true">{sufixo}</span>}
      </div>
    </div>
  );
}

function Cartao({ id, titulo, texto, children }: { id: string; titulo: string; texto: string; children: ReactNode }) {
  return (
    <section className="card calc" id={id} aria-labelledby={`t-${id}`}>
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

/** Barra de 100%: quanto do resultado é dinheiro seu e quanto é juro. */
function Divisao({ investido, juros }: { investido: number; juros: number }) {
  const total = investido + Math.max(0, juros);
  if (total <= 0) return null;
  const pi = (investido / total) * 100;
  return (
    <div className="calc-divisao">
      <div className="calc-barra" aria-hidden="true">
        <span style={{ width: `${pi}%`, background: "#2E5A9C" }} />
        {juros > 0 && <span style={{ width: `${100 - pi}%`, background: "#B08A2E" }} />}
      </div>
      <ul className="calc-legenda">
        <li><i style={{ background: "#2E5A9C" }} />Você investiu <b>{brl(investido)}</b></li>
        <li><i style={{ background: "#B08A2E" }} />Juros <b>{brl(Math.max(0, juros))}</b></li>
      </ul>
    </div>
  );
}

function JurosCompostos() {
  const [v, set] = useState({ inicial: "1.000", mensal: "500", taxa: "10", anos: "20" });
  const muda = (k: keyof typeof v) => (x: string) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(
    () => jurosCompostos({ inicial: lerValor(v.inicial), mensal: lerValor(v.mensal), taxaAnual: lerValor(v.taxa), anos: Math.min(lerValor(v.anos), 80) }),
    [v],
  );
  return (
    <Cartao id="juros" titulo="Juros compostos" texto="Quanto o seu dinheiro pode virar com um valor inicial, aportes todo mês e o tempo trabalhando a favor.">
      <div className="calc-campos">
        <Numero id="j-ini" rotulo="Valor inicial" valor={v.inicial} muda={muda("inicial")} />
        <Numero id="j-men" rotulo="Aporte por mês" valor={v.mensal} muda={muda("mensal")} />
        <Numero id="j-tax" rotulo="Rentabilidade ao ano" valor={v.taxa} muda={muda("taxa")} casas={2} sufixo="%" />
        <Numero id="j-ano" rotulo="Prazo" valor={v.anos} muda={muda("anos")} sufixo="anos" />
      </div>
      <Resultado rotulo={`Em ${mesesPorExtenso(r.meses)}, você teria`} valor={brl(r.final)}>
        <Divisao investido={r.investido} juros={r.juros} />
      </Resultado>
    </Cartao>
  );
}

function Reserva() {
  const [v, set] = useState({ gasto: "4.000", guardado: "0", aporte: "500" });
  const [perfil, setPerfil] = useState<PerfilRenda>("clt");
  const muda = (k: keyof typeof v) => (x: string) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(
    () => reservaEmergencia({ gastoMensal: lerValor(v.gasto), perfil, guardado: lerValor(v.guardado), aporteMensal: lerValor(v.aporte) }),
    [v, perfil],
  );
  return (
    <Cartao id="reserva" titulo="Reserva de emergência" texto="O bote salva-vidas: quanto guardar para atravessar um imprevisto sem vender investimento nem pegar empréstimo.">
      <div className="calc-campos">
        <Numero id="r-gas" rotulo="Gasto essencial por mês" valor={v.gasto} muda={muda("gasto")} />
        <div className="field">
          <label htmlFor="r-per">Sua renda</label>
          <select id="r-per" value={perfil} onChange={(e) => setPerfil(e.target.value as PerfilRenda)}>
            {PERFIS_RENDA.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
          </select>
        </div>
        <Numero id="r-gua" rotulo="Já tenho guardado" valor={v.guardado} muda={muda("guardado")} />
        <Numero id="r-apo" rotulo="Consigo guardar por mês" valor={v.aporte} muda={muda("aporte")} />
      </div>
      <Resultado rotulo={`Reserva ideal: ${r.meses} meses de gasto essencial`} valor={brl(r.ideal)}>
        <p className="calc-det">
          {r.falta === 0
            ? "Sua reserva já está completa. Mantenha o valor atualizado quando os gastos mudarem."
            : r.mesesParaCompletar === null
              ? `Faltam ${brl(r.falta)}. Informe quanto consegue guardar por mês para ver o prazo.`
              : `Faltam ${brl(r.falta)}. Guardando ${brl(lerValor(v.aporte))} por mês, ela fica completa em ${mesesPorExtenso(r.mesesParaCompletar)}.`}
        </p>
        <p className="calc-det">Deixe a reserva onde dá para sacar no mesmo dia e com baixo risco.</p>
      </Resultado>
    </Cartao>
  );
}

function AporteMeta() {
  const [v, set] = useState({ meta: "500.000", anos: "20", inicial: "10.000", taxa: "10" });
  const muda = (k: keyof typeof v) => (x: string) => set((s) => ({ ...s, [k]: x }));
  const r = useMemo(
    () => aporteParaMeta({ meta: lerValor(v.meta), anos: Math.min(lerValor(v.anos), 80), inicial: lerValor(v.inicial), taxaAnual: lerValor(v.taxa) }),
    [v],
  );
  return (
    <Cartao id="aporte" titulo="Aporte para uma meta" texto="Escolha o porto de destino e o prazo: veja quanto investir por mês para chegar lá.">
      <div className="calc-campos">
        <Numero id="a-met" rotulo="Meta" valor={v.meta} muda={muda("meta")} />
        <Numero id="a-ano" rotulo="Prazo" valor={v.anos} muda={muda("anos")} sufixo="anos" />
        <Numero id="a-ini" rotulo="Já tenho investido" valor={v.inicial} muda={muda("inicial")} />
        <Numero id="a-tax" rotulo="Rentabilidade ao ano" valor={v.taxa} muda={muda("taxa")} casas={2} sufixo="%" />
      </div>
      {r.jaChega ? (
        <Resultado rotulo="Boa notícia" valor="Você já chega lá">
          <p className="calc-det">Só com o que já está investido, a esta rentabilidade, a meta é alcançada no prazo, sem novos aportes.</p>
        </Resultado>
      ) : (
        <Resultado rotulo="Invista por mês" valor={brl(r.aporte, true)}>
          <Divisao investido={r.investido} juros={r.juros} />
        </Resultado>
      )}
    </Cartao>
  );
}

function TempoMeta() {
  const [v, set] = useState({ meta: "1.000.000", inicial: "50.000", mensal: "2.000", taxa: "10" });
  const muda = (k: keyof typeof v) => (x: string) => set((s) => ({ ...s, [k]: x }));
  const meses = useMemo(
    () => tempoAteMeta({ meta: lerValor(v.meta), inicial: lerValor(v.inicial), mensal: lerValor(v.mensal), taxaAnual: lerValor(v.taxa) }),
    [v],
  );
  const longe = meses !== null && meses > 100 * 12;
  return (
    <Cartao id="tempo" titulo="Tempo até a meta" texto="Com o que você já tem e o que investe por mês, em quanto tempo o barco chega ao porto.">
      <div className="calc-campos">
        <Numero id="t-met" rotulo="Meta" valor={v.meta} muda={muda("meta")} />
        <Numero id="t-ini" rotulo="Já tenho investido" valor={v.inicial} muda={muda("inicial")} />
        <Numero id="t-men" rotulo="Aporte por mês" valor={v.mensal} muda={muda("mensal")} />
        <Numero id="t-tax" rotulo="Rentabilidade ao ano" valor={v.taxa} muda={muda("taxa")} casas={2} sufixo="%" />
      </div>
      {meses === null || longe ? (
        <Resultado rotulo="Assim não chega" valor="Ajuste a rota">
          <p className="calc-det">{meses === null ? "Sem dinheiro guardado nem aporte mensal, a meta não é alcançada. Coloque um valor em um dos dois." : "Leva mais de 100 anos. Aumente o aporte ou revise a meta."}</p>
        </Resultado>
      ) : (
        <Resultado rotulo="Você chega lá em" valor={meses === 0 ? "Já chegou" : mesesPorExtenso(meses)}>
          {meses > 0 && <p className="calc-det">Supondo que a rentabilidade e o aporte se mantenham iguais durante todo o período.</p>}
        </Resultado>
      )}
    </Cartao>
  );
}

export function Calculadoras() {
  return (
    <div className="calc-grid">
      <JurosCompostos />
      <Reserva />
      <AporteMeta />
      <TempoMeta />
    </div>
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
