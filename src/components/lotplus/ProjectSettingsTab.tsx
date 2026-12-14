"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Card, CheckboxField, ErrorNote, Loading, day } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { lotplus } from "@/lib/pkg/pkg_lotplus";
import type { LpIncentive, LpIncentiveInput, LpSettings } from "@/types/pkg/pkg_lotplus";

import { F, Muted, Section, WideModal, errMsg, grid, numOrNull, nz, usd } from "./common";
import { PaymentApprovalPrompt } from "./PaymentApprovalPrompt";

/** Buildtopia "Manage Project Settings" (screen 61), per community. */
export function ProjectSettingsTab({ communityId }: { communityId: string }) {
  const toast = useToast();
  const s = useAsync(() => lotplus.settings(communityId), [communityId]);
  const [f, setF] = useState<LpSettings | null>(null);
  useEffect(() => { if (s.data) setF(s.data); }, [s.data]);
  if (s.error) return <ErrorNote message={s.error} />;
  if (!f) return <Loading />;
  const set = <K extends keyof LpSettings>(k: K, v: LpSettings[K]) => setF((x) => (x ? { ...x, [k]: v } : x));
  const yn = (k: keyof LpSettings, label: string) => (
    <F label={label}>
      <select className="input" data-testid={`st-${k}`} value={f[k] ? "yes" : "no"} onChange={(e) => set(k, (e.target.value === "yes") as never)}>
        <option value="no">No</option><option value="yes">Yes</option>
      </select>
    </F>
  );
  async function save() {
    if (!f) return;
    const body: Partial<LpSettings> = { ...f };
    delete body.community_id;
    try { const out = await lotplus.saveSettings(communityId, body); setF(out); toast.success("Project settings saved"); s.reload(); }
    catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  return (
    <div className="space-y-5">
      <Card title="Project settings" action={<Button variant="primary" size="sm" onClick={save} data-testid="st-save">Save settings</Button>}>
        <Section title="Payment approval">
          <div style={grid(3)}>
            <F label="Prompt for payment approval upon completion of scheduling tasks" span={2}>
              <select className="input" data-testid="st-payment_approval_mode" value={f.payment_approval_mode} onChange={(e) => set("payment_approval_mode", e.target.value as LpSettings["payment_approval_mode"])}>
                <option value="off">Off — show no POs</option>
                <option value="prompt">Prompt — ask which POs to approve</option>
                <option value="auto">Auto — approve the POs automatically</option>
              </select>
            </F>
            <F label="Which POs">
              <select className="input" data-testid="st-payment_approval_scope" value={f.payment_approval_scope} onChange={(e) => set("payment_approval_scope", e.target.value as LpSettings["payment_approval_scope"])}>
                <option value="task">POs related to the task</option>
                <option value="trade">All POs of the task&apos;s trade</option>
              </select>
            </F>
            {yn("stage_payment_prompt", "Prompt for payment approval upon completion of stage")}
            {yn("allow_activity_list_edits", "Allow the activity list to be modified")}
            {yn("use_company_name_on_forms", "Use company name/address on print forms")}
          </div>
        </Section>
        <Section title="Sales & lots">
          <div style={grid(3)}>
            <F label="Core lot price ($)"><input className="input" inputMode="decimal" data-testid="st-core_lot_price" value={f.core_lot_price ?? ""} onChange={(e) => set("core_lot_price", numOrNull(e.target.value))} /></F>
            <F label="Construction type">
              <select className="input" data-testid="st-construction_type" value={f.construction_type ?? ""} onChange={(e) => set("construction_type", (e.target.value || null) as LpSettings["construction_type"])}>
                <option value="">—</option><option value="detached">Detached</option><option value="attached">Attached</option><option value="stacked">Stacked</option>
              </select>
            </F>
            <F label="Project default tax rate (%)"><input className="input" inputMode="decimal" data-testid="st-default_tax_rate" value={f.default_tax_rate ?? ""} onChange={(e) => set("default_tax_rate", numOrNull(e.target.value))} /></F>
            {yn("custom_lot_number_editable_on_sold", "Custom lot # editable on sold and settled lots")}
            <F label="Custom lot number pattern" hint="Apply it from Manage lots"><input className="input" data-testid="st-lot_number_format" value={f.lot_number_format ?? ""} onChange={(e) => set("lot_number_format", nz(e.target.value))} /></F>
            <F label="Warranty package for project"><input className="input" value={f.warranty_package ?? ""} onChange={(e) => set("warranty_package", nz(e.target.value))} /></F>
          </div>
        </Section>
        <Section title="Change orders">
          <div style={grid(3)}>
            {yn("co_deposit_required", "Change order deposit required")}
            <F label="Minimum %"><input className="input" inputMode="decimal" data-testid="st-co_deposit_min_pct" value={f.co_deposit_min_pct ?? ""} onChange={(e) => set("co_deposit_min_pct", numOrNull(e.target.value))} /></F>
            <F label="or minimum $"><input className="input" inputMode="decimal" value={f.co_deposit_min_amount ?? ""} onChange={(e) => set("co_deposit_min_amount", numOrNull(e.target.value))} /></F>
          </div>
          <p className="mt-2 text-xs"><Muted>PO prefixes (system / manual / back-charge) are set in <Link href="/trade-contracts" style={{ color: "var(--brand)" }}>Trade contracts › settings</Link>.</Muted></p>
        </Section>
      </Card>
      <PaymentBacklog communityId={communityId} mode={s.data?.payment_approval_mode ?? "off"} />
      <IncentivesCard communityId={communityId} />
    </div>
  );
}

function PaymentBacklog({ communityId, mode }: { communityId: string; mode: string }) {
  const pending = useAsync(() => lotplus.paymentPending(communityId), [communityId, mode]);
  const log = useAsync(() => lotplus.paymentLog(communityId), [communityId]);
  const [task, setTask] = useState<string | null>(null);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Completed tasks awaiting payment approval" padded={false}>
        {!pending.data ? <Loading /> : (
          <div className="overflow-x-auto" data-testid="pay-pending">
            <table className="data">
              <thead><tr><th>Task</th><th>Job</th><th>Finished</th><th className="num">POs</th><th className="num">Total</th><th /></tr></thead>
              <tbody>
                {pending.data.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm"><Muted>{mode === "off" ? "Payment approval prompt is off." : "Nothing waiting."}</Muted></td></tr>}
                {pending.data.map((p) => (
                  <tr key={p.task_id}><td className="font-medium">{p.task_name}</td><td>{p.job_number}</td><td>{day(p.finished_on)}</td>
                    <td className="num">{p.po_count}</td><td className="num">{usd(p.total)}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => setTask(p.task_id)} data-testid={`pay-open-${p.job_number}`}>Review</button></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title="Payment approvals" padded={false}>
        {!log.data ? <Loading /> : (
          <div className="overflow-x-auto" style={{ maxHeight: 320 }} data-testid="pay-log">
            <table className="data">
              <thead><tr><th>When</th><th>PO</th><th>Task</th><th>How</th><th className="num">Amount</th><th>By</th></tr></thead>
              <tbody>
                {log.data.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm"><Muted>No approvals yet.</Muted></td></tr>}
                {log.data.map((r) => (
                  <tr key={r.id}><td>{day(r.at)}</td><td>{r.po_number}</td><td>{r.task}</td><td>{r.mode}</td><td className="num">{usd(r.amount, 2)}</td><td>{r.approved_by ?? "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {task && <PaymentApprovalPrompt taskId={task} onClose={() => setTask(null)} onApproved={() => { pending.reload(); log.reload(); }} />}
    </div>
  );
}

const EMPTY: LpIncentiveInput = { name: "", description: null, kind: "amount", value: 0, starts_on: null, ends_on: null, is_active: true, community_ids: [] };

function IncentivesCard({ communityId }: { communityId: string }) {
  const toast = useToast();
  const list = useAsync(() => lotplus.incentives(), []);
  const comms = useAsync(() => api.listCommunities(), []);
  const [edit, setEdit] = useState<{ id: string | null; f: LpIncentiveInput } | null>(null);
  const cname = new Map((comms.data ?? []).map((c) => [c.id, c.name]));
  async function remove(i: LpIncentive) {
    try { await lotplus.deleteIncentive(i.id); toast.success("Incentive deleted"); list.reload(); } catch (e) { toast.error("Not deleted", errMsg(e)); }
  }
  return (
    <Card title="Builder incentives" padded={false}
      action={<Button size="sm" variant="primary" data-testid="inc-new" onClick={() => setEdit({ id: null, f: { ...EMPTY, community_ids: [communityId] } })}>New incentive</Button>}>
      {!list.data ? <Loading /> : (
        <div className="overflow-x-auto" data-testid="inc-list">
          <table className="data">
            <thead><tr><th>Incentive</th><th className="num">Value</th><th>Active dates</th><th>Communities</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.data.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm"><Muted>No incentives in the library.</Muted></td></tr>}
              {list.data.map((i) => (
                <tr key={i.id} data-testid={`inc-row-${i.name}`}>
                  <td className="font-medium">{i.name}{i.description && <div className="text-xs"><Muted>{i.description}</Muted></div>}</td>
                  <td className="num">{i.kind === "percent" ? `${i.value}%` : usd(i.value)}</td>
                  <td>{i.starts_on || i.ends_on ? `${i.starts_on ? day(i.starts_on) : "…"} – ${i.ends_on ? day(i.ends_on) : "…"}` : <Muted>Always</Muted>}</td>
                  <td className="text-sm">{i.community_ids.length ? i.community_ids.map((c) => cname.get(c) ?? "?").join(", ") : <Muted>All communities</Muted>}</td>
                  <td>{i.is_active ? "Active" : <Muted>Inactive</Muted>}</td>
                  <td className="whitespace-nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEdit({ id: i.id, f: { name: i.name, description: i.description, kind: i.kind, value: i.value, starts_on: i.starts_on, ends_on: i.ends_on, is_active: i.is_active, community_ids: i.community_ids } })}>Edit</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => remove(i)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <IncentiveForm init={edit.f} id={edit.id} communities={(comms.data ?? []).map((c) => ({ id: c.id, name: c.name }))}
          onClose={() => setEdit(null)} onSaved={() => { setEdit(null); list.reload(); }} />
      )}
    </Card>
  );
}

function IncentiveForm({ init, id, communities, onClose, onSaved }: {
  init: LpIncentiveInput; id: string | null; communities: { id: string; name: string }[]; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [f, setF] = useState<LpIncentiveInput>(init);
  const [val, setVal] = useState(String(init.value || ""));
  async function save() {
    const body = { ...f, value: Number(val || 0) };
    try {
      if (id) await lotplus.patchIncentive(id, body); else await lotplus.createIncentive(body);
      toast.success("Incentive saved"); onSaved();
    } catch (e) { toast.error("Not saved", errMsg(e)); }
  }
  return (
    <WideModal open title={id ? "Edit incentive" : "New incentive"} onClose={onClose} testid="inc-modal">
      <div style={grid(3)}>
        <F label="Name" span={2}><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="inc-name" /></F>
        <F label="Active"><select className="input" value={f.is_active ? "y" : "n"} onChange={(e) => setF({ ...f, is_active: e.target.value === "y" })}><option value="y">Active</option><option value="n">Inactive</option></select></F>
        <F label="Type">
          <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as "amount" | "percent" })} data-testid="inc-kind">
            <option value="amount">Amount ($)</option><option value="percent">Percent of base price</option>
          </select>
        </F>
        <F label={f.kind === "percent" ? "Percent" : "Amount ($)"}><input className="input" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} data-testid="inc-value" /></F>
        <span />
        <F label="Starts"><input type="date" className="input" value={f.starts_on ?? ""} onChange={(e) => setF({ ...f, starts_on: e.target.value || null })} data-testid="inc-start" /></F>
        <F label="Ends"><input type="date" className="input" value={f.ends_on ?? ""} onChange={(e) => setF({ ...f, ends_on: e.target.value || null })} data-testid="inc-end" /></F>
        <span />
        <F label="Description" span={3}><textarea className="input" rows={2} value={f.description ?? ""} onChange={(e) => setF({ ...f, description: nz(e.target.value) })} /></F>
      </div>
      <div className="mt-4">
        <span className="mb-1 block text-xs font-medium" style={{ color: "var(--fg-muted)" }}>Communities (none ticked = all communities)</span>
        <div style={grid(3)}>
          {communities.map((c) => (
            <CheckboxField key={c.id} label={c.name} className="flex min-w-0 items-center gap-2 text-sm" checked={f.community_ids.includes(c.id)}
              onChange={(e) => setF({ ...f, community_ids: e.target.checked ? [...f.community_ids, c.id] : f.community_ids.filter((x) => x !== c.id) })} />
          ))}
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={save} disabled={!f.name.trim()} data-testid="inc-save">Save incentive</Button>
      </div>
    </WideModal>
  );
}
