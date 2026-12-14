"use client";

/**
 * Owner (client) invoices — the receivables side.
 *
 * The existing Invoices screen is vendor bills: money the builder owes. This is
 * its mirror — money the owner owes: deposits, progress draws and the final
 * payment. Balances are driven by recorded payments, so the status always matches
 * the cash that has actually come in.
 */

import { useEffect, useState } from "react";

import { useConfirm } from "@/components/feedback";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Card,
  DataTable,
  ErrorNote,
  Field,
  Loading,
  Menu,
  Modal,
  PageHeader,
  StatTile,
  Tabs,
  Tone,
  day,
  money,
} from "@/components/ui";
import { ClientInvoiceSheet } from "@/components/pkg/pkg_finance/ClientInvoiceSheet";
import { CreditMemosTab, DepositsTab, JobStripBar, PaymentsTab, ProgressInvoiceModal } from "@/components/pkg/pkg_finance/Receivables";
import { ExportButton } from "@/components/shared/ExportButton";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { Job, OwnerInvoiceStatus } from "@/types/api";
import type { ClientInvoiceRow } from "@/types/pkg/pkg_finance";

type Filter = "all" | OwnerInvoiceStatus;
const FILTERS: readonly Filter[] = ["all", "draft", "sent", "viewed", "partial", "paid", "void"] as const;

function statusTone(s: OwnerInvoiceStatus): Tone {
  return s === "paid" ? "ok" : s === "void" ? "neutral" : s === "partial" ? "warn" : s === "draft" ? "neutral" : "brand";
}
function jobLabel(j: Job): string {
  // A custom job's name, else the plot home's elevation label.
  const name = j.name || j.elevation;
  return name ? `${j.job_number} · ${name}` : j.job_number;
}

