"use client";

/**
 * Bid package detail (BID-01/02/03): flat fee or line items, "Allow multiple approved
 * bids", deadline + reminder N days before, Link to Schedule, released date, bidding
 * open/closed, the trades' responses (incl. line prices and files submitted from the
 * trade portal), approve, save as template — plus "Import from template".
 */

import { useEffect, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading, Modal, StatusBadge, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { BidPackageDetail, CostType } from "@/types/pkg/pkg_finance";

import { CostCodeSelect, CostTypeSelect, errMsg, jobLabel, NumInput, Sheet, useFinOptions, usd } from "./common";
import { SchedulePicker } from "./PurchaseOrderParts";

type L = { key: string; description: string; cost_code_id: string | null; cost_type: CostType | null; quantity: number | null; unit: string | null };
let k = 0;
const mk = (p: Partial<L> = {}): L => ({ key: `bl${++k}`, description: "", cost_code_id: null, cost_type: null, quantity: 1, unit: null, ...p });

export function BidPackageSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const opts = useFinOptions();
  const pkg = useAsync(() => fin.bidPackage(id), [id]);
  const [p, setP] = useState<BidPackageDetail | null>(null);
  const [lines, setLines] = useState<L[]>([]);
  useEffect(() => { if (pkg.data) { setP(pkg.data); setLines(pkg.data.lines.map((l) => mk({ ...l }))); } }, [pkg.data]);

  async function run(fn: () => Promise<BidPackageDetail | unknown>, ok: string) {
    try {
      const r = await fn();
      if (r && typeof r === "object" && "bidding_state" in (r as BidPackageDetail)) setP(r as BidPackageDetail); else pkg.reload();
      toast.success(ok, (r as BidPackageDetail)?.po_number ? `Purchase order ${(r as BidPackageDetail).po_number} raised (draft).` : undefined);
      onChanged();
      return true;
    } catch (e) { toast.error("That did not go through", errMsg(e)); return false; }
  }

  const x = p;
  const editable = !!x && x.status !== "awarded" && x.status !== "cancelled";
  const set = (key: string, patch: Partial<L>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <Sheet open title={x ? `${x.package_number} — ${x.name}` : "Bid package"} onClose={onClose} width={1040}
      actions={x && <>
        {editable && <Button size="sm" variant="primary" onClick={() => run(() => fin.updateBidPackage(id, {
          name: x.name, scope: x.scope, job_id: x.job_id, due_date: x.due_date, pricing_mode: x.pricing_mode,
          allow_multiple_awards: x.allow_multiple_awards, reminder_days_before: x.reminder_days_before, schedule_task_id: x.schedule_task_id,
        }), "Package saved")}>Save</Button>}
        {!x.is_template && x.bidding_state !== "open" && editable && <Button size="sm" onClick={() => run(() => fin.releaseBidPackage(id), "Released to the invited trades")}>Release</Button>}
        {x.bidding_state === "open" && <Button size="sm" onClick={() => run(() => fin.closeBidding(id), "Bidding closed")}>Close bidding</Button>}
        {x.bidding_state === "closed" && x.status !== "cancelled" && <Button size="sm" onClick={() => run(() => fin.reopenBidding(id), "Bidding reopened")}>Reopen bidding</Button>}
        <Button size="sm" onClick={() => run(() => fin.updateBidPackage(id, { is_template: !x.is_template }), x.is_template ? "No longer a template" : "Saved as a template")}>{x.is_template ? "Unmark template" : "Save as template"}</Button>
      </>}>
      {pkg.loading && !x ? <Loading variant="text" /> : !x ? <ErrorNote message={pkg.error ?? "Not found"} /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={x.status} />
            <Badge tone={x.bidding_state === "open" ? "ok" : x.bidding_state === "template" ? "brand" : "neutral"}>
              {x.bidding_state === "open" ? "Bidding open" : x.bidding_state === "closed" ? "Bidding closed" : x.bidding_state === "template" ? "Template" : "Draft"}
            </Badge>
            <span className="text-sm" style={{ color: "var(--fg-muted)" }}>Released: {x.released_on ? day(x.released_on) : "--"}</span>
            <span className="text-sm">Responses: <strong>{x.responses}</strong> / {x.invited} · Approved: <strong>{x.approved}</strong></span>
            {x.last_reminder_on && <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>Last reminder {day(x.last_reminder_on)}</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name"><input className="input" disabled={!editable} value={x.name} onChange={(e) => setP({ ...x, name: e.target.value })} /></Field>
            <Field label="Job"><select className="input" disabled={!editable} value={x.job_id ?? ""} onChange={(e) => setP({ ...x, job_id: e.target.value || null, schedule_task_id: null })}><option value="">None (plan / community)</option>{opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
            <Field label="Link to schedule"><SchedulePicker jobId={x.job_id} value={x.schedule_task_id} onChange={(sid) => setP({ ...x, schedule_task_id: sid })} /></Field>
            <Field label="Deadline"><input className="input" type="date" disabled={!editable} value={x.due_date ?? ""} onChange={(e) => setP({ ...x, due_date: e.target.value || null })} /></Field>
            <Field label="Remind trades (days before)" hint="Blank = no reminders"><NumInput label="Reminder days before deadline" value={x.reminder_days_before} onChange={(v) => setP({ ...x, reminder_days_before: v === null ? null : Math.round(v) })} /></Field>
            <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" disabled={!editable} checked={x.allow_multiple_awards} onChange={(e) => setP({ ...x, allow_multiple_awards: e.target.checked })} /> Allow multiple approved bids</label>
          </div>
          <Field label="Scope"><textarea className="input" rows={3} disabled={!editable} value={x.scope ?? ""} onChange={(e) => setP({ ...x, scope: e.target.value || null })} /></Field>

          <Card title="Pricing" padded={false} action={
            <div className="flex gap-1" role="tablist" aria-label="Pricing mode">
              {(["flat_fee", "line_items"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={x.pricing_mode === m} disabled={!editable} className="btn btn-ghost btn-sm"
                  style={x.pricing_mode === m ? { background: "var(--brand-soft)", fontWeight: 600 } : {}} onClick={() => setP({ ...x, pricing_mode: m })}>{m === "flat_fee" ? "Flat fee" : "Line items"}</button>
              ))}
            </div>}>
            {x.pricing_mode === "flat_fee" ? (
              <p className="p-4 text-sm" style={{ color: "var(--fg-muted)" }}>Trades bid one amount for the whole scope.</p>
            ) : (
              <div className="p-3">
                <table className="data" aria-label="Bid line items">
                  <thead><tr><th>Item</th><th>Cost code</th><th>Cost type</th><th className="num">Qty</th><th>Unit</th><th></th></tr></thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.key}>
                        <td><input className="input" aria-label="Bid line description" disabled={!editable} value={l.description} onChange={(e) => set(l.key, { description: e.target.value })} /></td>
                        <td><CostCodeSelect codes={opts.codes} className="input w-40" value={l.cost_code_id} onChange={(cid) => set(l.key, { cost_code_id: cid })} /></td>
                        <td><CostTypeSelect className="input w-28" value={l.cost_type} onChange={(t) => set(l.key, { cost_type: t })} /></td>
                        <td><NumInput label="Bid line quantity" className="input w-20 text-right" value={l.quantity} onChange={(v) => set(l.key, { quantity: v })} /></td>
                        <td><input className="input w-20" style={{ minWidth: 80, width: 80 }} aria-label="Bid line unit" value={l.unit ?? ""} onChange={(e) => set(l.key, { unit: e.target.value || null })} /></td>
                        <td><button className="btn btn-ghost btn-sm" aria-label="Remove bid line" onClick={() => setLines((ls) => ls.filter((y) => y.key !== l.key))}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {editable && (
                  <div className="mt-2 flex justify-between">
                    <Button size="sm" onClick={() => setLines((ls) => [...ls, mk()])}>Add item</Button>
                    <Button size="sm" variant="primary" onClick={() => run(() => fin.setBidLines(id, lines.filter((l) => l.description.trim()).map(({ key: _k, ...l }) => ({ ...l, quantity: l.quantity ?? 1 }))), "Line items saved")}>Save line items</Button>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card title="Responses" padded={false}>
            <table className="data" aria-label="Bid responses">
              <thead><tr><th>Trade</th><th>Status</th><th>Submitted</th><th className="num">Amount</th><th>Notes</th><th></th></tr></thead>
              <tbody>
                {x.bids.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No bid requests sent. Invite subs and vendors to bid from the package card.</td></tr>}
                {x.bids.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium">{b.vendor_name}{b.submitted_via_portal && <div><Badge tone="brand">via portal</Badge></div>}</td>
                    <td><StatusBadge status={b.status} />{b.stale && <Badge tone="warn">old revision</Badge>}</td>
                    <td className="text-sm">{day(b.submitted_date)}</td>
                    <td className="num tnum">{b.amount !== null ? usd(b.amount) : "—"}
                      {b.line_prices.length > 0 && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{b.line_prices.map((lp) => `${x.lines.find((l) => l.id === lp.line_id)?.description ?? "line"}: ${usd(lp.amount)}`).join(" · ")}</div>}
                    </td>
                    <td className="text-sm">{b.notes ?? b.decline_reason ?? ""}</td>
                    <td className="num">{b.status === "submitted" && <Button size="sm" variant="primary" onClick={() => run(() => fin.approveBid(id, b.id, x.job_id), "Bid approved")}>Approve</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title="Bid documents (visible to invited trades)"><Attachments entityType="bid_package" entityId={x.id} jobId={x.job_id} /></Card>
        </div>
      )}
    </Sheet>
  );
}

export function ImportBidTemplate({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const { jobs } = useFinOptions();
  const tpls = useAsync(() => (open ? fin.bidTemplates() : Promise.resolve([])), [open]);
  const [f, setF] = useState({ template_id: "", name: "", job_id: "", due_date: "" });
  return (
    <Modal open={open} title="Import from template" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Template"><select className="input" value={f.template_id} onChange={(e) => setF({ ...f, template_id: e.target.value })}>
          <option value="">{(tpls.data ?? []).length ? "Choose…" : "No templates yet — save a package as a template first"}</option>
          {(tpls.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.pricing_mode === "line_items" ? "line items" : "flat fee"})</option>)}
        </select></Field>
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Defaults to the template name" /></Field>
        <Field label="Job"><select className="input" value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}><option value="">None</option>{jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
        <Field label="Deadline"><input className="input" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!f.template_id} onClick={async () => {
          try { const p = await fin.bidFromTemplate({ template_id: f.template_id, name: f.name || undefined, job_id: f.job_id || undefined, due_date: f.due_date || undefined }); toast.success(`${p.package_number} created from the template`); onClose(); onCreated(p.id); }
          catch (e) { toast.error("Could not import", errMsg(e)); }
        }}>Create package</Button></div>
    </Modal>
  );
}
