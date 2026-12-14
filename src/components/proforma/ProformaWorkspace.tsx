"use client";

/**
 * One pro forma: scenario switcher + TractFormaIQ's screens. The draft project is edited locally and
 * recomputed live on the server engine (a faithful port of TractFormaIQ's compute()); Save writes a
 * new version of the scenario.
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { Modal } from "@/components/ui";
import { proformaApi } from "@/lib/pkg/pkg_proforma";
import type { PfCatalog, PfComputeOut, PfProject, PfScenario, PfSetup, PfSetupIssues, PfVersion, Proforma } from "@/types/pkg/pkg_proforma";

import { AnalysisPanel } from "./Analysis";
import { AbsorptionEditor, CostsEditor, EquityEditor, FinancingEditor, GeneralEditor, ProductsEditor, QuickSetupEditor, SellingEditor } from "./Editors";
import { MultiLine, SignedBars } from "./PfCharts";
import { BudgetTable, ExecSummary, PeriodTable } from "./Reports";
import { pct, usd } from "./format";

const SCREENS = ["summary", "setup", "general", "products", "absorption", "costs", "selling", "financing", "equity", "reports", "analysis", "versions"] as const;
type Screen = (typeof SCREENS)[number];
const LABEL: Record<Screen, string> = { summary: "Summary", setup: "Quick setup", general: "General", products: "Products & pricing", absorption: "Absorption & timing",
  costs: "Costs", selling: "Selling & revenue", financing: "Financing", equity: "Equity", reports: "Reports", analysis: "Sensitivity & goal seek", versions: "Versions" };
const REPORTS = ["exec", "budget", "cashflow", "loanflow", "pnl", "balance"] as const;
const REP_LABEL = { exec: "Executive summary", budget: "Budget", cashflow: "Cash flow", loanflow: "Loan flow", pnl: "Profit & loss", balance: "Balance sheet" };

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function ProformaWorkspace({ proformaId, initialScenario }: { proformaId: string; initialScenario?: string | null }) {
  const [pf, setPf] = useState<Proforma | null>(null);
  const [sid, setSid] = useState<string | null>(initialScenario ?? null);
  const [scen, setScen] = useState<PfScenario | null>(null);
  const [draft, setDraft] = useState<PfProject | null>(null);
  const [dirty, setDirty] = useState(false);
  const [out, setOut] = useState<PfComputeOut | null>(null);
  const [computing, setComputing] = useState(false);
  const [screen, setScreen] = useState<Screen>("summary");
  const [rep, setRep] = useState<(typeof REPORTS)[number]>("exec");
  const [period, setPeriod] = useState<"M" | "Q" | "Y">("Q");
  const [catalog, setCatalog] = useState<PfCatalog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [setup, setSetup] = useState<PfSetup | null>(null);
  const [issues, setIssues] = useState<PfSetupIssues | null>(null);
  const [building, setBuilding] = useState(false);
  const [versions, setVersions] = useState<PfVersion[] | null>(null);
  const [modal, setModal] = useState<null | "new" | "rename" | "copy">(null);
  const [nameIn, setNameIn] = useState("");
  const { confirm, dialog } = useConfirm();
  const ask = (o: { title: string; message: string; confirmLabel: string; then: () => void }) =>
    confirm({ title: o.title, body: o.message, confirmLabel: o.confirmLabel, tone: "danger", onConfirm: o.then });
  const fileRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const loadPf = useCallback(async () => {
    const p = await proformaApi.get(proformaId);
    setPf(p);
    return p;
  }, [proformaId]);

  useEffect(() => {
    loadPf().then((p) => { if (!sid) setSid(p.base_scenario_id ?? p.scenarios?.[0]?.id ?? null); }).catch((e) => setErr(e.message));
    proformaApi.catalog().then(setCatalog).catch(() => undefined);
  }, [loadPf]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadScenario = useCallback(async (id: string) => {
    const s = await proformaApi.scenario(id);
    setScen(s); setDraft(s.project!); setDirty(false); setVersions(null);
    setPeriod((s.project!.general.period as "M" | "Q" | "Y") ?? "Q");
    const st = (s.setup ?? s.project!.setup ?? null) as PfSetup | null;
    setSetup(st);
    if (s.project!.meta.isDraft) setScreen("setup");
    return s;
  }, []);

  useEffect(() => { if (sid) loadScenario(sid).catch((e) => setErr(e.message)); }, [sid, loadScenario]);

  // live recompute of the draft (debounced)
  useEffect(() => {
    if (!draft) return;
    const my = ++seq.current;
    setComputing(true);
    const t = setTimeout(() => {
      proformaApi.computeDraft(draft, period).then((o) => { if (my === seq.current) { setOut(o); setErr(null); } })
        .catch((e) => { if (my === seq.current) setErr(e.message); })
        .finally(() => { if (my === seq.current) setComputing(false); });
    }, dirty ? 350 : 0);
    return () => clearTimeout(t);
  }, [draft, period]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!setup) { setIssues(null); return; }
    const t = setTimeout(() => proformaApi.quickSetup(setup).then((x) => setIssues(x.issues)).catch(() => undefined), 250);
    return () => clearTimeout(t);
  }, [setup]);

  const upd = useCallback((fn: (p: PfProject) => void) => {
    setDraft((d) => { if (!d) return d; const c = clone(d); fn(c); return c; });
    setDirty(true);
  }, []);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500); };
  const act = async (f: () => Promise<unknown>) => { try { setErr(null); await f(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } };

  const save = () => act(async () => {
    if (!sid || !draft) return;
    const s = await proformaApi.save(sid, draft, "Saved from editor");
    setScen(s); setDirty(false); setVersions(null); await loadPf(); flash(`Saved — version ${s.version}`);
  });
  const build = () => act(async () => {
    if (!sid || !setup) return;
    setBuilding(true);
    try { await proformaApi.rebuild(sid, setup); await loadScenario(sid); await loadPf(); setScreen("summary"); flash("Pro forma created from quick setup"); }
    finally { setBuilding(false); }
  });

  const r = out?.result ?? null;
  const rp = out?.reports ?? null;
  const k = r?.kpis;
  const months = r?.months ?? [];
  const locked = !!scen?.locked;

  useEffect(() => { if (screen === "versions" && sid && !versions) proformaApi.versions(sid).then(setVersions).catch((e) => setErr(e.message)); }, [screen, sid, versions]);

  const cumAfter = useMemo(() => { if (!r) return []; let t = 0; return (r.cfAfter as number[]).map((v) => (t += v)); }, [r]);
  const cumBefore = useMemo(() => { if (!r) return []; let t = 0; return (r.cfBefore as number[]).map((v) => (t += v)); }, [r]);

  if (err && !pf) return <div className="card p-4" style={{ color: "var(--danger)" }}>{err}</div>;
  if (!pf || !scen || !draft) return <div className="card p-6 text-sm">Loading pro forma…</div>;

  return (
    <div>
      {/* scenario bar */}
      <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="pf-scenarios">
        {(pf.scenarios ?? []).map((s) => (
          <button key={s.id} className="btn btn-ghost btn-sm" data-testid={`pf-scn-${s.name}`}
            onClick={() => { if (!dirty) setSid(s.id); else ask({ title: "Discard unsaved changes?", message: "Switching scenario discards edits not yet saved.", confirmLabel: "Discard", then: () => setSid(s.id) }); }}
            style={s.id === sid ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
            {s.is_base ? "★ " : ""}{s.name}{s.locked ? " 🔒" : ""}
          </button>
        ))}
        <button className="btn btn-ghost btn-sm" data-testid="pf-new-scn" onClick={() => { setNameIn(`${scen.name} (copy)`); setModal("copy"); }}>+ Copy scenario</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { setNameIn("New scenario"); setModal("new"); }}>+ Blank</button>
        <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>Import .tiq</button>
        <input ref={fileRef} type="file" accept=".tiq,.json,application/json" className="hidden" data-testid="pf-import-file"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) act(async () => { const s = await proformaApi.importTiq(pf.id, f); await loadPf(); setSid(s.id); flash("Imported"); }); }} />
        <Link className="btn btn-ghost btn-sm" href={`/proformas/compare?ids=${(pf.scenarios ?? []).map((s) => s.id).join(",")}`} data-testid="pf-compare-link">Compare scenarios</Link>
      </div>

      {/* action bar */}
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="mr-auto text-sm">
          <b>{scen.name}</b> · v{scen.version}{scen.is_base ? " · base" : ""}{locked ? " · locked" : ""}
          {dirty && <span style={{ color: "var(--warn)" }}> · unsaved changes</span>}
          {computing && <span style={{ color: "var(--fg-subtle)" }}> · computing…</span>}
          {msg && <span style={{ color: "var(--ok)" }} data-testid="pf-flash"> · {msg}</span>}
        </div>
        <button className="btn btn-primary btn-sm" disabled={!dirty || locked} onClick={save} data-testid="pf-save">Save</button>
        <button className="btn btn-ghost btn-sm" disabled={!dirty} onClick={() => { setDraft(scen.project!); setDirty(false); }}>Revert</button>
        <button className="btn btn-ghost btn-sm" onClick={() => act(() => proformaApi.exportXlsx(scen.id, period))} data-testid="pf-export-xlsx">Excel</button>
        <button className="btn btn-ghost btn-sm" onClick={() => act(() => proformaApi.exportTiq(scen.id))}>.tiq</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { setNameIn(scen.name); setModal("rename"); }}>Rename</button>
        {!scen.is_base && <button className="btn btn-ghost btn-sm" onClick={() => act(async () => { await proformaApi.patchScenario(scen.id, { is_base: true }); await loadPf(); setScen({ ...scen, is_base: true }); })}>Make base</button>}
        <button className="btn btn-ghost btn-sm" data-testid="pf-lock" onClick={() => act(async () => { const s = await proformaApi.patchScenario(scen.id, { locked: !locked }); setScen({ ...scen, locked: s.locked }); await loadPf(); })}>{locked ? "Unlock" : "Lock"}</button>
        <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} disabled={(pf.scenarios ?? []).length <= 1}
          onClick={() => ask({ title: "Delete scenario?", message: `“${scen.name}” and its versions will be deleted.`, confirmLabel: "Delete", then: () => act(async () => { await proformaApi.removeScenario(scen.id); const p = await loadPf(); setSid(p.base_scenario_id ?? null); }) })}>Delete</button>
      </div>
      {err && <div className="card mb-3 p-3 text-sm" style={{ color: "var(--danger)" }} data-testid="pf-error">{err}</div>}

      <div className="grid gap-4 lg:grid-cols-[190px_1fr]">
        <nav className="flex flex-row flex-wrap gap-1 lg:flex-col" data-testid="pf-screens">
          {SCREENS.map((s) => (
            <button key={s} className="btn btn-ghost btn-sm justify-start" data-testid={`pf-nav-${s}`} onClick={() => setScreen(s)}
              style={s === screen ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{LABEL[s]}</button>
          ))}
          {r && r.health.length > 0 && (
            <div className="mt-3 hidden text-xs lg:block" data-testid="pf-health">
              {r.health.map((h, i) => <div key={i} className="mb-1" title={h.d} style={{ color: h.sev === "err" ? "var(--danger)" : "var(--warn)" }}>{h.sev === "err" ? "✖" : "⚠"} {h.t}</div>)}
            </div>
          )}
        </nav>
        <div className="min-w-0">
          {screen === "summary" && (
            <div className="space-y-4">
              {k ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="pf-kpis">
                  {([["Gross sales", usd(k.grossSales)], ["Total costs", usd(k.totalCost)], ["Net profit", usd(k.netProfit)], ["Margin on sales", pct(k.profitPctSales)],
                    ["IRR all cash", pct(k.irrAllCash)], ["IRR leveraged", pct(k.irrLeveraged)], ["Max cost outstanding", usd(k.maxCostOutstanding)], ["Peak equity", usd(k.maxEquity)],
                    ["Peak loans", usd(k.maxLoanExposure)], ["Land residual (all cash)", usd(k.residualCash)], ["Homes", String(k.units)], ["Duration (months)", String(k.projectDuration)]] as [string, string][]).map(([l, v]) => (
                    <div key={l} className="card p-3"><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{l}</div><div className="tnum text-lg font-semibold" data-testid={`pf-kpi-${l.replace(/\W+/g, "-").toLowerCase()}`}>{v}</div></div>
                  ))}
                </div>
              ) : <div className="card p-4 text-sm">Computing…</div>}
              {r && (
                <>
                  <section className="card p-4">
                    <h3 className="mb-2 text-sm font-semibold">Monthly cash flow after loans</h3>
                    <SignedBars labels={months} values={r.cfAfter} testId="pf-chart-cf" />
                  </section>
                  <section className="card p-4">
                    <h3 className="mb-2 text-sm font-semibold">Cumulative cash flow</h3>
                    <MultiLine labels={months} series={[{ name: "Before loans", values: cumBefore }, { name: "After loans", values: cumAfter }]} testId="pf-chart-cum" />
                  </section>
                </>
              )}
              {r && r.health.length > 0 && (
                <section className="card p-4">
                  <h3 className="mb-2 text-sm font-semibold">Health checks</h3>
                  {r.health.map((h, i) => <div key={i} className="mb-1 text-sm"><b style={{ color: h.sev === "err" ? "var(--danger)" : "var(--warn)" }}>{h.t}</b> — {h.d}</div>)}
                </section>
              )}
            </div>
          )}
          {screen === "setup" && (setup ? (
            <QuickSetupEditor setup={setup} onChange={setSetup} issues={issues} onBuild={build} building={building} locked={locked} />
          ) : (
            <div className="card p-4 text-sm">
              This scenario was not generated from quick setup (imported or hand-built).{" "}
              <button className="btn btn-ghost btn-sm" onClick={() => proformaApi.sampleSetup().then((x) => setSetup({ ...x.setup, name: draft.meta.name }))}>Start quick setup</button>
            </div>
          ))}
          {screen === "general" && <GeneralEditor p={draft} upd={upd} />}
          {screen === "products" && <ProductsEditor p={draft} upd={upd} r={r} />}
          {screen === "absorption" && <AbsorptionEditor p={draft} upd={upd} r={r} />}
          {screen === "costs" && <CostsEditor p={draft} upd={upd} r={r} catalog={catalog} />}
          {screen === "selling" && <SellingEditor p={draft} upd={upd} r={r} />}
          {screen === "financing" && <FinancingEditor p={draft} upd={upd} r={r} catalog={catalog} />}
          {screen === "equity" && <EquityEditor p={draft} upd={upd} r={r} catalog={catalog} />}
          {screen === "reports" && (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-1.5" data-testid="pf-report-tabs">
                {REPORTS.map((x) => <button key={x} className="btn btn-ghost btn-sm" data-testid={`pf-rep-${x}`} onClick={() => setRep(x)}
                  style={x === rep ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{REP_LABEL[x]}</button>)}
                <span className="ml-auto text-xs" style={{ color: "var(--fg-subtle)" }}>Columns</span>
                <select className="input" style={{ width: "auto", padding: "4px 6px" }} value={period} onChange={(e) => setPeriod(e.target.value as "M" | "Q" | "Y")} data-testid="pf-period">
                  <option value="M">Monthly</option><option value="Q">Quarterly</option><option value="Y">Yearly</option>
                </select>
              </div>
              {!rp ? <div className="card p-4 text-sm">Computing…</div> : (
                <div className="card p-3">
                  {rep === "exec" && <ExecSummary ex={rp.exec} />}
                  {rep === "budget" && <BudgetTable budget={rp.budget} />}
                  {rep === "cashflow" && <PeriodTable title="CASH FLOW REPORT" columns={rp.columns} rows={rp.cashflow} testId="pf-cf-report" />}
                  {rep === "loanflow" && <PeriodTable title="LOAN FLOW REPORT" columns={rp.columns} rows={rp.loanflow} testId="pf-loan-report" />}
                  {rep === "pnl" && <PeriodTable title="PROFIT & LOSS" columns={rp.columns} rows={rp.pnl} testId="pf-pnl-report" />}
                  {rep === "balance" && (
                    <>
                      <PeriodTable title="BALANCE SHEET" columns={rp.columns} rows={rp.balance} testId="pf-bs-report" />
                      <div className="mt-2 text-sm">Balances every period: {r?.st?.balanced ? <b style={{ color: "var(--ok)" }}>✓ yes</b> : <b style={{ color: "var(--danger)" }}>✗ no</b>}</div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          {screen === "analysis" && sid && <AnalysisPanel sid={sid} r={r} dirty={dirty} locked={locked} onApplied={() => { loadScenario(sid); loadPf(); flash("Goal seek applied — new version saved"); }} />}
          {screen === "versions" && (
            <div className="card p-4" data-testid="pf-versions">
              {!versions ? "Loading…" : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs" style={{ color: "var(--fg-subtle)" }}><th>Version</th><th>Saved</th><th>Note</th><th className="text-right">Net profit</th><th className="text-right">IRR</th><th /></tr></thead>
                  <tbody>{versions.map((v) => (
                    <tr key={v.version} style={{ borderTop: "1px solid var(--border)" }}>
                      <td className="py-1.5">v{v.version}{v.current ? " (current)" : ""}</td><td>{new Date(v.created_at).toLocaleString()}</td><td>{v.note}</td>
                      <td className="text-right tnum">{usd(v.summary?.netProfit)}</td><td className="text-right tnum">{pct(v.summary?.irrAllCash)}</td>
                      <td className="text-right">{!v.current && <button className="btn btn-ghost btn-sm" disabled={locked} data-testid={`pf-restore-${v.version}`}
                        onClick={() => act(async () => { await proformaApi.restore(scen.id, v.version); await loadScenario(scen.id); await loadPf(); flash(`Restored v${v.version}`); })}>Restore</button>}</td>
                    </tr>))}</tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      <Modal open={modal != null} title={modal === "rename" ? "Rename scenario" : modal === "copy" ? "Copy scenario" : "New blank scenario"} onClose={() => setModal(null)}>
        <input className="input mb-4" value={nameIn} onChange={(e) => setNameIn(e.target.value)} data-testid="pf-modal-name" autoFocus />
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" data-testid="pf-modal-ok" disabled={!nameIn.trim()} onClick={() => act(async () => {
            if (modal === "rename") { await proformaApi.patchScenario(scen.id, { name: nameIn.trim() }); setScen({ ...scen, name: nameIn.trim() }); await loadPf(); }
            else if (modal === "copy") { const s = await proformaApi.copy(scen.id, nameIn.trim()); await loadPf(); setSid(s.id); }
            else { const s = await proformaApi.addScenario(pf.id, { name: nameIn.trim(), start: "blank" }); await loadPf(); setSid(s.id); }
            setModal(null);
          })}>OK</button>
        </div>
      </Modal>
      {dialog}
    </div>
  );
}
