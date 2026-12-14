"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Input screens of a pro forma scenario, one per TractFormaIQ screen: General, Products & Pricing,
 * Absorption & Timing, Costs, Selling & Revenue, Financing, Equity, plus Quick Setup.
 * Every editor works on the draft project (TractFormaIQ's .tiq JSON) through `upd`, which clones
 * the draft and applies a mutation; the workspace recomputes live on the server engine.
 */

import { useState } from "react";

import type { PfCatalog, PfCost, PfLoan, PfProject, PfResult, PfSetup, PfSetupIssues } from "@/types/pkg/pkg_proforma";

import { MONTHS, fm, int, monthLabel, n } from "./format";

export type Upd = (fn: (p: PfProject) => void) => void;

const uid = () => "id" + Math.random().toString(36).slice(2, 9);
const zeros = (k: number) => new Array(Math.max(0, k)).fill(0);

function parse(v: string): number | string {
  if (v.trim() === "") return "";
  const x = Number(v.replace(/,/g, ""));
  return Number.isFinite(x) ? x : v;
}

export function NumIn({ value, onChange, w = 96, testId, placeholder }: { value: unknown; onChange: (v: number | string) => void; w?: number; testId?: string; placeholder?: string }) {
  return (
    <input className="input tnum" style={{ width: w, padding: "4px 6px", textAlign: "right" }} data-testid={testId} placeholder={placeholder}
      value={value == null ? "" : String(value)} onChange={(e) => onChange(parse(e.target.value))} />
  );
}
function TextIn({ value, onChange, w = 180, testId }: { value: unknown; onChange: (v: string) => void; w?: number; testId?: string }) {
  return <input className="input" style={{ width: w, padding: "4px 6px" }} data-testid={testId} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
}
function Sel({ value, options, onChange, testId }: { value: unknown; options: Record<string, string> | [string, string][]; onChange: (v: string) => void; testId?: string }) {
  const opts = Array.isArray(options) ? options : Object.entries(options);
  return (
    <select className="input" style={{ padding: "4px 6px", width: "auto" }} data-testid={testId} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
      {opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}
function Chk({ label, checked, onChange, testId }: { label: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" data-testid={testId} checked={!!checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}
function F({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium" style={{ color: "var(--fg-muted)" }}>{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[0.7rem]" style={{ color: "var(--fg-subtle)" }}>{hint}</span>}
    </label>
  );
}
function Sec({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card mb-4 p-4">
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{title}</h3>{action}</div>
      {children}
    </section>
  );
}

/** One editable monthly row (sparse grids allowed: blank = not set). */
export function MonthGrid({ p, rows, testId }: { p: PfProject; testId?: string;
  rows: { label: string; values: unknown[]; onChange?: (i: number, v: number | string) => void; fmt?: (v: number) => string }[] }) {
  const M = p.general.months;
  return (
    <div className="overflow-x-auto" data-testid={testId}>
      <table className="text-xs">
        <thead><tr>
          <th className="sticky left-0 px-2 text-left" style={{ background: "var(--bg)", minWidth: 150 }} />
          {Array.from({ length: M }, (_, i) => <th key={i} className="px-1 font-normal whitespace-nowrap" style={{ color: "var(--fg-subtle)" }}>{i + 1}<br />{monthLabel(p.general.startYear, p.general.startMonth, i)}</th>)}
          <th className="px-2">Total</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td className="sticky left-0 px-2 py-0.5 whitespace-nowrap font-medium" style={{ background: "var(--bg)" }}>{r.label}</td>
              {Array.from({ length: M }, (_, i) => (
                <td key={i} className="px-0.5 py-0.5">
                  {r.onChange ? (
                    <input className="input tnum" style={{ width: 58, padding: "2px 4px", textAlign: "right", fontSize: 11 }}
                      value={r.values[i] == null ? "" : String(r.values[i])} onChange={(e) => r.onChange!(i, parse(e.target.value))} />
                  ) : <span className="tnum block text-right" style={{ minWidth: 50 }}>{(r.fmt ?? int)(n(r.values[i]))}</span>}
                </td>
              ))}
              <td className="px-2 text-right tnum font-semibold">{(r.fmt ?? int)(r.values.slice(0, M).reduce((a: number, v) => a + n(v), 0))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function setGrid(arr: unknown[] | undefined, M: number, i: number, v: number | string): any[] {
  const g = [...(arr ?? [])];
  while (g.length < M) g.push(null);
  g[i] = v === "" ? null : v;
  return g;
}

/** Resize every monthly vector when the project length changes (TractFormaIQ keeps vectors at length M). */
function resize(p: PfProject, M: number) {
  const fit = (a: any[] | undefined, fill: any = 0) => { const g = [...(a ?? [])].slice(0, M); while (g.length < M) g.push(fill); return g; };
  p.general.months = M;
  p.general.inflation = fit(p.general.inflation);
  const a = p.absorption;
  a.salesGrid = fit(a.salesGrid); a.startsGrid = fit(a.startsGrid); a.closingsGrid = fit(a.closingsGrid);
  p.equity.retainGrid = fit(p.equity.retainGrid);
}

/* ===================================================================== General */

export function GeneralEditor({ p, upd }: { p: PfProject; upd: Upd }) {
  const g = p.general;
  return (
    <>
      <Sec title="Identity">
        <div className="grid gap-3 md:grid-cols-3">
          <F label="Project name"><TextIn w={260} value={p.meta.name} onChange={(v) => upd((d) => { d.meta.name = v; })} testId="pf-name" /></F>
          <F label="Report heading 1"><TextIn w={260} value={p.meta.heading1} onChange={(v) => upd((d) => { d.meta.heading1 = v; })} /></F>
          <F label="Report heading 2"><TextIn w={260} value={p.meta.heading2} onChange={(v) => upd((d) => { d.meta.heading2 = v; })} /></F>
        </div>
      </Sec>
      <Sec title="Timing">
        <div className="flex flex-wrap gap-4">
          <F label="Start month"><Sel value={g.startMonth} options={MONTHS.map((m, i) => [String(i), m] as [string, string])} onChange={(v) => upd((d) => { d.general.startMonth = Number(v); })} /></F>
          <F label="Start year"><NumIn value={g.startYear} onChange={(v) => upd((d) => { d.general.startYear = n(v) || d.general.startYear; })} w={80} /></F>
          <F label="Project months" hint="Engine runs monthly (1–240)"><NumIn testId="pf-months" value={g.months} w={70}
            onChange={(v) => { const M = Math.round(n(v)); if (M >= 1 && M <= 240) upd((d) => resize(d, M)); }} /></F>
          <F label="Report period" hint="Presentation; also the period ends a target-cash retention path snaps to">
            <Sel value={g.period} options={{ M: "Monthly", Q: "Quarterly", Y: "Yearly" }} onChange={(v) => upd((d) => { d.general.period = v as any; })} /></F>
        </div>
      </Sec>
      <Sec title="Rates">
        <div className="flex flex-wrap gap-4">
          <F label="Discount rate (annual %)" hint="NPV / residual"><NumIn value={g.discountRate} onChange={(v) => upd((d) => { d.general.discountRate = v; })} w={80} /></F>
          <F label="2nd discount rate (%)" hint="Equity NPV"><NumIn value={g.discountRate2} onChange={(v) => upd((d) => { d.general.discountRate2 = v; })} w={80} /></F>
          <F label="Assumed profit (% of sales)" hint="Land residual at this profit"><NumIn value={g.assumedProfitPct} onChange={(v) => upd((d) => { d.general.assumedProfitPct = v; })} w={80} /></F>
          <F label="Contingency (%)" hint="Of items flagged into contingency"><NumIn value={g.contingencyPct ?? 0} onChange={(v) => upd((d) => { d.general.contingencyPct = v; })} w={80} /></F>
        </div>
        <div className="mt-3 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>Inflation (% per month, compounding; applies to cost items flagged “inflate”)</div>
        <MonthGrid p={p} rows={[{ label: "Inflation %", values: g.inflation ?? [], onChange: (i, v) => upd((d) => { d.general.inflation = setGrid(d.general.inflation, d.general.months, i, v); }) }]} />
      </Sec>
    </>
  );
}

/* ==================================================================== Products */

export function ProductsEditor({ p, upd, r }: { p: PfProject; upd: Upd; r?: PfResult | null }) {
  const ps = r?.ps;
  return (
    <>
      <Sec title="Plans" action={<button className="btn btn-ghost btn-sm" data-testid="pf-add-plan" onClick={() => upd((d) => { d.products.push({ id: uid(), name: `Plan ${d.products.length + 1}`, prodUnits: 0, modelUnits: 0, sqft: 0, basePrice: 0, dcPerSf: 0, feesPerUnit: 0, optionRevPerUnit: 0 }); })}>+ Plan</button>}>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}>
              {["Plan", "Prod units", "Models", "Sq ft", "Base price", "DC $/SF", "Fees/unit", "Fees fixed", "Fees $/SF", "Option rev/unit", "DC/unit", "Fees used", ""].map((h) => <th key={h} className="px-1 text-left">{h}</th>)}
            </tr></thead>
            <tbody>
              {p.products.map((x, i) => {
                const row = ps?.rows?.[i];
                const set = (k: string) => (v: any) => upd((d) => { (d.products[i] as any)[k] = v; });
                return (
                  <tr key={x.id}>
                    <td className="px-1"><TextIn w={150} value={x.name} onChange={set("name")} testId={`pf-plan-name-${i}`} />{x.planId && <div className="text-[0.65rem]" style={{ color: "var(--fg-subtle)" }}>linked BuilderIQ plan</div>}</td>
                    <td className="px-1"><NumIn w={64} value={x.prodUnits} onChange={set("prodUnits")} testId={`pf-plan-units-${i}`} /></td>
                    <td className="px-1"><NumIn w={56} value={x.modelUnits} onChange={set("modelUnits")} /></td>
                    <td className="px-1"><NumIn w={70} value={x.sqft} onChange={set("sqft")} /></td>
                    <td className="px-1"><NumIn w={100} value={x.basePrice} onChange={set("basePrice")} testId={`pf-plan-price-${i}`} /></td>
                    <td className="px-1"><NumIn w={64} value={x.dcPerSf} onChange={set("dcPerSf")} /></td>
                    <td className="px-1"><NumIn w={80} value={x.feesPerUnit} onChange={set("feesPerUnit")} /></td>
                    <td className="px-1"><NumIn w={72} value={x.feesFixed ?? ""} onChange={set("feesFixed")} /></td>
                    <td className="px-1"><NumIn w={56} value={x.feesPerSf ?? ""} onChange={set("feesPerSf")} /></td>
                    <td className="px-1"><NumIn w={80} value={x.optionRevPerUnit ?? 0} onChange={set("optionRevPerUnit")} /></td>
                    <td className="px-1 text-right tnum">{fm(row?.dcPerUnit)}</td>
                    <td className="px-1 text-right tnum">{fm(row?.feesPerUnit)}</td>
                    <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.products.splice(i, 1); })} aria-label="Remove plan">×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Fees: a fixed amount + $/SF build-up overrides the single fees/unit figure when either part is set.</p>
      </Sec>
      <Sec title="Premiums & model upgrade recovery">
        <div className="flex flex-wrap gap-4">
          <F label="Premiums entered as"><Sel value={p.premiums.mode} options={{ total: "$ total", perUnit: "$ per unit" }} onChange={(v) => upd((d) => { d.premiums.mode = v as any; })} /></F>
          <F label="Premiums"><NumIn w={110} value={p.premiums.value} onChange={(v) => upd((d) => { d.premiums.value = v; })} /></F>
          <F label="Model upgrade recovery ($ total)"><NumIn w={110} value={p.modelRecovery.total} onChange={(v) => upd((d) => { d.modelRecovery.total = v; })} /></F>
          <F label="Cash received"><Sel value={p.modelRecovery.cashAt} options={{ modelClose: "When models close", lastClosing: "At last closing", month: "In month…", perModelClose: "Per model close (+ fixed months)" }} onChange={(v) => upd((d) => { d.modelRecovery.cashAt = v; })} /></F>
          <F label="Cash month"><NumIn w={60} value={p.modelRecovery.cashMonth} onChange={(v) => upd((d) => { d.modelRecovery.cashMonth = v; })} /></F>
          <F label="Recognised"><Sel value={p.modelRecovery.recogAt} options={{ lastClosing: "At last closing", month: "In month…" }} onChange={(v) => upd((d) => { d.modelRecovery.recogAt = v; })} /></F>
          <F label="Recognition month"><NumIn w={60} value={p.modelRecovery.recogMonth} onChange={(v) => upd((d) => { d.modelRecovery.recogMonth = v; })} /></F>
        </div>
      </Sec>
      {ps && (
        <Sec title="Product summary">
          <div className="grid gap-2 text-sm md:grid-cols-4">
            {[["Units", ps.units], ["Base revenue", ps.baseRevenue], ["Gross sales", ps.grossSales], ["Total sq ft", ps.totalSqft],
              ["Direct construction", ps.dcTotal], ["Fees & permits", ps.feesTotal], ["Avg price", ps.avgBasePrice], ["Price / sf", ps.totalSqft ? ps.baseRevenue / ps.totalSqft : 0]].map(([l, v]) => (
              <div key={l as string}><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l}</div><div className="tnum font-semibold" data-testid={`pf-ps-${String(l).replace(/\W+/g, "-").toLowerCase()}`}>{l === "Price / sf" ? (v as number).toFixed(2) : fm(v as number, false)}</div></div>
            ))}
          </div>
        </Sec>
      )}
    </>
  );
}

/* ================================================================== Absorption */

export function AbsorptionEditor({ p, upd, r }: { p: PfProject; upd: Upd; r?: PfResult | null }) {
  const a = p.absorption;
  const M = p.general.months;
  const set = (k: string) => (v: any) => upd((d) => { (d.absorption as any)[k] = v; });
  const grid = (k: "salesGrid" | "startsGrid" | "closingsGrid") => (i: number, v: number | string) => upd((d) => { (d.absorption as any)[k] = setGrid((d.absorption as any)[k], M, i, v); });
  const ab = r?.ab;
  return (
    <>
      <Sec title="Production starts & build">
        <div className="flex flex-wrap gap-4">
          <F label="Starts"><Sel value={a.startsMode} options={{ grid: "Manual grid", phase: "Phases" }} onChange={set("startsMode")} testId="pf-starts-mode" /></F>
          {a.startsMode === "phase" && <>
            <F label="Units per phase"><NumIn w={60} value={a.phaseSize} onChange={set("phaseSize")} /></F>
            <F label="First start month"><NumIn w={60} value={a.firstStart} onChange={set("firstStart")} /></F>
            <F label="Months between phases"><NumIn w={60} value={a.phaseInterval} onChange={set("phaseInterval")} /></F>
          </>}
          <F label="Build duration (months)"><NumIn w={60} value={a.buildMonths} onChange={set("buildMonths")} /></F>
          <F label="Model start / complete month"><div className="flex gap-1"><NumIn w={50} value={a.modelStartMonth} onChange={set("modelStartMonth")} /><NumIn w={50} value={a.modelCompleteMonth} onChange={set("modelCompleteMonth")} /></div></F>
        </div>
      </Sec>
      <Sec title="Sales (contracts)">
        <div className="flex flex-wrap items-end gap-4">
          <F label="Sales"><Sel value={a.salesMode} options={{ grid: "Manual grid", pace: "Pace" }} onChange={set("salesMode")} testId="pf-sales-mode" /></F>
          {a.salesMode === "pace" && <>
            <F label="Pace (units / month)"><NumIn w={60} value={a.salesPace} onChange={set("salesPace")} testId="pf-sales-pace" /></F>
            <F label="First sales month"><NumIn w={60} value={a.salesStart} onChange={set("salesStart")} /></F>
          </>}
          <F label="Model sale / closing month"><div className="flex gap-1"><NumIn w={50} value={a.modelSalesMonth} onChange={set("modelSalesMonth")} /><NumIn w={50} value={a.modelClosingMonth} onChange={set("modelClosingMonth")} /></div></F>
          <Chk label="Models sold last (in the sales stream)" checked={!!a.modelsLast} onChange={set("modelsLast")} />
        </div>
        {a.salesMode === "pace" && (
          <div className="mt-3">
            <div className="mb-1 text-xs" style={{ color: "var(--fg-muted)" }}>Seasonal factors Jan..Dec (optional; month sells round(pace × 12 × factor / Σ))</div>
            <div className="flex flex-wrap gap-1">
              {MONTHS.map((m, i) => (
                <F key={m} label={m}><NumIn w={48} value={(a.seasonal ?? [])[i] ?? ""} onChange={(v) => upd((d) => { const s = [...(d.absorption.seasonal ?? [])]; while (s.length < 12) s.push(""); s[i] = v; d.absorption.seasonal = s.some((x) => x !== "" && x != null) ? s : []; })} /></F>
              ))}
            </div>
          </div>
        )}
      </Sec>
      <Sec title="Closings">
        <div className="flex flex-wrap gap-4">
          <F label="Closings"><Sel value={a.closingsMode} options={{ auto: "Automatic (lag after completion, never before sold)", grid: "Manual grid" }} onChange={set("closingsMode")} /></F>
          <F label="Closing lag (months)"><NumIn w={60} value={a.closingLag} onChange={set("closingLag")} /></F>
          <F label="Max closes / month" hint="0 = no cap"><NumIn w={60} value={a.maxCloses ?? 0} onChange={set("maxCloses")} /></F>
        </div>
      </Sec>
      <Sec title="Monthly schedule">
        <MonthGrid p={p} testId="pf-absorption-grid" rows={[
          ...(a.startsMode !== "phase" ? [{ label: "Starts (input)", values: a.startsGrid, onChange: grid("startsGrid") }] : []),
          ...(a.salesMode !== "pace" ? [{ label: "Sales (input)", values: a.salesGrid, onChange: grid("salesGrid") }] : []),
          ...(a.closingsMode === "grid" ? [{ label: "Closings (input)", values: a.closingsGrid, onChange: grid("closingsGrid") }] : []),
          ...(ab ? [
            { label: "Starts", values: ab.starts }, { label: "Completions", values: ab.completions }, { label: "Sales", values: ab.sales },
            { label: "Closings", values: ab.closings }, { label: "Cum. closings", values: ab.cumClosings, fmt: (v: number) => int(v) },
            { label: "Standing inventory", values: ab.standing }, { label: "Sold not closed", values: ab.soldNotClosed },
          ] : []),
        ]} />
      </Sec>
    </>
  );
}

/* ======================================================================= Costs */

function spreadOf(kind: string, k: number): number[] {
  if (k < 1) return [100];
  if (kind === "scurve" && k >= 3) { const w = Array.from({ length: k }, (_, i) => Math.exp(-Math.pow(((i + 0.5) / k - 0.5) / 0.28, 2) / 2)); const t = w.reduce((a, b) => a + b, 0); return w.map((v) => (v * 100) / t); }
  if (kind === "front" || kind === "back") { const w = Array.from({ length: k }, (_, i) => k - i); const t = w.reduce((a, b) => a + b, 0); const o = w.map((v) => (v * 100) / t); return kind === "back" ? o.reverse() : o; }
  return new Array(k).fill(100 / k);
}

function CostDetail({ p, upd, i, r }: { p: PfProject; upd: Upd; i: number; r?: PfResult | null }) {
  const c = p.costs[i];
  const [kind, setKind] = useState("straight");
  const [k, setK] = useState(Math.max(1, n(c.spreadMonths) || 1));
  const series = r?.costs?.[i]?.series as number[] | undefined;
  const isSchedule = c.driver === "schedule";
  return (
    <div className="mt-2 rounded-md p-3" style={{ background: "var(--bg-subtle, var(--brand-soft))" }}>
      <div className="mb-2 flex flex-wrap items-end gap-3">
        <F label={isSchedule ? "Spread method" : "Build curve method"}><Sel value={kind} options={{ straight: "Straight-line", scurve: "S-curve", front: "Front-loaded", back: "Back-loaded" }} onChange={setKind} /></F>
        <F label="Over (months)"><NumIn w={56} value={k} onChange={(v) => setK(Math.max(1, Math.round(n(v))))} /></F>
        <button className="btn btn-ghost btn-sm" data-testid={`pf-apply-spread-${i}`} onClick={() => upd((d) => { const s = spreadOf(kind, k); if (isSchedule) { d.costs[i].spread = s; d.costs[i].spreadMonths = k; d.costs[i].spreadMode = kind; } else d.costs[i].curve = s; })}>Apply</button>
        <Chk label="Not drawable" checked={!!c.notDrawable} onChange={(v) => upd((d) => { d.costs[i].notDrawable = v; })} />
        <Chk label="Direct expense" checked={!!c.directExpense} onChange={(v) => upd((d) => { d.costs[i].directExpense = v; })} />
        <Chk label="Inflate" checked={!!c.inflate} onChange={(v) => upd((d) => { d.costs[i].inflate = v; })} />
        <Chk label="In contingency" checked={c.subjectToContingency !== false} onChange={(v) => upd((d) => { d.costs[i].subjectToContingency = v; })} />
        <Chk label="Land (residual)" checked={!!c.isLand} onChange={(v) => upd((d) => { d.costs[i].isLand = v; })} />
      </div>
      <MonthGrid p={p} rows={[
        ...(isSchedule ? [{ label: "Spread % (from start month)", values: c.spread ?? [], onChange: (j: number, v: number | string) => upd((d) => { d.costs[i].spread = setGrid(d.costs[i].spread, d.general.months, j, v).map((x) => x ?? 0); }) }] : []),
        ...(c.driver === "perStart" ? [{ label: "Build curve % (from start)", values: c.curve ?? [], onChange: (j: number, v: number | string) => upd((d) => { d.costs[i].curve = setGrid(d.costs[i].curve, Math.max(j + 1, (d.costs[i].curve ?? []).length), j, v).map((x) => x ?? 0); }) }] : []),
        { label: "$ override (by month)", values: c.override ?? [], onChange: (j: number, v: number | string) => upd((d) => { d.costs[i].override = setGrid(d.costs[i].override, d.general.months, j, v); }) },
        ...(series ? [{ label: "Disbursement", values: series, fmt: (v: number) => fm(v) }] : []),
      ]} />
    </div>
  );
}

export function CostsEditor({ p, upd, r, catalog }: { p: PfProject; upd: Upd; r?: PfResult | null; catalog?: PfCatalog | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const [pick, setPick] = useState("");
  const M = p.general.months;
  const groups: [string, string][] = [["lot", "Finished lot"], ["construction", "Construction"], ["direct", "Direct (selling)"]];
  const add = () => upd((d) => {
    const cat = catalog?.costCatalog.find((x) => x.name === pick);
    const base: PfCost = { id: uid(), name: pick || "New Cost", enabled: true, group: "construction", driver: "schedule", budgetMode: "$", budget: 0,
      startMonth: 1, spreadMode: "straight", spreadMonths: M, spread: new Array(M).fill(100 / M), curve: [100], override: [],
      notDrawable: false, directExpense: false, inflate: false, subjectToContingency: true, reimbursePct: 0 };
    d.costs.push({ ...base, ...(cat ?? {}), id: base.id });
  });
  return (
    <Sec title="Land, site & construction costs" action={
      <div className="flex gap-2">
        <select className="input" style={{ padding: "4px 6px" }} value={pick} onChange={(e) => setPick(e.target.value)} data-testid="pf-cost-pick">
          <option value="">Custom item</option>
          {(catalog?.costCatalog ?? []).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
        </select>
        <button className="btn btn-ghost btn-sm" onClick={add} data-testid="pf-add-cost">+ Add</button>
      </div>}>
      <div className="overflow-x-auto">
        <table className="text-sm" data-testid="pf-costs">
          <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}>
            {["", "Item", "Category", "Payment timing", "Budget entered as", "Budget", "Start", "Total", ""].map((h, j) => <th key={j} className="px-1 text-left">{h}</th>)}
          </tr></thead>
          <tbody>
            {p.costs.map((c, i) => {
              const set = (k: string) => (v: any) => upd((d) => { (d.costs[i] as any)[k] = v; });
              const tot = (r?.costs?.[i]?.series as number[] | undefined)?.reduce((a, b) => a + b, 0);
              return [
                <tr key={c.id} style={{ borderTop: "1px solid var(--border)", opacity: c.enabled === false ? 0.5 : 1 }}>
                  <td className="px-1"><input type="checkbox" title="Enabled" checked={c.enabled !== false} onChange={(e) => set("enabled")(e.target.checked)} /></td>
                  <td className="px-1"><TextIn w={190} value={c.name} onChange={set("name")} testId={`pf-cost-name-${i}`} /></td>
                  <td className="px-1"><Sel value={c.group} options={groups} onChange={set("group")} /></td>
                  <td className="px-1"><Sel value={c.driver} options={{ schedule: "Schedule", perStart: "Per start", perClose: "Per closing" }} onChange={set("driver")} testId={`pf-cost-driver-${i}`} /></td>
                  <td className="px-1"><Sel value={c.budgetMode} options={catalog?.budgetModes ?? { $: "$ total" }} onChange={set("budgetMode")} /></td>
                  <td className="px-1">{String(c.budgetMode).startsWith("auto") ? <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>from plans</span> : <NumIn w={100} value={c.budget} onChange={set("budget")} testId={`pf-cost-budget-${i}`} />}</td>
                  <td className="px-1">{c.driver === "schedule" ? <NumIn w={48} value={c.startMonth} onChange={set("startMonth")} /> : ""}</td>
                  <td className="px-1 text-right tnum font-semibold" data-testid={`pf-cost-total-${i}`}>{fm(tot)}</td>
                  <td className="px-1 whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open === i ? null : i)} data-testid={`pf-cost-detail-${i}`}>{open === i ? "Hide" : "Monthly"}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.costs.splice(i, 1); })} aria-label="Remove cost">×</button>
                  </td>
                </tr>,
                open === i ? <tr key={c.id + "d"}><td colSpan={9}><CostDetail p={p} upd={upd} i={i} r={r} /></td></tr> : null,
              ];
            })}
          </tbody>
        </table>
      </div>
      {r && <div className="mt-3 text-sm">Total disbursements: <b className="tnum">{fm(r.disb.reduce((a: number, b: number) => a + b, 0))}</b>{r.costs.length > p.costs.length ? " (incl. derived contingency line)" : ""}</div>}
    </Sec>
  );
}

/* ============================================================ Selling & revenue */

export function SellingEditor({ p, upd, r }: { p: PfProject; upd: Upd; r?: PfResult | null }) {
  return (
    <>
      <Sec title="Selling costs" action={<button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.selling.push({ id: uid(), name: "Selling cost", mode: "%", rate: 0, amount: 0, kind: "deduction", pnl: "direct" }); })}>+ Selling cost</button>}>
        <div className="overflow-x-auto"><table className="text-sm" data-testid="pf-selling">
          <thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}>{["Item", "Basis", "Rate %", "$ / closing", "% paid at sale", "Kind", "P&L", "Total", ""].map((h) => <th key={h} className="px-1 text-left">{h}</th>)}</tr></thead>
          <tbody>
            {p.selling.map((s, i) => {
              const set = (k: string) => (v: any) => upd((d) => { (d.selling[i] as any)[k] = v; });
              return (
                <tr key={s.id}>
                  <td className="px-1"><TextIn w={170} value={s.name} onChange={set("name")} /></td>
                  <td className="px-1"><Sel value={s.mode} options={{ "%": "% of sales", $: "$ per closing" }} onChange={set("mode")} /></td>
                  <td className="px-1"><NumIn w={64} value={s.rate} onChange={set("rate")} testId={`pf-sell-rate-${i}`} /></td>
                  <td className="px-1"><NumIn w={80} value={s.amount} onChange={set("amount")} /></td>
                  <td className="px-1"><NumIn w={60} value={s.paidAtSalePctOfFee ?? 0} onChange={set("paidAtSalePctOfFee")} /></td>
                  <td className="px-1"><Sel value={s.kind} options={{ deduction: "Deduction (cash)", reserve: "Reserve (accrued)" }} onChange={set("kind")} /></td>
                  <td className="px-1"><Sel value={s.pnl} options={{ cos: "Cost of sales", direct: "Direct expense" }} onChange={set("pnl")} /></td>
                  <td className="px-1 text-right tnum">{fm(r?.sell?.[i]?.total)}</td>
                  <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.selling.splice(i, 1); })}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </Sec>
      <Sec title="Other revenue" action={<button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.miscRev = [...(d.miscRev ?? []), { id: uid(), name: "Misc revenue", kind: "other", mode: "$", amount: 0, timing: "lastClosing", month: 1 }]; })}>+ Revenue item</button>}>
        {(p.miscRev ?? []).length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>None. “Sales” items join gross sales and carry selling costs; “Other” is below-the-line income (e.g. a CFD reimbursement).</p> : (
          <div className="overflow-x-auto"><table className="text-sm">
            <tbody>
              {(p.miscRev ?? []).map((m, i) => {
                const set = (k: string) => (v: any) => upd((d) => { (d.miscRev![i] as any)[k] = v; });
                return (
                  <tr key={m.id}>
                    <td className="px-1"><TextIn w={170} value={m.name} onChange={set("name")} /></td>
                    <td className="px-1"><Sel value={m.kind} options={{ sales: "Sales", other: "Other income" }} onChange={set("kind")} /></td>
                    <td className="px-1"><Sel value={m.mode} options={{ $: "$ total", "$/unit": "$ per unit", "%sales": "% of sales" }} onChange={set("mode")} /></td>
                    <td className="px-1"><NumIn value={m.amount} onChange={set("amount")} /></td>
                    <td className="px-1"><Sel value={m.timing} options={{ perClose: "Per closing", lastClosing: "Last closing", month: "In month" }} onChange={set("timing")} /></td>
                    <td className="px-1">{m.timing === "month" && <NumIn w={50} value={m.month} onChange={set("month")} />}</td>
                    <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.miscRev!.splice(i, 1); })}>×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </Sec>
    </>
  );
}

/* =================================================================== Financing */

export function FinancingEditor({ p, upd, r, catalog }: { p: PfProject; upd: Upd; r?: PfResult | null; catalog?: PfCatalog | null }) {
  const [sel, setSel] = useState(0);
  const [pick, setPick] = useState("");
  const L = p.loans[sel] as PfLoan | undefined;
  const fin = r?.fin?.find((f: any) => f.def?.id === L?.id);
  const set = (k: string) => (v: any) => upd((d) => { (d.loans[sel] as any)[k] = v; });
  const addLoan = () => upd((d) => {
    const e = catalog?.loanCatalog.find((x) => x.name === pick);
    const assigned = e?.assignTo ? d.costs.filter((c) => c.group === e.assignTo).map((c) => c.id) : [];
    d.loans.push({ id: uid(), name: e?.name ?? "Loan", enabled: true, group: e?.group ?? "construction", sizeMode: "%cost", sizePct: e?.sizePct ?? 75, sizeAmt: 0, sizeAdd: 0,
      phaseFunding: false, assigned, feePct: e?.feePct ?? 0, feeFinanced: true, ratePct: e?.ratePct ?? 0, interestMode: "capitalize", drawMode: "disb", drawRate: 100,
      drawGrid: [], repayMode: e?.repayMode ?? "perCloseLoanPct", repayAmt: 0, repayPct: e?.repayPct ?? 120, repayCashPct: e?.repayCashPct ?? 0, repayGrid: [],
      startMonth: 1, repayStartMonth: 1, fees: [], balanceTest: false, balanceBasis: "hard", balanceRevolving: true });
    setSel(d.loans.length - 1);
  });
  return (
    <>
      <Sec title="Loan facilities" action={
        <div className="flex gap-2">
          <select className="input" style={{ padding: "4px 6px" }} value={pick} onChange={(e) => setPick(e.target.value)} data-testid="pf-loan-pick">
            <option value="">Facility type…</option>
            {(catalog?.loanCatalog ?? []).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={addLoan} data-testid="pf-add-loan">+ Loan</button>
        </div>}>
        {p.loans.length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No loans — the deal is all equity.</p> : (
          <div className="flex flex-wrap gap-1.5">
            {p.loans.map((l, i) => (
              <button key={l.id} className="btn btn-ghost btn-sm" data-testid={`pf-loan-tab-${i}`} onClick={() => setSel(i)}
                style={i === sel ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{l.name}{l.enabled === false ? " (off)" : ""}</button>
            ))}
          </div>
        )}
      </Sec>
      {L && (
        <>
          <Sec title={`${L.name} — terms`} action={<button className="btn btn-ghost btn-sm" onClick={() => { upd((d) => { d.loans.splice(sel, 1); }); setSel(0); }}>Remove loan</button>}>
            <div className="flex flex-wrap gap-4">
              <F label="Name"><TextIn value={L.name} onChange={set("name")} /></F>
              <Chk label="Enabled" checked={L.enabled !== false} onChange={set("enabled")} />
              <F label="Sizing"><Sel value={L.sizeMode} options={{ "%cost": "% of assigned cost", $: "$ amount" }} onChange={set("sizeMode")} /></F>
              {L.sizeMode === "$" ? <F label="Loan amount"><NumIn w={110} value={L.sizeAmt} onChange={set("sizeAmt")} /></F>
                : <><F label="% of cost"><NumIn w={60} value={L.sizePct} onChange={set("sizePct")} testId="pf-loan-pct" /></F><F label="+ $ commitment"><NumIn w={100} value={L.sizeAdd ?? 0} onChange={set("sizeAdd")} /></F></>}
              <Chk label="Phase funding (release as homes start)" checked={!!L.phaseFunding} onChange={set("phaseFunding")} />
              <F label="Interest rate (annual %)"><NumIn w={60} value={L.ratePct} onChange={set("ratePct")} testId="pf-loan-rate" /></F>
              <F label="Interest"><Sel value={L.interestMode} options={{ capitalize: "Capitalise (draw & pay)", payCash: "Pay in cash" }} onChange={set("interestMode")} /></F>
              <F label="Loan fee (% of total loan)"><NumIn w={60} value={L.feePct} onChange={set("feePct")} /></F>
              <Chk label="Fee financed" checked={L.feeFinanced !== false} onChange={set("feeFinanced")} />
              <F label="Start month"><NumIn w={50} value={L.startMonth} onChange={set("startMonth")} /></F>
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              <F label="Draws"><Sel value={L.drawMode} options={catalog?.drawModes ?? { disb: "% of disbursements", grid: "grid" }} onChange={set("drawMode")} /></F>
              {L.drawMode === "disb" && <F label="Draw rate %"><NumIn w={60} value={L.drawRate} onChange={set("drawRate")} /></F>}
              <F label="Repayment"><Sel value={L.repayMode} options={catalog?.repayModes ?? {}} onChange={set("repayMode")} /></F>
              {L.repayMode === "perCloseAmt" && <F label="$ per closing"><NumIn w={100} value={L.repayAmt} onChange={set("repayAmt")} /></F>}
              {(L.repayMode === "perCloseLoanPct" || L.repayMode === "perClosePricePct") && <F label="Release %"><NumIn w={60} value={L.repayPct} onChange={set("repayPct")} /></F>}
              {L.repayMode === "cashPct" && <F label="% of cash flow"><NumIn w={60} value={L.repayCashPct} onChange={set("repayCashPct")} /></F>}
              <F label="Repay from month"><NumIn w={50} value={L.repayStartMonth ?? 1} onChange={set("repayStartMonth")} /></F>
              <Chk label="Lender in-balance test" checked={!!L.balanceTest} onChange={set("balanceTest")} />
              {L.balanceTest && <F label="Basis"><Sel value={L.balanceBasis ?? "hard"} options={catalog?.balanceBasis ?? {}} onChange={set("balanceBasis")} /></F>}
              {L.balanceTest && <Chk label="Revolving" checked={L.balanceRevolving !== false} onChange={set("balanceRevolving")} />}
            </div>
            <div className="mt-3">
              <div className="mb-1 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>Assigned costs (none ticked = all drawable costs)</div>
              <div className="flex flex-wrap gap-3">
                {p.costs.map((c) => (
                  <Chk key={c.id} label={c.name} checked={(L.assigned ?? []).includes(c.id)}
                    onChange={(v) => upd((d) => { const a = new Set(d.loans[sel].assigned ?? []); if (v) a.add(c.id); else a.delete(c.id); d.loans[sel].assigned = [...a]; })} />
                ))}
              </div>
            </div>
          </Sec>
          <Sec title="Other loan fees" action={<button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.loans[sel].fees = [...(d.loans[sel].fees ?? []), { id: uid(), name: "Broker Fee", mode: "%", basis: "loan", amount: 1, financed: true, timing: "close", month: 1 }]; })}>+ Fee</button>}>
            {(L.fees ?? []).length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>None.</p> : (
              <div className="overflow-x-auto"><table className="text-sm"><tbody>
                {L.fees.map((f, j) => {
                  const sf = (k: string) => (v: any) => upd((d) => { (d.loans[sel].fees[j] as any)[k] = v; });
                  return (
                    <tr key={f.id}>
                      <td className="px-1"><Sel value={f.name} options={[...new Set([f.name, ...(catalog?.loanFeeCatalog ?? []).map((x) => x.name)])].map((x) => [x, x] as [string, string])} onChange={sf("name")} /></td>
                      <td className="px-1"><Sel value={f.mode} options={{ "%": "%", $: "$" }} onChange={sf("mode")} /></td>
                      {f.mode === "%" && <td className="px-1"><Sel value={f.basis ?? "loan"} options={{ loan: "of loan", cost: "of assigned cost" }} onChange={sf("basis")} /></td>}
                      <td className="px-1"><NumIn w={90} value={f.amount} onChange={sf("amount")} /></td>
                      <td className="px-1"><Chk label="Financed" checked={f.financed !== false} onChange={sf("financed")} /></td>
                      <td className="px-1"><Sel value={f.timing} options={{ close: "At loan close", month: "In month" }} onChange={sf("timing")} /></td>
                      {f.timing === "month" && <td className="px-1"><NumIn w={50} value={f.month} onChange={sf("month")} /></td>}
                      <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.loans[sel].fees.splice(j, 1); })}>×</button></td>
                    </tr>
                  );
                })}
              </tbody></table></div>
            )}
          </Sec>
          {fin && (
            <Sec title={`${L.name} — loan flow`}>
              <div className="mb-3 grid gap-2 text-sm md:grid-cols-5">
                {[["Total loan amount", fin.total], ["Loan fee", fin.feeTotal], ["Interest", fin.run.totalInterest], ["Peak balance", fin.run.peak], ["Lender IRR", fin.lenderIrr]].map(([l, v]) => (
                  <div key={l as string}><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l}</div><div className="tnum font-semibold" data-testid={`pf-loan-${String(l).replace(/\W+/g, "-").toLowerCase()}`}>{l === "Lender IRR" ? (v == null ? "—" : `${((v as number) * 100).toFixed(2)}%`) : fm(v as number, false)}</div></div>
                ))}
              </div>
              <MonthGrid p={p} rows={[
                { label: "Draw costs", values: fin.run.drawCost, fmt: (v: number) => fm(v) }, { label: "Draw interest", values: fin.run.drawInt, fmt: (v: number) => fm(v) },
                { label: "Repayments", values: fin.run.repay, fmt: (v: number) => fm(v) }, { label: "End balance", values: fin.run.endB, fmt: (v: number) => fm(v) },
                { label: "Draw override $", values: L.drawGrid ?? [], onChange: (i, v) => upd((d) => { d.loans[sel].drawGrid = setGrid(d.loans[sel].drawGrid, M0(d), i, v); }) },
                { label: "Repay override $", values: L.repayGrid ?? [], onChange: (i, v) => upd((d) => { d.loans[sel].repayGrid = setGrid(d.loans[sel].repayGrid, M0(d), i, v); }) },
              ]} />
            </Sec>
          )}
        </>
      )}
    </>
  );
}
const M0 = (d: PfProject) => d.general.months;

