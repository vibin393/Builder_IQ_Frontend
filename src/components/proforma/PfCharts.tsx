"use client";

/** Pro forma charts: signed monthly bars and a cumulative multi-line, one money axis each, with hover tooltips. */

import { useState } from "react";

import { usd, usdShort } from "./format";

export const PF_SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "#7a5af8", "#c2417b", "#5f6b7a"];

function ticks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + 1e-9; v += step) out.push(v);
  return out;
}

const W = 720;
const PAD = { top: 14, right: 12, bottom: 26, left: 58 };

/** Signed bars (one series): positive above the zero line, negative below. */
export function SignedBars({ labels, values, height = 200, testId }: { labels: string[]; values: number[]; height?: number; testId?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const H = height;
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const t = ticks(min, max);
  const lo = Math.min(min, t[0]), hi = Math.max(max, t[t.length - 1]);
  const iw = W - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + ih * (1 - (v - lo) / (hi - lo || 1));
  const bw = iw / Math.max(1, values.length);
  const every = Math.ceil(values.length / 12);
  return (
    <div className="relative" data-testid={testId}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Monthly cash flow">
        {t.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={v === 0 ? 1.2 : 0.6} />
            <text x={PAD.left - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="var(--fg-subtle)">{usdShort(v)}</text>
          </g>
        ))}
        {values.map((v, i) => {
          const x = PAD.left + i * bw + Math.min(2, bw * 0.15);
          const w = Math.max(1, bw - Math.min(4, bw * 0.3));
          const y0 = y(0), y1 = y(v);
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={PAD.left + i * bw} y={PAD.top} width={bw} height={ih} fill="transparent" />
              <rect x={x} y={Math.min(y0, y1)} width={w} height={Math.max(0.5, Math.abs(y1 - y0))} rx={Math.min(3, w / 2)}
                fill={v >= 0 ? "var(--series-1)" : "var(--series-2)"} opacity={hover == null || hover === i ? 1 : 0.55} />
            </g>
          );
        })}
        {labels.map((l, i) => (i % every === 0 ? (
          <text key={i} x={PAD.left + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--fg-subtle)">{l}</text>
        ) : null))}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute rounded-md px-2 py-1 text-xs shadow"
          style={{ left: `${((PAD.left + (hover + 0.5) * bw) / W) * 100}%`, top: 0, transform: "translateX(-50%)", background: "var(--surface-raised, var(--bg))", border: "1px solid var(--border)" }}>
          <b>{labels[hover]}</b> · {usd(values[hover])}
        </div>
      )}
    </div>
  );
}

/** Several cumulative lines on one money axis, legend + crosshair tooltip. */
export function MultiLine({ labels, series, height = 220, testId }: {
  labels: string[]; series: { name: string; values: number[] }[]; height?: number; testId?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const H = height;
  const all = series.flatMap((s) => s.values);
  const min = Math.min(0, ...all), max = Math.max(0, ...all);
  const t = ticks(min, max);
  const lo = Math.min(min, t[0]), hi = Math.max(max, t[t.length - 1]);
  const iw = W - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom;
  const n = Math.max(2, labels.length);
  const x = (i: number) => PAD.left + (iw * i) / (n - 1);
  const y = (v: number) => PAD.top + ih * (1 - (v - lo) / (hi - lo || 1));
  const every = Math.ceil(labels.length / 12);
  return (
    <div data-testid={testId}>
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-3 text-xs">
          {series.map((s, k) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <span style={{ width: 14, height: 3, borderRadius: 2, background: PF_SERIES[k % PF_SERIES.length], display: "inline-block" }} />{s.name}
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cumulative cash flow"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            const i = Math.round(((px - PAD.left) / iw) * (n - 1));
            setHover(i >= 0 && i < labels.length ? i : null);
          }}>
          {t.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={v === 0 ? 1.2 : 0.6} />
              <text x={PAD.left - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="var(--fg-subtle)">{usdShort(v)}</text>
            </g>
          ))}
          {series.map((s, k) => (
            <polyline key={s.name} fill="none" stroke={PF_SERIES[k % PF_SERIES.length]} strokeWidth={2} strokeLinejoin="round"
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
          ))}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--fg-subtle)" strokeDasharray="3 3" />}
          {hover != null && series.map((s, k) => s.values[hover] != null && (
            <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={PF_SERIES[k % PF_SERIES.length]} stroke="var(--bg)" strokeWidth={2} />
          ))}
          {labels.map((l, i) => (i % every === 0 ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--fg-subtle)">{l}</text>
          ) : null))}
        </svg>
        {hover != null && (
          <div className="pointer-events-none absolute rounded-md px-2 py-1 text-xs shadow"
            style={{ left: `${(x(hover) / W) * 100}%`, top: 0, transform: "translateX(-50%)", background: "var(--bg)", border: "1px solid var(--border)" }}>
            <b>{labels[hover]}</b>
            {series.map((s) => <div key={s.name}>{series.length > 1 ? `${s.name}: ` : ""}{usd(s.values[hover])}</div>)}
          </div>
        )}
      </div>
    </div>
  );
}
