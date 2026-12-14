"use client";

/**
 * Purchase-order editors (PO-01/02/03, SCH-09): header sheet (title, assigned to,
 * materials only, scheduled completion + Link to Schedule, scope of work, internal
 * notes, variance + variance code), unit-priced lines with "Add from" catalog /
 * estimate, and the "Variance PO" create dialog. Plus <SchedulePicker>.
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { PODetail, POHeaderInput, POLineInput } from "@/types/pkg/pkg_finance";

import { CatalogPicker } from "./CatalogPicker";
import { CostCodeSelect, CostTypeSelect, errMsg, jobLabel, NumInput, Sheet, useFinOptions, usd } from "./common";

/** "Link to Schedule": pick one of the job's schedule items. */
export function SchedulePicker({ jobId, value, onChange, label = "Link to schedule" }: {
  jobId: string | null | undefined; value: string | null | undefined; onChange: (id: string | null, finish: string | null) => void; label?: string;
}) {
  const tasks = useAsync(() => (jobId ? fin.scheduleTasks(jobId) : Promise.resolve([])), [jobId]);
  return (
    <select className="input" aria-label={label} value={value ?? ""} disabled={!jobId}
      onChange={(e) => {
        const t = (tasks.data ?? []).find((x) => x.id === e.target.value);
        onChange(e.target.value || null, t?.scheduled_finish ?? null);
      }}>
      <option value="">{tasks.data?.length ? "Not linked" : "No schedule items on this job"}</option>
      {(tasks.data ?? []).map((t) => (
        <option key={t.id} value={t.id}>{t.sequence}. {t.name}{t.scheduled_finish ? ` (finish ${t.scheduled_finish})` : ""}</option>
      ))}
    </select>
  );
}

