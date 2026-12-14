"use client";

/**
 * Cost inbox record (CIN-01/02): the receipt copy (upload, inline preview, download,
 * open in a new tab), receipt fields (title, invoice/due dates, description, tags,
 * job / vendor / cost code) and itemised lines incl. a sales-tax line, then
 * "Create bill" which turns it into a real bill without a PO.
 */

import { useEffect, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import { filesApi } from "@/lib/pkg/found_files";
import type { CostType, InboxDetail } from "@/types/pkg/pkg_finance";

import { CostCodeSelect, CostTypeSelect, errMsg, jobLabel, NumInput, Sheet, useFinOptions, usd } from "./common";

type L = { key: string; description: string; cost_code_id: string | null; cost_type: CostType | null; quantity: number; unit: string | null; unit_cost: number; is_sales_tax: boolean };
let k = 0;
const mk = (p: Partial<L> = {}): L => ({ key: `i${++k}`, description: "", cost_code_id: null, cost_type: null, quantity: 1, unit: null, unit_cost: 0, is_sales_tax: false, ...p });

function ReceiptPreview({ item }: { item: InboxDetail }) {
  const img = item.files.find((f) => (f.content_type ?? "").startsWith("image/") && !/hei[cf]/i.test(f.content_type ?? ""));
  const pdf = item.files.find((f) => f.content_type === "application/pdf");
  const doc = img ?? pdf;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!doc) return;
    let made: string | null = null;
    let alive = true;
    filesApi.objectUrl(doc.id).then((u) => { if (alive) { made = u; setUrl(u); } else URL.revokeObjectURL(u); }).catch(() => {});
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [doc]);
  if (!doc) return <p className="text-sm" style={{ color: "var(--fg-subtle)" }}>No receipt copy yet — add a photo or PDF below.</p>;
  return (
    <div className="space-y-2">
      {url && (img ? <img src={url} alt="Receipt copy" className="max-h-80 rounded border" style={{ borderColor: "var(--border)" }} />
        : <iframe src={url} title="Receipt copy" className="h-80 w-full rounded border" style={{ borderColor: "var(--border)" }} />)}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => filesApi.download(doc.id)}>Download receipt</Button>
        <Button size="sm" onClick={() => filesApi.open(doc.id)}>Open receipt in new tab</Button>
      </div>
    </div>
  );
}

