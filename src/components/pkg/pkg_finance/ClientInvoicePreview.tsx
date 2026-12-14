"use client";

/**
 * The client-facing invoice (INV-01): what the homeowner sees and what prints / saves
 * as PDF. Built from GET /finance/client-invoices/{id}/preview (or the homeowner
 * endpoint) — prices only, never cost or markup — and honours the client display
 * settings (hide line items, combine by cost code, columns, payment code).
 */

import type { ClientView } from "@/types/pkg/pkg_finance";

import { usd } from "./common";

const COL_LABEL: Record<string, string> = { description: "Description", quantity: "Qty", unit: "Unit", unit_price: "Unit price", total: "Total" };

export function ClientInvoicePreview({ v, payUrlHint }: { v: ClientView; payUrlHint?: string }) {
  const cols = v.columns?.length ? v.columns : ["description", "total"];
  return (
    <article className="print-area space-y-5 rounded-lg p-6" style={{ background: "var(--surface, #fff)", border: "1px solid var(--border)" }} aria-label={`Invoice ${v.invoice_number}`}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xl font-semibold">{v.company_name ?? "Invoice"}</div>
          <div className="text-sm" style={{ color: "var(--fg-muted)" }}>{v.job_name}{v.job_address ? ` · ${v.job_address}` : ""}</div>
        </div>
        <div className="text-right text-sm">
          <div className="text-lg font-semibold">Invoice {v.invoice_number}</div>
          <div>{v.title}</div>
          {v.issue_date && <div>Invoice date: {v.issue_date}</div>}
          {v.due_date && <div>Due: {v.due_date}{v.payment_terms ? ` (${v.payment_terms})` : ""}</div>}
          {v.schedule_item && <div>For: {v.schedule_item}</div>}
        </div>
      </header>
      {v.invoice_description && <p className="whitespace-pre-wrap text-sm">{v.invoice_description}</p>}
      {v.lines.length > 0 && (
        <table className="data" aria-label="Invoice lines">
          <thead><tr>{cols.map((c) => <th key={c} className={c === "description" || c === "unit" ? undefined : "num"}>{COL_LABEL[c]}</th>)}</tr></thead>
          <tbody>
            {v.lines.map((l, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c} className={c === "description" || c === "unit" ? undefined : "num tnum"}>
                    {c === "description" ? l.description : c === "unit" ? l.unit ?? "" : c === "quantity" ? (l.quantity ?? "") : c === "unit_price" ? (l.unit_price == null ? "" : usd(l.unit_price)) : usd(l.total)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span className="tnum">{usd(v.subtotal)}</span></div>
        <div className="flex justify-between"><span>Tax</span><span className="tnum">{usd(v.tax_amount)}</span></div>
        {v.retainage_amount > 0 && <div className="flex justify-between"><span>Retainage held</span><span className="tnum">−{usd(v.retainage_amount)}</span></div>}
        <div className="flex justify-between font-semibold"><span>Total</span><span className="tnum">{usd(v.total)}</span></div>
        <div className="flex justify-between"><span>Paid</span><span className="tnum">{usd(v.amount_paid)}</span></div>
        <div className="flex justify-between text-base font-semibold"><span>Balance due</span><span className="tnum">{usd(v.balance_due)}</span></div>
      </div>
      {v.payments.length > 0 && (
        <div className="text-sm">
          <div className="font-medium">Payment history</div>
          {v.payments.map((p, i) => <div key={i} className="flex justify-between"><span>{p.paid_on} · {p.method}</span><span className="tnum">{usd(p.amount)}</span></div>)}
        </div>
      )}
      {v.show_payment_code && v.balance_due > 0 && (
        <div className="rounded-md p-3 text-sm" style={{ background: "var(--neutral-soft)" }}>
          Pay online: sign in to your homeowner portal › Invoices{payUrlHint ? ` (${payUrlHint})` : ""} and reference invoice <strong>{v.invoice_number}</strong>.
        </div>
      )}
      {v.closing_text && <p className="whitespace-pre-wrap text-sm">{v.closing_text}</p>}
    </article>
  );
}

export default ClientInvoicePreview;
