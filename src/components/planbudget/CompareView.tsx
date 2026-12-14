"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { Card, DataTable, ErrorNote, Loading, StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { planbudget } from "@/lib/pkg/pkg_planbudget";

import { pctText, usd, varColor } from "./common";

/** Buildtopia "Compare Budgets against Bids/Contracts" (#12), per community / plan / elevation. */
export function CompareView({ initialPlanId }: { initialPlanId?: string }) {
  const lk = useAsync(() => planbudget.lookups(), []);
  const [cid, setCid] = useState("");
  const [pid, setPid] = useState(initialPlanId ?? "");
  const [eid, setEid] = useState("");
  const [scope, setScope] = useState("");
  const [tax, setTax] = useState("0");
  const plans = useAsync(() => (cid ? planbudget.comparePlans(cid) : Promise.resolve([])), [cid]);
  useEffect(() => {
    if (!cid && lk.data?.communities.length) {
      // the community with a budget first (Corman: Versailles)
      setCid((lk.data.communities.find((c) => /versailles/i.test(c.name)) ?? lk.data.communities[0]).id);
    }
  }, [lk.data, cid]);
  useEffect(() => {
    if (plans.data && plans.data.length && !plans.data.some((p) => p.id === pid)) { setPid(plans.data[0].id); setEid(""); }
  }, [plans.data, pid]);
  const f = { community_id: cid, plan_id: pid, elevation_id: eid || null, scope_id: scope || null, tax_pct: Number(tax || 0) };
  const cmp = useAsync(() => (cid && pid ? planbudget.compare(f) : Promise.resolve(null)), [cid, pid, eid, scope, tax]);

  if (lk.error) return <ErrorNote message={lk.error} />;
  if (!lk.data) return <Loading />;
  const plan = plans.data?.find((p) => p.id === pid);
  const c = cmp.data;
  const tt = c?.totals;

  return (
    <div>
      <div className="mb-4 grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2.1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
        <label className="min-w-0 text-sm">Community
          <select className="input" value={cid} onChange={(e) => { setCid(e.target.value); setEid(""); }} aria-label="Community" data-testid="cmp-community">
            {lk.data.communities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select></label>
        <label className="min-w-0 text-sm">Plan
          <select className="input" value={pid} onChange={(e) => { setPid(e.target.value); setEid(""); }} aria-label="Plan" data-testid="cmp-plan">
            {(plans.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        <label className="min-w-0 text-sm">Elevation
          <select className="input" value={eid} onChange={(e) => setEid(e.target.value)} aria-label="Elevation" data-testid="cmp-elev">
            <option value="">All (plan-wide; elevation prices averaged)</option>
            {(plan?.elevations ?? []).map((e) => <option key={e.id} value={e.id}>{plan?.name}{e.code}</option>)}
          </select></label>
        <label className="min-w-0 text-sm">Trade
          <select className="input" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Trade" data-testid="cmp-trade">
            <option value="">All trades</option>
            {lk.data.trades.map((t) => <option key={t.id} value={t.id}>{t.code} {t.name}</option>)}
          </select></label>
        <label className="min-w-0 text-sm">Bid/contract tax % (taxable trades)
          <input className="input" type="number" min={0} max={50} step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} aria-label="Tax %" /></label>
      </div>
      {!plans.loading && !plans.data?.length && <Card><p className="text-sm">This community has no plans with budgets, bids or lots.</p></Card>}
      {cmp.error && <ErrorNote message={cmp.error} />}
      {c && tt && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Budget (revised)" value={usd(tt.budget_revised)} hint={`Current ${usd(tt.budget_current)}`} />
            <StatTile label="Bid selection" value={usd(tt.bid)} hint={`Variance ${usd(tt.bid_variance)} (${pctText(tt.bid_variance_pct)})`}
              tone={tt.bid_variance > 0.005 ? "danger" : "ok"} />
            <StatTile label="Contracted" value={usd(tt.contract)} hint={`Variance ${usd(tt.contract_variance)} (${pctText(tt.contract_variance_pct)})`}
              tone={tt.contract_variance > 0.005 ? "danger" : "ok"} />
            <StatTile label="Trades" value={c.rows.length} hint={`${c.rows.filter((r) => r.contract === null).length} without an active contract`} />
          </div>
          <Card padded={false}>
            <div className="flex flex-wrap items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
              <span className="text-sm" style={{ color: "var(--fg-muted)" }}>
                {c.community.name} · {c.plan.name}{c.elevation ?? ""} · variance = bid / contract − revised budget (positive = over budget)
              </span>
              <span className="ml-auto flex gap-2">
                <Button size="sm" variant="subtle" onClick={() => planbudget.exportCompare("xlsx", f)} data-testid="cmp-xlsx">Export xlsx</Button>
                <Button size="sm" variant="subtle" onClick={() => planbudget.exportCompare("csv", f)}>CSV</Button>
              </span>
            </div>
            <div className="overflow-x-auto">
              <DataTable maxHeight={620} empty="No trades for this plan." columns={[
                { key: "t", label: "Trade" }, { key: "bc", label: "Budget current", align: "right" }, { key: "br", label: "Budget revised", align: "right" },
                { key: "b", label: "Bid selection", align: "right" }, { key: "bv", label: "Bid var.", align: "right" },
                { key: "c", label: "Contracted", align: "right" }, { key: "cn", label: "Contract" }, { key: "cv", label: "Contract var.", align: "right" },
                { key: "cp", label: "%", align: "right" },
              ]}>
                {c.rows.map((r) => (
                  <tr key={r.trade_scope_id ?? "none"} data-testid="cmp-row">
                    <td className="whitespace-nowrap">{r.trade_code} {r.trade_name}{r.taxable && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}> · taxable</span>}</td>
                    <td className="num tnum">{usd(r.budget_current)}</td>
                    <td className="num tnum">{usd(r.budget_revised)}</td>
                    <td className="num tnum" title={r.bidder ?? undefined}>{usd(r.bid)}</td>
                    <td className="num tnum" style={{ color: varColor(r.bid_variance) }}>{r.bid_variance === null ? "—" : usd(r.bid_variance)}</td>
                    <td className="num tnum">{usd(r.contract)}</td>
                    <td className="whitespace-nowrap text-xs">{r.contract_number ? `${r.contract_number}${r.contract_kind === "uom" ? " (UOM)" : ""}` : "—"}</td>
                    <td className="num tnum" style={{ color: varColor(r.contract_variance) }}>{r.contract_variance === null ? "—" : usd(r.contract_variance)}</td>
                    <td className="num tnum text-xs" style={{ color: varColor(r.contract_variance) }}>{pctText(r.contract_variance_pct)}</td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 600, borderTop: "2px solid var(--border)" }} data-testid="cmp-total">
                  <td>Totals</td><td className="num tnum">{usd(tt.budget_current)}</td><td className="num tnum">{usd(tt.budget_revised)}</td>
                  <td className="num tnum">{usd(tt.bid)}</td><td className="num tnum" style={{ color: varColor(tt.bid_variance) }}>{usd(tt.bid_variance)}</td>
                  <td className="num tnum">{usd(tt.contract)}</td><td />
                  <td className="num tnum" style={{ color: varColor(tt.contract_variance) }}>{usd(tt.contract_variance)}</td>
                  <td className="num tnum text-xs">{pctText(tt.contract_variance_pct)}</td>
                </tr>
              </DataTable>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
