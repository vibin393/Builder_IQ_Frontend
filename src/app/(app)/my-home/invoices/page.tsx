"use client";

/**
 * Homeowner invoices (INV-01 client view, EXT-01): each issued invoice rendered with
 * the builder's client display settings (prices only), printable, with "Pay online"
 * when the builder has online payments set up (hosted checkout — no card data here).
 */

import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { ClientInvoicePreview } from "@/components/pkg/pkg_finance/ClientInvoicePreview";
import { errMsg, usd } from "@/components/pkg/pkg_finance/common";
import { useToast } from "@/components/Toast";
import { Badge, Card, ErrorNote, Loading, PageHeader, StatTile, StatusBadge, day } from "@/components/ui";
import { useAsync } from "@/lib/hooks";
import { fin } from "@/lib/pkg/pkg_finance";

export default function MyInvoicesPage() {
  const toast = useToast();
  const inv = useAsync(() => fin.homeInvoices(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  useEffect(() => { setJustPaid(new URLSearchParams(window.location.search).has("paid")); }, []);

  async function payOnline(id: string) {
    setPaying(id);
    try {
      const { url } = await fin.homeCheckout(id);
      window.location.assign(url);
    } catch (e) {
      toast.error("Could not start the payment", errMsg(e));
      setPaying(null);
    }
  }

  if (inv.loading) return <Loading label="Loading your invoices" />;
  if (inv.error) return <ErrorNote message={inv.error} />;

  const rows = inv.data?.invoices ?? [];
  const online = !!inv.data?.online_payments_enabled;
  const outstanding = rows.filter((r) => r.status !== "void").reduce((s, r) => s + r.balance_due, 0);
  const invoiced = rows.filter((r) => r.status !== "void").reduce((s, r) => s + r.total, 0);
  const paid = rows.reduce((s, r) => s + r.amount_paid, 0);

  return (
    <>
      <PageHeader title="My invoices" subtitle="What you have been invoiced, paid, and still owe." />
      {justPaid && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm" style={{ background: "var(--ok-soft)", color: "var(--ok)" }} role="status">
          Thank you — your payment is being processed. It shows here as soon as the payment provider confirms it.
        </div>
      )}
      {rows.length === 0 ? (
        <Card><p className="py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>You have no invoices yet.</p></Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatTile label="Invoiced to date" value={usd(invoiced)} />
            <StatTile label="Paid" value={usd(paid)} tone="ok" />
            <StatTile label="Balance due" value={usd(outstanding)} tone={outstanding > 0 ? "warn" : "ok"} />
          </div>
          <div className="grid gap-4">
            {rows.map((r) => (
              <Card key={r.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{r.invoice_number} · {r.title}</div>
                    <div className="text-sm" style={{ color: "var(--fg-muted)" }}>
                      {r.job_name}{r.due_date ? ` · due ${day(r.due_date)}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="tnum font-semibold">{usd(r.balance_due)} due</span>
                    {r.can_pay_online && (
                      <Button variant="primary" size="sm" disabled={paying === r.id} onClick={() => payOnline(r.id)}>
                        {paying === r.id ? "Opening…" : "Pay online"}
                      </Button>
                    )}
                    <Button size="sm" onClick={() => setOpenId(openId === r.id ? null : r.id)}>{openId === r.id ? "Hide" : "View invoice"}</Button>
                  </div>
                </div>
                {openId === r.id && (
                  <div className="mt-4 space-y-2">
                    <div className="no-print flex justify-end"><Button size="sm" onClick={() => window.print()}>Print / Save as PDF</Button></div>
                    <ClientInvoicePreview v={r} />
                  </div>
                )}
              </Card>
            ))}
          </div>
          <p className="mt-6 text-xs" style={{ color: "var(--fg-subtle)" }}>
            {online ? <>Pay online by card or bank transfer — you are taken to our secure payment provider; your card details never reach this site.</> :
              <>To make a payment, contact your builder. <Badge>Online payments not set up</Badge></>}
          </p>
        </>
      )}
    </>
  );
}
