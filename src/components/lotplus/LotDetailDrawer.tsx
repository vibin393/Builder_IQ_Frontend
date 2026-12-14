"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { ErrorNote, Loading, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { lotplus } from "@/lib/pkg/pkg_lotplus";
import type { LpLot, LpLotExtFields, LpLotOptionInput } from "@/types/pkg/pkg_lotplus";

import { Drawer, F, Muted, Section, errMsg, grid, numOrNull, nz, usd } from "./common";

const TEXT: [keyof LpLotExtFields, string][] = [
  ["block", "Block"], ["building", "Building"], ["section", "Section"], ["floor", "Floor"],
  ["accounting_code", "Lot accounting code"], ["sub_accounting_code", "Lot sub accounting code"],
  ["requested_elevation", "Req. elevation"], ["requested_color", "Req. color"],
  ["custom_lot_number", "Custom lot #"], ["lot_url", "Lot URL"],
];

type Tab = "details" | "plans" | "options";

/** Buildtopia "Lot View": lot details + allowed plans + lot-dependent options (screen 15). */
export function LotDetailDrawer({ lotId, onClose, onSaved }: { lotId: string | null; onClose: () => void; onSaved?: () => void }) {
  const lot = useAsync(() => (lotId ? lotplus.lot(lotId) : Promise.resolve(null)), [lotId]);
  const [tab, setTab] = useState<Tab>("details");
  const l = lot.data;
  return (
    <Drawer open={!!lotId} onClose={onClose} testid="lot-drawer"
      title={l ? `Lot ${l.lot_number}${l.custom_lot_number ? ` (${l.custom_lot_number})` : ""}` : "Lot"}
      subtitle={l ? [l.address, l.phase, l.plan].filter(Boolean).join(" · ") || "No address" : undefined}>
      {lot.error && <ErrorNote message={lot.error} />}
      {!l ? <Loading variant="text" /> : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={l.status.replace("_", " ")} />
            <span>Swing <b>{l.swing}</b></span>
            <span>· Premium <b>{usd(l.premium)}</b></span>
            {l.job_number && <span>· Job <b>{l.job_number}</b></span>}
            {l.permit_number && <span>· Permit # <b>{l.permit_number}</b></span>}
          </div>
          <div className="mb-4 flex gap-1.5" role="tablist">
            {(["details", "plans", "options"] as Tab[]).map((t) => (
              <button key={t} role="tab" data-testid={`lot-tab-${t}`} className="btn btn-ghost btn-sm" onClick={() => setTab(t)}
                style={tab === t ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
                {t === "details" ? "Lot details" : t === "plans" ? `Plans (${l.allowed_plans.length})` : `Lot dependent options (${l.options.length})`}
              </button>
            ))}
          </div>
          {tab === "details" && <DetailsForm lot={l} onSaved={(x) => { lot.reload(); onSaved?.(); void x; }} />}
          {tab === "plans" && <AllowedPlans lot={l} onSaved={() => { lot.reload(); onSaved?.(); }} />}
          {tab === "options" && <LotOptions lot={l} onSaved={() => { lot.reload(); onSaved?.(); }} />}
        </>
      )}
    </Drawer>
  );
}

function DetailsForm({ lot, onSaved }: { lot: LpLot; onSaved: (l: LpLot) => void }) {
  const toast = useToast();
  const users = useAsync(() => api.listUsers(1, 200, { active: true }), []);
  const [f, setF] = useState<LpLotExtFields>(() => pick(lot));
  useEffect(() => setF(pick(lot)), [lot]);
  const set = (k: keyof LpLotExtFields, v: string | null) => setF((s) => ({ ...s, [k]: v }));
  async function save() {
    try {
      const out = await lotplus.saveLot(lot.id, f);
      toast.success("Lot details saved");
      onSaved(out);
    } catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  return (
    <div>
      <Section title="Lot">
        <div style={grid(3)}>
          {TEXT.map(([k, label]) => (
            <F key={k} label={label} span={k === "lot_url" ? 2 : 1}>
              <input className="input" data-testid={`lot-${k}`} value={(f[k] as string | null) ?? ""} onChange={(e) => set(k, nz(e.target.value))} />
            </F>
          ))}
          <F label="Construction manager">
            <select className="input" data-testid="lot-construction_manager_id" value={f.construction_manager_id ?? ""}
              onChange={(e) => set("construction_manager_id", e.target.value || null)}>
              <option value="">Project construction manager</option>
              {(users.data?.items ?? []).filter((u) => !["trade", "homeowner", "architect"].includes(String(u.role))).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </F>
          <F label="Permit (applied)">
            <input type="date" className="input" data-testid="lot-permit_applied_on" value={f.permit_applied_on ?? ""} onChange={(e) => set("permit_applied_on", e.target.value || null)} />
          </F>
          <F label="Permit (received)">
            <input type="date" className="input" data-testid="lot-permit_received_on" value={f.permit_received_on ?? ""} onChange={(e) => set("permit_received_on", e.target.value || null)} />
          </F>
        </div>
      </Section>
      <Section title="Lot order memo">
        <textarea className="input" rows={3} data-testid="lot-order_memo" value={f.order_memo ?? ""} onChange={(e) => set("order_memo", nz(e.target.value))} />
      </Section>
      <Section title="Lot takedown conditions">
        <textarea className="input" rows={3} data-testid="lot-takedown_conditions" value={f.takedown_conditions ?? ""} onChange={(e) => set("takedown_conditions", nz(e.target.value))} />
      </Section>
      <div className="flex justify-end">
        <Button variant="primary" onClick={save} data-testid="lot-save">Save lot details</Button>
      </div>
    </div>
  );
}

function pick(l: LpLot): LpLotExtFields {
  return {
    block: l.block, building: l.building, section: l.section, floor: l.floor, accounting_code: l.accounting_code,
    sub_accounting_code: l.sub_accounting_code, takedown_conditions: l.takedown_conditions, order_memo: l.order_memo,
    requested_elevation: l.requested_elevation, requested_color: l.requested_color, custom_lot_number: l.custom_lot_number,
    lot_url: l.lot_url, permit_applied_on: l.permit_applied_on, permit_received_on: l.permit_received_on,
    construction_manager_id: l.construction_manager_id,
  };
}

function AllowedPlans({ lot, onSaved }: { lot: LpLot; onSaved: () => void }) {
  const toast = useToast();
  const plans = useAsync(() => api.listPlans(), []);
  const [sel, setSel] = useState<Set<string>>(() => new Set(lot.allowed_plans.map((p) => p.plan_id)));
  useEffect(() => setSel(new Set(lot.allowed_plans.map((p) => p.plan_id))), [lot]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function save() {
    try { await lotplus.setAllowedPlans(lot.id, [...sel]); toast.success("Allowed plans saved"); onSaved(); }
    catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  if (!plans.data) return <Loading variant="text" />;
  return (
    <div>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Tick the plans that may be built on this lot. Leave all unticked to allow every plan.
      </p>
      <div className="mb-4" style={grid(2)}>
        {plans.data.map((p) => (
          <label key={p.id} className="flex min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid var(--border)" }}>
            <input type="checkbox" data-testid={`allow-${p.code}`} checked={sel.has(p.id)} onChange={() => toggle(p.id)} />
            <span className="min-w-0 truncate"><b>{p.code}</b> {p.name}</span>
          </label>
        ))}
      </div>
      <div className="flex justify-end"><Button variant="primary" onClick={save} data-testid="allow-save">Save allowed plans</Button></div>
    </div>
  );
}

type Row = { option_id: string; price: string; notes: string; is_required: boolean };

function LotOptions({ lot, onSaved }: { lot: LpLot; onSaved: () => void }) {
  const toast = useToast();
  const options = useAsync(() => api.listOptions({ active: true }), []);
  const toRows = (l: LpLot): Row[] => l.options.map((o) => ({ option_id: o.option_id, price: o.price === null ? "" : String(o.price), notes: o.notes ?? "", is_required: o.is_required }));
  const [rows, setRows] = useState<Row[]>(() => toRows(lot));
  useEffect(() => setRows(toRows(lot)), [lot]);
  const [add, setAdd] = useState("");
  const catalog = new Map((options.data ?? []).map((o) => [o.id, o]));
  async function save() {
    const body: LpLotOptionInput[] = rows.map((r) => ({ option_id: r.option_id, price: numOrNull(r.price), notes: nz(r.notes), is_required: r.is_required }));
    try { await lotplus.setLotOptions(lot.id, body); toast.success("Lot dependent options saved"); onSaved(); }
    catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  const upd = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div>
      <p className="mb-3 text-sm" style={{ color: "var(--fg-muted)" }}>
        Options that only apply to this lot (e.g. view premium, extra-deep garage), with this lot&apos;s price.
      </p>
      <div className="overflow-x-auto">
        <table className="data">
          <thead><tr><th>Option</th><th className="num">Catalog</th><th>Lot price</th><th>Notes</th><th>Required</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm"><Muted>No lot-dependent options.</Muted></td></tr>}
            {rows.map((r, i) => {
              const o = catalog.get(r.option_id) ?? lot.options.find((x) => x.option_id === r.option_id);
              return (
                <tr key={r.option_id} data-testid={`lopt-row-${o?.code ?? i}`}>
                  <td className="min-w-0"><b>{o?.code}</b> {o?.name}</td>
                  <td className="num">{usd(o && "price" in o ? Number(o.price) : null)}</td>
                  <td><input className="input" style={{ maxWidth: 120 }} inputMode="decimal" data-testid={`lopt-price-${o?.code ?? i}`} value={r.price} onChange={(e) => upd(i, { price: e.target.value })} /></td>
                  <td><input className="input" value={r.notes} onChange={(e) => upd(i, { notes: e.target.value })} /></td>
                  <td><input type="checkbox" checked={r.is_required} onChange={(e) => upd(i, { is_required: e.target.checked })} /></td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Remove</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select className="input" style={{ maxWidth: 360 }} value={add} onChange={(e) => setAdd(e.target.value)} data-testid="lopt-add">
          <option value="">Add an option…</option>
          {(options.data ?? []).filter((o) => !rows.some((r) => r.option_id === o.id)).map((o) => (
            <option key={o.id} value={o.id}>{o.code} — {o.name}</option>
          ))}
        </select>
        <Button size="sm" disabled={!add} data-testid="lopt-add-btn" onClick={() => {
          const o = catalog.get(add);
          setRows((rs) => [...rs, { option_id: add, price: o ? String(Number(o.price)) : "", notes: "", is_required: false }]);
          setAdd("");
        }}>Add</Button>
        <span className="flex-1" />
        <Button variant="primary" onClick={save} data-testid="lopt-save">Save options</Button>
      </div>
    </div>
  );
}