export function POHeaderSheet({ po, open, onClose, onSaved }: { po: PODetail; open: boolean; onClose: () => void; onSaved: (p: PODetail) => void }) {
  const toast = useToast();
  const users = useAsync(() => api.listUsers(1, 200, { active: true }).then((p) => p.items), []);
  const vcodes = useAsync(() => fin.varianceCodes(), []);
  const [h, setH] = useState<POHeaderInput>({});
  const [newCode, setNewCode] = useState({ code: "", name: "" });
  useEffect(() => {
    if (open) setH({
      title: po.title, assigned_user_id: po.assigned_user_id ?? null, materials_only: po.materials_only, required_by: po.required_by,
      schedule_task_id: po.schedule_task_id, scope_of_work: po.scope_of_work, internal_notes: po.internal_notes ?? null, notes: po.notes,
      is_variance: !!po.is_variance, variance_code_id: po.variance_code_id ?? null,
    });
  }, [open, po]);

  async function save() {
    try { onSaved(await fin.updatePO(po.id, h)); toast.success("Purchase order updated"); onClose(); }
    catch (e) { toast.error("Could not save", errMsg(e)); }
  }
  async function addCode() {
    if (!newCode.code.trim() || !newCode.name.trim()) return;
    try {
      const vc = await fin.createVarianceCode(newCode.code.trim(), newCode.name.trim());
      vcodes.reload(); setH((x) => ({ ...x, variance_code_id: vc.id })); setNewCode({ code: "", name: "" });
    } catch (e) { toast.error("Could not add code", errMsg(e)); }
  }
  const staff = (users.data ?? []).filter((u) => !["trade", "buyer", "homeowner"].includes(String(u.role)));
  return (
    <Sheet open={open} title={`Edit ${po.po_number}`} onClose={onClose} width={640} actions={<Button variant="primary" size="sm" onClick={save}>Save</Button>}>
      <div className="space-y-3">
        <Field label="Title"><input className="input" value={h.title ?? ""} onChange={(e) => setH({ ...h, title: e.target.value || null })} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Assigned to" hint={`The trade (${po.vendor_name}) is always on the PO; optionally assign a staff user to perform or manage it.`}>
            <select className="input" value={h.assigned_user_id ?? ""} onChange={(e) => setH({ ...h, assigned_user_id: e.target.value || null })}>
              <option value="">— Trade only —</option>
              {staff.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" checked={!!h.materials_only} onChange={(e) => setH({ ...h, materials_only: e.target.checked })} /> Materials only</label>
          <Field label="Link to schedule">
            <SchedulePicker jobId={po.job_id} value={h.schedule_task_id} onChange={(id, finish) => setH({ ...h, schedule_task_id: id, ...(finish ? { required_by: finish } : {}) })} />
          </Field>
          <Field label="Scheduled completion"><input className="input" type="date" value={h.required_by ?? ""} onChange={(e) => setH({ ...h, required_by: e.target.value || null })} /></Field>
        </div>
        <Field label="Scope of work"><textarea className="input" rows={4} value={h.scope_of_work ?? ""} onChange={(e) => setH({ ...h, scope_of_work: e.target.value || null })} /></Field>
        <Field label="Notes to the trade"><input className="input" value={h.notes ?? ""} onChange={(e) => setH({ ...h, notes: e.target.value || null })} /></Field>
        <Field label="Internal notes" hint="Never shown to the trade."><textarea className="input" rows={2} value={h.internal_notes ?? ""} onChange={(e) => setH({ ...h, internal_notes: e.target.value || null })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!h.is_variance} onChange={(e) => setH({ ...h, is_variance: e.target.checked })} /> Mark as a variance PO</label>
        {h.is_variance && (
          <div className="space-y-2 rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
            <Field label="Variance code">
              <select className="input" value={h.variance_code_id ?? ""} onChange={(e) => setH({ ...h, variance_code_id: e.target.value || null })}>
                <option value="">Choose…</option>
                {(vcodes.data ?? []).filter((v) => v.is_active).map((v) => <option key={v.id} value={v.id}>{v.code} — {v.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-[100px_1fr_auto] gap-2">
              <input className="input" placeholder="Code" aria-label="New variance code" value={newCode.code} onChange={(e) => setNewCode({ ...newCode, code: e.target.value })} />
              <input className="input" placeholder="e.g. Missed in estimate" aria-label="New variance code name" value={newCode.name} onChange={(e) => setNewCode({ ...newCode, name: e.target.value })} />
              <Button size="sm" onClick={addCode}>Add code</Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

type Draft = POLineInput & { key: string };
let seq = 0;
const draftOf = (l: Partial<POLineInput>): Draft => ({ key: `l${++seq}`, cost_code_id: l.cost_code_id ?? "", description: l.description ?? "", cost_type: l.cost_type ?? null,
  quantity: l.quantity ?? null, unit: l.unit ?? null, unit_cost: l.unit_cost ?? null, amount: l.amount ?? null, catalog_item_id: l.catalog_item_id ?? null });

export function POLinesSheet({ po, open, onClose, onSaved }: { po: PODetail; open: boolean; onClose: () => void; onSaved: (p: PODetail) => void }) {
  const toast = useToast();
  const { codes } = useFinOptions();
  const [lines, setLines] = useState<Draft[]>([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [estOpen, setEstOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setLines(po.lines.length ? po.lines.map(draftOf) : [draftOf({})]); setErr(null); } }, [open, po]);

  const cost = (l: Draft) => (l.quantity !== null && l.quantity !== undefined && l.unit_cost !== null && l.unit_cost !== undefined ? l.quantity * l.unit_cost : l.amount ?? 0);
  const total = lines.reduce((s, l) => s + cost(l), 0);
  const set = (k: string, p: Partial<Draft>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));

  async function save() {
    const clean = lines.filter((l) => l.cost_code_id);
    if (!clean.length) { setErr("Add at least one line with a cost code."); return; }
    if (clean.some((l) => (l.quantity == null || l.unit_cost == null) && l.amount == null)) { setErr("Each line needs a builder cost, or a quantity and unit cost."); return; }
    try {
      onSaved(await fin.setPOLines(po.id, clean.map(({ key: _k, ...l }) => ({ ...l, description: l.description || null }))));
      toast.success("Lines saved");
      onClose();
    } catch (e) { setErr(errMsg(e)); }
  }

  return (
    <Sheet open={open} title={`${po.po_number} — line items`} onClose={onClose} width={1040}
      actions={<>
        <Button size="sm" onClick={() => setCatalogOpen(true)}>Add from catalog</Button>
        <Button size="sm" onClick={() => setEstOpen(true)}>Add from estimate</Button>
        <Button variant="primary" size="sm" onClick={save}>Save lines</Button>
      </>}>
      <div className="overflow-auto">
        <table className="data" aria-label="PO line items">
          <thead><tr><th>Cost code</th><th>Description</th><th>Cost type</th><th className="num">Unit cost</th><th className="num">Qty</th><th>Unit</th><th className="num">Builder cost</th><th></th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const priced = l.quantity != null && l.unit_cost != null;
              return (
                <tr key={l.key}>
                  <td><CostCodeSelect codes={codes} value={l.cost_code_id} allowEmpty={false} className="input w-44" onChange={(id) => set(l.key, { cost_code_id: id ?? "" })} /></td>
                  <td><input className="input" aria-label="Line description" value={l.description ?? ""} onChange={(e) => set(l.key, { description: e.target.value })} /></td>
                  <td><CostTypeSelect className="input w-32" value={l.cost_type} onChange={(t) => set(l.key, { cost_type: t })} /></td>
                  <td><NumInput label="Unit cost" className="input w-24 text-right" value={l.unit_cost} onChange={(n) => set(l.key, { unit_cost: n })} /></td>
                  <td><NumInput label="Quantity" className="input w-20 text-right" value={l.quantity} onChange={(n) => set(l.key, { quantity: n })} /></td>
                  <td><input className="input w-20" style={{ minWidth: 80, width: 80 }} aria-label="Unit" value={l.unit ?? ""} onChange={(e) => set(l.key, { unit: e.target.value || null })} /></td>
                  <td className="num">{priced ? <span className="tnum">{usd(cost(l))}</span> :
                    <NumInput label="Builder cost" className="input w-28 text-right" value={l.amount} onChange={(n) => set(l.key, { amount: n })} />}</td>
                  <td><button className="btn btn-ghost btn-sm" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Button size="sm" onClick={() => setLines((ls) => [...ls, draftOf({})])}>Add a line</Button>
        <span className="text-sm">Total <strong className="tnum">{usd(total)}</strong></span>
      </div>
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
      <CatalogPicker open={catalogOpen} onClose={() => setCatalogOpen(false)} confirmLabel="Add to PO"
        onPick={(items, qty) => {
          const missing = items.filter((i) => !i.cost_code_id);
          if (missing.length) toast.error("Some items have no cost code", missing.map((i) => i.name).join(", "));
          setLines((ls) => [...ls.filter((l) => l.cost_code_id || l.description), ...items.filter((i) => i.cost_code_id).map((i) => draftOf({
            cost_code_id: i.cost_code_id!, description: i.name, cost_type: i.cost_type, quantity: qty, unit: i.unit, unit_cost: i.unit_cost, catalog_item_id: i.id,
          }))]);
        }} />
      <EstimateLinePicker jobId={po.job_id} open={estOpen} onClose={() => setEstOpen(false)}
        onPick={(picked) => setLines((ls) => [...ls.filter((l) => l.cost_code_id || l.description), ...picked.map((p) => draftOf(p))])} />
    </Sheet>
  );
}

function EstimateLinePicker({ jobId, open, onClose, onPick }: { jobId: string; open: boolean; onClose: () => void; onPick: (l: POLineInput[]) => void }) {
  const ests = useAsync(() => (open ? api.listEstimates(jobId) : Promise.resolve([])), [open, jobId]);
  const [estId, setEstId] = useState("");
  const detail = useAsync(() => (estId ? fin.estimate(estId) : Promise.resolve(null)), [estId]);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => { if (!estId && ests.data?.length) setEstId(ests.data[0].id); }, [ests.data, estId]);
  const items = (detail.data?.items ?? []).filter((i) => i.cost_code_id);
  return (
    <Sheet open={open} title="Add from estimate" onClose={onClose} width={760}
      actions={<Button variant="primary" size="sm" disabled={!picked.length} onClick={() => {
        onPick(items.filter((i) => picked.includes(i.id)).map((i) => ({ cost_code_id: i.cost_code_id!, description: i.description, cost_type: i.cost_type, quantity: i.quantity, unit: i.unit, unit_cost: i.unit_cost, catalog_item_id: i.catalog_item_id })));
        setPicked([]); onClose();
      }}>Add {picked.length || ""}</Button>}>
      <select className="input mb-3" aria-label="Estimate" value={estId} onChange={(e) => { setEstId(e.target.value); setPicked([]); }}>
        {(ests.data ?? []).length === 0 && <option value="">No estimates on this job</option>}
        {(ests.data ?? []).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
      </select>
      <table className="data">
        <thead><tr><th></th><th>Line</th><th>Cost code</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">Builder cost</th></tr></thead>
        <tbody>
          {items.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No coded estimate lines.</td></tr>}
          {items.map((i) => (
            <tr key={i.id}>
              <td><input type="checkbox" aria-label={`Pick ${i.description}`} checked={picked.includes(i.id)} onChange={() => setPicked((p) => (p.includes(i.id) ? p.filter((x) => x !== i.id) : [...p, i.id]))} /></td>
              <td>{i.description}<div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{i.group_name}</div></td>
              <td>{i.cost_code}</td><td className="num tnum">{i.quantity} {i.unit ?? ""}</td><td className="num tnum">{usd(i.unit_cost)}</td><td className="num tnum">{usd(i.builder_cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

export function NewVariancePO({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const { jobs, vendors } = useFinOptions();
  const vcodes = useAsync(() => (open ? fin.varianceCodes() : Promise.resolve([])), [open]);
  const [f, setF] = useState({ job_id: "", vendor_id: "", title: "", variance_code_id: "" });
  async function create() {
    if (!f.job_id || !f.vendor_id) { toast.error("Choose the job and the trade."); return; }
    try {
      const po = await fin.createPO({ job_id: f.job_id, vendor_id: f.vendor_id, title: f.title || null, is_variance: true, variance_code_id: f.variance_code_id || null });
      toast.success(`${po.po_number} created`, "Add its line items next.");
      onClose();
      onCreated(po.id);
    } catch (e) { toast.error("Could not create", errMsg(e)); }
  }
  return (
    <Modal open={open} title="New variance PO" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>A variance PO records cost the original budget did not plan for, with a code that says why.</p>
        <Field label="Job"><select className="input" value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}><option value="">Select…</option>{jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
        <Field label="Trade"><select className="input" value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })}><option value="">Select…</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Variance code"><select className="input" value={f.variance_code_id} onChange={(e) => setF({ ...f, variance_code_id: e.target.value })}><option value="">None yet</option>{(vcodes.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.code} — {v.name}</option>)}</select></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={create}>Create draft</Button></div>
    </Modal>
  );
}
