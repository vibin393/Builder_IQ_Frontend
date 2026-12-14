"use client";

/** TractFormaIQ report tables (Executive Summary, Budget, Cash Flow, Loan Flow, P&L, Balance Sheet). */

import type { PfReportRow, PfReports } from "@/types/pkg/pkg_proforma";

import { cell, fm, pct, usd } from "./format";

const th = "px-2 py-1.5 text-right text-xs font-semibold whitespace-nowrap";
const td = "px-2 py-1 text-right tnum whitespace-nowrap";

export function PeriodTable({ title, columns, rows, testId }: { title: string; columns: PfReports["columns"]; rows: PfReportRow[]; testId?: string }) {
  return (
    <div className="overflow-x-auto" data-testid={testId}>
      <table className="text-xs" style={{ minWidth: "100%" }}>
        <thead>
          <tr style={{ background: "var(--brand-soft)" }}>
            <th className="sticky left-0 z-10 px-2 py-1.5 text-left text-xs font-semibold" style={{ background: "var(--brand-soft)", minWidth: 210 }}>{title}</th>
            {columns.map((c, i) => <th key={i} className={th}>{c.l1}<br /><span className="font-normal">{c.l2}</span></th>)}
            <th className={th}>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => r.section ? (
            <tr key={i}><td className="sticky left-0 px-2 pt-2.5 pb-1 text-left font-semibold" style={{ background: "var(--bg)", color: "var(--brand-fg)" }} colSpan={1}>{r.label}</td><td colSpan={columns.length + 1} /></tr>
          ) : (
            <tr key={i} style={{ borderTop: r.bold ? "1px solid var(--border)" : undefined, fontWeight: r.bold ? 600 : undefined }}>
              <td className="sticky left-0 px-2 py-1 text-left whitespace-nowrap" style={{ background: "var(--bg)", paddingLeft: 8 + r.indent * 14 }}>{r.label}</td>
              {r.values.map((v, j) => <td key={j} className={td}>{cell(v, r.fmt)}</td>)}
              <td className={td} style={{ fontWeight: 600 }}>{cell(r.total, r.fmt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BudgetTable({ budget }: { budget: PfReports["budget"] }) {
  const n = budget.plans.length;
  return (
    <div className="overflow-x-auto" data-testid="pf-budget-report">
      <table className="text-xs" style={{ minWidth: "100%" }}>
        <thead>
          <tr style={{ background: "var(--brand-soft)" }}>
            <th className="px-2 py-1.5 text-left" style={{ minWidth: 220 }}>BUDGET REPORT</th>
            {budget.plans.map((p) => <th key={p.name} className={th}>{p.name}<br /><span className="font-normal">{p.units} units · {fm(p.sqft)} sf</span></th>)}
            {["Grand Total", "Unit Avg", "Per Sq Ft", "% Sales", "% Cost"].map((h) => <th key={h} className={th}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {budget.rows.map((r, i) => r.section ? (
            <tr key={i}><td className="px-2 pt-2.5 pb-1 font-semibold" style={{ color: "var(--brand-fg)" }}>{r.label}</td><td colSpan={n + 5} /></tr>
          ) : (
            <tr key={i} style={{ borderTop: r.bold ? "1px solid var(--border)" : undefined, fontWeight: r.bold ? 600 : undefined }}>
              <td className="px-2 py-1 whitespace-nowrap">{r.label}</td>
              {Array.from({ length: n }, (_, j) => <td key={j} className={td}>{fm(r.values?.[j])}</td>)}
              <td className={td} style={{ fontWeight: 600 }}>{fm(r.total)}</td>
              <td className={td}>{fm(r.perUnit)}</td>
              <td className={td}>{r.perSf != null && r.total ? r.perSf.toFixed(2) : ""}</td>
              <td className={td}>{r.pctSales != null && r.total ? pct(r.pctSales) : ""}</td>
              <td className={td}>{r.pctCost != null && r.total ? pct(r.pctCost) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>{title}</div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
const Row = ({ l, v, b }: { l: string; v: React.ReactNode; b?: boolean }) => (
  <div className="flex justify-between gap-3 py-0.5 text-sm" style={{ fontWeight: b ? 600 : undefined }}><span style={{ color: "var(--fg-muted)" }}>{l}</span><span className="tnum">{v}</span></div>
);

export function ExecSummary({ ex }: { ex: any }) {
  const cf = ex.cashflow, pr = ex.product, pf = ex.profit, L = ex.loans, eq = ex.equity;
  return (
    <div className="grid gap-4 min-[1800px]:grid-cols-2" data-testid="pf-exec">
      <div className="space-y-4">
        <Box title="Product summary">
          <table className="pf-sumtable w-full text-sm">
            <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th className="text-left">Plan</th><th className="text-right">Units</th><th className="text-right">Base price</th><th className="text-right">Total</th><th className="text-right">Sq ft</th><th className="text-right">$/sf</th></tr></thead>
            <tbody>
              {pr.rows.map((x: any) => (
                <tr key={x.name}><td>{x.name}</td><td className="text-right tnum">{x.units}</td><td className="text-right tnum">{fm(x.basePrice)}</td><td className="text-right tnum">{fm(x.total)}</td><td className="text-right tnum">{fm(x.sqft)}</td><td className="text-right tnum">{x.pricePerSf ? x.pricePerSf.toFixed(2) : ""}</td></tr>
              ))}
              <tr style={{ borderTop: "1px solid var(--border)", fontWeight: 600 }}><td>Sub-totals</td><td className="text-right tnum">{pr.units}</td><td className="text-right tnum">{fm(pr.avgBasePrice)}</td><td className="text-right tnum">{fm(pr.baseRevenue)}</td><td className="text-right tnum">{fm(pr.totalSqft)}</td><td className="text-right tnum">{pr.pricePerSf ? pr.pricePerSf.toFixed(2) : ""}</td></tr>
            </tbody>
          </table>
          <div className="mt-2">
            <Row l="Premiums" v={fm(pr.premiums, false)} /><Row l="Options" v={fm(pr.options, false)} />
            <Row l="Model upgrade recovery" v={fm(pr.modelRecovery, false)} /><Row l="Misc. sales revenue" v={fm(pr.miscSales, false)} />
            <Row l="Gross sales revenue" v={usd(pr.grossSales)} b />
          </div>
        </Box>
        <Box title="Project cash flow">
          <table className="pf-sumtable w-full text-sm">
            <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th /><th className="text-right">Without loans</th><th className="text-right">After loans</th></tr></thead>
            <tbody>
              {[["Total net cash flow", fm(cf.totalBefore), fm(cf.totalAfter)], ["Max net cost outstanding", fm(cf.maxCostBefore), fm(cf.maxCostAfter)],
                ["IRR (nominal ×12)", pct(cf.irrBefore), pct(cf.irrAfter)], ["Net present value", fm(cf.npvBefore), fm(cf.npvAfter)],
                ["Land residual value", fm(cf.residualBefore), fm(cf.residualAfter)], ["Discount rate", pct(cf.discountRate), pct(cf.discountRate2)],
                ["Equity multiple", "", cf.equityMultiple == null ? "" : cf.equityMultiple.toFixed(2)], ["Return on assets", "", pct(cf.roa)]].map((r) => (
                <tr key={r[0]}><td style={{ color: "var(--fg-muted)" }}>{r[0]}</td><td className="text-right tnum">{r[1]}</td><td className="text-right tnum">{r[2]}</td></tr>
              ))}
            </tbody>
          </table>
        </Box>
        <Box title="Profit summary">
          <Row l="Net profit before returns on equity" v={usd(pf.netProfit)} b />
          <Row l="  % of gross sales" v={pct(pf.pctSales)} /><Row l="  % of total costs" v={pct(pf.pctCost)} />
          <Row l="Net profit after returns on equity" v={usd(pf.afterReturns)} b />
          <Row l="  % of gross sales" v={pct(pf.afterPctSales)} /><Row l="Total costs" v={usd(pf.totalCost)} />
        </Box>
      </div>
      <div className="space-y-4">
        <Box title="Loan finance summary">
          {L.rows.length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No loans — all-equity deal.</p> : (
            <table className="pf-sumtable w-full text-sm">
              <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th />{L.rows.map((x: any) => <th key={x.name} className="text-right">{x.name}</th>)}<th className="text-right">Total</th></tr></thead>
              <tbody>
                {([["Max loan amount", "loanAmount", fm, L.loanAmount], ["Max balance outstanding", "peak", fm, L.combinedPeak], ["Loan fees", "fees", fm, L.fees],
                  ["Fee %", "feePct", pct, L.blendedFee], ["Interest rate", "ratePct", pct, L.blendedRate], ["Interest paid", "interestPaid", fm, L.interestPaid],
                  ["Total draws", "totalDraws", fm, L.totalDraws], ["Total repaid", "totalRepaid", fm, L.totalRepaid], ["Lender IRR", "lenderIrr", pct, L.allLenderIrr],
                  ["Loan-to-value", "ltv", pct, null], ["Loan-to-cost", "ltc", pct, null]] as [string, string, (v: number) => string, number | null][]).map(([l, k, f, t]) => (
                  <tr key={l}><td style={{ color: "var(--fg-muted)" }}>{l}</td>{L.rows.map((x: any) => <td key={x.name} className="text-right tnum">{f(x[k])}</td>)}<td className="text-right tnum">{t == null ? "" : f(t)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Box>
        <Box title="Equity participation">
          <table className="pf-sumtable w-full text-sm">
            <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th /><th className="text-right">Developer</th><th className="text-right">Investor</th></tr></thead>
            <tbody>
              {([["Equity advanced", "advanced", fm], ["% of total equity", "pctEquity", pct], ["Preferred return received", "returnReceived", fm],
                ["Profit distribution", "distribution", fm], ["% of distributions", "pctDistribution", pct], ["IRR", "irr", pct],
                ["Equity multiple", "multiple", (v: number) => (v == null ? "" : v.toFixed(2))]] as [string, string, (v: number) => string][]).map(([l, k, f]) => (
                <tr key={l}><td style={{ color: "var(--fg-muted)" }}>{l}</td><td className="text-right tnum">{f(eq.developer[k])}</td><td className="text-right tnum">{eq.investor ? f(eq.investor[k]) : ""}</td></tr>
              ))}
              <tr><td style={{ color: "var(--fg-muted)" }}>Maximum equity balance</td><td className="text-right tnum">{fm(eq.maxEquity)}</td><td /></tr>
            </tbody>
          </table>
        </Box>
        <Box title="Absorption & land residual">
          <Row l="Average absorption per sales month" v={ex.absorption.avgPerSalesMonth == null ? "—" : ex.absorption.avgPerSalesMonth.toFixed(1)} />
          <Row l="Project duration (months)" v={ex.absorption.projectDuration} />
          <Row l="Residual land value — all cash" v={usd(ex.residual.allCash)} /><Row l="Residual land value — leveraged" v={usd(ex.residual.leveraged)} />
          <Row l={`Land value at ${ex.residual.assumedProfitPct}% assumed profit`} v={usd(ex.residual.landAtAssumed)} />
        </Box>
      </div>
    </div>
  );
}
