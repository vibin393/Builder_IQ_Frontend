"use client";

import { Fragment, useState } from "react";

import { Button } from "@/components/Button";
import { Card, CheckboxField, DataTable, ErrorNote, Loading, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/Toast";
import { useAsync } from "@/lib/hooks";
import { salesdesk } from "@/lib/pkg/pkg_salesdesk";
import type { CostPlus, CostPlusInput, LotScope, PlanLot } from "@/types/pkg/pkg_salesdesk";

import { Mini, Muted, NumInput, SubTabs, Toolbar, errMsg, usd } from "./common";

const SCOPES = [
  { key: "all", label: "All lots" }, { key: "pending", label: "Pending lots" },
  { key: "production", label: "Lots in production" }, { key: "completed", label: "Completed lots" },
] as const;

/** Buildtopia "Price Plans": default price, low/high across lots, new default, Price Lots, cost-plus. */
export function PricePlansTab({ cid }: { cid: string }) {
  const toast = useToast();
  const [scope, setScope] = useState<LotScope>("all");
  const data = useAsync(() => salesdesk.pricePlans(cid, scope), [cid, scope]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [lots, setLots] = useState<PlanLot[] | null>(null);
  const [includeContracted, setIncludeContracted] = useState(false);

  async function setDefault(pid: string) {
    const v = Number(draft[pid]);
    if (!draft[pid] || Number.isNaN(v)) return toast.error("Enter a new default price first");
    try {
      await salesdesk.setDefault(cid, pid, v);
      toast.success("Default price saved");
      data.reload();
    } catch (e) { toast.error("Could not save", errMsg(e)); }
  }
  async function priceLots(pid: string) {
    const v = draft[pid] ? Number(draft[pid]) : null;
    try {
      if (v !== null) await salesdesk.setDefault(cid, pid, v);
      const r = await salesdesk.priceLots(cid, pid, { price: v, scope: scope === "all" ? "pending" : scope, include_contracted: includeContracted });
      toast.success(`Priced ${r.updated} lot(s) at ${usd(r.price)}`, r.skipped.length ? `${r.skipped.length} under contract skipped` : undefined);
      data.reload();
      if (open === pid) setLots(await salesdesk.planLots(cid, pid, scope));
    } catch (e) { toast.error("Could not price lots", errMsg(e)); }
  }
  async function toggle(pid: string) {
    if (open === pid) { setOpen(null); return; }
    setOpen(pid); setLots(null);
    setLots(await salesdesk.planLots(cid, pid, scope));
  }

  return (
    <div className="space-y-5">
      <Card title="Price plans" padded={false}>
        <div className="px-4 pt-3">
          <SubTabs testid="pp-scope" tabs={SCOPES} active={scope} onChange={(s) => { setScope(s); setOpen(null); }}
            counts={data.data ? { ...data.data.scope_counts } : undefined} />
          <Toolbar>
            <CheckboxField label="Price Lots also re-prices lots under contract" checked={includeContracted}
              onChange={(e) => setIncludeContracted(e.target.checked)} />
            <Muted>“Price Lots” applies the new default (or current default) to {scope === "all" ? "pending" : scope} lots of the plan.</Muted>
          </Toolbar>
        </div>
        {data.error && <ErrorNote message={data.error} />}
        {!data.data ? <Loading /> : (
          <DataTable empty="No plans in this community." columns={[
            { key: "c", label: "Plan" }, { key: "n", label: "Plan name" }, { key: "sf", label: "Sq ft", align: "right" },
            { key: "s", label: "Status" }, { key: "d", label: <Wrap>Current default</Wrap>, align: "right" },
            { key: "lo", label: <Wrap>Lowest in project</Wrap>, align: "right" }, { key: "hi", label: <Wrap>Highest in project</Wrap>, align: "right" },
            { key: "l", label: <Wrap>Lots priced</Wrap>, align: "right" }, { key: "nd", label: <Wrap>New default price</Wrap> }, { key: "a", label: "" },
          ]}>
            {data.data.plans.map((p) => (
              <Fragment key={p.plan_id}>
                <tr data-testid={`pp-row-${p.code}`}>
                  <td className="font-medium"><button className="underline-offset-2 hover:underline" onClick={() => toggle(p.plan_id)}>{p.code}</button></td>
                  <td>{p.name}</td><td className="num">{p.square_feet ?? "—"}</td>
                  <td><StatusBadge status={p.is_active ? "active" : "archived"} /></td>
                  <td className="num">{usd(p.current_default)}</td>
                  <td className="num">{usd(p.lowest)}</td><td className="num">{usd(p.highest)}</td>
                  <td className="num">{p.priced_lots}/{p.lots}</td>
                  <td><NumInput width={110} testid={`pp-new-${p.code}`} value={draft[p.plan_id] ?? ""} onChange={(v) => setDraft({ ...draft, [p.plan_id]: v })} /></td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button size="sm" onClick={() => setDefault(p.plan_id)} data-testid={`pp-setdef-${p.code}`}>Set default</Button>
                      <Button size="sm" variant="primary" onClick={() => priceLots(p.plan_id)} data-testid={`pp-pricelots-${p.code}`}>Price lots</Button>
                    </div>
                  </td>
                </tr>
                {open === p.plan_id && (
                  <tr><td colSpan={10} style={{ background: "var(--surface-2)" }}>
                    {!lots ? <Loading variant="text" /> : lots.length === 0 ? <Muted>No lots in this scope.</Muted> : (
                      <table className="data text-xs" data-testid="pp-lots">
                        <thead><tr><th>Lot</th><th>Address</th><th>Elev</th><th>Lot status</th><th>Home</th><th>Contract</th><th className="num">Premium</th><th className="num">Base price</th><th>Priced</th></tr></thead>
                        <tbody>{lots.map((l) => (
                          <tr key={l.lot_id}><td>{l.lot_number}</td><td>{l.address ?? "—"}</td><td>{l.elevation ?? "—"}</td>
                            <td>{l.lot_status}</td><td>{l.job_number ? `${l.job_number} · ${l.job_status}` : "—"}</td>
                            <td>{l.contract_status ?? "—"}{l.locked ? " 🔒" : ""}</td>
                            <td className="num">{usd(l.premium)}</td><td className="num">{usd(l.price)}</td><td>{l.priced_on ?? "—"}</td></tr>
                        ))}</tbody>
                      </table>
                    )}
                  </td></tr>
                )}
              </Fragment>
            ))}
          </DataTable>
        )}
      </Card>
      <CostPlusCard cid={cid} onUse={(pid, price) => { setDraft((d) => ({ ...d, [pid]: String(price) })); toast.info("Copied into New default price"); }} />
      <PreTaxCard />
    </div>
  );
}

function CostPlusCard({ cid, onUse }: { cid: string; onUse: (pid: string, price: number) => void }) {
  const [inp, setInp] = useState<CostPlusInput>({ margin_pct: 18, basis: "margin", include_contingency: true, extra_per_home: 0, tax_pct: 0, round_step: 100 });
  const [res, setRes] = useState<CostPlus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof CostPlusInput, v: string | boolean) => setInp({ ...inp, [k]: typeof v === "string" && k !== "basis" ? Number(v) : v });
  async function run() {
    setErr(null);
    try { setRes(await salesdesk.costPlus(cid, inp)); } catch (e) { setErr(errMsg(e)); }
  }
  return (
    <Card title="Cost-plus calculator (from the community budget)">
      <Toolbar>
        <Mini label="Margin / markup %"><NumInput testid="cp-margin" value={inp.margin_pct} onChange={(v) => set("margin_pct", v)} width={90} /></Mini>
        <Mini label="Basis">
          <select className="input" value={inp.basis} onChange={(e) => set("basis", e.target.value)} data-testid="cp-basis">
            <option value="margin">Margin (profit ÷ price)</option><option value="markup">Markup (profit ÷ cost)</option>
          </select>
        </Mini>
        <Mini label="Extra cost / home"><NumInput value={inp.extra_per_home} onChange={(v) => set("extra_per_home", v)} width={110} /></Mini>
        <Mini label="Sales tax %"><NumInput value={inp.tax_pct} onChange={(v) => set("tax_pct", v)} width={80} /></Mini>
        <Mini label="Round to"><NumInput value={inp.round_step} onChange={(v) => set("round_step", v)} width={90} /></Mini>
        <CheckboxField label="Add budget contingency" checked={inp.include_contingency} onChange={(e) => set("include_contingency", e.target.checked)} />
        <Button variant="primary" onClick={run} data-testid="cp-run">Calculate</Button>
      </Toolbar>
      {err && <ErrorNote message={err} />}
      {res && (
        <>
          {!res.has_budget && <ErrorNote message="This community has no budget bids selected yet — costs are zero. Build the budget first (Budgets)." />}
          <p className="mb-2 text-xs" style={{ color: "var(--fg-muted)" }}>
            Hard cost = carried bid per scope for each plan + elevation (P2 budget). Contingency {res.contingency_pct}%.
          </p>
          <DataTable columns={[
            { key: "k", label: "Plan / elev" }, { key: "sf", label: "Sq ft", align: "right" }, { key: "l", label: "Lots", align: "right" },
            { key: "h", label: "Hard cost", align: "right" }, { key: "c", label: "Contingency", align: "right" },
            { key: "t", label: "Total cost", align: "right" }, { key: "p", label: "Suggested price", align: "right" },
            { key: "psf", label: "$/sf", align: "right" }, { key: "pr", label: "Profit", align: "right" },
            { key: "m", label: "Margin", align: "right" }, { key: "tx", label: "With tax", align: "right" },
            { key: "cd", label: "Current default", align: "right" }, { key: "a", label: "" },
          ]}>
            {res.rows.map((r) => (
              <tr key={r.key} data-testid={`cp-row-${r.key}`}>
                <td className="font-medium">{r.key}</td><td className="num">{r.sqft ?? "—"}</td><td className="num">{r.lots}</td>
                <td className="num">{usd(r.hard_cost)}</td><td className="num">{usd(r.contingency)}</td><td className="num">{usd(r.total_cost)}</td>
                <td className="num font-semibold">{usd(r.price)}</td><td className="num">{r.price_per_sqft ?? "—"}</td>
                <td className="num">{usd(r.profit)}</td><td className="num">{r.margin_pct.toFixed(1)}%</td>
                <td className="num">{usd(r.price_with_tax)}</td><td className="num">{usd(r.current_default)}</td>
                <td><Button size="sm" onClick={() => onUse(r.plan_id, r.price)}>Use</Button></td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </Card>
  );
}

function PreTaxCard() {
  const [total, setTotal] = useState("");
  const [tax, setTax] = useState("");
  const [out, setOut] = useState<number | null>(null);
  return (
    <Card title="Calc pre-tax base price">
      <Toolbar>
        <Mini label="Target price incl. tax"><NumInput testid="pt-total" value={total} onChange={setTotal} width={140} /></Mini>
        <Mini label="Tax %"><NumInput testid="pt-tax" value={tax} onChange={setTax} width={80} /></Mini>
        <Button onClick={async () => setOut((await salesdesk.preTax(Number(total || 0), Number(tax || 0))).base_price)} data-testid="pt-run">Calculate</Button>
        {out !== null && <span className="text-sm font-semibold" data-testid="pt-out">Base price {usd(out, 2)}</span>}
      </Toolbar>
    </Card>
  );
}

/** A header label allowed to break onto two lines, so the Price plans table fits without side-scrolling. */
function Wrap({ children }: { children: string }) {
  return <span style={{ display: "inline-block", whiteSpace: "normal", maxWidth: "7.5rem", lineHeight: 1.25 }}>{children}</span>;
}