/* ====================================================================== Equity */

export function EquityEditor({ p, upd, r, catalog }: { p: PfProject; upd: Upd; r?: PfResult | null; catalog?: PfCatalog | null }) {
  const E = p.equity;
  const set = (k: string) => (v: any) => upd((d) => { (d.equity as any)[k] = v; if (k === "investorPct") d.equity.devPct = 100 - n(v); });
  const eq = r?.eq;
  return (
    <>
      <Sec title="Partners & returns">
        <div className="flex flex-wrap gap-4">
          <F label="Investor funding %"><NumIn w={60} value={E.investorPct} onChange={set("investorPct")} testId="pf-eq-investor" /></F>
          <F label="Investor preferred return (annual %)"><NumIn w={60} value={E.investorReturnPct} onChange={set("investorReturnPct")} /></F>
          <F label="Developer preferred return (annual %)"><NumIn w={60} value={E.devReturnPct} onChange={set("devReturnPct")} /></F>
          <F label="Investor gets first % of cash"><NumIn w={60} value={E.investorFirstPctCash ?? 0} onChange={set("investorFirstPctCash")} /></F>
          <F label="Minimum cash"><NumIn w={90} value={E.minCash} onChange={set("minCash")} /></F>
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <Chk label="Compound preferred return" checked={!!E.compound} onChange={set("compound")} />
          <Chk label="Pari passu" checked={!!E.pariPassu} onChange={set("pariPassu")} />
          <Chk label="Return equity before distributing" checked={E.repayEquityFirst !== false} onChange={set("repayEquityFirst")} />
          <F label="Cash retention"><Sel value={E.retainMode} options={catalog?.retainModes ?? {}} onChange={set("retainMode")} /></F>
          {E.retainMode !== "target" && <Chk label="Hold cash for later negative months" checked={!!E.holdForNegatives} onChange={set("holdForNegatives")} />}
        </div>
        {(E.retainMode === "grid" || E.retainMode === "target") && (
          <div className="mt-3"><MonthGrid p={p} rows={[{ label: E.retainMode === "target" ? "Target cash" : "Retain", values: E.retainGrid ?? [], onChange: (i, v) => upd((d) => { d.equity.retainGrid = setGrid(d.equity.retainGrid, d.general.months, i, v).map((x) => x ?? 0); }) }]} /></div>
        )}
      </Sec>
      <Sec title="Promote tiers (up to 6)" action={<button className="btn btn-ghost btn-sm" disabled={(E.tiers ?? []).length >= 6} onClick={() => upd((d) => { d.equity.tiers = [...(d.equity.tiers ?? []), { investorPct: 50, hurdleType: "irr", hurdle: 0 }]; })}>+ Tier</button>}>
        {(E.tiers ?? []).length === 0 ? <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No tiers — distributions follow the funding split.</p> : (
          <div className="overflow-x-auto"><table className="text-sm"><thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}><th className="px-1 text-left">Tier</th><th className="px-1 text-left">Investor share %</th><th className="px-1 text-left">Hurdle type</th><th className="px-1 text-left">Hurdle (blank = residual)</th></tr></thead>
            <tbody>{E.tiers.map((t, i) => {
              const st = (k: string) => (v: any) => upd((d) => { (d.equity.tiers[i] as any)[k] = v; });
              return (<tr key={i}><td className="px-1">{i + 1}</td><td className="px-1"><NumIn w={60} value={t.investorPct} onChange={st("investorPct")} /></td>
                <td className="px-1"><Sel value={t.hurdleType} options={{ irr: "Investor IRR %", profit: "Investor profit $" }} onChange={st("hurdleType")} /></td>
                <td className="px-1"><NumIn w={90} value={t.hurdle} onChange={st("hurdle")} /></td>
                <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => upd((d) => { d.equity.tiers.splice(i, 1); })}>×</button></td></tr>);
            })}</tbody></table></div>
        )}
      </Sec>
      {eq && (
        <Sec title="Equity flow">
          <MonthGrid p={p} rows={[
            { label: "Contributions", values: eq.contrib, fmt: (v: number) => fm(v) }, { label: "Return of equity", values: eq.ret, fmt: (v: number) => fm(v) },
            { label: "Distributions", values: eq.dist, fmt: (v: number) => fm(v) }, { label: "Cash balance", values: eq.cashBal, fmt: (v: number) => fm(v) },
            { label: "Equity balance", values: eq.eqBal, fmt: (v: number) => fm(v) },
          ]} />
        </Sec>
      )}
    </>
  );
}

