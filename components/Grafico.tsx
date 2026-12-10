"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { marcasEixo } from "@/lib/patrimonio";

export type TipoGrafico = "linha" | "barra" | "montanha";
export type Serie = { id: string; nome: string; cor: string; valores: number[]; tracejado?: boolean; principal?: boolean };

type Props = {
  datas: string[];
  series: Serie[];
  tipo: TipoGrafico;
  altura: number;
  formatoEixo: (v: number) => string;
  formatoValor: (v: number) => string;
  /** Força o topo do eixo (ex.: 0 no drawdown). */
  topo?: number;
  /** Barras sempre começam do zero. */
  rotulo: string;
  exemplo?: boolean;
  /** Marca o ponto mais baixo da série principal com um rótulo (drawdown). */
  rotuloMinimo?: (v: number) => string;
  /** Pontos mensais: o eixo mostra meses (ou anos, em períodos longos). */
  mensal?: boolean;
  /** Texto da data na dica, um por ponto (ex.: "novembro de 2026"). */
  rotulosDica?: string[];
};

const M = { esq: 74, dir: 104, cima: 14, baixo: 30 };
const dia = (d: string) => Date.parse(`${d}T12:00:00Z`);

function rotuloData(d: string, faixaDias: number, mensal = false): string {
  const [a, m, di] = d.split("-");
  if (faixaDias <= 92 && !mensal) return `${di}/${m}`;
  if (faixaDias <= 800) return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(m) - 1]}/${a.slice(2)}`;
  return a;
}

/** Gráfico de série temporal em SVG: linha, barra ou montanha, com mira e dica ao passar o mouse ou usar as setas. */
export function Grafico({ datas, series, tipo, altura, formatoEixo, formatoValor, topo, rotulo, rotuloMinimo, mensal = false, rotulosDica }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(800);
  const [ativo, setAtivo] = useState<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = datas.length;
  const estreito = largura < 520;
  const mg = { ...M, esq: estreito ? 58 : M.esq, dir: estreito ? 12 : M.dir };
  const w = Math.max(10, largura - mg.esq - mg.dir);
  const h = altura - mg.cima - mg.baixo;
  const barras = tipo === "barra";

  const geo = useMemo(() => {
    const todos = series.flatMap((s) => (barras && !s.principal ? [] : s.valores)).filter(Number.isFinite);
    let min = todos.length ? Math.min(...todos) : 0;
    let max = todos.length ? Math.max(...todos) : 1;
    if (barras) min = Math.min(0, min);
    if (topo !== undefined) {
      max = topo;
      if (min >= topo) min = topo - 0.05; // sem queda ainda: mostra só a faixa de 0% a −5%
    }
    if (!barras && topo === undefined) {
      const folga = (max - min) * 0.08 || Math.abs(max) * 0.05 || 1;
      const semNegativos = min >= 0;
      min -= folga;
      max += folga;
      if (semNegativos && min < 0) min = 0; // patrimônio não fica negativo: o eixo começa em R$ 0
    }
    const marcas = marcasEixo(min, max, 4);
    const y0 = Math.min(marcas[0], min);
    const y1 = Math.max(marcas[marcas.length - 1], max);
    const y = (v: number) => mg.cima + h - ((v - y0) / (y1 - y0 || 1)) * h;
    const t0 = n ? dia(datas[0]) : 0;
    const t1 = n ? dia(datas[n - 1]) : 1;
    const banda = n ? w / n : w;
    const x = (i: number) => (barras ? mg.esq + banda * (i + 0.5) : n <= 1 ? mg.esq + w / 2 : mg.esq + ((dia(datas[i]) - t0) / (t1 - t0 || 1)) * w);
    return { marcas: marcas.filter((v) => v >= y0 && v <= y1), y, x, banda, y0, y1, faixaDias: (t1 - t0) / 864e5 };
  }, [series, barras, topo, datas, n, w, h, mg.cima, mg.esq]);

  // Marcas do eixo X: até 6, espalhadas
  const marcasX = useMemo(() => {
    if (!n) return [];
    const qtd = Math.min(n, estreito ? 3 : 6);
    const idx = new Set<number>();
    for (let k = 0; k < qtd; k++) idx.add(Math.round((k * (n - 1)) / Math.max(1, qtd - 1)));
    // Sem rótulos repetidos (ex.: dois "2023" seguidos)
    const vistos = new Set<string>();
    return [...idx].filter((i) => {
      const r = rotuloData(datas[i], geo.faixaDias, mensal);
      if (vistos.has(r)) return false;
      vistos.add(r);
      return true;
    });
  }, [n, estreito, datas, geo.faixaDias, mensal]);

  function indiceMaisPerto(px: number): number {
    if (n <= 1) return 0;
    if (barras) return Math.max(0, Math.min(n - 1, Math.floor((px - mg.esq) / geo.banda)));
    let melhor = 0;
    let dist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(geo.x(i) - px);
      if (d < dist) {
        dist = d;
        melhor = i;
      }
    }
    return melhor;
  }

  const principal = series.find((s) => s.principal) ?? series[0];
  // Base das áreas e barras: o zero, quando ele está no eixo; senão, o pé do gráfico.
  const base = geo.y(Math.min(Math.max(0, geo.y0), geo.y1));
  const caminho = (s: Serie) => s.valores.map((v, i) => `${i ? "L" : "M"}${geo.x(i).toFixed(1)},${geo.y(v).toFixed(1)}`).join("");
  const ultimo = n - 1;
  let iMin = -1;
  if (rotuloMinimo && principal && n > 1) {
    iMin = principal.valores.reduce((m, v, i, a) => (v < a[m] ? i : m), 0);
    if (principal.valores[iMin] >= 0) iMin = -1;
  }

  const dica = ativo !== null && n ? ativo : null;
  const xDica = dica !== null ? geo.x(dica) : 0;

  return (
    <div className="gr" ref={caixa}>
      <div
        className="gr-area"
        tabIndex={0}
        role="img"
        aria-label={rotulo}
        onKeyDown={(e) => {
          if (!n) return;
          if (e.key === "ArrowRight") setAtivo((a) => Math.min(n - 1, (a ?? n - 1) + 1));
          else if (e.key === "ArrowLeft") setAtivo((a) => Math.max(0, (a ?? n - 1) - 1));
          else if (e.key === "Home") setAtivo(0);
          else if (e.key === "End") setAtivo(n - 1);
          else if (e.key === "Escape") setAtivo(null);
          else return;
          e.preventDefault();
        }}
        onBlur={() => setAtivo(null)}
      >
        <svg width={largura} height={altura} aria-hidden="true">
          {geo.marcas.map((v) => (
            <g key={v}>
              <line x1={mg.esq} x2={mg.esq + w} y1={geo.y(v)} y2={geo.y(v)} stroke="#E8E2D3" strokeWidth={1} />
              <text x={mg.esq - 8} y={geo.y(v)} dy="0.32em" textAnchor="end" className="gr-eixo">{formatoEixo(v)}</text>
            </g>
          ))}
          {marcasX.map((i) => (
            <text key={i} x={geo.x(i)} y={altura - 8} textAnchor={i === 0 && !barras ? "start" : i === n - 1 && !barras ? "end" : "middle"} className="gr-eixo">
              {rotuloData(datas[i], geo.faixaDias, mensal)}
            </text>
          ))}

          {barras && principal
            ? principal.valores.map((v, i) => {
                const bw = Math.max(2, Math.min(24, geo.banda - 2));
                const x = geo.x(i) - bw / 2;
                const yv = geo.y(v);
                const topoBarra = Math.min(yv, base);
                const alt = Math.abs(base - yv);
                const r = Math.min(4, bw / 2, alt);
                const d = v >= 0
                  ? `M${x},${base}V${topoBarra + r}Q${x},${topoBarra} ${x + r},${topoBarra}H${x + bw - r}Q${x + bw},${topoBarra} ${x + bw},${topoBarra + r}V${base}Z`
                  : `M${x},${base}V${yv - r}Q${x},${yv} ${x + r},${yv}H${x + bw - r}Q${x + bw},${yv} ${x + bw},${yv - r}V${base}Z`;
                return <path key={i} d={d} fill={principal.cor} opacity={dica === null || dica === i ? 1 : 0.55} />;
              })
            : series.map((s) => (
                <g key={s.id}>
                  {tipo === "montanha" && s.principal && n > 1 && (
                    <path d={`${caminho(s)}L${geo.x(n - 1).toFixed(1)},${base}L${geo.x(0).toFixed(1)},${base}Z`} fill={s.cor} opacity={0.1} />
                  )}
                  {n > 1 && <path d={caminho(s)} fill="none" stroke={s.cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.tracejado ? "6 5" : undefined} />}
                </g>
              ))}

          {/* Ponto final da série principal, com anel na cor da superfície */}
          {principal && n > 0 && !barras && <circle cx={geo.x(ultimo)} cy={geo.y(principal.valores[ultimo])} r={4} fill={principal.cor} stroke="#FFFDF8" strokeWidth={2} />}

          {/* Valor no fim (rótulo direto, como no gráfico de referência) */}
          {principal && n > 0 && !estreito && (
            <g transform={`translate(${mg.esq + w + 8},${geo.y(principal.valores[ultimo])})`}>
              <rect x={0} y={-11} width={mg.dir - 12} height={22} rx={5} fill={principal.cor} />
              <text x={(mg.dir - 12) / 2} y={0} dy="0.34em" textAnchor="middle" className="gr-chip">{formatoValor(principal.valores[ultimo])}</text>
            </g>
          )}

          {iMin >= 0 && principal && (
            <g>
              <circle cx={geo.x(iMin)} cy={geo.y(principal.valores[iMin])} r={4} fill={principal.cor} stroke="#FFFDF8" strokeWidth={2} />
              <text x={geo.x(iMin)} y={geo.y(principal.valores[iMin]) + (geo.y(principal.valores[iMin]) + 22 > mg.cima + h ? -12 : 18)} textAnchor={geo.x(iMin) > mg.esq + w * 0.8 ? "end" : geo.x(iMin) < mg.esq + w * 0.2 ? "start" : "middle"} className="gr-rotulo">
                {rotuloMinimo!(principal.valores[iMin])}
              </text>
            </g>
          )}

          {dica !== null && (
            <g>
              {!barras && <line x1={xDica} x2={xDica} y1={mg.cima} y2={mg.cima + h} stroke="#9FAAC0" strokeWidth={1} />}
              {!barras && series.map((s) => Number.isFinite(s.valores[dica]) && (
                <circle key={s.id} cx={xDica} cy={geo.y(s.valores[dica])} r={4} fill={s.cor} stroke="#FFFDF8" strokeWidth={2} />
              ))}
            </g>
          )}

          <rect
            x={mg.esq} y={mg.cima} width={w} height={h} fill="transparent"
            onPointerMove={(e) => {
              const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
              setAtivo(indiceMaisPerto(e.clientX - r.left));
            }}
            onPointerLeave={() => setAtivo(null)}
          />
        </svg>


        {dica !== null && (
          <div className="gr-dica" style={{ left: Math.min(Math.max(xDica + 12, 0), largura - 200), top: mg.cima }} role="status">
            <div className="gr-dica-data">{rotulosDica?.[dica] ?? datas[dica].split("-").reverse().join("/")}</div>
            {series.filter((s) => !barras || s.principal).map((s) => (
              <div key={s.id} className="gr-dica-linha">
                <svg width="14" height="4" aria-hidden="true"><line x1="0" x2="14" y1="2" y2="2" stroke={s.cor} strokeWidth={2} strokeDasharray={s.tracejado ? "4 3" : undefined} /></svg>
                <b>{Number.isFinite(s.valores[dica]) ? formatoValor(s.valores[dica]) : "—"}</b>
                <span>{s.nome}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
