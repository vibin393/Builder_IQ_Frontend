"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { MultiLine } from "@/components/proforma/PfCharts";
import { int, monthLabel, pct, usd } from "@/components/proforma/format";
import { PageHeader } from "@/components/ui";
import { proformaApi } from "@/lib/pkg/pkg_proforma";
import type { PfCompareItem } from "@/types/pkg/pkg_proforma";

const ROWS: [string, string, "usd" | "pct" | "int" | "x"][] = [
  ["Homes", "units", "int"], ["Gross sales", "grossSales", "usd"], ["Total costs", "totalCost", "usd"], ["Net profit", "netProfit", "usd"],
  ["Profit % of sales", "profitPctSales", "pct"], ["Profit % of cost", "profitPctCost", "pct"], ["IRR all cash", "irrAllCash", "pct"],
  ["IRR leveraged", "irrLeveraged", "pct"], ["NPV before loans", "npvBefore", "usd"], ["NPV after loans", "npvAfter", "usd"],
  ["Max cost outstanding", "maxCostOutstanding", "usd"], ["Peak equity", "maxEquity", "usd"], ["Peak loans", "maxLoanExposure", "usd"],
  ["Equity multiple", "equityMultiple", "x"], ["Land residual (all cash)", "residualCash", "usd"], ["Land residual (leveraged)", "residualLev", "usd"],
  ["Duration (months)", "projectDuration", "int"], ["Avg absorption / mo", "avgAbsorption", "x"],
];

function fmt(v: unknown, k: string) {
  const n = typeof v === "number" ? v : null;
  if (n == null) return "—";
  return k === "usd" ? usd(n) : k === "pct" ? pct(n) : k === "int" ? int(n) : n.toFixed(2);
}

function Inner() {
  const sp = useSearchParams();
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean).slice(0, 8);
  const [items, setItems] = useState<PfCompareItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const key = ids.join(",");
  useEffect(() => { if (key) proformaApi.compare(key.split(",")).then((x) => setItems(x.scenarios)).catch((e) => setErr(e.message)); }, [key]);

  if (!key) return <div className="card p-4 text-sm">Pick scenarios to compare from a pro forma.</div>;
  if (err) return <div className="card p-4 text-sm" style={{ color: "var(--danger)" }}>{err}</div>;
  if (!items) return <div className="card p-6 text-sm">Computing scenarios…</div>;

  // align all scenarios on a common calendar so cumulative lines are comparable
  const starts = items.map((i) => i.startYear * 12 + (i.startMonth || 0));
  const s0 = Math.min(...starts);
  const end = Math.max(...items.map((i, j) => starts[j] + i.months));
  const labels = Array.from({ length: end - s0 }, (_, m) => monthLabel(Math.floor(s0 / 12), s0 % 12, m));
  const series = items.map((i, j) => {
    const off = starts[j] - s0;
    const vals = labels.map((_, m) => { const x = m - off; if (x < 0) return 0; return i.cumCfAfter[Math.min(x, i.cumCfAfter.length - 1)] ?? 0; });
    return { name: `${i.proforma.name} · ${i.scenario.name}`, values: vals };
  });
  const base = items[0];
  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto">
        <table className="w-full text-sm" data-testid="pf-compare-table">
          <thead><tr className="text-left text-xs" style={{ color: "var(--fg-subtle)" }}><th className="p-3">Metric</th>
            {items.map((i) => <th key={i.scenario.id} className="p-3 text-right"><Link href={`/proformas/${i.proforma.id}?scenario=${i.scenario.id}`} style={{ color: "var(--brand-fg)" }}>{i.scenario.name}</Link><div className="font-normal">{i.proforma.name}</div></th>)}</tr></thead>
          <tbody>{ROWS.map(([l, k, f]) => (
            <tr key={k} style={{ borderTop: "1px solid var(--border)" }}>
              <td className="px-3 py-1.5">{l}</td>
              {items.map((i, j) => {
                const v = i.summary?.[k as keyof typeof i.summary] ?? i.kpis?.[k];
                const b = base.summary?.[k as keyof typeof base.summary] ?? base.kpis?.[k];
                const d = j > 0 && typeof v === "number" && typeof b === "number" ? v - b : null;
                return <td key={i.scenario.id} className="px-3 py-1.5 text-right tnum">{fmt(v, f)}
                  {d != null && d !== 0 && <div className="text-[0.7rem]" style={{ color: d > 0 ? "var(--ok)" : "var(--danger)" }}>{d > 0 ? "+" : ""}{fmt(d, f)}</div>}</td>;
              })}
            </tr>))}</tbody>
        </table>
      </div>
      <section className="card p-4">
        <h3 className="mb-2 text-sm font-semibold">Cumulative cash flow after loans</h3>
        <MultiLine labels={labels} series={series} testId="pf-compare-chart" />
      </section>
    </div>
  );
}

export default function ComparePage() {
  return (
    <div>
      <PageHeader title="Compare scenarios" subtitle="Each column is a full re-run of the saved scenario; differences are against the first column." action={<Link className="btn btn-ghost" href="/proformas">All pro formas</Link>} />
      <Suspense fallback={<div className="card p-6 text-sm">Loading…</div>}><Inner /></Suspense>
    </div>
  );
}
