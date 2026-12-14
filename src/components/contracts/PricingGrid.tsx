"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/Button";
import { errMsg, usd } from "@/components/contracts/common";
import { useToast } from "@/components/Toast";
import { Card } from "@/components/ui";
import { contracts } from "@/lib/pkg/pkg_contracts";
import type { Contract, ContractPrice, Lookups } from "@/types/pkg/pkg_contracts";

type Row = Omit<ContractPrice, "amount" | "unit_price" | "quantity"> & { amount: string; unit_price: string; quantity: string };

const toRow = (p: ContractPrice): Row => ({
  ...p, amount: p.amount == null ? "" : String(p.amount), unit_price: p.unit_price == null ? "" : String(p.unit_price),
  quantity: p.quantity == null ? "" : String(p.quantity),
});
const blank = (): Row => ({ plan_id: null, elevation_id: null, cost_code_id: null, uom_id: null, description: null, amount: "", unit_price: "", quantity: "" });

/** The contract's price grid: turnkey amount per plan × elevation × activity, or UOM unit prices. */
export function PricingGrid({ c, lookups, onSaved }: { c: Contract; lookups: Lookups; onSaved: (c: Contract) => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setRows((c.prices ?? []).map(toRow)); setDirty(false); }, [c]);
  const locked = c.status === "terminated";
  const turnkey = c.kind === "turnkey";
  const plans = lookups.plans;
  const total = useMemo(() => rows.reduce((s, r) => s + (Number(turnkey ? r.amount : r.unit_price) || 0), 0), [rows, turnkey]);
  const set = (i: number, patch: Partial<Row>) => { setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r))); setDirty(true); };

  const fill = () => {
    const have = new Set(rows.map((r) => `${r.plan_id}|${r.elevation_id}|${r.cost_code_id}`));
    const add: Row[] = [];
    for (const p of plans) {
      const elevs = p.elevations.length ? p.elevations.map((e) => e.id) : [null];
      for (const e of elevs) if (!have.has(`${p.id}|${e}|null`)) add.push({ ...blank(), plan_id: p.id, elevation_id: e });
    }
    setRows([...rows, ...add]); setDirty(true);
  };
  const save = async () => {
    try {
      const body = rows.map((r) => ({
        plan_id: r.plan_id || null, elevation_id: r.elevation_id || null, cost_code_id: r.cost_code_id || null, uom_id: r.uom_id || null,
        description: r.description || null, amount: r.amount === "" ? null : Number(r.amount),
        unit_price: r.unit_price === "" ? null : Number(r.unit_price), quantity: r.quantity === "" ? null : Number(r.quantity),
      }));
      const saved = await contracts.savePrices(c.id, body);
      toast.success(`Saved ${body.length} prices`);
      onSaved(saved);
    } catch (e) { toast.error("Could not save prices", errMsg(e)); }
  };

  return (
    <Card title={`Pricing (${rows.length})`} padded={false} action={!locked && (
      <div className="flex gap-2">
        {turnkey && <Button size="sm" onClick={fill} data-testid="fill-plans">Add every plan-elevation</Button>}
        <Button size="sm" onClick={() => { setRows([...rows, blank()]); setDirty(true); }} data-testid="add-price">Add row</Button>
        <Button size="sm" variant="primary" disabled={!dirty} onClick={save} data-testid="save-prices">Save prices</Button>
      </div>)}>
      <div className="overflow-auto" style={{ maxHeight: 560 }}>
        <table className="data" data-testid="pricing-grid">
          <thead><tr>
            <th>Plan</th><th>Elevation</th><th>Activity</th>{!turnkey && <th>UOM</th>}{!turnkey && <th className="num">Qty</th>}
            <th className="num">{turnkey ? "Amount" : "Unit price"}</th><th>Description</th><th />
          </tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const plan = plans.find((p) => p.id === r.plan_id);
              return (
                <tr key={i}>
                  <td><select className="input" style={{ width: 110 }} disabled={locked} aria-label="Plan" value={r.plan_id ?? ""}
                    onChange={(e) => set(i, { plan_id: e.target.value || null, elevation_id: null })}>
                    <option value="">All plans</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}</select></td>
                  <td><select className="input" style={{ width: 90 }} disabled={locked || !plan} aria-label="Elevation" value={r.elevation_id ?? ""}
                    onChange={(e) => set(i, { elevation_id: e.target.value || null })}>
                    <option value="">All</option>{plan?.elevations.map((e) => <option key={e.id} value={e.id}>{e.code}</option>)}</select></td>
                  <td><select className="input" style={{ width: 230 }} disabled={locked} aria-label="Activity" value={r.cost_code_id ?? ""}
                    onChange={(e) => set(i, { cost_code_id: e.target.value || null })}>
                    <option value="">Contract trade</option>{lookups.cost_codes.map((x) => <option key={x.id} value={x.id}>{x.code} {x.name}</option>)}</select></td>
                  {!turnkey && <td><select className="input" style={{ width: 90 }} disabled={locked} aria-label="UOM" value={r.uom_id ?? ""}
                    onChange={(e) => set(i, { uom_id: e.target.value || null })}>
                    <option value="">—</option>{lookups.uoms.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}</select></td>}
                  {!turnkey && <td><input className="input num" style={{ width: 90 }} disabled={locked} aria-label="Quantity" value={r.quantity}
                    placeholder="auto" onChange={(e) => set(i, { quantity: e.target.value })} /></td>}
                  <td><input className="input num" style={{ width: 120 }} disabled={locked} aria-label={turnkey ? "Amount" : "Unit price"}
                    value={turnkey ? r.amount : r.unit_price} onChange={(e) => set(i, turnkey ? { amount: e.target.value } : { unit_price: e.target.value })} /></td>
                  <td><input className="input" style={{ width: 200 }} disabled={locked} aria-label="Description" value={r.description ?? ""}
                    onChange={(e) => set(i, { description: e.target.value })} /></td>
                  <td>{!locked && <button className="btn btn-ghost btn-sm" onClick={() => { setRows(rows.filter((_, j) => j !== i)); setDirty(true); }}>×</button>}</td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && <tfoot><tr><td colSpan={turnkey ? 3 : 5} className="font-semibold">Sum of {turnkey ? "amounts" : "unit prices"}</td>
            <td className="num font-semibold">{usd(total, 2)}</td><td colSpan={2} /></tr></tfoot>}
        </table>
      </div>
    </Card>
  );
}
