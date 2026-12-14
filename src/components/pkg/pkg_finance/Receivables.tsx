"use client";

/**
 * Receivables tabs for the client invoices screen: the job header strip (INV-08),
 * Payments (INV-07), Credit memos (INV-02), Deposits (INV-03) and the Progress invoice
 * dialog (INV-05).
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import { ExportButton } from "@/components/shared/ExportButton";
import { Badge, Card, ErrorNote, Field, Loading, Modal, day } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { ClientInvoiceRow, JobStrip } from "@/types/pkg/pkg_finance";

import { errMsg, NumInput, usd } from "./common";

export function JobStripBar({ s }: { s: JobStrip }) {
  const cell = (label: string, v: number, op?: string, strong?: boolean) => (
    <div className="flex items-center gap-2">
      {op && <span className="text-lg" style={{ color: "var(--fg-subtle)" }}>{op}</span>}
      <div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{label}</div><div className={`tnum ${strong ? "font-semibold" : ""}`}>{usd(v)}</div></div>
    </div>
  );
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3" aria-label="Job billing summary">
      {cell("Original price", s.original_price)}
      {cell("Approved change orders", s.approved_change_orders, "+")}
      {cell("Revised price", s.revised_price, "=", true)}
      {cell("Invoiced", s.invoiced, "|")}
      {cell("Paid", s.paid, "−")}
      {s.credit_memos > 0 && cell("Credit memos", s.credit_memos, "−")}
      {cell("Remaining balance", s.remaining_balance, "=", true)}
      <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>{usd(s.remaining_to_invoice)} still to invoice</span>
    </div>
  );
}

export function PaymentsTab({ jobId }: { jobId: string }) {
  const rows = useAsync(() => fin.clientPayments({ job_id: jobId || undefined }), [jobId]);
  return (
    <Card title="Invoice payments" padded={false} action={<ExportButton filename="invoice-payments" rows={rows.data ?? []} columns={[
      { key: "paid_on", label: "Date" }, { key: "invoice_number", label: "Invoice" }, { key: "invoice_title", label: "Title" },
      { key: "method", label: "Method" }, { key: "reference", label: "Reference" }, { key: "amount", label: "Amount" },
    ]} />}>
      {rows.loading ? <Loading /> : rows.error ? <div className="p-4"><ErrorNote message={rows.error} /></div> : (
        <table className="data" aria-label="Invoice payments">
          <thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th>Reference</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {(rows.data ?? []).length === 0 && <tr><td colSpan={5} className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No payments recorded.</td></tr>}
            {(rows.data ?? []).map((p) => (
              <tr key={p.id}><td className="text-sm">{day(p.paid_on)}</td><td><div className="font-medium">{p.invoice_number}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{p.invoice_title}</div></td>
                <td className="text-sm">{p.method}</td><td className="text-sm">{p.reference ?? ""}</td><td className="num tnum">{usd(p.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function openInvoices(rows: ClientInvoiceRow[]) {
  return rows.filter((r) => ["sent", "viewed", "partial"].includes(r.status) && r.balance_due > 0);
}

export function CreditMemosTab({ jobId, invoices, onChanged }: { jobId: string; invoices: ClientInvoiceRow[]; onChanged: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const rows = useAsync(() => fin.creditMemos({ job_id: jobId || undefined }), [jobId]);
  const [form, setForm] = useState<{ title: string; amount: number | null; reason: string } | null>(null);
  const [applyFor, setApplyFor] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  async function act(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); rows.reload(); onChanged(); return true; } catch (e) { toast.error("That did not go through", errMsg(e)); return false; }
  }
  return (
    <Card title="Credit memos" padded={false} action={<Button size="sm" variant="primary" disabled={!jobId} onClick={() => setForm({ title: "", amount: null, reason: "" })}>Credit memo</Button>}>
      {rows.loading ? <Loading /> : (
        <table className="data" aria-label="Credit memos">
          <thead><tr><th>Memo</th><th>Issued</th><th>Status</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {(rows.data ?? []).length === 0 && <tr><td colSpan={5} className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No credit memos. Issue one to give the client a credit against an invoice.</td></tr>}
            {(rows.data ?? []).map((m) => (
              <tr key={m.id}>
                <td><div className="font-medium">{m.memo_number} · {m.title}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{m.reason ?? ""}</div></td>
                <td className="text-sm">{day(m.issue_date)}</td>
                <td><Badge tone={m.status === "applied" ? "ok" : m.status === "void" ? "danger" : m.status === "issued" ? "brand" : "neutral"}>{m.status}{m.applied_invoice_number ? ` · ${m.applied_invoice_number}` : ""}</Badge></td>
                <td className="num tnum">{usd(m.amount)}</td>
                <td className="num whitespace-nowrap">
                  {m.status === "draft" && <Button size="sm" onClick={() => act(() => fin.issueCreditMemo(m.id), "Credit memo issued")}>Issue</Button>}
                  {m.status === "issued" && <Button size="sm" onClick={() => { setApplyFor(m.id); setTarget(""); }}>Apply to invoice</Button>}
                  {m.status === "draft" && <Button size="sm" onClick={() => act(() => fin.deleteCreditMemo(m.id), "Deleted")}>Delete</Button>}
                  {(m.status === "draft" || m.status === "issued") && <Button size="sm" onClick={() => confirm({ title: `Void ${m.memo_number}?`, body: "It can no longer be applied.", confirmLabel: "Void", tone: "danger", onConfirm: () => act(() => fin.voidCreditMemo(m.id), "Voided") })}>Void</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {form && (
        <Modal open title="New credit memo" onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Amount"><NumInput label="Credit memo amount" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
            <Field label="Reason"><textarea className="input" rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          </div>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setForm(null)}>Cancel</Button>
            <Button variant="primary" onClick={async () => {
              if (!form.title.trim() || !form.amount || form.amount <= 0) { toast.error("A title and a positive amount are required."); return; }
              if (await act(() => fin.createCreditMemo({ job_id: jobId, title: form.title.trim(), amount: form.amount!, reason: form.reason || undefined }), "Credit memo created")) setForm(null);
            }}>Save</Button></div>
        </Modal>
      )}
      {applyFor && (
        <Modal open title="Apply credit memo" onClose={() => setApplyFor(null)}>
          <Field label="Invoice">
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose an open invoice…</option>
              {openInvoices(invoices).map((i) => <option key={i.id} value={i.id}>{i.invoice_number} · {i.title} ({usd(i.balance_due)} due)</option>)}
            </select>
          </Field>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setApplyFor(null)}>Cancel</Button>
            <Button variant="primary" disabled={!target} onClick={async () => { if (await act(() => fin.applyCreditMemo(applyFor, target), "Credit applied")) setApplyFor(null); }}>Apply</Button></div>
        </Modal>
      )}
      {dialog}
    </Card>
  );
}

export function DepositsTab({ jobId, invoices, onChanged }: { jobId: string; invoices: ClientInvoiceRow[]; onChanged: () => void }) {
  const toast = useToast();
  const rows = useAsync(() => fin.deposits({ job_id: jobId || undefined }), [jobId]);
  const [form, setForm] = useState<{ title: string; amount: number | null; due_date: string } | null>(null);
  const [recv, setRecv] = useState<{ id: string; method: string; reference: string } | null>(null);
  const [applyFor, setApplyFor] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  async function act(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); rows.reload(); onChanged(); return true; } catch (e) { toast.error("That did not go through", errMsg(e)); return false; }
  }
  return (
    <Card title="Deposits" padded={false} action={<Button size="sm" variant="primary" disabled={!jobId} onClick={() => setForm({ title: "", amount: null, due_date: "" })}>Deposit</Button>}>
      {rows.loading ? <Loading /> : (
        <table className="data" aria-label="Deposits">
          <thead><tr><th>Deposit</th><th>Due</th><th>Status</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {(rows.data ?? []).length === 0 && <tr><td colSpan={5} className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>When you create a deposit, you&apos;ll be able to view, send, and track it here.</td></tr>}
            {(rows.data ?? []).map((d) => (
              <tr key={d.id}>
                <td><div className="font-medium">{d.deposit_number} · {d.title}</div><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{d.received_on ? `Received ${day(d.received_on)} by ${d.method}${d.reference ? ` #${d.reference}` : ""}` : `Requested ${day(d.requested_on)}`}</div></td>
                <td className="text-sm">{day(d.due_date)}</td>
                <td><Badge tone={d.status === "applied" ? "ok" : d.status === "received" ? "brand" : d.status === "void" ? "danger" : "neutral"}>{d.status}{d.applied_invoice_number ? ` · ${d.applied_invoice_number}` : ""}</Badge></td>
                <td className="num tnum">{usd(d.amount)}</td>
                <td className="num whitespace-nowrap">
                  {d.status === "requested" && <Button size="sm" onClick={() => setRecv({ id: d.id, method: "check", reference: "" })}>Mark received</Button>}
                  {d.status === "received" && <Button size="sm" onClick={() => { setApplyFor(d.id); setTarget(""); }}>Apply to invoice</Button>}
                  {(d.status === "requested" || d.status === "received") && <Button size="sm" onClick={() => act(() => fin.voidDeposit(d.id), "Deposit voided")}>Void</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {form && (
        <Modal open title="New deposit" onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Contract signing deposit" /></Field>
            <Field label="Amount"><NumInput label="Deposit amount" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} /></Field>
            <Field label="Due date"><input className="input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
          </div>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setForm(null)}>Cancel</Button>
            <Button variant="primary" onClick={async () => {
              if (!form.title.trim() || !form.amount || form.amount <= 0) { toast.error("A title and a positive amount are required."); return; }
              if (await act(() => fin.createDeposit({ job_id: jobId, title: form.title.trim(), amount: form.amount!, due_date: form.due_date || undefined }), "Deposit requested")) setForm(null);
            }}>Save</Button></div>
        </Modal>
      )}
      {recv && (
        <Modal open title="Deposit received" onClose={() => setRecv(null)}>
          <div className="space-y-3">
            <Field label="Method"><select className="input" value={recv.method} onChange={(e) => setRecv({ ...recv, method: e.target.value })}><option value="check">Check</option><option value="ach">ACH</option><option value="card">Card</option><option value="cash">Cash</option><option value="other">Other</option></select></Field>
            <Field label="Reference"><input className="input" value={recv.reference} onChange={(e) => setRecv({ ...recv, reference: e.target.value })} /></Field>
          </div>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setRecv(null)}>Cancel</Button>
            <Button variant="primary" onClick={async () => { if (await act(() => fin.receiveDeposit(recv.id, { method: recv.method, reference: recv.reference || undefined }), "Deposit received")) setRecv(null); }}>Save</Button></div>
        </Modal>
      )}
      {applyFor && (
        <Modal open title="Apply deposit" onClose={() => setApplyFor(null)}>
          <Field label="Invoice">
            <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose an open invoice…</option>
              {openInvoices(invoices).map((i) => <option key={i.id} value={i.id}>{i.invoice_number} · {i.title} ({usd(i.balance_due)} due)</option>)}
            </select>
          </Field>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setApplyFor(null)}>Cancel</Button>
            <Button variant="primary" disabled={!target} onClick={async () => { if (await act(() => fin.applyDeposit(applyFor, target), "Deposit applied")) setApplyFor(null); }}>Apply</Button></div>
        </Modal>
      )}
    </Card>
  );
}

export function ProgressInvoiceModal({ jobId, open, onClose, onCreated }: { jobId: string; open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const toast = useToast();
  const ests = useAsync(() => (open && jobId ? api.listEstimates(jobId) : Promise.resolve([])), [open, jobId]);
  const [f, setF] = useState({ title: "Progress invoice", basis: "budget" as "budget" | "estimate", estimate_id: "", percent: 10 as number | null, markup_percent: 0 as number | null, due_date: "" });
  async function create() {
    try {
      const inv = await fin.createProgressInvoice({ job_id: jobId, title: f.title || "Progress invoice", basis: f.basis, estimate_id: f.basis === "estimate" ? f.estimate_id || undefined : undefined,
        percent: f.percent ?? 0, markup_percent: f.markup_percent ?? 0, due_date: f.due_date || undefined });
      toast.success(`${inv.invoice_number} created`, "Adjust % complete per line, then send.");
      onClose();
      onCreated(inv.id);
    } catch (e) { toast.error("Could not create", errMsg(e)); }
  }
  return (
    <Modal open={open} title="Progress invoice" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Bill a percentage of each budget (or estimate) line. Lines already billed on earlier progress invoices are capped at 100%.</p>
        <Field label="Title"><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Bill against"><select className="input" value={f.basis} onChange={(e) => setF({ ...f, basis: e.target.value as "budget" | "estimate" })}><option value="budget">Job costing budget</option><option value="estimate">An estimate</option></select></Field>
          {f.basis === "estimate" && <Field label="Estimate"><select className="input" value={f.estimate_id} onChange={(e) => setF({ ...f, estimate_id: e.target.value })}><option value="">Choose…</option>{(ests.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>}
          <Field label="% complete (all lines)"><NumInput label="Percent complete" value={f.percent} onChange={(v) => setF({ ...f, percent: v })} /></Field>
          <Field label="Markup %"><NumInput label="Progress markup percent" value={f.markup_percent} onChange={(v) => setF({ ...f, markup_percent: v })} /></Field>
          <Field label="Due date"><input className="input" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={create}>Create draft</Button></div>
    </Modal>
  );
}
