"use client";

import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, DataTable, ErrorNote, Field, Loading, Modal } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { planbudget } from "@/lib/pkg/pkg_planbudget";
import type { Activity, PbLookups } from "@/types/pkg/pkg_planbudget";

import { PlanPickDialog, copySummary, errMsg, inputCell } from "./common";

/** Plan page tab "Plan activities" (Buildtopia #73): the plan's activity list with quantity and UOM. */
export function PlanActivitiesTab({ planId }: { planId: string }) {
  const toast = useToast();
  const [elev, setElev] = useState("");
  const lk = useAsync(() => planbudget.lookups(), []);
  const acts = useAsync(() => planbudget.activities({ active: true }), []);
  const list = useAsync(() => planbudget.planActivities(planId, elev || null), [planId, elev]);
  const [sel, setSel] = useState<string[]>([]);
  const [pkg, setPkg] = useState("");
  const [trade, setTrade] = useState("");
  const [q, setQ] = useState("");
  const [dialog, setDialog] = useState<"" | "add" | "delete-more" | "copy">("");

  if (list.error) return <ErrorNote message={list.error} />;
  if (!list.data || !lk.data || !acts.data) return <Loading />;
  const L = lk.data;
  const plan = L.plans.find((p) => p.id === planId);
  const items = list.data.items.filter((i) => (!pkg || i.package_number === pkg) && (!trade || i.trade_scope_id === trade)
    && (!q || `${i.code} ${i.name} ${i.scope_of_work ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const trades = [...new Map(list.data.items.filter((i) => i.trade_scope_id).map((i) => [i.trade_scope_id!, `${i.trade_code} ${i.trade_name}`])).entries()];

  async function remove(also: string[]) {
    try {
      const r = await planbudget.deletePlanActivities(planId, sel, also);
      toast.success(`${r.total} activit${r.total === 1 ? "y" : "ies"} removed`);
      setSel([]); setDialog(""); list.reload();
    } catch (e) { toast.error("Not removed", errMsg(e)); }
  }

  return (
    <div>
      <div className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        {list.data.plan.name} · {list.data.plan.square_feet ?? "—"} SF · {list.data.plan.bedrooms ?? "—"} bed / {list.data.plan.bathrooms ?? "—"} bath
        · <strong>{list.data.items.length}</strong> activities
      </div>
      <div className="mb-3 grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <select className="input min-w-0" value={elev} onChange={(e) => { setElev(e.target.value); setSel([]); }} aria-label="Elevation" data-testid="pa-elev">
          <option value="">All elevations (plan-wide)</option>
          {(plan?.elevations ?? []).map((e) => <option key={e.id} value={e.id}>Elevation {e.code} only</option>)}
        </select>
        <input className="input min-w-0" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select className="input min-w-0" value={pkg} onChange={(e) => setPkg(e.target.value)} aria-label="Package">
          <option value="">Package: all</option>
          {list.data.packages.map(([n, name]) => <option key={n} value={n}>{n} {name}</option>)}
        </select>
        <select className="input min-w-0" value={trade} onChange={(e) => setTrade(e.target.value)} aria-label="Trade">
          <option value="">Trade: all</option>
          {trades.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
      </div>
      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid var(--border)" }}>
          <Button size="sm" variant="primary" onClick={() => setDialog("add")} data-testid="pa-add">Add activities / package…</Button>
          <Button size="sm" onClick={() => setDialog("copy")} data-testid="pa-copy">Apply to other plans…</Button>
          <Button size="sm" variant="danger" disabled={!sel.length} onClick={() => remove([])} data-testid="pa-delete">Delete selected ({sel.length})</Button>
          <Button size="sm" disabled={!sel.length} onClick={() => setDialog("delete-more")}>Delete selected &amp; from additional plans…</Button>
        </div>
        <div className="overflow-x-auto">
          <DataTable maxHeight={600} empty="No activities on this plan yet — add activities or a package." columns={[
            { key: "s", label: <input type="checkbox" aria-label="Select all" checked={!!items.length && sel.length === items.length}
              onChange={(e) => setSel(e.target.checked ? items.map((i) => i.id) : [])} /> },
            { key: "p", label: "Activity package" }, { key: "c", label: "Activity code" }, { key: "w", label: "Scope of work" },
            { key: "q", label: "Qty", align: "right" }, { key: "u", label: "UM" }, { key: "t", label: "Trade" }, { key: "st", label: "Status" },
          ]}>
            {items.map((i) => (
              <tr key={i.id} data-testid="pa-row">
                <td><input type="checkbox" aria-label={`Select ${i.code}`} checked={sel.includes(i.id)}
                  onChange={(e) => setSel(e.target.checked ? [...sel, i.id] : sel.filter((x) => x !== i.id))} /></td>
                <td className="whitespace-nowrap text-xs">{i.package_number ? `${i.package_number} ${i.package_name ?? ""}` : "—"}</td>
                <td className="whitespace-nowrap"><span className="font-mono text-xs">{i.code}</span> {i.name}</td>
                <td className="text-xs" style={{ color: "var(--fg-muted)", maxWidth: 320 }}>{i.scope_of_work ?? "—"}</td>
                <td className="num"><QtyInput value={i.qty} onSave={async (v) => {
                  try { await planbudget.updatePlanActivity(i.id, { qty: v }); list.reload(); } catch (e) { toast.error("Not saved", errMsg(e)); }
                }} /></td>
                <td>
                  <select className="input" style={{ width: 92 }} value={i.uom_id ?? ""} aria-label="UM" onChange={async (e) => {
                    try { await planbudget.updatePlanActivity(i.id, { uom_id: e.target.value || null }); list.reload(); } catch (er) { toast.error("Not saved", errMsg(er)); }
                  }}>
                    <option value="">—</option>
                    {L.uoms.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
                  </select>
                </td>
                <td className="text-xs">{i.trade_code ? `${i.trade_code} ${i.trade_name}` : "—"}</td>
                <td className="text-xs">{i.is_active ? "Active" : "Inactive"}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      </Card>
      {dialog === "add" && (
        <AddActivitiesDialog planId={planId} elevationId={elev || null} lookups={L} activities={acts.data}
          onClose={() => setDialog("")} onDone={() => { setDialog(""); list.reload(); }} />
      )}
      {dialog === "delete-more" && (
        <PlanPickDialog title="Delete selected & delete from additional plans" plans={L.plans} exclude={[planId]} confirmLabel="Delete"
          note={`${sel.length} activit${sel.length === 1 ? "y" : "ies"} will be removed here and from the chosen plans.`}
          onClose={() => setDialog("")} onConfirm={(ids) => remove(ids)} />
      )}
      {dialog === "copy" && (
        <PlanPickDialog title="Apply activity list to other plans" plans={L.plans} exclude={[planId]} withMode
          onClose={() => setDialog("")} onConfirm={async (ids, mode) => {
            try { const r = await planbudget.copyPlanActivities(planId, { target_plan_ids: ids, elevation_id: elev || null, mode }); toast.success("Applied", copySummary(r)); setDialog(""); }
            catch (e) { toast.error("Not applied", errMsg(e)); }
          }} />
      )}
    </div>
  );
}

function QtyInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <input className="input tnum" style={{ ...inputCell, width: 90, textAlign: "right" }} type="number" step="any" min={0} value={v}
      aria-label="Qty" onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (Number(v) !== Number(value) && v !== "") onSave(Number(v)); }} />
  );
}

function AddActivitiesDialog({ planId, elevationId, lookups, activities, onClose, onDone }: {
  planId: string; elevationId: string | null; lookups: PbLookups; activities: Activity[]; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [aids, setAids] = useState<string[]>([]);
  const [pids, setPids] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const [also, setAlso] = useState<string[]>([]);
  const shown = activities.filter((a) => !q || `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 400);
  return (
    <Modal open title="Add activities" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Activity packages" hint="Adds every active activity in the package">
          <select className="input" multiple size={4} value={pids} aria-label="Packages" data-testid="pa-add-packages"
            onChange={(e) => setPids([...e.target.selectedOptions].map((o) => o.value))}>
            {lookups.packages.map((p) => <option key={p.id} value={p.id}>{p.number} {p.name}</option>)}
          </select>
        </Field>
        <Field label="Activities">
          <input className="input mb-2" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activities" />
          <select className="input" multiple size={6} value={aids} aria-label="Activities" data-testid="pa-add-activities"
            onChange={(e) => setAids([...e.target.selectedOptions].map((o) => o.value))}>
            {shown.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Quantity"><input className="input" type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          <Field label="Also add to plans">
            <select className="input" multiple size={3} value={also} aria-label="Also add to plans"
              onChange={(e) => setAlso([...e.target.selectedOptions].map((o) => o.value))}>
              {lookups.plans.filter((p) => p.id !== planId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <Button variant="primary" disabled={!aids.length && !pids.length} data-testid="pa-add-confirm" onClick={async () => {
            try {
              const r = await planbudget.addPlanActivities(planId, { activity_ids: aids, package_ids: pids, elevation_id: elevationId, qty: Number(qty || 1), also_plan_ids: also });
              toast.success(`${r.total} activit${r.total === 1 ? "y" : "ies"} added`); onDone();
            } catch (e) { toast.error("Not added", errMsg(e)); }
          }}>Add</Button>
        </div>
      </div>
    </Modal>
  );
}
