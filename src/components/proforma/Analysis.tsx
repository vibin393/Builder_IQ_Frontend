"use client";

/** Screen 9 — land residual, goal seek and the sensitivity matrix (server re-runs the full engine per cell). */

import { useEffect, useState } from "react";

import { proformaApi } from "@/lib/pkg/pkg_proforma";
import type { PfLever, PfMetricInfo, PfResult, PfSensitivity } from "@/types/pkg/pkg_proforma";

import { fm, usd } from "./format";

export function AnalysisPanel({ sid, r, dirty, locked, onApplied }: { sid: string; r: PfResult | null; dirty: boolean; locked: boolean; onApplied: () => void }) {
  const [levers, setLevers] = useState<PfLever[]>([]);
  const [metrics, setMetrics] = useState<Record<string, PfMetricInfo>>({});
  const [gs, setGs] = useState({ lever: "sales%", metric: "profitPS", target: "20", lo: "-50", hi: "100" });
  const [gsOut, setGsOut] = useState<{ found: boolean; result: number | null; achieved?: number } | null>(null);
  const [sv, setSv] = useState({ lever1: "sales%", values1: "-10, -5, 0, 5, 10", lever2: "dc%", values2: "-5, 0, 5", metric: "profit" });
  const [sens, setSens] = useState<PfSensitivity | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [assumed, setAssumed] = useState("10");

  useEffect(() => {
    proformaApi.levers(sid).then((x) => { setLevers(x.levers); setMetrics(x.metrics); }).catch((e) => setErr(String(e?.message ?? e)));
  }, [sid]);

  const nums = (s: string) => s.split(",").map((x) => Number(x.trim())).filter((x) => Number.isFinite(x));
  const run = async (kind: "gs" | "apply" | "sens") => {
    setErr(null); setBusy(kind);
    try {
      if (kind === "sens") {
        setSens(await proformaApi.sensitivity(sid, { lever1: sv.lever1, values1: nums(sv.values1), lever2: sv.lever2 || null, values2: sv.lever2 ? nums(sv.values2) : null, metric: sv.metric }));
      } else {
        const out = await proformaApi.goalSeek(sid, { lever: gs.lever, metric: gs.metric, target: Number(gs.target), lo: Number(gs.lo), hi: Number(gs.hi), apply: kind === "apply" });
        setGsOut(out);
        if (kind === "apply" && out.found) onApplied();
      }
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  const fmtM = (v: number | null | undefined, m = sens?.pct) => (v == null ? "—" : m ? `${v.toFixed(2)}%` : fm(v, false));
  const land = r?.kpis?.land ?? 0;
  const gross = r?.ps?.grossSales ?? 0;
  const profit = r?.st?.netProfit ?? 0;
  const sel = (val: string, on: (v: string) => void, opts: [string, string][], testId?: string) => (
    <select className="input" style={{ padding: "4px 6px", maxWidth: 280 }} value={val} onChange={(e) => on(e.target.value)} data-testid={testId}>
      {opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
  const leverOpts = levers.map((l) => [l.id, l.name] as [string, string]);
  const metricOpts = Object.entries(metrics).map(([k, m]) => [k, m.name] as [string, string]);
  return (
    <div className="space-y-4">
      {dirty && <div className="card p-3 text-sm" style={{ color: "var(--warn)" }}>Goal seek and sensitivity run on the saved scenario — save your changes first.</div>}
      {err && <div className="card p-3 text-sm" style={{ color: "var(--danger)" }}>{err}</div>}
      <section className="card p-4">
        <h3 className="mb-2 text-sm font-semibold">Land residual value</h3>
        {r && (
          <table className="text-sm">
            <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th /><th className="px-3 text-right">All cash</th><th className="px-3 text-right">Leveraged</th></tr></thead>
            <tbody>
              <tr><td>Total net cash flow</td><td className="px-3 text-right tnum">{fm(r.kpis.totalCfBefore)}</td><td className="px-3 text-right tnum">{fm(r.kpis.totalCfAfter)}</td></tr>
              <tr><td>Land cost added back</td><td className="px-3 text-right tnum">{fm(land)}</td><td className="px-3 text-right tnum">{fm(land)}</td></tr>
              <tr style={{ fontWeight: 600 }}><td>Residual land value</td><td className="px-3 text-right tnum" data-testid="pf-residual-cash">{fm(r.kpis.totalCfBefore + land)}</td><td className="px-3 text-right tnum">{fm(r.kpis.totalCfAfter + land)}</td></tr>
              <tr><td>Per unit</td><td className="px-3 text-right tnum">{fm((r.kpis.totalCfBefore + land) / (r.ps.units || 1))}</td><td className="px-3 text-right tnum">{fm((r.kpis.totalCfAfter + land) / (r.ps.units || 1))}</td></tr>
            </tbody>
          </table>
        )}
        <div className="mt-3 flex items-end gap-3 text-sm">
          <label>Assumed profit (% of sales)<br /><input className="input" style={{ width: 80, padding: "4px 6px" }} value={assumed} onChange={(e) => setAssumed(e.target.value)} /></label>
          <div>Land value at that profit: <b className="tnum">{usd(land + profit - (Number(assumed) || 0) / 100 * gross)}</b></div>
        </div>
      </section>
      <section className="card p-4" data-testid="pf-goalseek">
        <h3 className="mb-2 text-sm font-semibold">Goal seek</h3>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>Adjust<br />{sel(gs.lever, (v) => setGs({ ...gs, lever: v }), leverOpts, "pf-gs-lever")}</label>
          <label>Until<br />{sel(gs.metric, (v) => setGs({ ...gs, metric: v }), metricOpts, "pf-gs-metric")}</label>
          {(["target", "lo", "hi"] as const).map((k) => (
            <label key={k}>{{ target: "Equals", lo: "Search from", hi: "to" }[k]}<br /><input className="input" data-testid={`pf-gs-${k}`} style={{ width: 100, padding: "4px 6px" }} value={gs[k]} onChange={(e) => setGs({ ...gs, [k]: e.target.value })} /></label>
          ))}
          <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run("gs")} data-testid="pf-gs-run">{busy === "gs" ? "Solving…" : "Solve"}</button>
          <button className="btn btn-ghost btn-sm" disabled={!!busy || !gsOut?.found || locked || dirty} onClick={() => run("apply")} data-testid="pf-gs-apply">Apply to scenario</button>
        </div>
        {gsOut && (
          <div className="mt-3 text-sm" data-testid="pf-gs-result">
            {gsOut.found ? <>Solution: <b className="tnum">{gsOut.result?.toLocaleString("en-US", { maximumFractionDigits: 4 })}</b> → {metrics[gs.metric]?.name} = {fmtM(gsOut.achieved, metrics[gs.metric]?.pct)}</>
              : "No solution in that range — widen “Search from / to”."}
          </div>
        )}
      </section>
      <section className="card p-4" data-testid="pf-sensitivity">
        <h3 className="mb-2 text-sm font-semibold">Sensitivity matrix</h3>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>Variable 1 (columns)<br />{sel(sv.lever1, (v) => setSv({ ...sv, lever1: v }), leverOpts)}</label>
          <label>Values<br /><input className="input" style={{ width: 150, padding: "4px 6px" }} value={sv.values1} onChange={(e) => setSv({ ...sv, values1: e.target.value })} /></label>
          <label>Variable 2 (rows)<br />{sel(sv.lever2, (v) => setSv({ ...sv, lever2: v }), [["", "— none —"], ...leverOpts])}</label>
          {sv.lever2 && <label>Values<br /><input className="input" style={{ width: 120, padding: "4px 6px" }} value={sv.values2} onChange={(e) => setSv({ ...sv, values2: e.target.value })} /></label>}
          <label>Output<br />{sel(sv.metric, (v) => setSv({ ...sv, metric: v }), metricOpts, "pf-sens-metric")}</label>
          <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run("sens")} data-testid="pf-sens-run">{busy === "sens" ? "Running…" : "Run"}</button>
        </div>
        {sens && (
          <div className="mt-3 overflow-x-auto">
            <div className="mb-1 text-xs" style={{ color: "var(--fg-subtle)" }}>Base case: <b>{fmtM(sens.base)}</b> · each cell is a full re-run; the change from base is underneath.</div>
            <table className="text-sm" data-testid="pf-sens-table">
              <thead><tr><th className="px-2 text-left">{sens.metricName}</th>{sens.values1.map((v) => <th key={v} className="px-3 text-right">{v}{sens.lever1.includes("$") ? "" : "%"}</th>)}</tr></thead>
              <tbody>{sens.rows.map((row, i) => (
                <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                  <td className="px-2 font-medium">{row.row == null ? "Scenario" : `${row.row}${sens.lever2?.includes("$") ? "" : "%"}`}</td>
                  {row.cells.map((c, j) => (
                    <td key={j} className="px-3 py-1 text-right tnum">{fmtM(c.value)}
                      <div className="text-[0.7rem]" style={{ color: (c.delta ?? 0) >= 0 ? "var(--ok)" : "var(--danger)" }}>{c.delta == null ? "" : `${c.delta >= 0 ? "+" : ""}${sens.pct ? c.delta.toFixed(2) : fm(c.delta, false)}`}</div>
                    </td>
                  ))}
                </tr>))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