export function InboxItemSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const opts = useFinOptions();
  const item = useAsync(() => fin.inboxItem(id), [id]);
  const [f, setF] = useState({ title: "", purchase_date: "", due_date: "", description: "", tags: "", job_id: "", vendor_id: "", cost_code_id: "", notes: "" });
  const [lines, setLines] = useState<L[]>([]);
  const [filesTick, setFilesTick] = useState(0);
  const it = item.data;
  useEffect(() => {
    if (!it) return;
    setF({ title: it.title, purchase_date: it.purchase_date ?? "", due_date: it.due_date ?? "", description: it.description ?? "", tags: it.tags.join(", "),
      job_id: it.job_id ?? "", vendor_id: it.vendor_id ?? "", cost_code_id: it.cost_code_id ?? "", notes: it.notes ?? "" });
    setLines(it.lines.map((l) => mk({ ...l })));
  }, [it]);
  const locked = it?.status === "pushed";
  const set = (key: string, p: Partial<L>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  async function save(silent = false) {
    try {
      await fin.updateInbox(id, {
        title: f.title, purchase_date: f.purchase_date || null, due_date: f.due_date || null, description: f.description || null,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean), job_id: f.job_id || null, vendor_id: f.vendor_id || null,
        cost_code_id: f.cost_code_id || null, notes: f.notes || null,
      });
      await fin.setInboxLines(id, lines.filter((l) => l.description.trim()).map(({ key: _k, ...l }) => l));
      if (!silent) toast.success("Receipt saved");
      item.reload(); onChanged();
      return true;
    } catch (e) { toast.error("Could not save", errMsg(e)); return false; }
  }
  async function toBill() {
    if (!(await save(true))) return;
    try { const r = await fin.pushInboxToBill(id); toast.success(`Bill ${r.bill_number} created`); item.reload(); onChanged(); }
    catch (e) { toast.error("Could not create the bill", errMsg(e)); }
  }
  const total = lines.reduce((s, l) => s + l.quantity * l.unit_cost, 0);
  const tax = lines.filter((l) => l.is_sales_tax).reduce((s, l) => s + l.quantity * l.unit_cost, 0);

  return (
    <Sheet open title={it ? it.title : "Receipt"} onClose={onClose} width={1000}
      actions={it && !locked && <><Button size="sm" onClick={() => save()}>Save</Button><Button size="sm" variant="primary" onClick={toBill}>Create bill</Button></>}>
      {item.loading && !it ? <Loading variant="text" /> : !it ? <ErrorNote message={item.error ?? "Not found"} /> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={locked ? "ok" : "neutral"}>{it.status}</Badge>
              {it.bill_number && <Badge tone="ok">Bill {it.bill_number}</Badge>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title"><input className="input" disabled={locked} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
              <Field label="Tags" hint="Comma separated"><input className="input" disabled={locked} value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></Field>
              <Field label="Invoice date"><input className="input" type="date" disabled={locked} value={f.purchase_date} onChange={(e) => setF({ ...f, purchase_date: e.target.value })} /></Field>
              <Field label="Due date"><input className="input" type="date" disabled={locked} value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
              <Field label="Job"><select className="input" disabled={locked} value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}><option value="">—</option>{opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
              <Field label="Sub/Vendor"><select className="input" disabled={locked} value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })}><option value="">—</option>{opts.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
              <Field label="Default cost code"><CostCodeSelect codes={opts.codes} value={f.cost_code_id} onChange={(cid) => setF({ ...f, cost_code_id: cid ?? "" })} /></Field>
            </div>
            <Field label="Description"><textarea className="input" rows={2} disabled={locked} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <Card title="Items" padded={false}>
              <div className="overflow-auto">
                <table className="data" aria-label="Receipt items">
                  <thead><tr><th>Item</th><th>Cost code</th><th>Type</th><th className="num">Unit cost</th><th className="num">Qty</th><th>Unit</th><th className="num">Builder cost</th><th>Sales tax</th><th></th></tr></thead>
                  <tbody>
                    {lines.length === 0 && <tr><td colSpan={9} className="py-5 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>Not itemised. Add items (and a sales-tax line) or code the whole receipt.</td></tr>}
                    {lines.map((l) => (
                      <tr key={l.key}>
                        <td><input className="input" disabled={locked} aria-label="Item description" value={l.description} onChange={(e) => set(l.key, { description: e.target.value })} /></td>
                        <td><CostCodeSelect codes={opts.codes} className="input w-40" value={l.cost_code_id} onChange={(cid) => set(l.key, { cost_code_id: cid })} /></td>
                        <td><CostTypeSelect className="input w-28" value={l.cost_type} onChange={(t) => set(l.key, { cost_type: t })} /></td>
                        <td><NumInput label="Item unit cost" className="input w-24 text-right" value={l.unit_cost} onChange={(v) => set(l.key, { unit_cost: v ?? 0 })} /></td>
                        <td><NumInput label="Item quantity" className="input w-16 text-right" value={l.quantity} onChange={(v) => set(l.key, { quantity: v ?? 0 })} /></td>
                        <td><input className="input w-16" style={{ minWidth: 64, width: 64 }} aria-label="Item unit" value={l.unit ?? ""} onChange={(e) => set(l.key, { unit: e.target.value || null })} /></td>
                        <td className="num tnum">{usd(l.quantity * l.unit_cost)}</td>
                        <td><input type="checkbox" aria-label="Sales tax line" checked={l.is_sales_tax} onChange={(e) => set(l.key, { is_sales_tax: e.target.checked })} /></td>
                        <td><button className="btn btn-ghost btn-sm" aria-label="Remove item" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!locked && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setLines((ls) => [...ls, mk()])}>Add item</Button>
                    <Button size="sm" onClick={() => setLines((ls) => [...ls, mk({ description: "Sales Tax", is_sales_tax: true })])}>Add sales tax</Button>
                  </div>
                  <span className="text-sm">Sales tax {usd(tax)} · Total <strong className="tnum">{usd(total)}</strong></span>
                </div>
              )}
            </Card>
          </div>
          <div className="space-y-4">
            <Card title="Receipt copy">
              <ReceiptPreview key={`${it.files.map((x) => x.id).join(",")}-${filesTick}`} item={it} />
            </Card>
            {!locked && (
              <Card title="Attach receipt">
                <Attachments entityType="cost_inbox" entityId={it.id} jobId={it.job_id} title="Receipt files"
                  onChange={(files) => { if (files.length !== it.files.length) { setFilesTick((t) => t + 1); item.reload(); } }} />
              </Card>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

export default InboxItemSheet;
