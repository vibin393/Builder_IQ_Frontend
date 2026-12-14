"use client";

import { Fragment, useState } from "react";

import { Card, EmptyState, Modal, StatTile } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { budget } from "@/lib/pkg/pkg_budget";
import type { Construction } from "@/types/pkg/pkg_budget";

import { Grid, LINKED_FG, n0, pct, SECTION_ROW, SUBTOTAL_ROW, usd } from "./common";

/** The workbook's "Summary": scope x release with avg/home, $/sq ft and % of total. */
export function SummaryTab({ cb }: { cb: Construction }) {
  if (!cb.categories.length) return <EmptyState title="No trade budget yet" hint="Import the budget workbook or add quotes on Bid Data." />;
  const rel = cb.releases;
  const row = (label: string, t: { by_release: Record<string, number>; total: number; avg_per_home: number; per_sqft: number; pct_of_total: number }, style?: React.CSSProperties, code = "", bidder = "") => (
    <tr style={style}>
      <td>{code}</td><td>{label}</td><td className="text-xs" style={{ color: "var(--fg-muted)", maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }} title={bidder}>{bidder}</td>
      {rel.map((r) => <td key={r.key} className="num" style={LINKED_FG}>{usd(t.by_release[r.key])}</td>)}
      <td className="num font-semibold">{usd(t.total)}</td><td className="num">{usd(t.avg_per_home)}</td>
      <td className="num">{usd(t.per_sqft, 2)}</td><td className="num">{pct(t.pct_of_total)}</td>
    </tr>
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Total construction budget" value={usd(cb.total.total)} />
        <StatTile label="Homes" value={n0(cb.homes.total)} />
        <StatTile label="Cost per home" value={usd(cb.cost_per_home.total)} />
        <StatTile label="Cost per sq ft" value={usd(cb.cost_per_sqft.total, 2)} />
      </div>
      <Card title={`Construction budget — ${cb.homes.total} homes`} padded={false}>
        <Grid maxHeight={700}>
          <thead>
            <tr><th>Code</th><th>Scope</th><th>Bidder carried</th>{rel.map((r) => <th key={r.key} className="num">{r.name}</th>)}
              <th className="num">Total</th><th className="num">Avg / home</th><th className="num">$ / sq ft</th><th className="num">% of total</th></tr>
          </thead>
          <tbody data-testid="summary-body">
            <tr><td /><td>Homes</td><td />{rel.map((r) => <td key={r.key} className="num">{cb.homes[r.key]}</td>)}<td className="num">{cb.homes.total}</td><td colSpan={3} /></tr>
            <tr><td /><td>Sq ft</td><td />{rel.map((r) => <td key={r.key} className="num">{n0(cb.sqft[r.key])}</td>)}<td className="num">{n0(cb.sqft.total)}</td><td colSpan={3} /></tr>
            {cb.categories.map((c) => (
              <Fragment key={c.category}>
                <tr><td colSpan={rel.length + 7} style={SECTION_ROW}>{c.category}</td></tr>
                {c.scopes.map((s) => <Fragment key={s.scope_id}>{row(s.name, s, undefined, s.code, s.bidder ?? "")}</Fragment>)}
                {row(`Subtotal — ${c.category}`, c.subtotal, SUBTOTAL_ROW)}
              </Fragment>
            ))}
            {row("Model-only / lot-specific adds", cb.lot_adds, undefined, "M")}
            {row("DIRECT HARD COST SUBTOTAL", cb.direct, SUBTOTAL_ROW)}
            {row(`Contingency ${cb.contingency_pct}%`, cb.contingency)}
            {row("TOTAL CONSTRUCTION BUDGET", cb.total, { ...SUBTOTAL_ROW, fontSize: "0.95rem" })}
            <tr><td /><td>Cost per home</td><td />{rel.map((r) => <td key={r.key} className="num">{usd(cb.cost_per_home[r.key])}</td>)}<td className="num">{usd(cb.cost_per_home.total)}</td><td colSpan={3} /></tr>
            <tr><td /><td>Cost per sq ft</td><td />{rel.map((r) => <td key={r.key} className="num">{usd(cb.cost_per_sqft[r.key], 2)}</td>)}<td className="num">{usd(cb.cost_per_sqft.total, 2)}</td><td colSpan={3} /></tr>
          </tbody>
        </Grid>
      </Card>
    </div>
  );
}

