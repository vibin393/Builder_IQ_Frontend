"use client";

/**
 * Trade portal money surfaces: a PO's detail with "Bills/Lien waivers" — submit a bill
 * (request payment) against the PO lines, upload the invoice and lien waiver, see
 * payments, "Mark work complete" (POR-06); and a bid response form (BID-01).
 */

import { useState } from "react";

import { Button } from "@/components/Button";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Field, Loading, StatusBadge, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";
import type { FileRef, PortalBid } from "@/types/pkg/pkg_finance";

import { errMsg, KV, NumInput, Sheet, usd } from "./common";

function FileLinks({ files }: { files: FileRef[] | undefined }) {
  if (!files?.length) return null;
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {files.map((f) => <button key={f.id} className="underline" onClick={() => fin.portalOpenFile(f.id).catch(() => {})}>{f.name}</button>)}
    </div>
  );
}

export function PortalPOSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const po = useAsync(() => fin.portalPO(id), [id]);
  const [number, setNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [amounts, setAmounts] = useState<Record<string, number | null>>({});
  const [uploadFor, setUploadFor] = useState<{ bill: string; kind: "invoice" | "lien_waiver" } | null>(null);
  const p = po.data;
  const open = p && ["issued", "acknowledged"].includes(p.status);

  async function submitBill() {
    if (!p) return;
    const lines = Object.entries(amounts).filter(([, v]) => v && v > 0).map(([lid, v]) => ({ purchase_order_line_id: lid, amount: v! }));
    if (!number.trim() || !lines.length) { toast.error("Enter your invoice number and at least one amount."); return; }
    try {
      await fin.portalSubmitBill(id, { invoice_number: number.trim(), notes: notes || undefined, lines });
      toast.success("Invoice submitted", "The builder will review it for payment.");
      setNumber(""); setNotes(""); setAmounts({});
      po.reload(); onChanged();
    } catch (e) { toast.error("Could not submit", errMsg(e)); }
  }
  async function upload(files: FileList | null) {
    if (!files?.length || !uploadFor) return;
    try {
      await fin.portalBillFiles(uploadFor.bill, Array.from(files), uploadFor.kind);
      toast.success(uploadFor.kind === "lien_waiver" ? "Lien waiver uploaded" : "Invoice file uploaded");
      setUploadFor(null); po.reload();
    } catch (e) { toast.error("Upload failed", errMsg(e)); }
  }

  return (
    <Sheet open title={p ? `${p.po_number}${p.title ? ` — ${p.title}` : ""}` : "Purchase order"} onClose={onClose} width={900}
      actions={p && open && !p.work_complete_reported_on && <Button size="sm" variant="primary" onClick={async () => {
        try { await fin.portalCompletePO(id); toast.success("Marked work complete", "The builder has been notified."); po.reload(); onChanged(); } catch (e) { toast.error("Could not update", errMsg(e)); }
      }}>Mark work complete</Button>}>
      {po.loading && !p ? <Loading variant="text" /> : !p ? <ErrorNote message={po.error ?? "Not found"} /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2"><StatusBadge status={p.status} />{p.work_complete_reported_on && <Badge tone="ok">Work reported complete {day(p.work_complete_reported_on)}</Badge>}{p.materials_only && <Badge>Materials only</Badge>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card title="Details">
              <KV label="Job">{p.job_name ?? p.job_number}</KV>
              <KV label="Scheduled completion">{day(p.scheduled_completion)}</KV>
              {p.schedule_task && <KV label="Schedule item">{p.schedule_task.name}</KV>}
              <KV label="PO total">{usd(p.total)}</KV>
              <KV label="Billed">{usd(p.invoiced_total)}</KV>
              <KV label="Paid">{usd(p.paid_total)}</KV>
              <KV label="Left to bill">{usd(p.remaining_to_bill)}</KV>
            </Card>
            <Card title="Scope of work">
              <p className="whitespace-pre-wrap text-sm">{p.scope_of_work || p.notes || "—"}</p>
              <div className="mt-2"><FileLinks files={p.po_files} /></div>
            </Card>
          </div>
          <Card title="Bills / Lien waivers" padded={false}>
            <table className="data" aria-label="My bills on this PO">
              <thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="num">Amount</th><th>Files</th><th></th></tr></thead>
              <tbody>
                {p.bills.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>No payments have been made or requested.</td></tr>}
                {p.bills.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium">{b.invoice_number}</td><td className="text-sm">{day(b.invoice_date)}</td>
                    <td><StatusBadge status={b.status} />{b.paid_date && <div className="text-xs">paid {day(b.paid_date)}</div>}
                      {b.lien_waiver_received ? <Badge tone="ok">Waiver accepted</Badge> : b.lien_waiver_submitted_on ? <Badge tone="brand">Waiver sent</Badge> : null}</td>
                    <td className="num tnum">{usd(b.total)}</td>
                    <td><FileLinks files={b.files} /></td>
                    <td className="num whitespace-nowrap">
                      <Button size="sm" onClick={() => setUploadFor({ bill: b.id, kind: "invoice" })}>Attach invoice</Button>
                      {!b.lien_waiver_received && <Button size="sm" onClick={() => setUploadFor({ bill: b.id, kind: "lien_waiver" })}>Upload lien waiver</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {uploadFor && (
              <div className="flex flex-wrap items-center gap-2 p-3" style={{ borderTop: "1px solid var(--border)" }}>
                <span className="text-sm">{uploadFor.kind === "lien_waiver" ? "Lien waiver file:" : "Invoice file:"}</span>
                <input type="file" aria-label={uploadFor.kind === "lien_waiver" ? "Lien waiver file" : "Invoice file"} accept=".pdf,image/*" onChange={(e) => upload(e.target.files)} />
                <Button size="sm" onClick={() => setUploadFor(null)}>Cancel</Button>
              </div>
            )}
          </Card>
          {open && p.remaining_to_bill > 0 && (
            <Card title="Request payment">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Your invoice #"><input className="input" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
                <Field label="Notes"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
              </div>
              <table className="data mt-3" aria-label="Bill against PO lines">
                <thead><tr><th>PO line</th><th className="num">PO amount</th><th className="num">Bill this time</th></tr></thead>
                <tbody>
                  {p.lines.map((l) => (
                    <tr key={l.id}><td>{l.description ?? l.cost_code_name}</td><td className="num tnum">{usd(l.amount)}</td>
                      <td className="num"><NumInput label={`Amount for ${l.description ?? "line"}`} className="input w-32 text-right" value={amounts[l.id] ?? null} onChange={(v) => setAmounts({ ...amounts, [l.id]: v })} /></td></tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 flex justify-end"><Button variant="primary" onClick={submitBill}>Submit invoice</Button></div>
            </Card>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function PortalBidCard({ bid, onChanged }: { bid: PortalBid; onChanged: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState<number | null>(bid.amount);
  const [prices, setPrices] = useState<Record<string, number | null>>(Object.fromEntries(bid.lines.map((l) => [l.id, l.unit_cost])));
  const [notes, setNotes] = useState(bid.notes ?? "");
  const [reason, setReason] = useState("");
  const lineMode = bid.package.pricing_mode === "line_items" && bid.lines.length > 0;
  const total = lineMode ? bid.lines.reduce((s, l) => s + (prices[l.id] ?? 0) * l.quantity, 0) : amount ?? 0;

  async function submit() {
    try {
      await fin.portalSubmitBid(bid.id, lineMode
        ? { line_prices: bid.lines.map((l) => ({ line_id: l.id, unit_cost: prices[l.id] ?? 0 })), notes: notes || undefined }
        : { amount: amount ?? 0, notes: notes || undefined });
      toast.success("Bid submitted"); onChanged();
    } catch (e) { toast.error("Could not submit", errMsg(e)); }
  }

  return (
    <Card title={`${bid.package.package_number} — ${bid.package.name}`} action={<div className="flex gap-1"><StatusBadge status={bid.status} /><Badge tone={bid.package.bidding_state === "open" ? "ok" : "neutral"}>{bid.package.bidding_state === "open" ? "Bidding open" : "Bidding closed"}</Badge></div>}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm" style={{ color: "var(--fg-muted)" }}>
          {bid.package.job_name && <span>Job <strong style={{ color: "var(--fg)" }}>{bid.package.job_name}</strong></span>}
          <span>Deadline <strong style={{ color: "var(--fg)" }}>{day(bid.package.due_date)}</strong></span>
          <span>Released {bid.package.released_on ? day(bid.package.released_on) : "--"}</span>
          {bid.package.schedule_item && <span>Work: {bid.package.schedule_item}{bid.package.scheduled_start ? ` (starts ${day(bid.package.scheduled_start)})` : ""}</span>}
        </div>
        {bid.package.scope && <p className="whitespace-pre-wrap text-sm">{bid.package.scope}</p>}
        <FileLinks files={bid.package_files} />
        {lineMode ? (
          <table className="data" aria-label="Price each line">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Your unit price</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {bid.lines.map((l) => (
                <tr key={l.id}><td>{l.description}</td><td className="num tnum">{l.quantity} {l.unit ?? ""}</td>
                  <td className="num">{bid.can_respond ? <NumInput label={`Unit price for ${l.description}`} className="input w-28 text-right" value={prices[l.id] ?? null} onChange={(v) => setPrices({ ...prices, [l.id]: v })} /> : usd(l.unit_cost)}</td>
                  <td className="num tnum">{usd((prices[l.id] ?? 0) * l.quantity)}</td></tr>
              ))}
              <tr style={{ fontWeight: 600 }}><td colSpan={3} className="text-right">Total</td><td className="num tnum">{usd(total)}</td></tr>
            </tbody>
          </table>
        ) : bid.can_respond ? (
          <Field label="Your bid amount"><NumInput label="Bid amount" value={amount} onChange={setAmount} /></Field>
        ) : <p className="text-sm">Your bid: <strong>{bid.amount !== null ? usd(bid.amount) : "—"}</strong></p>}
        {bid.decline_reason && <p className="text-sm" style={{ color: "var(--fg-muted)" }}>Declined: {bid.decline_reason}</p>}
        <FileLinks files={bid.files} />
        {bid.can_respond && (
          <>
            <Field label="Notes / inclusions / exclusions"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm">Attach files <input type="file" multiple aria-label="Bid files" onChange={async (e) => {
                const files = Array.from(e.target.files ?? []); if (!files.length) return;
                try { await fin.portalBidFiles(bid.id, files); toast.success("Files attached"); onChanged(); } catch (err) { toast.error("Upload failed", errMsg(err)); }
              }} /></label>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex items-end gap-2">
                <input className="input" placeholder="Reason (optional)" aria-label="Decline reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                <Button onClick={async () => { try { await fin.portalDeclineBid(bid.id, reason || undefined); toast.success("You declined to bid"); onChanged(); } catch (e) { toast.error("Could not decline", errMsg(e)); } }}>Decline to bid</Button>
              </div>
              <Button variant="primary" onClick={submit}>{bid.status === "submitted" ? "Update bid" : "Submit bid"}</Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