export default function ClientInvoicesPage() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const jobs = useAsync(() => api.jobOptions(), []);
  const [jobId, setJobId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  useEffect(() => {
    if (!jobId && jobs.data?.length) setJobId(jobs.data[0].id);
  }, [jobs.data, jobId]);

  const jobParam = jobId || undefined;
  const summary = useAsync(() => api.ownerInvoiceSummary(jobParam), [jobId]);
  // pkg_finance list (INV-08 columns + header strip)
  const rows = useAsync(() => fin.clientInvoices({ job_id: jobParam }), [jobId]);
  const [section, setSection] = useState<"invoices" | "payments" | "credit-memos" | "deposits">("invoices");
  const [openId, setOpenId] = useState<string | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = () => { summary.reload(); rows.reload(); setTick((t) => t + 1); };
  const allRows = rows.data?.rows ?? [];
  const shown = filter === "all" ? allRows : allRows.filter((r) => r.status === filter);

  // create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: "", kind: "progress", subtotal: "", tax_amount: "", retainage_amount: "", due_date: "" });
  const [busy, setBusy] = useState(false);

  // payment-schedule generator
  const [schedOpen, setSchedOpen] = useState(false);
  const [sched, setSched] = useState({
    contract_amount: "", deposit_percent: "10", progress_count: "3", final_percent: "10", interval_days: "30", retainage_percent: "0", first_due: "",
  });
  async function generateSchedule() {
    if (!jobId) return;
    setBusy(true);
    try {
      const created = await api.generatePaymentSchedule({
        job_id: jobId,
        contract_amount: sched.contract_amount ? Number(sched.contract_amount) : null,
        deposit_percent: Number(sched.deposit_percent) || 0,
        progress_count: Number(sched.progress_count) || 0,
        final_percent: Number(sched.final_percent) || 0,
        interval_days: Number(sched.interval_days) || 30,
        retainage_percent: Number(sched.retainage_percent) || 0,
        first_due: sched.first_due || null,
      });
      toast.success(`Created ${created.length} draft invoices`, "Review, then send each one.");
      setSchedOpen(false);
      reload();
    } catch (e) { toast.error("Could not generate schedule", e instanceof Error ? e.message : undefined); }
    finally { setBusy(false); }
  }

  async function createInvoice() {
    if (!jobId || !form.title.trim()) { toast.error("A title is required."); return; }
    setBusy(true);
    try {
      const created = await api.createOwnerInvoice({
        job_id: jobId,
        title: form.title.trim(),
        kind: form.kind,
        subtotal: Number(form.subtotal) || 0,
        tax_amount: Number(form.tax_amount) || 0,
        retainage_amount: Number(form.retainage_amount) || 0,
        due_date: form.due_date || null,
      });
      toast.success("Invoice created");
      setCreateOpen(false);
      setForm({ title: "", kind: "progress", subtotal: "", tax_amount: "", retainage_amount: "", due_date: "" });
      reload();
      setOpenId(created.id);
    } catch (err) { toast.error("Could not create", err instanceof Error ? err.message : undefined); }
    finally { setBusy(false); }
  }

  async function send(inv: ClientInvoiceRow) {
    try { await api.sendOwnerInvoice(inv.id); toast.success("Invoice sent"); reload(); }
    catch (err) { toast.error("Could not send", err instanceof Error ? err.message : undefined); }
  }
  function voidInv(inv: ClientInvoiceRow) {
    confirm({ title: "Void invoice?", body: `${inv.invoice_number} will be marked void.`, confirmLabel: "Void", tone: "danger",
      onConfirm: async () => { try { await api.voidOwnerInvoice(inv.id); toast.success("Voided"); reload(); } catch (e) { toast.error("Could not void", e instanceof Error ? e.message : undefined); } } });
  }
  function remove(inv: ClientInvoiceRow) {
    confirm({ title: "Delete invoice?", body: `${inv.invoice_number} will be permanently removed.`, confirmLabel: "Delete", tone: "danger",
      onConfirm: async () => { try { await api.deleteOwnerInvoice(inv.id); toast.success("Deleted"); reload(); } catch (e) { toast.error("Could not delete", e instanceof Error ? e.message : undefined); } } });
  }

  const s = summary.data;

  return (
    <div>
      <PageHeader
        title="Client invoices"
        subtitle="Bill the homeowner — deposits, progress draws and the final payment — and record what comes in."
        action={
          <div className="flex items-center gap-2">
            <select className="input w-auto max-w-[16rem]" value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Home">
              {(jobs.data ?? []).map((j) => <option key={j.id} value={j.id}>{jobLabel(j)}</option>)}
            </select>
            <ExportButton filename="client-invoices" rows={shown} columns={[
              { key: "invoice_number", label: "Invoice ID" }, { key: "title", label: "Title" }, { key: "status", label: "Status" },
              { key: "total_price", label: "Total price" }, { key: "total_tax", label: "Total tax" }, { key: "retainage", label: "Retainage" },
              { key: "amount_paid", label: "Amount paid" }, { key: "balance_due", label: "Balance due" },
              { key: "viewed_by_owner_on", label: "Viewed by owner on" }, { key: "due_date", label: "Due" }, { key: "date_paid", label: "Date paid" },
            ]} />
            <Menu label="New" disabled={!jobId} items={[
              { label: "Invoice", run: () => setCreateOpen(true) },
              { label: "Progress invoice", run: () => setProgressOpen(true) },
              { label: "Generate payment schedule", run: () => setSchedOpen(true) },
            ]} />
          </div>
        }
      />
      {jobs.error && <ErrorNote message={jobs.error} />}

      {s && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label="Invoiced" value={money(s.total_invoiced)} />
          <StatTile label="Paid" value={money(s.total_paid)} tone="ok" />
          <StatTile label="Outstanding" value={money(s.outstanding)} tone={Number(s.outstanding) > 0 ? "warn" : "default"} />
          <StatTile label="Overdue" value={s.overdue} tone={s.overdue ? "danger" : "default"} />
          <StatTile label="Drafts" value={s.draft} />
        </div>
      )}

      {rows.data?.strip && <JobStripBar s={rows.data.strip} />}

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Receivables">
        {([["invoices", "Invoices"], ["payments", "Payments"], ["credit-memos", "Credit memos"], ["deposits", "Deposits"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={section === k} className="btn btn-ghost btn-sm" onClick={() => setSection(k)}
            style={section === k ? { background: "var(--brand-soft)", color: "var(--brand-fg)", fontWeight: 600 } : {}}>{label}</button>
        ))}
      </div>

      {section === "payments" && <PaymentsTab key={tick} jobId={jobId} />}
      {section === "credit-memos" && <CreditMemosTab jobId={jobId} invoices={allRows} onChanged={reload} />}
      {section === "deposits" && <DepositsTab jobId={jobId} invoices={allRows} onChanged={reload} />}

      {section === "invoices" && <>
      <Tabs tabs={FILTERS} active={filter} onChange={setFilter} />
      <Card padded={false}>
        {rows.loading ? <Loading /> : rows.error ? <div className="p-5"><ErrorNote message={rows.error} /></div> : (
          <DataTable
            columns={[
              { key: "num", label: "Invoice" }, { key: "st", label: "Status" }, { key: "total", label: "Total price", align: "right" },
              { key: "tax", label: "Total tax", align: "right" }, { key: "ret", label: "Retainage", align: "right" },
              { key: "paid", label: "Amount paid", align: "right" }, { key: "bal", label: "Balance due", align: "right" },
              { key: "viewed", label: "Viewed by owner on" }, { key: "due", label: "Due" }, { key: "dp", label: "Date paid" },
              { key: "files", label: "Files", align: "right" }, { key: "comments", label: "Comments", align: "right" }, { key: "act", label: "" },
            ]}
            empty="No client invoices for this job yet."
          >
            {shown.map((inv) => (
              <tr key={inv.id} style={inv.is_overdue ? { background: "var(--danger-soft)" } : undefined}>
                <td><button className="font-medium hover:underline" onClick={() => setOpenId(inv.id)}>{inv.invoice_number}</button><div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{inv.title} · {inv.kind}</div></td>
                <td><Badge tone={statusTone(inv.status as OwnerInvoiceStatus)}>{inv.status}</Badge></td>
                <td className="num tnum">{money(inv.total_price)}</td>
                <td className="num tnum">{money(inv.total_tax)}</td>
                <td className="num tnum">{money(inv.retainage)}</td>
                <td className="num tnum">{money(inv.amount_paid)}</td>
                <td className="num tnum">{money(inv.balance_due)}</td>
                <td className="text-sm">{inv.viewed_by_owner_on ? day(inv.viewed_by_owner_on) : "—"}</td>
                <td className="text-sm" style={{ color: "var(--fg-muted)" }}>{inv.due_date ? day(inv.due_date) : "—"}</td>
                <td className="text-sm">{inv.date_paid ? day(inv.date_paid) : "—"}</td>
                <td className="num tnum">{inv.files}</td>
                <td className="num tnum">{inv.comments}</td>
                <td className="num">
                  <div className="flex justify-end gap-1.5">
                    <button className="btn btn-sm btn-ghost" onClick={() => setOpenId(inv.id)}>Open</button>
                    {inv.status === "draft" && <button className="btn btn-sm btn-primary" onClick={() => send(inv)}>Send</button>}
                    {inv.status !== "void" && inv.status !== "paid" && inv.status !== "draft" && (
                      <button className="btn btn-sm btn-ghost" onClick={() => voidInv(inv)}>Void</button>
                    )}
                    {inv.amount_paid === 0 && (
                      <button className="btn btn-sm btn-ghost" onClick={() => remove(inv)}>Delete</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>
      </>}

      {/* payment-schedule generator */}
      <Modal open={schedOpen} title="Generate payment schedule" onClose={() => setSchedOpen(false)}>
        {(() => {
          const amt = Number(sched.contract_amount);
          const dep = (amt * (Number(sched.deposit_percent) || 0)) / 100;
          const fin = (amt * (Number(sched.final_percent) || 0)) / 100;
          const n = Number(sched.progress_count) || 0;
          const each = n > 0 ? (amt - dep - fin) / n : 0;
          return (
            <div className="space-y-4">
              <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                Creates a deposit, equal progress draws and a final payment as <strong>draft</strong> invoices. Leave the
                amount blank to split this home’s contract total.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label="Contract amount" hint="blank = use contract total">
                  <input className="input" type="number" value={sched.contract_amount} onChange={(e) => setSched({ ...sched, contract_amount: e.target.value })} placeholder="auto" />
                </Field>
                <Field label="Deposit %"><input className="input" type="number" value={sched.deposit_percent} onChange={(e) => setSched({ ...sched, deposit_percent: e.target.value })} /></Field>
                <Field label="Final %"><input className="input" type="number" value={sched.final_percent} onChange={(e) => setSched({ ...sched, final_percent: e.target.value })} /></Field>
                <Field label="Progress draws"><input className="input" type="number" value={sched.progress_count} onChange={(e) => setSched({ ...sched, progress_count: e.target.value })} /></Field>
                <Field label="Days apart"><input className="input" type="number" value={sched.interval_days} onChange={(e) => setSched({ ...sched, interval_days: e.target.value })} /></Field>
                <Field label="Retainage %"><input className="input" type="number" value={sched.retainage_percent} onChange={(e) => setSched({ ...sched, retainage_percent: e.target.value })} /></Field>
              </div>
              <Field label="First invoice due"><input className="input" type="date" value={sched.first_due} onChange={(e) => setSched({ ...sched, first_due: e.target.value })} /></Field>
              {amt > 0 && (
                <div className="rounded-lg p-3 text-sm" style={{ background: "var(--neutral-soft)" }}>
                  <div className="mb-1 font-medium">Preview</div>
                  <div className="flex justify-between"><span>Deposit ({sched.deposit_percent}%)</span><span className="tnum">{money(dep)}</span></div>
                  {n > 0 && <div className="flex justify-between"><span>{n} × progress draw</span><span className="tnum">{money(each)} each</span></div>}
                  <div className="flex justify-between"><span>Final ({sched.final_percent}%)</span><span className="tnum">{money(fin)}</span></div>
                </div>
              )}
            </div>
          );
        })()}
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setSchedOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={generateSchedule}>{busy ? "Generating…" : "Generate"}</button>
        </div>
      </Modal>

      {/* create modal */}
      <Modal open={createOpen} title="New client invoice" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Progress Payment #1" /></Field>
          <Field label="Kind">
            <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="deposit">Deposit</option><option value="progress">Progress</option><option value="final">Final</option><option value="standard">Standard</option>
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Subtotal"><input className="input" type="number" value={form.subtotal} onChange={(e) => setForm({ ...form, subtotal: e.target.value })} /></Field>
            <Field label="Tax"><input className="input" type="number" value={form.tax_amount} onChange={(e) => setForm({ ...form, tax_amount: e.target.value })} /></Field>
            <Field label="Retainage"><input className="input" type="number" value={form.retainage_amount} onChange={(e) => setForm({ ...form, retainage_amount: e.target.value })} /></Field>
          </div>
          <Field label="Due date"><input className="input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy} onClick={createInvoice}>{busy ? "Creating…" : "Create"}</button>
        </div>
      </Modal>

      {openId && <ClientInvoiceSheet id={openId} onClose={() => { setOpenId(null); reload(); }} onChanged={reload} />}
      <ProgressInvoiceModal jobId={jobId} open={progressOpen} onClose={() => setProgressOpen(false)} onCreated={(id) => { reload(); setOpenId(id); }} />

      {dialog}
    </div>
  );
}