/** One sheet per release (Models, Phase 1..n): one column per lot, as in the workbook. */
export function ReleasesTab({ cb, cid }: { cb: Construction; cid: string }) {
  const [key, setKey] = useState(cb.release_detail[0]?.key ?? "");
  const [lot, setLot] = useState<string | null>(null);
  const r = cb.release_detail.find((x) => x.key === key);
  if (!r) return <EmptyState title="No lots in this community yet" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {cb.release_detail.map((x) => (
          <button key={x.key} className="btn btn-ghost btn-sm" onClick={() => setKey(x.key)}
            style={x.key === key ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
            {x.name} ({x.homes})
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={`${r.name} total`} value={usd(r.total)} />
        <StatTile label="Homes" value={r.homes} />
        <StatTile label="Avg / home" value={usd(r.per_home)} />
        <StatTile label="$ / sq ft" value={usd(r.per_sqft, 2)} />
      </div>
      <Card title={`${r.name} budget — prices pull from the carried bidder by each lot's plan & elevation`} padded={false}>
        <Grid maxHeight={680}>
          <thead>
            <tr><th>Code</th><th>Scope</th>
              {r.lots.map((l) => (
                <th key={l.lot_id} className="num">
                  <button className="underline" onClick={() => setLot(l.lot_id)} data-testid={`release-lot-${l.lot_number}`}>Lot {l.lot_number}</button>
                  <div className="font-mono normal-case">{l.plan_elev}</div>
                </th>
              ))}
              <th className="num">{r.name} total</th><th className="num">Avg / home</th></tr>
          </thead>
          <tbody>
            <tr><td /><td>Sq ft</td>{r.lots.map((l) => <td key={l.lot_id} className="num">{n0(l.sqft)}</td>)}<td className="num">{n0(r.sqft)}</td><td /></tr>
            {cb.categories.map((c) => (
              <Fragment key={c.category}>
                <tr><td colSpan={r.lots.length + 4} style={SECTION_ROW}>{c.category}</td></tr>
                {c.scopes.map((s) => {
                  const tot = s.by_release[r.key] ?? 0;
                  return (
                    <tr key={s.scope_id}><td>{s.code}</td><td>{s.name}</td>
                      {r.lots.map((l) => <td key={l.lot_id} className="num" style={LINKED_FG}>{usd(l.costs[s.scope_id])}</td>)}
                      <td className="num font-semibold">{usd(tot)}</td><td className="num">{usd(r.homes ? tot / r.homes : 0)}</td></tr>
                  );
                })}
              </Fragment>
            ))}
            <tr><td>M</td><td>Lot adds / model-only</td>{r.lots.map((l) => <td key={l.lot_id} className="num">{usd(l.adds)}</td>)}<td className="num">{usd(cb.lot_adds.by_release[r.key])}</td><td /></tr>
            <tr style={SUBTOTAL_ROW}><td /><td>TOTAL — {r.name}</td>{r.lots.map((l) => <td key={l.lot_id} className="num">{usd(l.total)}</td>)}<td className="num">{usd(r.total)}</td><td className="num">{usd(r.per_home)}</td></tr>
            <tr><td /><td>Cost per sq ft</td>{r.lots.map((l) => <td key={l.lot_id} className="num">{usd(l.per_sqft, 2)}</td>)}<td className="num">{usd(r.per_sqft, 2)}</td><td /></tr>
          </tbody>
        </Grid>
      </Card>
      {lot && <LotBudgetModal cid={cid} lotId={lot} onClose={() => setLot(null)} />}
    </div>
  );
}

export function LotBudgetModal({ cid, lotId, onClose }: { cid: string; lotId: string; onClose: () => void }) {
  const lb = useAsync(() => budget.lotBudget(cid, lotId), [cid, lotId]);
  const d = lb.data;
  return (
    <Modal open title={d ? `Lot ${d.lot.lot_number} budget — ${d.release}` : "Lot budget"} onClose={onClose}>
      {!d ? <p className="text-sm">Loading…</p> : (
        <div className="max-h-[65vh] space-y-3 overflow-auto text-sm" data-testid="lot-budget">
          <p>Plan {d.lot.plan_code}{d.lot.elev_code}{d.lot.is_reversed ? "R" : ""} · {n0(d.lot.square_feet ?? d.lot.plan_sqft)} sq ft</p>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Construction" value={usd(d.construction_total)} />
            <StatTile label="Fees" value={usd(d.fees_total)} />
            <StatTile label="All-in" value={usd(d.all_in)} />
          </div>
          <table className="data bgt-compact">
            <tbody>
              {d.scopes.filter((s) => s.amount).map((s) => <tr key={s.scope_id}><td>{s.code} {s.name}</td><td className="num">{usd(s.amount)}</td></tr>)}
              {d.adds.map((a) => <tr key={a.id}><td>{a.code} {a.label}</td><td className="num">{usd(a.amount)}</td></tr>)}
              {d.fees.filter((f) => f.amount).map((f) => <tr key={f.fee_id}><td>Fee: {f.name}</td><td className="num">{usd(f.amount, 2)}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

/** Plan budgets: carried price of every scope per plan-elevation (= one house of that type). */
export function PlanBudgetsTab({ cb }: { cb: Construction }) {
  const cols = cb.plan_budgets;
  if (!cols.length) return <EmptyState title="No plans priced yet" />;
  return (
    <Card title="Plan budgets — per house, by plan & elevation (from carried bids)" padded={false}>
      <Grid maxHeight={700}>
        <thead><tr><th>Code</th><th>Scope</th>{cols.map((c) => <th key={c.key} className="num">{c.key}</th>)}</tr></thead>
        <tbody data-testid="plan-budgets">
          <tr><td /><td>Sq ft</td>{cols.map((c) => <td key={c.key} className="num">{n0(c.sqft)}</td>)}</tr>
          <tr><td /><td>Lots in mix</td>{cols.map((c) => <td key={c.key} className="num">{c.lots}</td>)}</tr>
          {cb.categories.map((cat) => (
            <Fragment key={cat.category}>
              <tr><td colSpan={cols.length + 2} style={SECTION_ROW}>{cat.category}</td></tr>
              {cat.scopes.map((s) => (
                <tr key={s.scope_id}><td>{s.code}</td><td>{s.name}</td>
                  {cols.map((c) => <td key={c.key} className="num" style={LINKED_FG}>{usd(c.by_scope[s.scope_id])}</td>)}</tr>
              ))}
            </Fragment>
          ))}
          <tr style={SUBTOTAL_ROW}><td /><td>Plan budget</td>{cols.map((c) => <td key={c.key} className="num">{usd(c.total)}</td>)}</tr>
          <tr><td /><td>$ / sq ft</td>{cols.map((c) => <td key={c.key} className="num">{usd(c.per_sqft, 2)}</td>)}</tr>
        </tbody>
      </Grid>
    </Card>
  );
}
