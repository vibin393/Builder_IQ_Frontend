"use client";

/**
 * Client invoice record (INV-01/04/05/06): invoice date, payment terms (Net N), link to
 * schedule, description, closing text, internal notes, tax group, flat fee vs line
 * items, progress % per line, "Adjust % markup — Apply all", client display settings
 * with a live preview / print, attachments and the payment history panel.
 */

import { useEffect, useState } from "react";

import { Attachments } from "@/components/files/Attachments";
import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { RecordComments } from "@/components/shared/RecordComments";
import { Badge, Card, ErrorNote, Field, Loading, Modal, StatusBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { ClientInvoiceDetail, ClientView, DisplaySettings } from "@/types/pkg/pkg_finance";

import { ClientInvoicePreview } from "./ClientInvoicePreview";
import { errMsg, KV, NumInput, Sheet, usd } from "./common";
import { SchedulePicker } from "./PurchaseOrderParts";

const COLS: DisplaySettings["columns"] = ["description", "quantity", "unit", "unit_price", "total"];

export function ClientInvoiceSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const inv = useAsync(() => fin.clientInvoice(id), [id]);
  const groups = useAsync(() => fin.taxGroups(), []);
  const ctx = useAsync(() => fin.progressContext(id), [id]);
  const [d, setD] = useState<ClientInvoiceDetail | null>(null);
  const [terms, setTerms] = useState<number | null>(null);
  const [preview, setPreview] = useState<ClientView | null>(null);
  const [markup, setMarkup] = useState<number | null>(null);
  const [line, setLine] = useState({ description: "", unit: "", quantity: 1 as number | null, unit_cost: null as number | null, markup_percent: null as number | null });
  const [pct, setPct] = useState<Record<string, number | null>>({});
  const [pay, setPay] = useState<{ amount: number | null; method: string; reference: string } | null>(null);
  useEffect(() => {
    if (!inv.data) return;
    setD(inv.data);
    const m = /Net\s+(-?\d+)/i.exec(inv.data.payment_terms ?? "");
    setTerms(m ? Number(m[1]) : null);
    setPct(Object.fromEntries(inv.data.lines.filter((l) => l.progress_percent !== null).map((l) => [l.id, l.progress_percent])));
  }, [inv.data]);

  const x = d;
  const draft = x?.status === "draft";
  const closed = x?.status === "void" || x?.status === "paid";
  const prev = new Map((ctx.data?.previously_billed ?? []).map((p) => [p.cost_code_id, p.percent]));

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { const r = await fn(); if (r && typeof r === "object" && "display_settings" in (r as ClientInvoiceDetail)) setD(r as ClientInvoiceDetail); else inv.reload(); toast.success(ok); onChanged(); return true; }
    catch (e) { toast.error("That did not go through", errMsg(e)); return false; }
  }

  async function saveFields() {
    if (!x) return;
    await run(() => fin.updateClientInvoice(id, {
      title: x.title, issue_date: x.issue_date, ...(terms !== null ? { payment_terms_days: terms } : { due_date: x.due_date }),
      schedule_task_id: x.schedule_task_id, invoice_description: x.invoice_description, closing_text: x.closing_text, notes: x.notes,
      ...(draft ? { tax_group_id: x.tax_group_id, billing_mode: x.billing_mode, subtotal: x.subtotal, retainage_amount: x.retainage_amount } : {}),
      display_settings: x.display_settings,
    }), "Invoice saved");
  }

  async function openPreview() {
    if (!x) return;
    try {
      if (!closed) await fin.updateClientInvoice(id, { display_settings: x.display_settings });
      setPreview(await fin.clientPreview(id));
    } catch (e) { toast.error("Could not build the preview", errMsg(e)); }
  }

  const setDisp = (p: Partial<DisplaySettings>) => x && setD({ ...x, display_settings: { ...x.display_settings, ...p } });

  return (
    <Sheet open title={x ? `${x.invoice_number} — ${x.title}` : "Invoice"} onClose={onClose} width={1080}
      actions={x && <>
        <Button size="sm" onClick={openPreview}>Client preview</Button>
        {!closed && <Button size="sm" variant="primary" onClick={saveFields}>Save</Button>}
        {draft && <Button size="sm" onClick={() => run(() => api.sendOwnerInvoice(id), "Invoice sent")}>Send</Button>}
        {!draft && !closed && <Button size="sm" onClick={() => setPay({ amount: x.balance_due, method: "check", reference: "" })}>Record payment</Button>}
      </>}>
      {preview ? (
        <div className="space-y-3">
          <div className="no-print flex justify-between gap-2">
            <Button size="sm" onClick={() => setPreview(null)}>← Back to the invoice</Button>
            <Button size="sm" variant="primary" onClick={() => window.print()}>Print / Save as PDF</Button>
          </div>
          <ClientInvoicePreview v={preview} />
        </div>
      ) : inv.loading && !x ? <Loading variant="text" /> : !x ? <ErrorNote message={inv.error ?? "Not found"} /> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2"><StatusBadge status={x.status} /><Badge>{x.kind}</Badge>{x.viewed_by_owner_on && <Badge tone="brand">Viewed by owner {x.viewed_by_owner_on}</Badge>}</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Title"><input className="input" disabled={closed} value={x.title} onChange={(e) => setD({ ...x, title: e.target.value })} /></Field>
              <Field label="Invoice date"><input className="input" type="date" disabled={closed} value={x.issue_date ?? ""} onChange={(e) => setD({ ...x, issue_date: e.target.value || null })} /></Field>
              <Field label="Payment terms (Net days)"><NumInput label="Payment terms days" value={terms} onChange={setTerms} className="input" /></Field>
              <Field label="Due date" hint={terms !== null ? "Set from the terms on save" : undefined}><input className="input" type="date" disabled={closed || terms !== null} value={x.due_date ?? ""} onChange={(e) => setD({ ...x, due_date: e.target.value || null })} /></Field>
              <Field label="Link to schedule"><SchedulePicker jobId={x.job_id} value={x.schedule_task_id} onChange={(sid) => setD({ ...x, schedule_task_id: sid })} /></Field>
              <Field label="Taxes">
                <select className="input" disabled={!draft} value={x.tax_group_id ?? ""} onChange={(e) => setD({ ...x, tax_group_id: e.target.value || null })}>
                  <option value="">No tax</option>
                  {(groups.data ?? []).filter((g) => g.is_active).map((g) => <option key={g.id} value={g.id}>{g.name} ({g.rate_percent}%)</option>)}
                </select>
              </Field>
            </div>
            <Field label="Invoice description"><textarea className="input" rows={2} disabled={closed} value={x.invoice_description ?? ""} onChange={(e) => setD({ ...x, invoice_description: e.target.value || null })} /></Field>

            <Card title="Amount" padded={false} action={
              <div className="flex gap-1" role="tablist" aria-label="Billing mode">
                {(["line_items", "flat_fee"] as const).map((m) => (
                  <button key={m} role="tab" aria-selected={x.billing_mode === m} disabled={!draft} className="btn btn-ghost btn-sm"
                    style={x.billing_mode === m ? { background: "var(--brand-soft)", fontWeight: 600 } : {}} onClick={() => setD({ ...x, billing_mode: m })}>
                    {m === "line_items" ? "Line items" : "Flat fee"}
                  </button>
                ))}
              </div>}>
              {x.billing_mode === "flat_fee" ? (
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  <Field label="Flat fee (subtotal)"><NumInput label="Flat fee" value={x.subtotal} disabled={!draft} onChange={(v) => setD({ ...x, subtotal: v ?? 0 })} /></Field>
                  <Field label="Retainage held"><NumInput label="Retainage" value={x.retainage_amount} disabled={!draft} onChange={(v) => setD({ ...x, retainage_amount: v ?? 0 })} /></Field>
                </div>
              ) : (
                <>
                  <div className="overflow-auto">
                    <table className="data" aria-label="Invoice lines">
                      <thead><tr><th>Description</th><th className="num">Prev. billed</th><th className="num">% this invoice</th><th className="num">Qty</th><th className="num">Unit cost</th><th className="num">Markup</th><th className="num">Client price</th><th></th></tr></thead>
                      <tbody>
                        {x.lines.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No line items. Add one below or switch to a flat fee.</td></tr>}
                        {x.lines.map((l) => (
                          <tr key={l.id}>
                            <td>{l.description}{l.progress_base !== null && <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>of {usd(l.progress_base)}</div>}</td>
                            <td className="num tnum">{l.progress_base !== null ? `${prev.get(l.cost_code_id) ?? 0}%` : ""}</td>
                            <td className="num">{l.progress_base !== null ? (draft ? <NumInput label={`Percent for ${l.description}`} className="input w-20 text-right" value={pct[l.id] ?? 0} onChange={(v) => setPct({ ...pct, [l.id]: v })} /> : `${l.progress_percent}%`) : ""}</td>
                            <td className="num tnum">{l.quantity}</td><td className="num tnum">{usd(l.unit_cost)}</td><td className="num tnum">{l.markup_percent}%</td>
                            <td className="num tnum">{usd(l.extended_price)}</td>
                            <td>{draft && <button className="btn btn-ghost btn-sm" aria-label={`Remove ${l.description}`} onClick={() => run(() => api.deleteInvoiceLine(l.id), "Line removed")}>×</button>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {draft && (
                    <div className="space-y-3 p-3">
                      <div className="flex flex-wrap items-end gap-2">
                        {x.lines.some((l) => l.progress_base !== null) && (
                          <Button size="sm" onClick={() => run(() => fin.setProgress(id, Object.entries(pct).map(([line_id, v]) => ({ line_id, progress_percent: v ?? 0 }))), "Progress updated")}>Apply % complete</Button>
                        )}
                        <span className="text-sm">Adjust % markup</span>
                        <NumInput label="Adjust markup percent" className="input w-24 text-right" value={markup} onChange={setMarkup} />
                        <Button size="sm" disabled={markup === null} onClick={() => run(() => fin.adjustMarkup(id, markup ?? 0), "Markup applied to all lines")}>Apply all</Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-6">
                        <input className="input sm:col-span-2" placeholder="Description" aria-label="New invoice line description" value={line.description} onChange={(e) => setLine({ ...line, description: e.target.value })} />
                        <input className="input" placeholder="Unit" aria-label="New invoice line unit" value={line.unit} onChange={(e) => setLine({ ...line, unit: e.target.value })} />
                        <NumInput label="New invoice line quantity" placeholder="Qty" value={line.quantity} onChange={(v) => setLine({ ...line, quantity: v })} />
                        <NumInput label="New invoice line unit cost" placeholder="Unit cost" value={line.unit_cost} onChange={(v) => setLine({ ...line, unit_cost: v })} />
                        <NumInput label="New invoice line markup" placeholder="Markup %" value={line.markup_percent} onChange={(v) => setLine({ ...line, markup_percent: v })} />
                      </div>
                      <div className="flex justify-end"><Button size="sm" onClick={async () => {
                        if (!line.description.trim()) { toast.error("A description is required."); return; }
                        const ok = await run(async () => { await api.addInvoiceLine(id, { description: line.description.trim(), unit: line.unit || null, quantity: line.quantity ?? 1, unit_cost: line.unit_cost ?? 0, markup_percent: line.markup_percent ?? 0 }); if (x.tax_group_id) await fin.updateClientInvoice(id, { tax_group_id: x.tax_group_id }); }, "Line added");
                        if (ok) setLine({ description: "", unit: "", quantity: 1, unit_cost: null, markup_percent: null });
                      }}>Add line</Button></div>
                    </div>
                  )}
                </>
              )}
            </Card>

            <Field label="Closing text"><textarea className="input" rows={2} disabled={closed} value={x.closing_text ?? ""} onChange={(e) => setD({ ...x, closing_text: e.target.value || null })} /></Field>
            <Field label="Internal notes" hint="Not shown to the client"><textarea className="input" rows={2} disabled={closed} value={x.notes ?? ""} onChange={(e) => setD({ ...x, notes: e.target.value || null })} /></Field>
            <Card title="Attachments"><Attachments entityType="owner_invoice" entityId={x.id} jobId={x.job_id} /></Card>
            <RecordComments entityType="owner_invoice" entityId={x.id} jobId={x.job_id} />
          </div>

          <div className="space-y-4">
            <Card title="Totals">
              <KV label="Subtotal">{usd(x.effective_subtotal)}</KV>
              <KV label={`Tax${x.tax_rate_percent ? ` (${x.tax_rate_percent}%)` : ""}`}>{usd(x.tax_amount)}</KV>
              <KV label="Retainage">{usd(x.retainage_amount)}</KV>
              <KV label="Total">{usd(x.total_price)}</KV>
              <KV label="Paid">{usd(x.amount_paid)}</KV>
              <KV label="Balance due">{usd(x.balance_due)}</KV>
            </Card>
            <Card title="Client display settings">
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={x.display_settings.hide_line_items} onChange={(e) => setDisp({ hide_line_items: e.target.checked })} /> Hide line items</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={x.display_settings.combine_by_cost_code} onChange={(e) => setDisp({ combine_by_cost_code: e.target.checked })} /> Combine line items by cost code</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={x.display_settings.show_payment_code} onChange={(e) => setDisp({ show_payment_code: e.target.checked })} /> Show online payment instructions</label>
                <div className="pt-1 font-medium">Columns</div>
                {COLS.map((c) => (
                  <label key={c} className="flex items-center gap-2"><input type="checkbox" checked={x.display_settings.columns.includes(c)}
                    onChange={() => setDisp({ columns: x.display_settings.columns.includes(c) ? x.display_settings.columns.filter((k) => k !== c) : COLS.filter((k) => k === c || x.display_settings.columns.includes(k)) })} /> {c.replace("_", " ")}</label>
                ))}
                <Button size="sm" onClick={async () => { await fin.updateClientInvoice(id, { display_settings: x.display_settings }).catch(() => {}); await run(() => fin.setDisplayDefault(id), "Saved as the default for new invoices"); }}>Set as default</Button>
              </div>
            </Card>
            <Card title="Payment history" padded={false}>
              <table className="data" aria-label="Payment history">
                <tbody>
                  {x.payments.length === 0 && <tr><td className="py-4 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No payments yet.</td></tr>}
                  {x.payments.map((p) => <tr key={p.id}><td className="text-sm">{p.paid_on}<div className="text-xs" style={{ color: "var(--fg-subtle)" }}>{p.method}{p.reference ? ` · ${p.reference}` : ""}</div></td><td className="num tnum">{usd(p.amount)}</td></tr>)}
                </tbody>
              </table>
            </Card>
          </div>
        </div>
      )}

      {pay && x && (
        <Modal open title={`Record payment — ${x.invoice_number}`} onClose={() => setPay(null)}>
          <div className="space-y-3">
            <Field label="Amount"><NumInput label="Payment amount" value={pay.amount} onChange={(v) => setPay({ ...pay, amount: v })} /></Field>
            <Field label="Method"><select className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}><option value="check">Check</option><option value="card">Card</option><option value="ach">ACH</option><option value="cash">Cash</option><option value="other">Other</option></select></Field>
            <Field label="Reference"><input className="input" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field>
          </div>
          <div className="mt-5 flex justify-end gap-2"><Button onClick={() => setPay(null)}>Cancel</Button>
            <Button variant="primary" onClick={async () => { if (await run(() => api.recordOwnerPayment(id, { amount: pay.amount ?? 0, method: pay.method, reference: pay.reference || null }), "Payment recorded")) setPay(null); }}>Record payment</Button></div>
        </Modal>
      )}
    </Sheet>
  );
}

export default ClientInvoiceSheet;