/* ================================================================= Quick setup */

const SETUP_NUM: [string, string, string?][] = [
  ["landAmount", "Land price"], ["landMonths", "Land: phased over (months)"], ["offsiteBudget", "Off-site / horizontal budget"], ["offsiteMonths", "Off-site spread (months)"],
  ["indirectPerMonth", "Indirect construction $/month"], ["propertyTax", "Property tax (total)"], ["modelUpgrade", "Model upgrade (total)"],
  ["optionExpense", "Option expense $/unit"], ["managementFee", "Management fee % of sales"], ["marketing", "Marketing % of sales"],
  ["pace", "Sales pace (units/month)"], ["startsPerPhase", "Starts per phase"], ["buildMonths", "Construction duration (months)"], ["closingLag", "Closing lag (months)"],
  ["commissions", "Commissions %"], ["closingCosts", "Closing costs %"], ["discounts", "Discounts %"], ["coops", "Broker co-ops %"], ["buydowns", "Buydowns %"],
  ["warranty", "Warranty reserve %"], ["insurance", "Insurance % of sales"],
];

export function QuickSetupEditor({ setup, onChange, issues, onBuild, building, locked }: {
  setup: PfSetup; onChange: (s: PfSetup) => void; issues: PfSetupIssues | null; onBuild: () => void; building: boolean; locked: boolean }) {
  const s = setup;
  const set = (k: string, v: any) => onChange({ ...s, [k]: v });
  const setPlan = (i: number, k: string, v: any) => onChange({ ...s, plans: s.plans.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  return (
    <>
      <Sec title="Project">
        <div className="flex flex-wrap gap-4">
          <F label="Project name"><TextIn w={260} value={s.name} onChange={(v) => set("name", v)} testId="pf-setup-name" /></F>
          <F label="Start month"><Sel value={s.startMonth} options={MONTHS.map((m, i) => [String(i), m] as [string, string])} onChange={(v) => set("startMonth", Number(v))} /></F>
          <F label="Start year"><NumIn w={70} value={s.startYear} onChange={(v) => set("startYear", v)} /></F>
        </div>
      </Sec>
      <Sec title="Products & pricing" action={<button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...s, plans: [...s.plans, { name: `Plan ${s.plans.length + 1}`, units: "", models: "", sqft: "", price: "", dcPerSf: "", fees: "" }] })}>+ Plan</button>}>
        <div className="overflow-x-auto"><table className="text-sm"><thead><tr className="text-xs" style={{ color: "var(--fg-subtle)" }}>{["Plan", "Units", "Models", "Sq ft", "Base price", "Direct constr $/SF", "Fees & permits/unit", ""].map((h) => <th key={h} className="px-1 text-left">{h}</th>)}</tr></thead>
          <tbody>{s.plans.map((x, i) => (
            <tr key={i}>
              <td className="px-1"><TextIn w={160} value={x.name} onChange={(v) => setPlan(i, "name", v)} /></td>
              {(["units", "models", "sqft", "price", "dcPerSf", "fees"] as const).map((k) => <td key={k} className="px-1"><NumIn w={k === "price" || k === "fees" ? 96 : 64} value={x[k]} onChange={(v) => setPlan(i, k, v)} testId={`pf-setup-${k}-${i}`} /></td>)}
              <td className="px-1"><button className="btn btn-ghost btn-sm" onClick={() => onChange({ ...s, plans: s.plans.filter((_, j) => j !== i) })}>×</button></td>
            </tr>))}</tbody></table></div>
      </Sec>
      <Sec title="Land, costs, timing & selling">
        <div className="mb-3 flex flex-wrap gap-4">
          <F label="Land price entered as"><Sel value={s.landBasis} options={{ total: "Total $", perLot: "Per lot" }} onChange={(v) => set("landBasis", v)} /></F>
          <F label="Land paid"><Sel value={s.landMode} options={{ perClose: "Per closing (takedown)", upfront: "All up front", phased: "Phased over months" }} onChange={(v) => set("landMode", v)} /></F>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          {SETUP_NUM.map(([k, l]) => <F key={k} label={l}><NumIn w={120} value={s[k]} onChange={(v) => set(k, v)} testId={`pf-setup-${k}`} /></F>)}
        </div>
      </Sec>
      <Sec title="Financing & equity">
        <div className="flex flex-wrap items-end gap-4">
          <Chk label="A&D loan" checked={!!s.adUse} onChange={(v) => set("adUse", v)} testId="pf-setup-adUse" />
          {s.adUse && <>{(["adPct", "adRate", "adFee"] as const).map((k) => <F key={k} label={{ adPct: "% of land + off-sites", adRate: "Rate %", adFee: "Fee %" }[k]}><NumIn w={60} value={s[k]} onChange={(v) => set(k, v)} testId={`pf-setup-${k}`} /></F>)}</>}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <Chk label="Construction loan" checked={!!s.cnUse} onChange={(v) => set("cnUse", v)} testId="pf-setup-cnUse" />
          {s.cnUse && <>{(["cnPct", "cnRate", "cnFee", "cnRelease"] as const).map((k) => <F key={k} label={{ cnPct: "% of construction", cnRate: "Rate %", cnFee: "Fee %", cnRelease: "Release %" }[k]}><NumIn w={60} value={s[k]} onChange={(v) => set(k, v)} testId={`pf-setup-${k}`} /></F>)}</>}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <Chk label="Investor participation" checked={!!s.investorUse} onChange={(v) => set("investorUse", v)} />
          {s.investorUse && <>{(["investorPct", "investorPref", "promotePct", "promoteHurdle"] as const).map((k) => <F key={k} label={{ investorPct: "Investor funding %", investorPref: "Pref %", promotePct: "Share above hurdle %", promoteHurdle: "IRR hurdle %" }[k]}><NumIn w={60} value={s[k]} onChange={(v) => set(k, v)} /></F>)}</>}
        </div>
      </Sec>
      <div className="card mb-4 p-4" data-testid="pf-setup-issues">
        {issues && (issues.block.length ? (
          <div className="mb-2 text-sm"><b style={{ color: "var(--danger)" }}>Still needed:</b> {issues.block.join(" · ")}</div>
        ) : <div className="mb-2 text-sm" style={{ color: "var(--ok)" }}>Ready to build.</div>)}
        {issues && issues.warn.length > 0 && <div className="mb-2 text-xs" style={{ color: "var(--fg-muted)" }}>Notes: {issues.warn.join(" · ")}</div>}
        <p className="mb-2 text-xs" style={{ color: "var(--fg-subtle)" }}>Quick setup is a generator: “Create pro forma” rebuilds this scenario from these answers (saved as a new version — earlier versions stay restorable).</p>
        <button className="btn btn-primary" disabled={building || locked || !issues?.ready} onClick={onBuild} data-testid="pf-setup-build">{building ? "Building…" : "Create pro forma"}</button>
      </div>
    </>
  );
}
