"use client";

/**
 * Bills (PO-04/05/06): the pipeline tabs Inbox / In review / Ready for payment / Paid /
 * All bills with a per-user default tab; "Bill" (with or without a PO, multi-line,
 * unit-priced); Bulk upload (each file becomes a draft bill in the Inbox); vendor
 * credits; and a bill sheet with lines, attachments and the next pipeline step.
 */

import { useEffect, useRef, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { ExportButton } from "@/components/shared/ExportButton";
import { Badge, Card, ErrorNote, Field, Loading, Menu, Modal, StatusBadge, day } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import { BILL_TABS, BILL_TAB_LABEL, type BillDetail, type BillLineInput, type BillRow, type BillTab } from "@/types/pkg/pkg_finance";

import { CostCodeSelect, CostTypeSelect, errMsg, jobLabel, NumInput, Sheet, useFinOptions, usd } from "./common";

type LineDraft = BillLineInput & { key: string };
let n = 0;
const blank = (p: Partial<BillLineInput> = {}): LineDraft => ({ key: `b${++n}`, cost_code_id: "", description: "", cost_type: null, quantity: null, unit: null, unit_cost: null, amount: null, ...p });
const lineCost = (l: BillLineInput) => (l.quantity != null && l.unit_cost != null ? l.quantity * l.unit_cost : l.amount ?? 0);

export function BillsPanel({ onChanged }: { onChanged?: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const opts = useFinOptions();
  const [tab, setTab] = useState<BillTab | null>(null);
  const [jobId, setJobId] = useState("");
  const data = useAsync(() => fin.bills({ tab: tab ?? undefined, job_id: jobId || undefined }), [tab, jobId]);
  useEffect(() => { if (tab === null && data.data) setTab(data.data.tab); }, [data.data, tab]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const credits = useAsync(() => fin.vendorCredits({ job_id: jobId || undefined }), [jobId]);

  const reload = () => { data.reload(); credits.reload(); onChanged?.(); };
  const active = tab ?? data.data?.tab ?? "all";

  async function makeDefault() {
    try { await fin.setBillDefaultTab(active); toast.success(`${BILL_TAB_LABEL[active]} is now your default tab`); data.reload(); }
    catch (e) { toast.error("Could not save", errMsg(e)); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" aria-label="Filter bills by job" value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="">All jobs</option>
            {opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton filename={`bills-${active}`} rows={data.data?.rows ?? []} columns={[
            { key: "invoice_number", label: "Bill #" }, { key: "title", label: "Title" }, { key: "vendor_name", label: "Vendor" },
            { key: "po_number", label: "PO" }, { key: "status", label: "Status" }, { key: "invoice_date", label: "Invoice date" },
            { key: "due_date", label: "Due" }, { key: "total", label: "Total" }, { key: "paid_date", label: "Paid" },
          ]} />
          <Menu label="More" items={[
            { label: "Bulk upload", run: () => setBulk(true) },
            { label: "Add vendor credit", run: () => setCreditOpen(true) },
          ]} />
          <Button variant="primary" onClick={() => setCreate(true)}>Bill</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Bill pipeline" className="flex flex-wrap gap-1.5">
          {BILL_TABS.map((t) => (
            <button key={t} role="tab" aria-selected={active === t} className="btn btn-ghost btn-sm" onClick={() => setTab(t)}
              style={active === t ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>
              {BILL_TAB_LABEL[t]} <span className="tnum ml-1" style={{ color: "var(--fg-subtle)" }}>{data.data?.counts[t] ?? 0}</span>
            </button>
          ))}
        </div>
        {data.data && data.data.default_tab !== active ? (
          <Button size="sm" variant="ghost" onClick={makeDefault}>Set {BILL_TAB_LABEL[active]} as your default tab</Button>
        ) : <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>Your default tab</span>}
      </div>

      <Card padded={false}>
        {data.error && <div className="p-3"><ErrorNote message={data.error} /></div>}
        {data.loading ? <Loading /> : (
          <div className="overflow-auto">
            <table className="data" aria-label="Bills">
              <thead><tr><th>Bill</th><th>Job</th><th>Vendor</th><th>PO</th><th>Status</th><th>Due</th><th className="num">Total</th><th className="num">Files</th></tr></thead>
              <tbody>
                {(data.data?.rows ?? []).length === 0 && (
                  <tr><td colSpan={8} className="py-10 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>{active === "inbox" ? "Nothing in the inbox. Bulk upload bill files to start." : "No bills here."}</td></tr>
                )}
                {(data.data?.rows ?? []).map((r: BillRow) => (
                  <tr key={r.id} onClick={() => setOpenId(r.id)} style={{ cursor: "pointer" }}>
                    <td><div className="font-medium">{r.invoice_number}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{r.title ?? ""}</div></td>
                    <td className="text-sm">{opts.jobs.find((j) => j.id === r.job_id)?.job_number ?? "—"}</td>
                    <td className="text-sm">{r.vendor_name}</td>
                    <td className="text-sm">{r.po_number ?? <Badge>No PO</Badge>}</td>
                    <td><div className="flex flex-wrap gap-1"><StatusBadge status={r.status} />{r.submitted_via_portal && <Badge tone="brand">Trade portal</Badge>}{r.is_overdue && <Badge tone="danger">Late</Badge>}</div></td>
                    <td className="text-sm">{day(r.due_date)}</td>
                    <td className="num tnum">{usd(r.total)}</td>
                    <td className="num tnum">{r.files}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`Vendor credits (${(credits.data ?? []).length})`} padded={false}>
        <table className="data" aria-label="Vendor credits">
          <thead><tr><th>Credit</th><th>Vendor</th><th>Cost code</th><th>Date</th><th>Status</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {(credits.data ?? []).length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No vendor credits.</td></tr>}
            {(credits.data ?? []).map((c) => (
              <tr key={c.id}>
                <td><div className="font-medium">{c.credit_number}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{c.reason ?? ""}</div></td>
                <td className="text-sm">{c.vendor_name}</td><td className="text-sm">{c.cost_code}</td><td className="text-sm">{day(c.credit_date)}</td>
                <td><Badge tone={c.status === "applied" ? "ok" : c.status === "void" ? "danger" : "neutral"}>{c.status}{c.applied_invoice_number ? ` · ${c.applied_invoice_number}` : ""}</Badge>
                  {c.status === "open" && <Button size="sm" variant="ghost" onClick={() => confirm({ title: `Void ${c.credit_number}?`, body: "It stops reducing the job's actual cost.", confirmLabel: "Void", tone: "danger",
                    onConfirm: async () => { try { await fin.voidVendorCredit(c.id); reload(); } catch (e) { toast.error("Could not void", errMsg(e)); } } })}>Void</Button>}
                </td>
                <td className="num tnum">−{usd(c.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <BillEditor open={create} onClose={() => setCreate(false)} onSaved={(b) => { setCreate(false); reload(); setOpenId(b.id); }} opts={opts} />
      <BulkUpload open={bulk} onClose={() => setBulk(false)} onDone={() => { setBulk(false); setTab("inbox"); reload(); }} opts={opts} />
      <VendorCreditModal open={creditOpen} onClose={() => setCreditOpen(false)} onDone={() => { setCreditOpen(false); reload(); }} opts={opts} />
      {openId && <BillSheet id={openId} onClose={() => setOpenId(null)} onChanged={reload} opts={opts} />}
      {dialog}
    </div>
  );
}

type Opts = ReturnType<typeof useFinOptions>;

function LinesEditor({ lines, setLines, codes }: { lines: LineDraft[]; setLines: (f: (l: LineDraft[]) => LineDraft[]) => void; codes: Opts["codes"] }) {
  const set = (k: string, p: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  return (
    <div>
      <div className="overflow-auto">
        <table className="data" aria-label="Bill lines">
          <thead><tr><th>Cost code</th><th>Description</th><th>Cost type</th><th className="num">Unit cost</th><th className="num">Qty</th><th>Unit</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const priced = l.quantity != null && l.unit_cost != null;
              return (
                <tr key={l.key}>
                  <td><CostCodeSelect codes={codes} value={l.cost_code_id} allowEmpty={false} className="input w-44" onChange={(id) => set(l.key, { cost_code_id: id ?? "" })} /></td>
                  <td><input className="input" aria-label="Bill line description" value={l.description ?? ""} onChange={(e) => set(l.key, { description: e.target.value })} /></td>
                  <td><CostTypeSelect className="input w-32" value={l.cost_type} onChange={(t) => set(l.key, { cost_type: t })} /></td>
                  <td><NumInput label="Bill line unit cost" className="input w-24 text-right" value={l.unit_cost} onChange={(v) => set(l.key, { unit_cost: v })} /></td>
                  <td><NumInput label="Bill line quantity" className="input w-20 text-right" value={l.quantity} onChange={(v) => set(l.key, { quantity: v })} /></td>
                  <td><input className="input w-20" style={{ minWidth: 80, width: 80 }} aria-label="Bill line unit" value={l.unit ?? ""} onChange={(e) => set(l.key, { unit: e.target.value || null })} /></td>
                  <td className="num">{priced ? <span className="tnum">{usd(lineCost(l))}</span> : <NumInput label="Bill line amount" className="input w-28 text-right" value={l.amount} onChange={(v) => set(l.key, { amount: v })} />}</td>
                  <td><button className="btn btn-ghost btn-sm" aria-label="Remove bill line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <Button size="sm" onClick={() => setLines((ls) => [...ls, blank()])}>Add a line</Button>
        <span className="text-sm">Total <strong className="tnum">{usd(lines.reduce((s, l) => s + lineCost(l), 0))}</strong></span>
      </div>
    </div>
  );
}

const cleanLines = (lines: LineDraft[]) => lines.filter((l) => l.cost_code_id).map(({ key: _k, ...l }) => ({ ...l, description: l.description || null }));

function BillEditor({ open, onClose, onSaved, opts }: { open: boolean; onClose: () => void; onSaved: (b: BillDetail) => void; opts: Opts }) {
  const toast = useToast();
  const [f, setF] = useState({ job_id: "", vendor_id: "", purchase_order_id: "", invoice_number: "", title: "", invoice_date: "", due_date: "", notes: "" });
  const [lines, setLines] = useState<LineDraft[]>([blank()]);
  const [err, setErr] = useState<string | null>(null);
  const pos = useAsync(() => (f.job_id && f.vendor_id ? api.listPurchaseOrders({ job_id: f.job_id, vendor_id: f.vendor_id }) : Promise.resolve([])), [f.job_id, f.vendor_id]);
  useEffect(() => { if (open) { setErr(null); } }, [open]);

  async function save(draft: boolean) {
    if (!f.job_id || !f.vendor_id) { setErr("Choose the job and the vendor."); return; }
    const clean = cleanLines(lines);
    if (!draft && !clean.length) { setErr("Add at least one line with a cost code, or save as a draft."); return; }
    try {
      const b = await fin.createBill({
        job_id: f.job_id, vendor_id: f.vendor_id, purchase_order_id: f.purchase_order_id || null, invoice_number: f.invoice_number || undefined,
        title: f.title || undefined, invoice_date: f.invoice_date || undefined, due_date: f.due_date || undefined, notes: f.notes || undefined,
        lines: clean, save_as_draft: draft,
      });
      toast.success(`Bill ${b.invoice_number} saved`);
      setF({ job_id: "", vendor_id: "", purchase_order_id: "", invoice_number: "", title: "", invoice_date: "", due_date: "", notes: "" });
      setLines([blank()]);
      onSaved(b);
    } catch (e) { setErr(errMsg(e)); }
  }

  return (
    <Sheet open={open} title="New bill" onClose={onClose} width={1040}
      actions={<><Button size="sm" onClick={() => save(true)}>Save to inbox</Button><Button size="sm" variant="primary" onClick={() => save(false)}>Save for review</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Job"><select className="input" value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value, purchase_order_id: "" })}><option value="">Select…</option>{opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
        <Field label="Vendor"><select className="input" value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value, purchase_order_id: "" })}><option value="">Select…</option>{opts.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Purchase order" hint="Optional — leave empty for a bill without a PO.">
          <select className="input" value={f.purchase_order_id} onChange={(e) => setF({ ...f, purchase_order_id: e.target.value })}>
            <option value="">No PO</option>
            {(pos.data ?? []).filter((p) => !["draft", "void"].includes(p.status)).map((p) => <option key={p.id} value={p.id}>{p.po_number}</option>)}
          </select>
        </Field>
        <Field label="Bill #" hint="Blank = numbered for you"><input className="input" value={f.invoice_number} onChange={(e) => setF({ ...f, invoice_number: e.target.value })} /></Field>
        <Field label="Title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Invoice date"><input className="input" type="date" value={f.invoice_date} onChange={(e) => setF({ ...f, invoice_date: e.target.value })} /></Field>
          <Field label="Due"><input className="input" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        </div>
      </div>
      <div className="mt-4"><LinesEditor lines={lines} setLines={setLines} codes={opts.codes} /></div>
      <Field label="Notes"><input className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      {err && <div className="mt-3"><ErrorNote message={err} /></div>}
    </Sheet>
  );
}

function BillSheet({ id, onClose, onChanged, opts }: { id: string; onClose: () => void; onChanged: () => void; opts: Opts }) {
  const toast = useToast();
  const bill = useAsync(() => fin.bill(id), [id]);
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [hdr, setHdr] = useState({ invoice_number: "", title: "", invoice_date: "", due_date: "", notes: "" });
  const b = bill.data;
  useEffect(() => {
    if (!b) return;
    setLines(b.lines.length ? b.lines.map((l) => blank({ ...l })) : [blank()]);
    setHdr({ invoice_number: b.invoice_number, title: b.title ?? "", invoice_date: b.invoice_date ?? "", due_date: b.due_date ?? "", notes: b.notes ?? "" });
  }, [b]);
  const editable = !!b && (b.status === "draft" || b.status === "received");

  async function step(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); bill.reload(); onChanged(); } catch (e) { toast.error("That did not go through", errMsg(e)); }
  }
  const save = () => step(() => fin.updateBill(id, { ...hdr, title: hdr.title || null, invoice_date: hdr.invoice_date || null, due_date: hdr.due_date || null, notes: hdr.notes || null, lines: cleanLines(lines) }), "Bill saved");

  return (
    <Sheet open title={b ? `Bill ${b.invoice_number}` : "Bill"} onClose={onClose} width={1040}
      actions={b && <>
        {editable && <Button size="sm" onClick={save}>Save</Button>}
        {b.status === "draft" && <Button size="sm" variant="primary" onClick={() => step(async () => { await fin.updateBill(id, { lines: cleanLines(lines) }); await fin.submitBill(id); }, "Sent for review")}>Submit for review</Button>}
        {b.status === "draft" && <Button size="sm" variant="danger" onClick={() => step(async () => { await fin.deleteBill(id); onClose(); }, "Draft deleted")}>Delete</Button>}
        {b.status === "received" && <Button size="sm" variant="primary" onClick={() => step(() => api.approveInvoice(id), "Approved — ready for payment")}>Approve</Button>}
        {b.status === "approved" && !b.lien_waiver_received && <Button size="sm" onClick={() => step(() => api.recordLienWaiver(id), "Lien waiver recorded")}>Record lien waiver</Button>}
        {b.status === "approved" && <Button size="sm" variant="primary" onClick={() => step(() => api.payInvoice(id), "Marked paid")}>Mark paid</Button>}
      </>}>
      {bill.loading && !b ? <Loading variant="text" /> : !b ? <ErrorNote message={bill.error ?? "Not found"} /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={b.status} />
            <Badge>{b.po_number ? `PO ${b.po_number}` : "No PO"}</Badge>
            {b.submitted_via_portal && <Badge tone="brand">Submitted from the trade portal</Badge>}
            {b.lien_waiver_submitted_on && !b.lien_waiver_received && <Badge tone="warn">Trade uploaded a lien waiver {day(b.lien_waiver_submitted_on)}</Badge>}
            {b.lien_waiver_received && <Badge tone="ok">Lien waiver on file</Badge>}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Bill #"><input className="input" disabled={!editable} value={hdr.invoice_number} onChange={(e) => setHdr({ ...hdr, invoice_number: e.target.value })} /></Field>
            <Field label="Title"><input className="input" disabled={!editable} value={hdr.title} onChange={(e) => setHdr({ ...hdr, title: e.target.value })} /></Field>
            <Field label="Vendor"><input className="input" disabled value={b.vendor_name ?? ""} /></Field>
            <Field label="Invoice date"><input className="input" type="date" disabled={!editable} value={hdr.invoice_date} onChange={(e) => setHdr({ ...hdr, invoice_date: e.target.value })} /></Field>
            <Field label="Due"><input className="input" type="date" disabled={!editable} value={hdr.due_date} onChange={(e) => setHdr({ ...hdr, due_date: e.target.value })} /></Field>
            <Field label="Notes"><input className="input" disabled={!editable} value={hdr.notes} onChange={(e) => setHdr({ ...hdr, notes: e.target.value })} /></Field>
          </div>
          {editable ? <LinesEditor lines={lines} setLines={setLines} codes={opts.codes} /> : (
            <table className="data"><thead><tr><th>Cost code</th><th>Description</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">Amount</th></tr></thead>
              <tbody>{b.lines.map((l) => <tr key={l.id}><td>{l.cost_code}</td><td>{l.description}</td><td className="num tnum">{l.quantity ?? ""} {l.unit ?? ""}</td><td className="num tnum">{l.unit_cost != null ? usd(l.unit_cost) : ""}</td><td className="num tnum">{usd(l.amount)}</td></tr>)}</tbody></table>
          )}
          <Card title="Bill files"><Attachments entityType="bill" entityId={b.id} jobId={b.job_id} /></Card>
        </div>
      )}
    </Sheet>
  );
}

function BulkUpload({ open, onClose, onDone, opts }: { open: boolean; onClose: () => void; onDone: () => void; opts: Opts }) {
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ job_id: "", vendor_id: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  async function go() {
    if (!f.job_id || !f.vendor_id || !files.length) { toast.error("Choose a job, a vendor and at least one file."); return; }
    try {
      setProgress(0);
      const r = await fin.bulkUploadBills(files, f.job_id, f.vendor_id, setProgress);
      toast.success(`${r.created} draft bill(s) in the inbox`);
      setFiles([]);
      onDone();
    } catch (e) { toast.error("Upload failed", errMsg(e)); }
    finally { setProgress(null); }
  }
  return (
    <Modal open={open} title="Bulk upload bills" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Each file becomes a draft bill in the Inbox with the file attached, ready to code.</p>
        <Field label="Job"><select className="input" value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}><option value="">Select…</option>{opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
        <Field label="Vendor"><select className="input" value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })}><option value="">Select…</option>{opts.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <input ref={ref} type="file" multiple aria-label="Bill files" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        {files.length > 0 && <p className="text-sm">{files.length} file(s): {files.map((x) => x.name).join(", ")}</p>}
        {progress !== null && <p className="text-sm">Uploading… {Math.round(progress * 100)}%</p>}
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go} disabled={progress !== null}>Upload</Button></div>
    </Modal>
  );
}

function VendorCreditModal({ open, onClose, onDone, opts }: { open: boolean; onClose: () => void; onDone: () => void; opts: Opts }) {
  const toast = useToast();
  const [f, setF] = useState({ vendor_id: "", job_id: "", cost_code_id: "", amount: null as number | null, credit_date: "", reason: "" });
  async function save() {
    if (!f.vendor_id || !f.job_id || !f.cost_code_id || !f.amount || f.amount <= 0) { toast.error("Vendor, job, cost code and a positive amount are required."); return; }
    try {
      await fin.createVendorCredit({ vendor_id: f.vendor_id, job_id: f.job_id, cost_code_id: f.cost_code_id, amount: f.amount, credit_date: f.credit_date || undefined, reason: f.reason || undefined });
      toast.success("Vendor credit added");
      setF({ vendor_id: "", job_id: "", cost_code_id: "", amount: null, credit_date: "", reason: "" });
      onDone();
    } catch (e) { toast.error("Could not save", errMsg(e)); }
  }
  return (
    <Modal open={open} title="Add vendor credit" onClose={onClose}>
      <div className="space-y-3">
        <Field label="Vendor"><select className="input" value={f.vendor_id} onChange={(e) => setF({ ...f, vendor_id: e.target.value })}><option value="">Select…</option>{opts.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Job"><select className="input" value={f.job_id} onChange={(e) => setF({ ...f, job_id: e.target.value })}><option value="">Select…</option>{opts.jobs.map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}</select></Field>
        <Field label="Cost code"><CostCodeSelect codes={opts.codes} value={f.cost_code_id} allowEmpty={false} onChange={(id) => setF({ ...f, cost_code_id: id ?? "" })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Amount"><NumInput label="Credit amount" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
          <Field label="Date"><input className="input" type="date" value={f.credit_date} onChange={(e) => setF({ ...f, credit_date: e.target.value })} /></Field>
        </div>
        <Field label="Reason"><input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save credit</Button></div>
    </Modal>
  );
}

export default BillsPanel;
