"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { LIMITE_MENSAL, mesesPorExtenso, type Ponto } from "@/lib/calculadoras";

/**
 * Gráfico de linha (aportes, juros e total acumulados, com a meta tracejada quando houver),
 * a barra vertical de distribuição em % e a tabela com os números. Paleta validada (CVD e contraste)
 * sobre a superfície #FFFDF8: aportes #2E5A9C, juros #B08A2E, total #0A8068; a meta é referência em tinta neutra.
 */
export const CORES = { aportes: "#2E5A9C", juros: "#B08A2E", total: "#0A8068", meta: "#5A6478" } as const;
const SUPERFICIE = "#FFFDF8";

const formato = (dec: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: dec });
const f0 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

export const brl = (v: number, centavos = false) =>
  `R$ ${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: centavos ? 2 : 0, maximumFractionDigits: centavos ? 2 : 0 }).format(v)}`;

/** R$ 1.250.000 → "R$ 1,3 mi"; R$ 250.000 → "R$ 250 mil". */
export function brlCurto(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${formato(a >= 1e7 ? 0 : 1).format(v / 1e6)} mi`;
  if (a >= 1e3) return `R$ ${formato(a >= 1e4 ? 0 : 1).format(v / 1e3)} mil`;
  return `R$ ${f0.format(v)}`;
}

export const pctTexto = (v: number) => `${formato(v < 10 && v > 0 ? 1 : 0).format(v)}%`;

type Serie = { chave: "total" | "juros" | "aportes" | "meta"; nome: string; cor: string; tracejada?: boolean };

function series(metaRotulo?: string): Serie[] {
  const s: Serie[] = [
    { chave: "total", nome: "Total acumulado", cor: CORES.total },
    { chave: "juros", nome: "Juros acumulados", cor: CORES.juros },
    { chave: "aportes", nome: "Aportes acumulados", cor: CORES.aportes },
  ];
  if (metaRotulo) s.push({ chave: "meta", nome: metaRotulo, cor: CORES.meta, tracejada: true });
  return s;
}

const NOME_CURTO: Record<Serie["chave"], string> = { total: "Total", juros: "Juros", aportes: "Aportes", meta: "Meta" };
const curto = (k: Serie["chave"], metaCurto?: string) => (k === "meta" && metaCurto ? metaCurto : NOME_CURTO[k]);

/** "Hoje", "Após 8 meses", "Após 12 anos". */
export const periodo = (mes: number) => (mes === 0 ? "Hoje" : `Após ${mesesPorExtenso(mes)}`);

function passoBonito(max: number, partes: number): number {
  const bruto = max / partes;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const r = bruto / mag;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
}

/** Afasta rótulos que ficariam um em cima do outro, mantendo-os dentro da área. */
function espalhar(alvos: { y: number; k: number }[], folga: number, topo: number, base: number) {
  const o = [...alvos].sort((a, b) => a.y - b.y);
  for (let i = 1; i < o.length; i++) if (o[i].y - o[i - 1].y < folga) o[i].y = o[i - 1].y + folga;
  if (o.length && o[o.length - 1].y > base) {
    o[o.length - 1].y = base;
    for (let i = o.length - 2; i >= 0; i--) if (o[i + 1].y - o[i].y < folga) o[i].y = o[i + 1].y - folga;
  }
  if (o.length && o[0].y < topo) o[0].y = topo;
  return o;
}

function Chave({ cor, tracejada }: { cor: string; tracejada?: boolean }) {
  return (
    <svg width="18" height="8" aria-hidden="true" className="calc-chave">
      <line x1="1" y1="4" x2="17" y2="4" stroke={cor} strokeWidth="2" strokeLinecap="round" strokeDasharray={tracejada ? "4 3" : undefined} />
    </svg>
  );
}

export function Grafico({ pontos, metaRotulo, metaCurto, descricao }: { pontos: Ponto[]; metaRotulo?: string; metaCurto?: string; descricao: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const [foco, setFoco] = useState<number | null>(null);
  const idDesc = useId();

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lista = useMemo(() => series(metaRotulo), [metaRotulo]);
  const estreito = largura < 480;
  const altura = estreito ? 240 : 300;
  const m = { t: 14, r: estreito ? 62 : 70, b: 30, l: 68 };
  const pw = Math.max(0, largura - m.l - m.r);
  const ph = altura - m.t - m.b;
  const ultimoMes = pontos[pontos.length - 1]?.mes ?? 0;

  const maxV = Math.max(1, ...pontos.map((p) => Math.max(p.total, p.meta ?? 0)));
  const passoY = passoBonito(maxV * 1.04, estreito ? 3 : 4);
  const yMax = Math.ceil((maxV * 1.04) / passoY) * passoY;
  const x = (mes: number) => m.l + (ultimoMes === 0 ? 0 : (mes / ultimoMes) * pw);
  const y = (v: number) => m.t + ph - (Math.max(0, v) / yMax) * ph;

  const ticksY: number[] = [];
  for (let v = 0; v <= yMax + 1e-6; v += passoY) ticksY.push(v);

  // Marcas do eixo X: anos inteiros (ou meses, até 5 anos), sem amontoar
  const porAno = ultimoMes > LIMITE_MENSAL;
  const maxTicks = Math.max(2, Math.floor(pw / (estreito ? 56 : 70)));
  const opcoes = porAno ? [12, 24, 60, 120, 240, 600] : [1, 2, 3, 6, 12, 24];
  const passoX = opcoes.find((p) => ultimoMes / p + 1 <= maxTicks) ?? opcoes[opcoes.length - 1];
  const ticksX: number[] = [];
  for (let mm = 0; mm <= ultimoMes; mm += passoX) ticksX.push(mm);
  const rotuloX = (mm: number) => (mm === 0 ? "Hoje" : porAno ? `Ano ${mm / 12}` : `Mês ${mm}`);

  const caminho = (k: Serie["chave"]) =>
    pontos.map((p, i) => `${i ? "L" : "M"}${x(p.mes).toFixed(1)},${y((p[k] as number) ?? 0).toFixed(1)}`).join("");

  const fim = pontos[pontos.length - 1];
  const rotulosFim = fim
    ? espalhar(
        lista.map((s, k) => ({ s, k })).filter(({ s }) => fim[s.chave] !== undefined).map(({ s, k }) => ({ y: y(fim[s.chave] as number), k })),
        14,
        m.t + 4,
        m.t + ph,
      )
    : [];

  function mover(e: PointerEvent<SVGRectElement>) {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    let melhor = 0;
    for (let i = 1; i < pontos.length; i++) if (Math.abs(x(pontos[i].mes) - px) < Math.abs(x(pontos[melhor].mes) - px)) melhor = i;
    setFoco(melhor);
  }

  function teclado(e: KeyboardEvent<SVGSVGElement>) {
    const atual = foco ?? pontos.length - 1;
    const novo = e.key === "ArrowRight" ? Math.min(atual + 1, pontos.length - 1) : e.key === "ArrowLeft" ? Math.max(atual - 1, 0) : e.key === "Home" ? 0 : e.key === "End" ? pontos.length - 1 : null;
    if (e.key === "Escape") return setFoco(null);
    if (novo === null) return;
    e.preventDefault();
    setFoco(novo);
  }

  const p = foco === null ? null : pontos[foco];
  const dicaEsquerda = p ? x(p.mes) > largura - 220 : false;

  return (
    <div className="calc-graf">
      <ul className="calc-leg" aria-label="Legenda do gráfico">
        {[...lista].reverse().map((s) => (
          <li key={s.chave}><Chave cor={s.cor} tracejada={s.tracejada} />{s.nome}</li>
        ))}
      </ul>
      <div className="calc-graf-area" ref={caixa} style={{ height: altura }}>
        {largura > 0 && pontos.length > 1 && (
          <svg
            width={largura}
            height={altura}
            role="img"
            aria-labelledby={idDesc}
            tabIndex={0}
            onKeyDown={teclado}
            onFocus={() => setFoco((f) => f ?? pontos.length - 1)}
            onBlur={() => setFoco(null)}
          >
            <title id={idDesc}>{descricao}</title>
            {ticksY.map((v) => (
              <g key={v}>
                <line x1={m.l} x2={m.l + pw} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#CFC6B0" : "#ECE6D6"} strokeWidth="1" />
                <text x={m.l - 8} y={y(v)} dy="0.32em" textAnchor="end" className="calc-eixo">{brlCurto(v)}</text>
              </g>
            ))}
            {ticksX.map((mm) => (
              <text key={mm} x={x(mm)} y={m.t + ph + 20} textAnchor={mm === 0 ? "start" : "middle"} className="calc-eixo">{rotuloX(mm)}</text>
            ))}
            {lista.map((s) =>
              fim && fim[s.chave] !== undefined ? (
                <path key={s.chave} d={caminho(s.chave)} fill="none" stroke={s.cor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.tracejada ? "6 5" : undefined} />
              ) : null,
            )}
            {/* Marcadores no fim das linhas, com anel da cor da superfície, e o nome de cada série */}
            {fim &&
              lista.map((s) =>
                fim[s.chave] !== undefined && !s.tracejada ? (
                  <circle key={s.chave} cx={x(fim.mes)} cy={y(fim[s.chave] as number)} r="4" fill={s.cor} stroke={SUPERFICIE} strokeWidth="2" />
                ) : null,
              )}
            {rotulosFim.map((r) => (
              <text key={r.k} x={m.l + pw + 10} y={r.y} dy="0.32em" className="calc-fim">{curto(lista[r.k].chave, metaCurto)}</text>
            ))}
            {p && (
              <g aria-hidden="true">
                <line x1={x(p.mes)} x2={x(p.mes)} y1={m.t} y2={m.t + ph} stroke="#8F98A8" strokeWidth="1" />
                {lista.map((s) =>
                  p[s.chave] !== undefined ? (
                    <circle key={s.chave} cx={x(p.mes)} cy={y(p[s.chave] as number)} r="4" fill={s.cor} stroke={SUPERFICIE} strokeWidth="2" />
                  ) : null,
                )}
              </g>
            )}
            <rect
              x={m.l}
              y={m.t}
              width={pw}
              height={ph}
              fill="transparent"
              style={{ touchAction: "pan-y" }}
              onPointerMove={mover}
              onPointerDown={mover}
              onPointerLeave={() => setFoco(null)}
            />
          </svg>
        )}
        {p && (
          <div className="calc-dica" style={dicaEsquerda ? { right: largura - x(p.mes) + 12 } : { left: x(p.mes) + 12 }} aria-hidden="true">
            <span className="calc-dica-t">{periodo(p.mes)}</span>
            {lista.map((s) =>
              p[s.chave] !== undefined ? (
                <span key={s.chave} className="calc-dica-l">
                  <Chave cor={s.cor} tracejada={s.tracejada} />
                  <b>{brl(p[s.chave] as number)}</b>
                  <span>{curto(s.chave, metaCurto)}</span>
                </span>
              ) : null,
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Barra vertical: quanto do total acumulado é dinheiro seu (aportes) e quanto é juro. */
export function Distribuicao({ aportes, juros }: { aportes: number; juros: number }) {
  const total = aportes + Math.max(0, juros);
  const pa = total > 0 ? (aportes / total) * 100 : 0;
  const pj = total > 0 ? 100 - pa : 0;
  const ALT = 236;
  const hj = (pj / 100) * ALT;
  const ha = ALT - hj;
  const partes = [
    { k: 0, nome: "Juros", pct: pj, valor: Math.max(0, juros), cor: CORES.juros, centro: hj / 2, altura: hj },
    { k: 1, nome: "Aportes", pct: pa, valor: aportes, cor: CORES.aportes, centro: hj + ha / 2, altura: ha },
  ].filter((x) => x.pct > 0);
  const pos = espalhar(partes.map((x) => ({ y: x.centro, k: x.k })), 44, 18, ALT - 18);
  return (
    <figure className="calc-dist" aria-label={`Distribuição do total: aportes ${pctTexto(pa)}, juros ${pctTexto(pj)}.`}>
      <figcaption>
        <span className="calc-dist-rot"><Chave cor={CORES.total} />Total acumulado</span>
        <strong>{brl(total)}</strong>
        <span className="calc-dist-cem">100%</span>
      </figcaption>
      <div className="calc-dist-corpo" style={{ height: ALT }}>
        <div className="calc-dist-barra">
          {total > 0 ? (
            partes.map((x) => <span key={x.k} style={{ height: `calc(${x.pct}% - ${partes.length > 1 ? 1 : 0}px)`, background: x.cor }} />)
          ) : (
            <span className="vazia" />
          )}
        </div>
        <ul>
          {partes.map((x) => (
            <li key={x.k} style={{ top: pos.find((q) => q.k === x.k)!.y }}>
              <span><i style={{ background: x.cor }} />{x.nome} <b>{pctTexto(x.pct)}</b></span>
              <small>{brl(x.valor)}</small>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

/** Link no fim da calculadora que abre os números calculados em tabela. */
export function Tabela({ pontos, metaRotulo }: { pontos: Ponto[]; metaRotulo?: string }) {
  return (
    <details className="calc-tab">
      <summary>Ver os números em tabela</summary>
      <div className="calc-tab-rolar">
        <table>
          <thead>
            <tr>
              <th scope="col">Período</th>
              <th scope="col">Aportes acumulados</th>
              <th scope="col">Juros acumulados</th>
              <th scope="col">Total acumulado</th>
              {metaRotulo && <th scope="col">{metaRotulo}</th>}
            </tr>
          </thead>
          <tbody>
            {pontos.map((p) => (
              <tr key={p.mes}>
                <th scope="row">{periodo(p.mes)}</th>
                <td>{brl(p.aportes)}</td>
                <td>{brl(p.juros)}</td>
                <td>{brl(p.total)}</td>
                {metaRotulo && <td>{brl(p.meta ?? 0)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
